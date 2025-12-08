/*
  Deneyap Mini V2 - IR Kumanda + Morse Kilit Sistemi (FreeRTOS + Kolay Morse)

  Özellikler:
  - Morse şifresi ile kilit aç/kapa (BOOT butonu)
  - Web'den kilit aç/kapa
  - IR kumanda öğrenme ve gönderme (Firebase)
  
  Donanım:
  - Deneyap Mini V2 (ESP32-S2)
  - IR alıcı: A1
  - IR verici: A2
  - Dahili BOOT butonu: GPIO0
*/

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <PubSubClient.h>
#include <IRremoteESP8266.h>
#include <IRrecv.h>
#include <IRsend.h>
#include <IRutils.h>

// ==================== AYARLAR ====================
const char* WIFI_SSID = "Galaxy A52s 5G";
const char* WIFI_PASS = "123456789";
const char* FIREBASE_HOST = "ir-project-5e628-default-rtdb.firebaseio.com";
const char* MQTT_SERVER = "10.124.186.17"; // Bilgisayarınızın IP adresi (Otomatik tespit edildi)
const int MQTT_PORT = 1883;
const char* DEVICE_ID = "deneyap-mini-1";

// Pin tanımları
const uint8_t IR_RECV_PIN = A1;
const uint8_t IR_SEND_PIN = A2;
const uint8_t BUTTON_PIN = 0;  // BOOT butonu

// ==================== MORSE AYARLARI ====================
// Daha kolay giriş için:
// - Kısa basış: < 300 ms
// - Uzun basış: >= 300 ms
// - Timeout: 1 saniye (1 sn. içinde yeni giriş yoksa şifre değerlendirilir)
String morsePassword = ".-";      // Varsayılan şifre: .- (kısa-uzun)
const int SHORT_PRESS = 300;      // 300ms'den kısa = nokta
const int INPUT_TIMEOUT = 1000;   // 1.0 saniye sessizlik = şifre kontrolü

// ==================== DEĞİŞKENLER ====================
bool systemLocked = true;
String morseInput = "";

// IR Öğrenme Durumu
bool isLearning = false;
String learnRemoteId = "";
String learnButton = "";
unsigned long learnStartTime = 0;

// Buton durumu
bool lastBtnState = HIGH;
unsigned long btnDownTime = 0;
unsigned long lastInputTime = 0;
bool waitingForTimeout = false;

// IR
#define RAW_BUF_SIZE 1024
IRrecv irrecv(IR_RECV_PIN, RAW_BUF_SIZE, 200);
IRsend irsend(IR_SEND_PIN);
decode_results irResults;

// Network
WiFiClientSecure client; // Firebase için
WiFiClient espClient;    // MQTT için
PubSubClient mqttClient(espClient);

// FreeRTOS web task handle
TaskHandle_t webTaskHandle = NULL;

// ==================== MQTT FONKSİYONLARI ====================
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String message;
  for (unsigned int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.print("📩 MQTT Mesajı [");
  Serial.print(topic);
  Serial.print("]: ");
  Serial.println(message);

  DynamicJsonDocument doc(1024);
  deserializeJson(doc, message);

  String t = String(topic);
  
  // Kilit Komutları
  if (t.endsWith("/cmd/lock") || t.endsWith("/cmd/unlock")) {
    String action = doc["action"];
    if (action == "lock") {
      systemLocked = true;
      Serial.println("🔒 MQTT: Kilitlendi!");
    } else if (action == "unlock") {
      systemLocked = false;
      Serial.println("🔓 MQTT: Kilit açıldı!");
    }
    updateFirebaseLockStatus();
    
    // Durum güncelle
    String statusJson = "{\"locked\":" + String(systemLocked ? "true" : "false") + "}";
    mqttClient.publish(("home/" + String(DEVICE_ID) + "/status").c_str(), statusJson.c_str(), true);
  }
  
  // IR Gönderme
  else if (t.endsWith("/cmd/ir/send")) {
    if (systemLocked) {
      Serial.println("⚠️ Sistem kilitli, IR gönderilemez!");
      return;
    }
    String remoteId = doc["remoteId"];
    String button = doc["button"];
    Serial.println("📤 MQTT: IR Gönderiliyor - " + button);
    sendIRSignal(remoteId, button);
  }

  // IR Öğrenme Başlat
  else if (t.endsWith("/cmd/ir/learn")) {
    if (systemLocked) {
      Serial.println("⚠️ Sistem kilitli, IR öğrenilemez!");
      return;
    }
    learnRemoteId = doc["remoteId"].as<String>();
    learnButton = doc["button"].as<String>();
    isLearning = true;
    learnStartTime = millis();
    Serial.println("📡 MQTT: IR Öğrenme modu aktif - " + learnButton);
  }
}

void reconnectMQTT() {
  // Loop until we're reconnected
  while (!mqttClient.connected()) {
    Serial.print("🔌 MQTT bağlantısı deneniyor...");
    String clientId = "ESP32Client-";
    clientId += String(random(0xffff), HEX);
    
    // LWT (Last Will and Testament)
    String statusTopic = "home/" + String(DEVICE_ID) + "/status";
    String lwtPayload = "{\"status\":\"offline\"}";

    if (mqttClient.connect(clientId.c_str(), NULL, NULL, statusTopic.c_str(), 0, true, lwtPayload.c_str())) {
      Serial.println("bağlandı!");
      
      // Subscribe
      mqttClient.subscribe(("home/" + String(DEVICE_ID) + "/cmd/#").c_str());
      
      // Online status
      String onlinePayload = "{\"status\":\"online\",\"locked\":" + String(systemLocked ? "true" : "false") + "}";
      mqttClient.publish(statusTopic.c_str(), onlinePayload.c_str(), true);
    } else {
      Serial.print("hata, rc=");
      Serial.print(mqttClient.state());
      Serial.println(" 5 saniye bekleniyor");
      delay(5000);
    }
  }
}


// ==================== FIREBASE FONKSİYONLARI ====================
String firebaseGET(const String& path) {
  HTTPClient http;
  String url = "https://" + String(FIREBASE_HOST) + "/" + path + ".json";
  http.begin(client, url);
  http.setTimeout(5000);

  int code = http.GET();
  String result = "";
  if (code == HTTP_CODE_OK) {
    result = http.getString();
  } else {
    // İstersen debug: Serial.printf("GET hata kodu: %d\n", code);
  }
  http.end();
  return result;
}

bool firebasePUT(const String& path, const String& json) {
  HTTPClient http;
  String url = "https://" + String(FIREBASE_HOST) + "/" + path + ".json";
  http.begin(client, url);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(5000);

  int code = http.PUT(json);
  http.end();
  return (code == HTTP_CODE_OK);
}

bool firebasePATCH(const String& path, const String& json) {
  HTTPClient http;
  String url = "https://" + String(FIREBASE_HOST) + "/" + path + ".json";
  http.begin(client, url);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(5000);

  int code = http.sendRequest("PATCH", json);
  http.end();
  return (code == HTTP_CODE_OK);
}

// ==================== KİLİT FONKSİYONLARI ====================
void updateFirebaseLockStatus() {
  if (WiFi.status() != WL_CONNECTED) return;

  String json = "{\"locked\":" + String(systemLocked ? "true" : "false") + "}";
  firebasePUT("deviceStatus/" + String(DEVICE_ID), json);
}

// ==================== IR FONKSİYONLARI ====================
void uploadIRSignal(const String& remoteId, const String& button, decode_results& r) {
  DynamicJsonDocument doc(4096); // Buffer boyutu artırıldı

  doc["protocol"] = typeToString(r.decode_type);
  doc["value"] = (uint32_t)r.value;
  doc["bits"] = r.bits;

  JsonArray raw = doc.createNestedArray("raw");
  for (uint16_t i = 1; i < r.rawlen; i++) {
    raw.add((uint32_t)(r.rawbuf[i] * 2));
  }

  String json;
  serializeJson(doc, json);

  // Kullanıcı isteği: MQTT yerine doğrudan Firebase'e gönder (Daha garantili kayıt)
  Serial.println("📤 Firebase'e yükleniyor...");
  String path = "remotes/" + remoteId + "/buttons/" + button;
  
  if (firebasePUT(path, json)) {
    Serial.println("✅ Sinyal Firebase'e kaydedildi!");
    
    // Bilgi amaçlı MQTT'ye de log düşelim (Opsiyonel)
    String logTopic = "home/" + String(DEVICE_ID) + "/event/log";
    String logJson = "{\"type\":\"ir_learned\",\"remoteId\":\"" + remoteId + "\",\"button\":\"" + button + "\",\"success\":true}";
    mqttClient.publish(logTopic.c_str(), logJson.c_str());
    
  } else {
    Serial.println("❌ Firebase kayıt hatası!");
  }
}

void sendIRSignal(const String& remoteId, const String& button) {
  String path = "remotes/" + remoteId + "/buttons/" + button;
  String json = firebaseGET(path);

  if (json.length() < 10) {
    Serial.println("❌ Sinyal bulunamadı!");
    return;
  }

  DynamicJsonDocument doc(16384);
  if (deserializeJson(doc, json) != DeserializationError::Ok) {
    Serial.println("❌ JSON hatası!");
    return;
  }

  const char* proto = doc["protocol"] | "UNKNOWN";
  uint32_t value = doc["value"] | 0;
  uint16_t bits = doc["bits"] | 0;
  JsonArray raw = doc["raw"];

  irrecv.disableIRIn();
  delay(50);

  bool sent = false;

  // Protokole göre gönder
  if (strcmp(proto, "NEC") == 0 && bits > 0) {
    irsend.sendNEC(value, bits);
    delay(100);
    irsend.sendNEC(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "EPSON") == 0 && bits > 0) {
    irsend.sendEpson(value, bits);
    delay(100);
    irsend.sendEpson(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "SAMSUNG") == 0 && bits > 0) {
    irsend.sendSAMSUNG(value, bits);
    delay(100);
    irsend.sendSAMSUNG(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "SONY") == 0 && bits > 0) {
    irsend.sendSony(value, bits);
    delay(100);
    irsend.sendSony(value, bits);
    sent = true;
  }
  else if (strcmp(proto, "LG") == 0 && bits > 0) {
    irsend.sendLG(value, bits);
    delay(100);
    irsend.sendLG(value, bits);
    sent = true;
  }

  // Raw gönderim
  if (!sent && raw.size() > 0) {
    uint16_t rawBuf[RAW_BUF_SIZE];
    size_t len = min((size_t)raw.size(), (size_t)RAW_BUF_SIZE);

    for (size_t i = 0; i < len; i++) {
      rawBuf[i] = raw[i].as<uint16_t>();
    }

    irsend.sendRaw(rawBuf, len, 38);
    delay(100);
    irsend.sendRaw(rawBuf, len, 38);
    sent = true;
  }

  delay(50);
  irrecv.enableIRIn();

  Serial.println(sent ? "✅ Gönderildi!" : "❌ Gönderilemedi!");
}

// ==================== WEB KOMUTLARI (AYRI TASK’TA ÇALIŞACAK) ====================
void checkWebCommands() {
  if (WiFi.status() != WL_CONNECTED) return;

  // Kilit açma
  String data = firebaseGET("unlock/" + String(DEVICE_ID));
  if (data.indexOf("\"unlock\":true") >= 0 && data.indexOf("\"handled\":false") >= 0) {
    systemLocked = false;
    Serial.println("\n🔓 WEB: Kilit açıldı!");
    updateFirebaseLockStatus();
    firebasePATCH("unlock/" + String(DEVICE_ID), "{\"handled\":true}");
    // Devam et
  }

  // Kilitleme
  data = firebaseGET("lockCommand/" + String(DEVICE_ID));
  if (data.indexOf("\"lock\":true") >= 0 && data.indexOf("\"handled\":false") >= 0) {
    systemLocked = true;
    Serial.println("\n🔒 WEB: Kilitlendi!");
    updateFirebaseLockStatus();
    firebasePATCH("lockCommand/" + String(DEVICE_ID), "{\"handled\":true}");
  }

  // Şifre güncelleme
  data = firebaseGET("settings/" + String(DEVICE_ID) + "/morsePassword");
  if (data.length() > 2 && data != "null") {
    data.replace("\"", "");
    data.trim();
    if (data.length() > 0 && data != morsePassword) {
      morsePassword = data;
      Serial.println("🔑 Yeni şifre: " + morsePassword);
    }
  }

  // IR öğrenme isteği (kilit açıksa)
  if (!systemLocked) {
    data = firebaseGET("learnRequests/" + String(DEVICE_ID));
    if (data.indexOf("\"handled\":false") >= 0) {
      DynamicJsonDocument doc(512);
      if (deserializeJson(doc, data) == DeserializationError::Ok) {
        String remoteId = doc["remoteId"] | "";
        String button = doc["button"] | "";
        if (remoteId.length() > 0 && button.length() > 0) {
          Serial.println("\n📡 WEB: Sinyal bekleniyor - " + button);

          unsigned long start = millis();
          bool ok = false;
          while (millis() - start < 10000) {  // 10 sn
            if (irrecv.decode(&irResults)) {
              uploadIRSignal(remoteId, button, irResults);
              irrecv.resume();
              ok = true;
              break;
            }
            delay(10); // Task içinde hafif bekleme
          }
          if (!ok) Serial.println("⏱️ Zaman aşımı!");
          firebasePATCH("learnRequests/" + String(DEVICE_ID),
                        "{\"handled\":true,\"success\":" + String(ok ? "true" : "false") + "}");
        }
      }
    }

    // IR gönderme komutu
    data = firebaseGET("commands/" + String(DEVICE_ID));
    if (data.indexOf("\"executed\":false") >= 0) {
      DynamicJsonDocument doc(512);
      if (deserializeJson(doc, data) == DeserializationError::Ok) {
        String remoteId = doc["remoteId"] | "";
        String button = doc["button"] | "";
        if (remoteId.length() > 0 && button.length() > 0) {
          Serial.println("\n📤 WEB: Gönderiliyor - " + button);
          sendIRSignal(remoteId, button);
          firebasePATCH("commands/" + String(DEVICE_ID), "{\"executed\":true}");
        }
      }
    }
  }
}

// ==================== WEB TASK (FreeRTOS) ====================
void webTask(void *parameter) {
  const TickType_t xDelay = 10000 / portTICK_PERIOD_MS; // 10 saniye

  for (;;) {
    if (WiFi.status() == WL_CONNECTED) {
      // Web komutlarını kontrol et
      checkWebCommands();
    }
    vTaskDelay(xDelay);
  }
}

// ==================== MORSE FONKSİYONLARI ====================
void processMorseButton() {
  bool btnState = digitalRead(BUTTON_PIN);
  unsigned long now = millis();

  // Buton basıldı (HIGH -> LOW)
  if (lastBtnState == HIGH && btnState == LOW) {
    btnDownTime = now;
  }

  // Buton bırakıldı (LOW -> HIGH)
  if (lastBtnState == LOW && btnState == HIGH) {
    unsigned long duration = now - btnDownTime;

    if (duration > 30) {  // Debounce
      if (duration < SHORT_PRESS) {
        morseInput += ".";
        Serial.print(".");
      } else {
        morseInput += "-";
        Serial.print("-");
      }
      lastInputTime = now;
      waitingForTimeout = true;
    }
  }

  lastBtnState = btnState;

  // Timeout kontrolü - şifreyi değerlendir
  if (waitingForTimeout && (now - lastInputTime) > INPUT_TIMEOUT) {
    waitingForTimeout = false;
    Serial.println();

    if (morseInput == morsePassword) {
    systemLocked = !systemLocked;

    if (systemLocked) {
      Serial.println("════════════════════════");
      Serial.println("   🔒 SİSTEM KİLİTLİ");
      Serial.println("════════════════════════");
    } else {
      Serial.println("════════════════════════");
      Serial.println("   🔓 SİSTEM AÇIK");
      Serial.println("════════════════════════");
    }

    // 🚀 Kilit durumunu güncelle (Web arayüzü ve Firebase doğru görsün)
    updateFirebaseLockStatus();

    // ❗ PUT değildi → PATCH kullandık. Bu sadece locked alanını günceller
    firebasePATCH("deviceStatus/" + String(DEVICE_ID),
                  "{\"locked\":" + String(systemLocked ? "true" : "false") + "}");

    // Reset
    morseInput = "";
    waitingForTimeout = false;
    lastBtnState = HIGH;
    btnDownTime = 0;
    lastInputTime = 0;

    return;
}
 
    else {
      Serial.println("❌ Yanlış şifre: " + morseInput);
      Serial.println("   Doğru şifre: " + morsePassword);
    }

    // Hatalı girişte sadece morseInput sıfırlanır
    morseInput = "";
  }
}


// ==================== SERİ KOMUTLAR ====================
void processSerialCommand() {
  if (!Serial.available()) return;

  String cmd = Serial.readStringUntil('\n');
  cmd.trim();

  if (cmd == "status") {
    Serial.println(systemLocked ? "🔒 KİLİTLİ" : "🔓 AÇIK");
    Serial.println("Şifre: " + morsePassword);
  }
  else if (cmd == "unlock") {
    systemLocked = false;
    Serial.println("🔓 Kilit açıldı!");
    updateFirebaseLockStatus();
  }
  else if (cmd == "lock") {
    systemLocked = true;
    Serial.println("🔒 Kilitlendi!");
    updateFirebaseLockStatus();
  }
  else if (cmd.startsWith("l ")) {
    if (systemLocked) {
      Serial.println("🔒 Sistem kilitli!");
      return;
    }

    int sp = cmd.indexOf(' ', 2);
    if (sp > 0) {
      String remoteId = cmd.substring(2, sp);
      String button = cmd.substring(sp + 1);

      Serial.println("📡 10 saniye içinde kumandaya basın...");
      unsigned long start = millis();

      while (millis() - start < 10000) {
        if (irrecv.decode(&irResults)) {
          uploadIRSignal(remoteId, button, irResults);
          irrecv.resume();
          return;
        }
        delay(10);
      }
      Serial.println("⏱️ Zaman aşımı!");
    }
  }
  else if (cmd.startsWith("p ")) {
    if (systemLocked) {
      Serial.println("🔒 Sistem kilitli!");
      return;
    }

    int sp = cmd.indexOf(' ', 2);
    if (sp > 0) {
      String remoteId = cmd.substring(2, sp);
      String button = cmd.substring(sp + 1);
      sendIRSignal(remoteId, button);
    }
  }
}

// ==================== SETUP & LOOP ====================
void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n╔════════════════════════════════════╗");
  Serial.println("║  IR Kumanda + Morse Kilit Sistemi  ║");
  Serial.println("╚════════════════════════════════════╝\n");

  // Buton
  pinMode(BUTTON_PIN, INPUT_PULLUP);

  // IR
  irsend.begin();
  irrecv.enableIRIn();

  // WiFi
  Serial.print("WiFi bağlanıyor");
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  int timeout = 40;  // 20 saniye
  while (WiFi.status() != WL_CONNECTED && timeout-- > 0) {
    Serial.print(".");
    delay(500);
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("✅ WiFi: ");
    Serial.println(WiFi.localIP());
    client.setInsecure();
    updateFirebaseLockStatus();

    // MQTT Başlat
    mqttClient.setServer(MQTT_SERVER, MQTT_PORT);
    mqttClient.setCallback(mqttCallback);
    mqttClient.setBufferSize(4096); // Büyük IR paketleri için buffer artırıldı

    /* 
    // FreeRTOS Web Görevi (Web komutları ayrı task'ta)
    // MQTT'ye geçildiği için polling kapatıldı.
    xTaskCreatePinnedToCore(
      webTask,          // Task fonksiyonu
      "WebTask",        // Adı
      8192,             // Stack boyutu
      NULL,             // Parametre yok
      1,                // Öncelik
      &webTaskHandle,   // Handle
      0                 // Core ID (ESP32-S2 tek core)
    );
    Serial.println("🌐 WebTask başlatıldı.");
    */
  } else {
    Serial.println("❌ WiFi bağlanamadı!");
  }

  Serial.println("\n🔒 Sistem KİLİTLİ");
  Serial.println("📌 Morse Şifresi: " + morsePassword);
  Serial.println("   • Kısa basış (<300ms) = nokta (.)");
  Serial.println("   • Uzun basış (>=300ms) = çizgi (-)");
  Serial.println("   • 1.0 sn bekle = şifre kontrolü");
  Serial.println("🌐 Web kontrol: 10 sn aralıklarla (ayrı task)\n");
}

void loop() {
  // 1. Morse butonu - HER ZAMAN öncelikli, loop bloklanmıyor
  processMorseButton();

  // 2. Seri komutlar
  processSerialCommand();

  // 3. MQTT Loop
  if (!mqttClient.connected()) {
    reconnectMQTT();
  }
  mqttClient.loop();

  // 4. IR Öğrenme Döngüsü (MQTT'den tetiklenir)
  if (isLearning) {
    if (millis() - learnStartTime > 10000) {
      Serial.println("⏱️ IR Öğrenme zaman aşımı!");
      isLearning = false;
    } else {
      if (irrecv.decode(&irResults)) {
        uploadIRSignal(learnRemoteId, learnButton, irResults);
        irrecv.resume();
        isLearning = false;
      }
    }
  }

  delay(10);
}
