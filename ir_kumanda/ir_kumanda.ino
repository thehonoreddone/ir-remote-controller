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
const char* WIFI_PASS = "123456789..";
const char* FIREBASE_HOST = "ir-project-5e628-default-rtdb.firebaseio.com";
const char* MQTT_SERVER = "10.89.16.17";  // Docker'ı çalıştıran HOST IP'si (192.168.x.x şeklinde)
const int MQTT_PORT = 1883;
const char* DEVICE_ID = "deneyap-mini-1";

// Pin tanımları
const uint8_t IR_RECV_PIN = A1;
const uint8_t IR_SEND_PIN = A2;
const uint8_t BUTTON_PIN = 0;  // BOOT butonu
const uint8_t LED_PIN = 35;    // Deneyap Mini V2 dahili LED (GPIO35)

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

// Fiziksel Buton IR Modu
// Çift tıklama = öğrenme, uzun basış (>=1500ms) = gönderme
bool physicalLearnMode = false;
unsigned long physicalLearnStart = 0;
String lastLearnedRemoteId = "fiziksel";
String lastLearnedButton = "buton1";
bool hasLearnedSignal = false;
unsigned long lastClickTime = 0;
int clickCount = 0;
const int DOUBLE_CLICK_TIME = 400;  // Çift tıklama için max süre (ms)
const int LONG_PRESS_TIME = 1500;   // Uzun basış süresi (ms)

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

// ==================== LED FONKSİYONLARI ====================
// LED'i belirli sayıda ve sürede yakıp söndür
void blinkLED(int times, int onTime, int offTime) {
  for (int i = 0; i < times; i++) {
    digitalWrite(LED_PIN, HIGH);
    delay(onTime);
    digitalWrite(LED_PIN, LOW);
    if (i < times - 1) delay(offTime);
  }
}

// Komut alındığında LED geri bildirimi
void ledCommandReceived() {
  blinkLED(2, 100, 100);  // 2 kez kısa yanıp söner
}

// Komut gönderildiğinde LED geri bildirimi  
void ledCommandSent() {
  blinkLED(3, 50, 50);    // 3 kez çok kısa yanıp söner
}

// IR öğrenme moduna girdiğinde
void ledLearningMode() {
  blinkLED(5, 100, 100);  // 5 kez yanıp söner
}

// Başarılı işlem
void ledSuccess() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
}

// Hata durumu
void ledError() {
  blinkLED(10, 50, 50);   // Hızlı 10 kez yanıp söner
}

// ==================== MQTT FONKSİYONLARI ====================
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String message;
  for (unsigned int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  
  Serial.println("\n════════════════════════════════════");
  Serial.println("  📩 MQTT MESAJI ALINDI");
  Serial.println("════════════════════════════════════");
  Serial.println("Topic: " + String(topic));
  Serial.println("Payload: " + message);
  Serial.println("Length: " + String(length) + " bytes");

  DynamicJsonDocument doc(1024);
  DeserializationError err = deserializeJson(doc, message);
  if (err) {
    Serial.println("JSON Parse Error: " + String(err.c_str()));
    return;
  }

  String t = String(topic);
  
  // Kilit Komutları
  if (t.endsWith("/cmd/lock") || t.endsWith("/cmd/unlock")) {
    ledCommandReceived();  // LED geri bildirimi
    String action = doc["action"];
    if (action == "lock") {
      systemLocked = true;
      Serial.println("🔒 MQTT: Kilitlendi!");
    } else if (action == "unlock") {
      systemLocked = false;
      Serial.println("🔓 MQTT: Kilit açıldı!");
    }
    updateFirebaseLockStatus();
    ledSuccess();  // Başarılı işlem LED'i
    
    // Durum güncelle
    String statusJson = "{\"locked\":" + String(systemLocked ? "true" : "false") + "}";
    mqttClient.publish(("home/" + String(DEVICE_ID) + "/status").c_str(), statusJson.c_str(), true);
  }
  
  // IR Gönderme
  else if (t.endsWith("/cmd/ir/send")) {
    if (systemLocked) {
      Serial.println("⚠️ Sistem kilitli, IR gönderilemez!");
      ledError();
      return;
    }
    ledCommandReceived();  // LED geri bildirimi
    String remoteId = doc["remoteId"];
    String button = doc["button"];
    Serial.println("📤 MQTT: IR Gönderiliyor - " + button);
    sendIRSignal(remoteId, button);
    
    // Firebase'deki komutu işaretlemeyi buradan yapmamalıyız, çünkü
    // Bridge üzerinden gelen komut ardından Bridge'in kendisi güncellemeli
    // Ama doğrudan Firebase'e de yazalım ki web arayüzü görünsün
    String cmdPath = "commands/" + String(DEVICE_ID);
    firebasePATCH(cmdPath, "{\"executed\":true,\"executedAt\":" + String(millis()) + "}");
    Serial.println("✅ Firebase commands güncellendi: executed=true");
  }

  // IR Öğrenme Başlat
  else if (t.endsWith("/cmd/ir/learn")) {
    if (systemLocked) {
      Serial.println("⚠️ Sistem kilitli, IR öğrenilemez!");
      ledError();
      return;
    }
    ledLearningMode();  // Öğrenme modu LED bildirimi
    learnRemoteId = doc["remoteId"].as<String>();
    learnButton = doc["button"].as<String>();
    isLearning = true;
    learnStartTime = millis();
    Serial.println("════════════════════════════════════");
    Serial.println("  📡 IR ÖĞRENME MODU AKTİF");
    Serial.println("  Remote: " + learnRemoteId);
    Serial.println("  Button: " + learnButton);
    Serial.println("  Lütfen 10 saniye içinde kumandaya basın...");
    Serial.println("════════════════════════════════════");
  }
}

void reconnectMQTT() {
  if (!mqttClient.connected()) {
    Serial.print("🔌 MQTT bağlantısı deneniyor...");
    String clientId = "ESP32Client-";
    clientId += String(random(0xffff), HEX);
    
    // LWT (Last Will and Testament)
    String statusTopic = "home/" + String(DEVICE_ID) + "/status";
    String lwtPayload = "{\"status\":\"offline\"}";
    
    // Keepalive'ı bağlanmadan ÖNCE ayarla
    mqttClient.setKeepAlive(120);  // 120 saniye (HTTP istekleri için yeterli süre)

    if (mqttClient.connect(clientId.c_str(), NULL, NULL, statusTopic.c_str(), 0, true, lwtPayload.c_str())) {
      Serial.println("✅ MQTT bağlandı! Client: " + clientId);
      
      // Subscribe
      String cmdTopic = "home/" + String(DEVICE_ID) + "/cmd/#";
      mqttClient.subscribe(cmdTopic.c_str());
      Serial.println("📡 Abone olundu: " + cmdTopic);
      
      // Online status
      String onlinePayload = "{\"status\":\"online\",\"locked\":" + String(systemLocked ? "true" : "false") + "}";
      mqttClient.publish(statusTopic.c_str(), onlinePayload.c_str(), true);
    } else {
      Serial.print("hata, rc=");
      Serial.print(mqttClient.state());
      Serial.println(" (10sn sonra tekrar dene)");
    }
  }
}

// ==================== FIREBASE FONKSİYONLARI ====================
String firebaseGET(const String& path) {
  // HTTP isteklerinden önce MQTT'yi işle
  mqttClient.loop();
  
  HTTPClient http;
  String url = "https://" + String(FIREBASE_HOST) + "/" + path + ".json";
  http.begin(client, url);
  http.setTimeout(3000);  // 3 saniye (daha kısa timeout)

  int code = http.GET();
  String result = "";
  if (code == HTTP_CODE_OK) {
    result = http.getString();
  } else {
    // Debug: Serial.printf("GET hata kodu: %d\n", code);
  }
  http.end();
  
  // HTTP isteklerinden sonra MQTT'yi tekrar işle
  mqttClient.loop();
  
  return result;
}

bool firebasePUT(const String& path, const String& json) {
  mqttClient.loop();  // HTTP öncesi MQTT
  
  HTTPClient http;
  String url = "https://" + String(FIREBASE_HOST) + "/" + path + ".json";
  http.begin(client, url);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(3000);  // 3 saniye

  int code = http.PUT(json);
  http.end();
  
  mqttClient.loop();  // HTTP sonrası MQTT
  return (code == HTTP_CODE_OK);
}

bool firebasePATCH(const String& path, const String& json) {
  mqttClient.loop();  // HTTP öncesi MQTT
  
  HTTPClient http;
  String url = "https://" + String(FIREBASE_HOST) + "/" + path + ".json";
  http.begin(client, url);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(3000);  // 3 saniye

  int code = http.sendRequest("PATCH", json);
  http.end();
  
  mqttClient.loop();  // HTTP sonrası MQTT
  return (code == HTTP_CODE_OK);
}

// ==================== KİLİT FONKSİYONLARI ====================
void updateFirebaseLockStatus() {
  if (WiFi.status() != WL_CONNECTED) return;

  String json = "{\"locked\":" + String(systemLocked ? "true" : "false") + "}";
  // PUT yerine PATCH kullanıyoruz ki diğer veriler silinmesin
  firebasePATCH("deviceStatus/" + String(DEVICE_ID), json);
}

// ==================== IR FONKSİYONLARI ====================
void uploadIRSignal(const String& remoteId, const String& button, decode_results& r) {
  Serial.println("\n════════════════════════════════════");
  Serial.println("  📡 IR SİNYAL ALGILANDI!");
  Serial.println("════════════════════════════════════");
  Serial.println("Protokol: " + typeToString(r.decode_type));
  Serial.println("Value: 0x" + String((uint32_t)r.value, HEX));
  Serial.println("Bits: " + String(r.bits));
  Serial.println("Raw Length: " + String(r.rawlen));
  Serial.println("Remote ID: " + remoteId);
  Serial.println("Button: " + button);
  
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
  Serial.println("JSON Size: " + String(json.length()) + " bytes");

  // Kullanıcı isteği: MQTT yerine doğrudan Firebase'e gönder (Daha garantili kayıt)
  Serial.println("📤 Firebase'e yükleniyor...");
  String path = "remotes/" + remoteId + "/buttons/" + button;
  
  if (firebasePUT(path, json)) {
    Serial.println("✅ Sinyal Firebase'e kaydedildi!");
    ledSuccess();  // Başarılı kayıt LED bildirimi
    
    // Bilgi amaçlı MQTT'ye de log düşelim (Opsiyonel)
    String logTopic = "home/" + String(DEVICE_ID) + "/event/log";
    String logJson = "{\"type\":\"ir_learned\",\"remoteId\":\"" + remoteId + "\",\"button\":\"" + button + "\",\"success\":true}";
    mqttClient.publish(logTopic.c_str(), logJson.c_str());
    
  } else {
    Serial.println("❌ Firebase kayıt hatası!");
    ledError();  // Hata LED bildirimi
  }
}

void sendIRSignal(const String& remoteId, const String& button) {
  Serial.println("\n════════════════════════════════════");
  Serial.println("  📤 IR SİNYAL GÖNDERİMİ");
  Serial.println("════════════════════════════════════");
  Serial.println("Remote: " + remoteId);
  Serial.println("Button: " + button);
  
  String path = "remotes/" + remoteId + "/buttons/" + button;
  Serial.println("Firebase Path: " + path);
  
  String json = firebaseGET(path);
  Serial.println("Firebase Response Length: " + String(json.length()));

  if (json.length() < 10) {
    Serial.println("❌ Sinyal bulunamadı! Firebase'de kayıt yok.");
    Serial.println("Alınan veri: " + json);
    ledError();
    return;
  }

  DynamicJsonDocument doc(16384);
  DeserializationError err = deserializeJson(doc, json);
  if (err != DeserializationError::Ok) {
    Serial.println("❌ JSON parse hatası: " + String(err.c_str()));
    ledError();
    return;
  }

  const char* proto = doc["protocol"] | "UNKNOWN";
  uint32_t value = doc["value"] | 0;
  uint16_t bits = doc["bits"] | 0;
  JsonArray raw = doc["raw"];
  
  Serial.println("Protokol: " + String(proto));
  Serial.println("Value: 0x" + String(value, HEX));
  Serial.println("Bits: " + String(bits));
  Serial.println("Raw Length: " + String(raw.size()));

  irrecv.disableIRIn();
  // IR işlemi sırasında MQTT keepalive'ı kontrol et
  mqttClient.loop();
  delay(50);

  bool sent = false;
  int repeatCount = 3; // Tekrar sayısını artırdık (Projeksiyonlar için önemli)

  // 1. YÖNTEM: Protokol ile Gönderim
  // Bilinen protokolleri dene - SADECE value > 0 ise (0 ise protokol anlamsız)
  if (bits > 0 && value > 0) {
    Serial.println("📤 Protokol ile gönderiliyor: " + String(proto) + " (value=0x" + String(value, HEX) + ")");
    if (strcmp(proto, "NEC") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendNEC(value, bits); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "EPSON") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendEpson(value, bits); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "SAMSUNG") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendSAMSUNG(value, bits); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "SONY") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendSony(value, bits); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "LG") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendLG(value, bits); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "PANASONIC") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendPanasonic(value, bits); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "JVC") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendJVC(value, bits, false); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "RC5") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendRC5(value, bits); delay(40); }
      sent = true;
    }
    else if (strcmp(proto, "RC6") == 0) {
      for(int i=0; i<repeatCount; i++) { irsend.sendRC6(value, bits); delay(40); }
      sent = true;
    }
  }

  // 2. YÖNTEM: Raw Gönderim (EN GÜVENİLİR)
  // Projeksiyon cihazları standart protokolleri modifiye eder, Raw en güvenlisidir.
  // Value 0 olduğunda SADECE Raw çalışır!
  if (raw.size() > 0) {
    if (value == 0) {
      Serial.println("⚠️ Value=0, protokol atlanıyor. SADECE Raw gönderilecek!");
    } else if (sent) {
      Serial.println("ℹ️ Protokol gönderildi, garanti için Raw da gönderiliyor...");
    }
    delay(150); // Protokol gönderimi sonrası biraz bekle (projektörler için önemli)
    
    uint16_t rawBuf[RAW_BUF_SIZE];
    size_t len = min((size_t)raw.size(), (size_t)RAW_BUF_SIZE);

    for (size_t i = 0; i < len; i++) {
      rawBuf[i] = raw[i].as<uint16_t>();
    }

    Serial.println("📤 Raw Sinyal Gönderiliyor (" + String(len) + " uzunluk)...");
    
    // Projektörler için farklı frekanslar ve daha uzun delay dene
    // EPSON projektörler genellikle 38kHz kullanır
    int rawRepeat = 5; // Daha fazla tekrar (projektörler için)
    
    for(int i=0; i<rawRepeat; i++) {
      irsend.sendRaw(rawBuf, len, 38);  // 38kHz
      delay(100);  // Daha uzun bekleme (projektörler sinyal arası gap ister)
      mqttClient.loop();
      Serial.print(".");
    }
    Serial.println(" Tamamlandı!");
    
    // Bazı projektörler 36kHz kullanır, onu da deneyelim
    Serial.println("📤 36kHz ile de deneniyor...");
    delay(200);
    for(int i=0; i<3; i++) {
      irsend.sendRaw(rawBuf, len, 36);  // 36kHz alternatif
      delay(100);
      mqttClient.loop();
    }
    
    sent = true;
  }

  delay(50);
  mqttClient.loop();  // IR işleminden sonra
  irrecv.enableIRIn();

  if (sent) {
    Serial.println("\n✅ IR SİNYALİ GÖNDERİLDİ!");
    Serial.println("════════════════════════════════════\n");
    ledCommandSent();  // Gönderim başarılı LED bildirimi
    
    // MQTT üzerinden gönderim bildirimi
    String logTopic = "home/" + String(DEVICE_ID) + "/event/ir_sent";
    String logJson = "{\"remoteId\":\"" + remoteId + "\",\"button\":\"" + button + "\",\"success\":true,\"timestamp\":" + String(millis()) + "}";
    mqttClient.publish(logTopic.c_str(), logJson.c_str());
  } else {
    Serial.println("\n❌ IR SİNYALİ GÖNDERİLEMEDİ!");
    Serial.println("Sebep: Protokol tanınmadı veya raw data yok");
    Serial.println("════════════════════════════════════\n");
    ledError();  // Hata LED bildirimi
    
    // MQTT üzerinden hata bildirimi
    String logTopic = "home/" + String(DEVICE_ID) + "/event/ir_sent";
    String logJson = "{\"remoteId\":\"" + remoteId + "\",\"button\":\"" + button + "\",\"success\":false,\"error\":\"unknown_protocol\"}";
    mqttClient.publish(logTopic.c_str(), logJson.c_str());
  }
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

  // ==================== SİSTEM AÇIKKEN: FİZİKSEL IR KONTROLÜ ====================
  // Sistem açıkken buton morse yerine IR kontrolü için kullanılır
  // Çift tıklama = IR öğrenme, Uzun basış (>=1.5sn) = Son sinyali gönder
  if (!systemLocked) {
    // Fiziksel öğrenme modu aktifse IR sinyali bekle
    if (physicalLearnMode) {
      // LED yavaşça yanıp sönsün (öğrenme bekliyor)
      if ((now / 500) % 2 == 0) {
        digitalWrite(LED_PIN, HIGH);
      } else {
        digitalWrite(LED_PIN, LOW);
      }
      
      // 15 saniye zaman aşımı
      if (now - physicalLearnStart > 15000) {
        physicalLearnMode = false;
        digitalWrite(LED_PIN, LOW);
        Serial.println("⏱️ Fiziksel öğrenme zaman aşımı!");
        ledError();
      }
      
      // Herhangi bir basış öğrenmeyi iptal eder
      if (lastBtnState == HIGH && btnState == LOW) {
        physicalLearnMode = false;
        digitalWrite(LED_PIN, LOW);
        Serial.println("❌ Fiziksel öğrenme iptal edildi.");
      }
      
      lastBtnState = btnState;
      return;  // Morse işleme
    }
    
    // Buton basıldı - zaman kaydet
    if (lastBtnState == HIGH && btnState == LOW) {
      btnDownTime = now;
    }
    
    // Buton bırakıldı
    if (lastBtnState == LOW && btnState == HIGH) {
      unsigned long duration = now - btnDownTime;
      
      // Uzun basış kontrolü (>= 1.5 saniye) = IR Gönder
      if (duration >= LONG_PRESS_TIME) {
        if (hasLearnedSignal) {
          Serial.println("📤 Fiziksel: Son öğrenilen sinyal gönderiliyor...");
          ledCommandSent();
          sendIRSignal(lastLearnedRemoteId, lastLearnedButton);
        } else {
          Serial.println("⚠️ Henüz öğrenilmiş sinyal yok!");
          ledError();
        }
        clickCount = 0;
        lastClickTime = 0;
      }
      // Kısa basış - tıklama sayacı
      else if (duration > 30) {  // Debounce
        // Çift tıklama kontrolü
        if (now - lastClickTime < DOUBLE_CLICK_TIME) {
          clickCount++;
        } else {
          clickCount = 1;
        }
        lastClickTime = now;
        
        // Çift tıklama = IR Öğrenme
        if (clickCount >= 2) {
          Serial.println("\n════════════════════════════════════");
          Serial.println("  📡 FİZİKSEL IR ÖĞRENME MODU");
          Serial.println("  Kumandanın butonuna basın...");
          Serial.println("  (15 saniye içinde veya iptal için butona bas)");
          Serial.println("════════════════════════════════════");
          
          physicalLearnMode = true;
          physicalLearnStart = now;
          ledLearningMode();
          
          clickCount = 0;
          lastClickTime = 0;
        }
      }
    }
    
    lastBtnState = btnState;
    return;  // Sistem açıkken morse işleme
  }
  
  // ==================== SİSTEM KİLİTLİYKEN: MORSE ŞİFRESİ ====================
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
    
    // LED geri bildirimi - Kilit durumu değişti
    ledSuccess();

    // 🚀 Kilit durumunu güncelle (Web arayüzü ve Firebase doğru görsün)
    updateFirebaseLockStatus();
    
    // MQTT üzerinden de bildir (Bağlantıyı canlı tutmak için önemli)
    String statusJson = "{\"locked\":" + String(systemLocked ? "true" : "false") + "}";
    mqttClient.publish(("home/" + String(DEVICE_ID) + "/status").c_str(), statusJson.c_str(), true);
    mqttClient.loop(); // MQTT'yi hemen işle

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
      ledError();  // Yanlış şifre LED bildirimi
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
  
  // LED - Görsel geri bildirim için
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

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
    mqttClient.setKeepAlive(60);    // Timeout süresini 60 saniyeye çıkar (HTTP istekleri sırasında kopmaması için)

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
  Serial.println("\n🎮 Fiziksel IR Kontrolü (Kilit açıkken):");
  Serial.println("   • Çift tıklama = IR Öğrenme modu");
  Serial.println("   • Uzun basış (1.5sn+) = Son sinyali gönder");
  Serial.println("\n💡 LED Bildirimleri:");
  Serial.println("   • 2x kısa = Komut alındı");
  Serial.println("   • 3x hızlı = Komut gönderildi");
  Serial.println("   • 5x = Öğrenme modu");
  Serial.println("   • Uzun yanma = Başarılı");
  Serial.println("   • 10x hızlı = Hata\n");
  
  // Başlangıç LED gösterimi
  blinkLED(3, 100, 100);
}

void loop() {
  // MQTT keepalive mekanizması
  static unsigned long lastMQTTKeepAlive = 0;
  static unsigned long lastMQTTReconnectAttempt = 0;
  static unsigned long lastWiFiCheck = 0;
  const unsigned long MQTT_KEEPALIVE_INTERVAL = 30000;  // 30 saniye
  const unsigned long MQTT_RECONNECT_INTERVAL = 10000;  // 10 saniye
  const unsigned long WIFI_CHECK_INTERVAL = 5000;  // 5 saniye

  // 1. Morse butonu - HER ZAMAN öncelikli, loop bloklanmıyor
  processMorseButton();

  // 2. Seri komutlar
  processSerialCommand();

  // 3. MQTT Loop
  unsigned long now = millis();
  
  // WiFi bağlantısını kontrol et (5 saniyede bir)
  if (now - lastWiFiCheck >= WIFI_CHECK_INTERVAL) {
    lastWiFiCheck = now;
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("❌ WiFi bağlantısı koptu, yeniden bağlanıyor...");
      WiFi.reconnect();
    }
  }
  
  if (!mqttClient.connected()) {
    // 10 saniyede bir reconnect dene (blocking delay yok)
    if (now - lastMQTTReconnectAttempt >= MQTT_RECONNECT_INTERVAL) {
      lastMQTTReconnectAttempt = now;
    reconnectMQTT();
  }
  }
  
  // MQTT'yi çalıştır (message handling)
  mqttClient.loop();
  
  // Keepalive: 30 saniyede bir status gönder (bağlantıyı canlı tut)
  if (mqttClient.connected() && (now - lastMQTTKeepAlive >= MQTT_KEEPALIVE_INTERVAL)) {
    lastMQTTKeepAlive = now;
    String statusTopic = "home/" + String(DEVICE_ID) + "/status";
    String statusPayload = "{\"status\":\"online\",\"locked\":" + String(systemLocked ? "true" : "false") + "}";
    mqttClient.publish(statusTopic.c_str(), statusPayload.c_str(), true);
    // Serial.println("💓 MQTT Keepalive gönderildi");
  }

  // 4. IR Öğrenme Döngüsü (MQTT'den tetiklenir)
  if (isLearning) {
    if (millis() - learnStartTime > 10000) {
      Serial.println("════════════════════════════════════");
      Serial.println("  ⏱️ IR ÖĞRENME ZAMAN AŞIMI!");
      Serial.println("════════════════════════════════════\n");
      isLearning = false;
      ledError();
      
      // Firebase'e başarısızlık bildir
      firebasePATCH("learnRequests/" + String(DEVICE_ID), 
                    "{\"handled\":true,\"success\":false,\"handledAt\":" + String(millis()) + "}");
    } else {
      if (irrecv.decode(&irResults)) {
        uploadIRSignal(learnRemoteId, learnButton, irResults);
        irrecv.resume();
        isLearning = false;
        
        // Firebase'e başarı bildir
        firebasePATCH("learnRequests/" + String(DEVICE_ID), 
                      "{\"handled\":true,\"success\":true,\"handledAt\":" + String(millis()) + "}");
      }
    }
  }

  // 5. Fiziksel IR Öğrenme Döngüsü (Butondan tetiklenir)
  if (physicalLearnMode) {
    if (irrecv.decode(&irResults)) {
      Serial.println("✅ Fiziksel: Sinyal algılandı!");
      
      // Sinyali Firebase'e kaydet
      uploadIRSignal(lastLearnedRemoteId, lastLearnedButton, irResults);
      irrecv.resume();
      
      // Son öğrenilen sinyal olarak işaretle
      hasLearnedSignal = true;
      physicalLearnMode = false;
      digitalWrite(LED_PIN, LOW);
      
      Serial.println("════════════════════════════════════");
      Serial.println("  ✅ SİNYAL ÖĞRENİLDİ!");
      Serial.println("  Göndermek için: Uzun basış (1.5sn+)");
      Serial.println("════════════════════════════════════\n");
    }
  }

  delay(10);
}
