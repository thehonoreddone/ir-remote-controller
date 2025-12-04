/*
  Deneyap Mini V2 (ESP32-S2) - Firebase REST Tabanlı IR Kumanda Kopyalama Sistemi
  
  EPSON projeksiyonda test edildi ve çalışıyor!

  Donanım:
  - Deneyap Mini V2 (ESP32-S2)
  - IR alıcı: TL1838 -> A1
  - IR verici: IR LED (+ NPN + direnç) -> A2
  - Ortak GND şart!

  Kullanılan kütüphaneler (Library Manager'dan kur):
  - IRremoteESP8266   (crankyoldgit / IRremoteESP8266)
  - ArduinoJson       (Benoit Blanchon, v6.x)
  - WiFi (ESP32 core ile geliyor)
  - HTTPClient (ESP32 core ile geliyor)

  Firebase Realtime Database yapısı:

  /remotes/{remoteId}/buttons/{buttonName} = {
      "protocol": "EPSON",
      "value": 123456,
      "bits": 32,
      "freq": 38,
      "raw": [9000,4500,560,560,...],
      "rawLen": 100
  }

  /learnRequests/{deviceId} = {
      "remoteId": "epson_proj",
      "button": "power",
      "handled": false,
      "handledAt": 0,
      "success": false
  }

  /commands/{deviceId} = {
      "remoteId": "epson_proj",
      "button": "power",
      "executed": false,
      "executedAt": 0
  }

  Seri Komutlar:
    l <remoteId> <button>  -> Öğren ve Firebase'e kaydet
    p <remoteId> <button>  -> Firebase'den oku ve gönder
    print                  -> Gelen sinyali yazdır (5s bekle)
*/

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

#include <IRremoteESP8266.h>
#include <IRrecv.h>
#include <IRsend.h>
#include <IRutils.h>

// ====== KULLANICININ DOLDURACAĞI BÖLÜM ======
const char* WIFI_SSID = "Galaxy A52s 5G";
const char* WIFI_PASS = "123456789";

// Firebase Realtime DB hostname (https:// ve / olmadan)
const char* FIREBASE_HOST = "ir-project-5e628-default-rtdb.firebaseio.com";

// DB şifresi (şimdilik boş bırakılabilir, DB kurallarını public yaparsan)
const char* FIREBASE_AUTH = "";   // örn: "?auth=XXX" şeklinde, şimdilik "" bırak

// Bu cihaza verdiğin ID (web arayüzü bu ID üzerinden konuşacak)
const char* DEVICE_ID = "deneyap-mini-1";

// IR pinleri (Deneyap Mini V2 üzerinde A1 = IR alıcı, A2 = IR verici)
const uint16_t ALICI_PIN      = A1;
const uint16_t GONDERICI_PIN  = A2;

// IR raw buffer
#define RAW_BUFFER_SIZE 1024

// ÖNEMLİ: timeout 200ms olarak ayarlandı (çalışan EPSON kodundan)
IRrecv irrecv(ALICI_PIN, RAW_BUFFER_SIZE, 200);
IRsend irsend(GONDERICI_PIN);
decode_results results;

WiFiClientSecure client;

// Firebase için URL üret
String firebasePath(const String &path) {
  // path: "remotes/xxx/buttons/yyy"
  String url = String("https://") + FIREBASE_HOST + "/" + path + ".json";
  if (strlen(FIREBASE_AUTH) > 0) {
    url += FIREBASE_AUTH; // "?auth=xxx"
  }
  return url;
}

// Basit GET
String httpGET(const String &path) {
  HTTPClient https;
  String url = firebasePath(path);
  https.begin(client, url);
  int code = https.GET();
  String payload = "";
  if (code > 0 && code == HTTP_CODE_OK) {
    payload = https.getString();
  } else {
    Serial.print("GET hata, code=");
    Serial.println(code);
  }
  https.end();
  return payload;
}

// Basit PUT (tam nesne yazmak için)
bool httpPUT(const String &path, const String &json) {
  HTTPClient https;
  String url = firebasePath(path);
  https.begin(client, url);
  https.addHeader("Content-Type", "application/json");
  int code = https.PUT(json);
  if (code <= 0) {
    Serial.print("PUT HTTP hata, code=");
    Serial.println(code);
  }
  https.end();
  return (code > 0 && (code == HTTP_CODE_OK || code == HTTP_CODE_NO_CONTENT || code == HTTP_CODE_CREATED));
}

// PATCH (kısmi güncelleme)
bool httpPATCH(const String &path, const String &json) {
  HTTPClient https;
  String url = firebasePath(path);
  https.begin(client, url);
  https.addHeader("Content-Type", "application/json");
  int code = https.sendRequest("PATCH", json);
  if (code <= 0) {
    Serial.print("PATCH HTTP hata, code=");
    Serial.println(code);
  }
  https.end();
  return (code > 0 && (code == HTTP_CODE_OK || code == HTTP_CODE_NO_CONTENT));
}

// ==== IR ÖĞRENİLEN SİNYALİ FIREBASE'E YÜKLE ====
// Tüm projeksiyonlar için çalışır (EPSON, Mitsubishi, vs.)
void uploadLearned(const String &remoteId, const String &buttonName, decode_results &r) {
  DynamicJsonDocument doc(16384);  // Daha büyük buffer

  doc["protocol"] = typeToString(r.decode_type);
  doc["value"]    = (uint32_t)r.value;
  doc["bits"]     = r.bits;
  doc["freq"]     = 38;  // taşıyıcı freq (çoğu cihaz 38kHz)

  // Raw verileri MİKROSANİYE olarak kaydet
  // rawbuf dahili olarak RAWTICK (2us) biriminde saklanıyor
  // sendRaw() mikrosaniye bekliyor, bu yüzden 2 ile çarpıyoruz
  JsonArray raw = doc.createNestedArray("raw");
  uint16_t rawLen = r.rawlen;
  if (rawLen > RAW_BUFFER_SIZE) rawLen = RAW_BUFFER_SIZE;
  
  // İlk eleman (index 0) gap süresi, onu atlıyoruz
  for (uint16_t i = 1; i < rawLen; i++) {
    // RAWTICK = 2, gerçek mikrosaniye = rawbuf[i] * 2
    raw.add((uint32_t)(r.rawbuf[i] * 2));
  }
  
  doc["rawLen"] = rawLen - 1;  // Gap hariç uzunluk

  // Debug: İlk birkaç timing değerini yazdır
  Serial.print("İlk 10 raw timing (us): ");
  for (uint16_t i = 1; i < 11 && i < rawLen; i++) {
    Serial.printf("%u ", r.rawbuf[i] * 2);
  }
  Serial.println();

  String out;
  serializeJson(doc, out);

  String path = String("remotes/") + remoteId + "/buttons/" + buttonName;

  Serial.println("Firebase'e sinyal yükleniyor: " + path);
  Serial.printf("Protocol: %s, Value: 0x%X, Bits: %d, Raw length: %d\n", 
                typeToString(r.decode_type).c_str(), (unsigned int)r.value, r.bits, rawLen - 1);
  
  bool ok = httpPUT(path, out);
  if (ok) {
    Serial.println("✅ Öğrenilen sinyal Firebase'e yüklendi.");
  } else {
    Serial.println("❌ Firebase yüklemesi başarısız.");
  }
}

// ==== FIREBASE'DEN SİNYAL OKU VE GÖNDER ====
// Çalışan EPSON kodundan alındı - gönderim öncesi alıcı kapatılıyor
void processSendCommand(const String &remoteId, const String &buttonName, const String &cmdPath) {
  // 1) Kayıtlı butonu çek
  String path = String("remotes/") + remoteId + "/buttons/" + buttonName;
  String json = httpGET(path);
  if (json.length() <= 2) {
    Serial.println("⚠️ Kayıt bulunamadı: " + path);
    return;
  }

  DynamicJsonDocument doc(8192);
  DeserializationError err = deserializeJson(doc, json);
  if (err) {
    Serial.print("JSON parse error: ");
    Serial.println(err.f_str());
    return;
  }

  const char* proto   = doc["protocol"] | "UNKNOWN";
  uint32_t value      = doc["value"] | 0;
  uint16_t bits       = doc["bits"] | 0;
  uint16_t freq       = doc["freq"] | 38;
  uint16_t rawLen     = doc["rawLen"] | 0;
  JsonArray raw       = doc["raw"].as<JsonArray>();

  Serial.printf("📡 Gönderiliyor: remote=%s button=%s proto=%s\n",
                remoteId.c_str(), buttonName.c_str(), proto);
  Serial.printf("Value: 0x%X, Bits: %d, RawLen: %d\n", value, bits, rawLen);

  // ❗❗ GÖNDERİM ÖNCESİ ALICIYI KAPAT ❗❗
  irrecv.disableIRIn();
  delay(50);

  bool sent = false;

  // Protokole özel gönderme (çalışan EPSON kodundan)
  if (strcmp(proto, "EPSON") == 0 && bits > 0) {
    Serial.printf("EPSON kodu gönderiliyor: 0x%X (%u bit)\n", value, bits);
    irsend.sendEpson(value, bits);
    delay(120);
    irsend.sendEpson(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "NEC") == 0 && bits > 0) {
    Serial.println("NEC protokolü ile gönderiliyor...");
    irsend.sendNEC(value, bits);
    delay(120);
    irsend.sendNEC(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "SAMSUNG") == 0 && bits > 0) {
    Serial.println("SAMSUNG protokolü ile gönderiliyor...");
    irsend.sendSAMSUNG(value, bits);
    delay(120);
    irsend.sendSAMSUNG(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "SONY") == 0 && bits > 0) {
    Serial.println("SONY protokolü ile gönderiliyor...");
    irsend.sendSony(value, bits);
    delay(120);
    irsend.sendSony(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "LG") == 0 && bits > 0) {
    Serial.println("LG protokolü ile gönderiliyor...");
    irsend.sendLG(value, bits);
    delay(120);
    irsend.sendLG(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "PANASONIC") == 0 && bits > 0) {
    Serial.println("PANASONIC protokolü ile gönderiliyor...");
    irsend.sendPanasonic64(value, bits);
    delay(120);
    irsend.sendPanasonic64(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "RC5") == 0 && bits > 0) {
    Serial.println("RC5 protokolü ile gönderiliyor...");
    irsend.sendRC5(value, bits);
    delay(120);
    irsend.sendRC5(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "RC6") == 0 && bits > 0) {
    Serial.println("RC6 protokolü ile gönderiliyor...");
    irsend.sendRC6(value, bits);
    delay(120);
    irsend.sendRC6(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "MITSUBISHI") == 0 && bits > 0) {
    Serial.println("MITSUBISHI protokolü ile gönderiliyor...");
    irsend.sendMitsubishi(value, bits);
    delay(120);
    irsend.sendMitsubishi(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "MITSUBISHI2") == 0 && bits > 0) {
    Serial.println("MITSUBISHI2 protokolü ile gönderiliyor...");
    irsend.sendMitsubishi2(value, bits);
    delay(120);
    irsend.sendMitsubishi2(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "MITSUBISHI_AC") == 0) {
    Serial.println("MITSUBISHI_AC protokolü - raw ile gönderiliyor...");
    // AC protokolleri için raw kullanılacak
  }
  else if (strcmp(proto, "MITSUBISHI136") == 0) {
    Serial.println("MITSUBISHI136 protokolü - raw ile gönderiliyor...");
    // Özel protokoller için raw kullanılacak
  }
  else if (strcmp(proto, "MITSUBISHI112") == 0) {
    Serial.println("MITSUBISHI112 protokolü - raw ile gönderiliyor...");
    // Özel protokoller için raw kullanılacak
  }
  
  // Protokol tanınmadıysa veya UNKNOWN ise raw ile gönder
  // Bu Mitsubishi gibi özel protokoller için çalışır
  if (!sent && raw.size() > 0) {
    static uint16_t rawBuf[RAW_BUFFER_SIZE];
    size_t len = raw.size();
    if (len > RAW_BUFFER_SIZE) len = RAW_BUFFER_SIZE;
    
    size_t i = 0;
    for (JsonVariant v : raw) {
      if (i >= len) break;
      rawBuf[i++] = (uint16_t)v.as<uint32_t>();
    }

    Serial.printf("Raw sinyal gönderiliyor: %u eleman, %u kHz\n", (unsigned)i, (unsigned)freq);
    
    // Debug: İlk birkaç timing değerini yazdır
    Serial.print("İlk 10 timing: ");
    for (size_t j = 0; j < 10 && j < i; j++) {
      Serial.printf("%u ", rawBuf[j]);
    }
    Serial.println();

    // 3 kez gönder (bazı cihazlar tekrar bekler)
    for (int repeat = 0; repeat < 3; repeat++) {
      irsend.sendRaw(rawBuf, i, freq);
      delay(100);  // Tekrarlar arası bekleme
    }
    sent = true;
  }

  // ❗❗ GÖNDERİM SONRASI ALICIYI TEKRAR AÇ ❗❗
  delay(50);
  irrecv.enableIRIn();

  if (sent) {
    Serial.println("✅ Gönderim tamamlandı.");
  } else {
    Serial.println("⚠️ Gönderilecek veri bulunamadı.");
  }

  // Komutu işlenmiş olarak işaretle (Firebase için)
  if (cmdPath != "serial_cmd") {
    DynamicJsonDocument patch(256);
    patch["executed"]   = true;
    patch["executedAt"] = millis();
    String s;
    serializeJson(patch, s);
    httpPATCH(cmdPath, s);
  }
}

// ==== /commands/{deviceId} düğümünü poll et ====
void loopPollCommands() {
  String cmdPath = String("commands/") + DEVICE_ID;
  String payload = httpGET(cmdPath);
  if (payload.length() <= 2) return;  // bos veya null

  DynamicJsonDocument doc(1024);
  if (deserializeJson(doc, payload) != DeserializationError::Ok) {
    return;
  }

  bool executed   = doc["executed"] | false;
  String remoteId = doc["remoteId"] | "";
  String button   = doc["button"]   | "";

  if (!executed && remoteId.length() && button.length()) {
    Serial.println("🔥 Firebase komutu: send " + remoteId + " / " + button);
    processSendCommand(remoteId, button, cmdPath);
  }
}

// ==== /learnRequests/{deviceId} düğümünü poll et ====
void loopPollLearnRequests() {
  String lrPath  = String("learnRequests/") + DEVICE_ID;
  String payload = httpGET(lrPath);
  if (payload.length() <= 2) return;

  DynamicJsonDocument doc(1024);
  if (deserializeJson(doc, payload) != DeserializationError::Ok) {
    return;
  }

  bool handled    = doc["handled"] | false;
  String remoteId = doc["remoteId"] | "";
  String button   = doc["button"]   | "";

  if (!handled && remoteId.length() && button.length()) {
    Serial.println("🔔 Web'den öğrenme isteği: " + remoteId + ", " + button + " - Lütfen kumanda tuşuna basın (10s)...");

    unsigned long start = millis();
    bool ok = false;
    while (millis() - start < 10000UL) {
      if (irrecv.decode(&results)) {
        Serial.println("✅ Sinyal alındı!");
        Serial.println(resultToHumanReadableBasic(&results));
        uploadLearned(remoteId, button, results);
        irrecv.resume();
        ok = true;
        break;
      }
      delay(10);
      yield();
    }
    
    if (!ok) {
      Serial.println("⏱️ Süre doldu, sinyal alınamadı.");
    }

    DynamicJsonDocument patch(256);
    patch["handled"]   = true;
    patch["handledAt"] = millis();
    patch["success"]   = ok;

    String s;
    serializeJson(patch, s);
    httpPATCH(lrPath, s);
  }
}

unsigned long lastPoll = 0;

void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println();
  Serial.println("📡 IR Kumanda Sistemi (Firebase + EPSON destekli)");

  // WiFi bağlantısı
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("WiFi'ye bağlanıyor");
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000UL) {
    Serial.print('.');
    delay(500);
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("✅ WiFi bağlı: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("❌ WiFi bağlanamadı, yine de IR seri komutlar çalışır ama Firebase offline.");
  }

  // Prototip için sertifika kontrolünü kapatıyoruz (setInsecure)
  client.setInsecure();

  irsend.begin();
  irrecv.enableIRIn();

  Serial.println("Hazır. Komutlar: 'l <remoteId> <button>', 'p <remoteId> <button>', 'print'");
}

void loop() {
  // ====== Serial üzerinden manuel kontrol ======
  if (Serial.available()) {
    String line = Serial.readStringUntil('\n');
    line.trim();
    if (line.length() == 0) return;

    if (line.startsWith("l ")) {
      // Öğrenme modu
      int sp1 = line.indexOf(' ', 2);
      if (sp1 > 0) {
        String remoteId = line.substring(2, sp1);
        String button   = line.substring(sp1 + 1);
        Serial.println("📡 Öğrenme modu: " + remoteId + " / " + button + " - 10 saniye içinde kumandaya basın.");
        unsigned long start = millis();
        bool ok = false;
        while (millis() - start < 10000UL) {
          if (irrecv.decode(&results)) {
            Serial.println("✅ Sinyal alındı!");
            Serial.println(resultToHumanReadableBasic(&results));
            uploadLearned(remoteId, button, results);
            irrecv.resume();
            ok = true;
            break;
          }
          delay(10);
          yield();
        }
        if (!ok) Serial.println("⏱️ Süre doldu, sinyal alınamadı.");
      } else {
        Serial.println("Kullanım: l <remoteId> <buttonName>");
      }
    }
    else if (line.startsWith("p ")) {
      // Kayıtlı sinyali gönder
      int sp1 = line.indexOf(' ', 2);
      if (sp1 > 0) {
        String remoteId = line.substring(2, sp1);
        String button   = line.substring(sp1 + 1);
        processSendCommand(remoteId, button, String("serial_cmd"));
      } else {
        Serial.println("Kullanım: p <remoteId> <buttonName>");
      }
    }
    else if (line == "print") {
      // Sadece gelen IR sinyalini çöz ve yaz
      Serial.println("🔎 Pasif dinleme: bir sinyal bekleniyor (5s)");
      unsigned long start = millis();
      while (millis() - start < 5000UL) {
        if (irrecv.decode(&results)) {
          Serial.println(resultToHumanReadableBasic(&results));
          irrecv.resume();
          break;
        }
        delay(10);
        yield();
      }
    }
    else {
      Serial.println("❓ Bilinmeyen komut. Kullanılabilir: l / p / print");
    }
  }

  // ====== Periyodik Firebase polling ======
  if (WiFi.status() == WL_CONNECTED && millis() - lastPoll > 2000UL) {
    lastPoll = millis();
    loopPollLearnRequests();
    loopPollCommands();
  }

  // Pasif dinleme (debug için)
  if (irrecv.decode(&results)) {
    Serial.println("🔎 Pasif Alım:");
    Serial.println(resultToHumanReadableBasic(&results));
    irrecv.resume();
  }

  delay(10);
}
