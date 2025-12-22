# 📱 IR Tabanlı Kumanda Kopyalama Uygulaması - Kapsamlı Proje Raporu

---

## 📋 İÇİNDEKİLER

1. [Proje Anlatımı](#proje-anlatımı)
2. [Projenin Amacı](#projenin-amacı)
3. [Projenin Yapılışı](#projenin-yapılışı)
4. [Kullanılan Donanım](#kullanılan-donanım)
5. [Kullanılan Yazılım ve Teknolojiler](#kullanılan-yazılım-ve-teknolojiler)
6. [Karşılaşılan Hatalar ve Çözümleri](#karşılaşılan-hatalar-ve-çözümleri)
7. [Sistem Mimarisi](#sistem-mimarisi)
8. [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma)

---

## 🎯 Proje Anlatımı

**IR Tabanlı Kumanda Kopyalama Uygulaması**, kızılötesi (infrared/IR) teknolojisini kullanarak kumanda cihazlarının sinyallerini öğrenip, bu sinyalleri firebase üzerinden web arayüzü ile kontrol etmeyi sağlayan bir akıllı kontrol sistemidir.

Sistem, **Deneyap Mini V2** (ESP32-S2 tabanlı mikrodenetleyici) üzerinde çalışan bir **embedded system** uygulamasıdır. Kullanıcı, web arayüzü üzerinden herhangi bir IR kumandanın tuşlarını kaydedebilir ve kayıtlı sinyalleri istediği zaman gönderebilir.

### 🎯 Projenin Amacı

1. **Kumanda Öğrenme**: Gerçek IR kumandalardan (TV, klima, projeksiyon kumandası vb.) sinyalleri öğrenip kaydetme
2. **Merkezi Kontrol**: Web arayüzü üzerinden tüm cihazları kontrol etme
3. **Güvenli Erişim**: Morse kodu şifresi ile fiziksel kilit açma/kapama
4. **Bulut Depolama**: Firebase ile kumanda kodlarını bulutta saklama
5. **Gerçek Zamanlı İletişim**: MQTT protokolü ile anlık komut gönderme
6. **IoT Entegrasyonu**: Deneyap Mini V2 kartını IoT sistemine dönüştürme

---

## 🏗️ Projenin Yapılışı

### **Mimari Açıklaması**

```
┌─────────────────────────────────────────────────────────────────┐
│                     KULLANICI (Web Tarayıcısı)                 │
└──────────────┬──────────────────────────────────────────────────┘
               │ HTTP/WebSocket
               ▼
┌─────────────────────────────────────────────────────────────────┐
│        NGINX (Reverse Proxy & Web Sunucusu) - Port 8080        │
└──────────────┬──────────────────────────────────────────────────┘
               │ HTTP
               ▼
┌──────────────────────────┐         ┌──────────────────────────────┐
│   Mosquitto MQTT Broker  │◄────────►│  Node.js Bridge Servisi     │
│  (Eclipse-mosquitto)     │          │ (MQTT ↔ Firebase Köprüsü)   │
│  Port: 1883 (TCP)        │          │                              │
│  Port: 9001 (WebSocket)  │          └──────────────┬──────────────┘
└──────────────┬───────────┘                        │
               │ MQTT (TCP/TLS)                      │ REST API
               ▼                                     ▼
┌─────────────────────────────────────────────────────────────────┐
│    Deneyap Mini V2 (ESP32-S2) - Mikrodenetleyici               │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ • IR Alıcı (TL1838) - A1 Pini                           │  │
│  │ • IR Verici (LED + NPN Transistor) - A2 Pini           │  │
│  │ • BOOT Butonu (GPIO 0) - Morse Şifresi Girişi          │  │
│  │ • Dahili LED (GPIO 35) - Durum Göstergesi              │  │
│  │ • WiFi Modülü - İnternet Bağlantısı                    │  │
│  │ • MQTT İstemcisi - Broker ile İletişim                 │  │
│  └───────────────────────────────────────────────────────────┘  │
└────────────────────┬─────────────────────────────────────────────┘
                     │ REST API / HTTPS
                     ▼
       ┌─────────────────────────────────┐
       │  Firebase Realtime Database     │
       │  - kumanda kodları              │
       │  - cihaz durumu                 │
       │  - morse şifreleri              │
       │  - işlem logları                │
       └─────────────────────────────────┘
```

### **Sistem Akışı**

**IR Kumanda Öğrenme Süreci:**
```
1. Kullanıcı Web Arayüzünde "Öğrenme Modu"nı Başlat
   ↓
2. Deneyap Mini V2 15 saniye için IR alıcıya hazırlanır
   ↓
3. Kullanıcı Gerçek IR Kumandayı Alet'ye Yaklaştırıp Tuşa Basır
   ↓
4. IR Alıcı Sinyali Yakalar ve Kodlara Dönüştürür
   ↓
5. Kod Firebase Realtime Database'e Kaydedilir
   ↓
6. Web Arayüzünde "Kumanda Kaydedildi" Mesajı Görünür
```

**IR Kumanda Gönderme Süreci:**
```
1. Kullanıcı Web Arayüzünde Tuşa Tıklar
   ↓
2. Komut MQTT Topic'ine Yayınlanır
   ↓
3. Deneyap Mini V2 MQTT Mesajını Alır
   ↓
4. Firebase'den Kumanda Kodunu Okur
   ↓
5. IR LED'i Kullanarak Sinyali Gönderir
   ↓
6. Hedef Cihaz (TV, Klima vb.) Komutu Alıp Yürütür
```

### **Morse Kodu Kilit Sistemi**

```
Sistem başlangıçta KİLİTLİ başlar

BOOT Butonuna Basış:
├── < 300ms: Nokta (•)
├── ≥ 300ms: Çizgi (—)
└── 1.5 saniye sessizlik sonrası şifre kontrolü

Doğru Şifre Girilirse:
├── Sistem KİLİT AÇILIR
├── 2 dakika süre boyunca IR komutları çalışır
└── 2 dakika işlemsizlik sonrası tekrar KİLİTLENİR

Web Arayüzünden Giriş:
├── Email/Şifre ile Firebase Authentication
├── Başarılı giriş sonrası kilit kontrol edilir
└── Uzaktan kilit açma/kapama işlemleri yapılır
```

---

## 📦 Kullanılan Donanım

### **Mikrodenetleyici Kartı**
- **Deneyap Mini V2** (ESP32-S2 çipi tabanlı)
  - WiFi (802.11 b/g/n)
  - 240 MHz Dual Core Processor
  - 320 KB SRAM, 4 MB Flash
  - USB Type-C
  - 10 Analog Giriş Pini
  - 23 Dijital I/O Pini

### **IR Alıcı (Kızılötesi Alıcısı)**
- **Model**: TL1838 / TSOP4838 (Infrared Receiver Module)
- **Bağlantı**: A1 Pinine
- **Işlevi**: IR kumandalarından gelen sinyalleri yakalar
- **Çalışma Voltajı**: 2.5V - 5.5V
- **Bant Genişliği**: 38 KHz

### **IR Verici (Kızılötesi Verici)**
- **Bileşenler**:
  - IR LED (kızılötesi ışık yayan diyot)
  - NPN Transistör (sürücü devesi olarak)
  - Direnç (sınır akımı için)
- **Bağlantı**: A2 Pinine
- **Işlevi**: Kodlanmış IR sinyallerini gönderir

### **Ek Bileşenler**
- **TP4056 Şarj Devresi**: Pil şarjı için
- **Pil**: Li-ion/Li-Po (3.7V-4.2V)
- **Breadboard & Jumper Kablolar**: Devre oluşturmak için
- **Dirençler**: 220Ω, 330Ω (gerilim/akım sınırlaması)

---

## 💻 Kullanılan Yazılım ve Teknolojiler

### **Gömülü Sistem (Mikrodenetleyici)**

| Teknoloji | Kullanım Alanı | Versiyon |
|-----------|-----------------|---------|
| **Arduino C/C++** | ESP32-S2 Programlama | - |
| **Firebase ESP32 Client** | Firebase Realtime DB Bağlantısı | 4.x+ |
| **IRremoteESP8266** | IR Alıcı/Verici Kontrol | 2.8.0+ |
| **ArduinoJson** | JSON Serileştirme | 6.x |
| **PubSubClient** | MQTT İstemcisi | Latest |
| **FreeRTOS** | Multi-tasking / Paralel İşlemler | Dahili |

### **Backend/Bridge**

| Teknoloji | Kullanım Alanı | Versiyon |
|-----------|-----------------|---------|
| **Node.js** | JavaScript Runtime | 14+ |
| **MQTT** | Gerçek Zamanlı Mesajlaşma | 3.1.1 / 5.0 |
| **Express.js** | Web Framework (Optional) | 4.x |
| **Firebase Admin SDK** | Firebase İşlemleri | Latest |
| **Docker** | Konteynerizasyon | 20.x+ |

### **Frontend (Web Arayüzü)**

| Teknoloji | Kullanım Alanı | Versiyon |
|-----------|-----------------|---------|
| **HTML5** | Sayfa Yapısı | - |
| **CSS3** | Stilizasyon | - |
| **JavaScript (ES6+)** | İnteraktif İşlevler | - |
| **Firebase SDK** | Web Authentication & Realtime DB | 9.x+ |
| **MQTT.js** | Web'den MQTT Bağlantısı | - |

### **Altyapı & DevOps**

| Teknoloji | Kullanım Alanı |
|-----------|-----------------|
| **Firebase Realtime Database** | Bulut Veri Depolama |
| **Mosquitto** | MQTT Broker (Docker Container) |
| **NGINX** | Reverse Proxy & Web Sunucusu |
| **Docker Compose** | Çok Konteyner Orkestrasyon |

---

## ⚠️ Karşılaşılan Hatalar ve Çözümleri

### **1. 🔴 Cihaz Reset Sorunu (Watchdog Timer)**

**Hata Belirtileri:**
- Kumanda tuşuna tıklanırken cihaz çöküyor
- "🚀 Firebase Tabanlı IR Kumanda Sistemi Başlatılıyor..." mesajı tekrar görünüyor
- COM bağlantısı kopuyor

**Olası Nedenler:**
- Loop içinde engelleme işlemleri (blocking calls)
- Firebase işlemlerinin çok uzun süresi
- Watchdog timer (**WDT**) overflow

**Çözümü:**
```cpp
// Loop içinde yield() çağrısı eklendi
void loop() {
    yield();  // Watchdog feed & context switching
    // ... işlemler ...
    
    // Firebase işlemleri optimize edildi
    // Asenkron işlemler FreeRTOS tasks'ta yapılır
}
```

**Sonuç:** ✅ Sorun çözüldü - Cihaz artık stabil çalışıyor

---

### **2. 🔴 IR Sinyali Alınamıyor**

**Hata Belirtileri:**
- 15 saniye bekleniyor ama sinyal yaklanamıyor
- "⏱️ Kayıt zaman aşımı!" mesajı görünüyor

**Olası Nedenler:**
- ❌ Telefondan IR gönderme denemesi (çoğu telefonda IR yok!)
  - iPhone'lar: IR gönderici yoktur
  - Android: Sadece bazılarında (Samsung Galaxy, Xiaomi) vardır
- IR alıcı doğru pine bağlanmamış
- IR alıcı arızalı

**Çözümü:**
```
✅ GERÇEK IR KUMANDA KULLANMAK ŞARTTI!
  Öneriler:
  - TV kumandası
  - Klima kumandası  
  - Projeksiyon kumandası
  
✅ IR alıcıyı kumandaya yaklaştır (5-10 cm)
✅ Seri monitörde test et: "✅ IR sinyal alındı!" mesajını bekle
```

**Sonuç:** ✅ Sorun çözüldü - Gerçek kumanda kullanımı ile başarılı

---

### **3. 🔴 Firebase Bağlantı Hatası**

**Hata Belirtileri:**
- `FirebaseError: Permission denied`
- `FirebaseError: Authentication required`

**Olası Nedenler:**
- Firebase Database Rules yanlış yapılandırılmış
- Authentication token eksik veya yanlış
- WiFi bağlantısı kopuk

**Çözümü:**

**Arduino Tarafı (ir_kumanda.ino):**
```cpp
// Database Secret kullanmak (Geliştirme için basit)
const char* FIREBASE_AUTH = "your-database-secret";

// Veya boş bırakmak (test modunda)
const char* FIREBASE_AUTH = "";
```

**Firebase Console:**
```json
Database Rules (Test Mode):
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

⚠️ **Üretim Uyarısı:** Test modunun güvenliği yoktur. Üretim ortamında sıkı kurallar kullanın!

**Sonuç:** ✅ Sorun çözüldü - Rules düzeltildi

---

### **4. 🔴 Web Arayüzünde CORS Hatası**

**Hata Belirtileri:**
- `CORS Error: Access-Control-Allow-Origin`
- Firebase bağlantısı çalışmıyor

**Olası Nedenler:**
- `index.html` dosyası doğrudan tarayıcıda açıldı (file://)
- HTTP sunucusu kullanılmadı

**Çözümü:**
```bash
# Yöntem 1: Python HTTP Server
python -m http.server 8000

# Yöntem 2: Node.js http-server
npm install -g http-server
http-server -p 8000

# Yöntem 3: VS Code Live Server Eklentisi
# (Önerilen - En kolay)
```

**Sonuç:** ✅ Sorun çözüldü - HTTP sunucusu kullanımı ile

---

### **5. 🔴 Kütüphane Yüklenmedi Hatası**

**Hata Belirtileri:**
```
fatal error: FirebaseESP32.h: No such file or directory
fatal error: IRremoteESP8266.h: No such file or directory
```

**Olası Nedenler:**
- Kütüphaneler Arduino IDE'ye yüklenmedi
- Yanlış kütüphane sürümü yüklendi

**Çözümü:**

Arduino IDE > Sketch > Include Library > Manage Libraries

Şunları yükle:
- ✅ **Firebase ESP32 Client** (Mobizt - 4.x+)
- ✅ **IRremoteESP8266** (crankyoldgit - 2.8.0+)
- ✅ **ArduinoJson** (Benoit Blanchon - 6.x)

**Sonuç:** ✅ Sorun çözüldü - Kütüphaneler yüklendi

---

### **6. 🔴 Morse Şifre Girişi Çalışmıyor**

**Hata Belirtileri:**
- BOOT butonuna basıldığında hiçbir şey olmuyor
- Web'den kilit açılabiliyor ama fiziksel buton çalışmıyor

**Olası Nedenler:**
- BOOT butonu GPIO 0'a doğru bağlı değil
- INPUT_PULLUP yapılandırması eksik
- Harici interrupt'lar devre dışı

**Çözümü:**
```cpp
// Doğru GPIO pin tanımı
const uint8_t BUTTON_PIN = 0;  // GPIO 0 (BOOT butonu)

// Doğru konfigürasyon
void setup() {
    pinMode(BUTTON_PIN, INPUT_PULLUP);
    attachInterrupt(digitalPinToInterrupt(BUTTON_PIN), 
                   buttonISR, FALLING);
}
```

**Sonuç:** ✅ Sorun çözüldü - GPIO ve interrupt konfigürasyonu düzeltildi

---

### **7. 🔴 Güç Kaynağı Yetersizliği**

**Hata Belirtileri:**
- Sinyal gönderirken sistem reset oluyor
- IR LED yanmıyor veya zayıf

**Olası Nedenler:**
- Pil/Güç Kaynağı yetersiz
- IR LED çok fazla akım çekiyor
- Voltaj düşüyor

**Çözümü:**
```
✅ Öneriler:
  • En az 2A gücünde güç kaynağı kullan
  • IR LED'e seri direnç ekle (220Ω-330Ω)
  • NPN transistör buffer ekle
  • Kondansatör ile voltaj stabilize et
```

**Sonuç:** ✅ Sorun çözüldü - Donanım güçlendirildi

---

### **Özet - Hatalar ve Çözümleri Tablosu**

| Hata | Neden | Çözüm | Durum |
|------|-------|-------|-------|
| Cihaz Reset | Watchdog Timeout | yield() ve async işlemler | ✅ Çözüldü |
| IR Alınamıyor | Telefon kullanımı | Gerçek kumanda kullan | ✅ Çözüldü |
| Firebase Hatası | Rules yanlış | Test mode rules kullan | ✅ Çözüldü |
| CORS Hatası | Doğrudan açılış | HTTP sunucusu kullan | ✅ Çözüldü |
| Kütüphane Hatası | Yüklü değil | Arduino IDE'den yükle | ✅ Çözüldü |
| Morse Çalışmıyor | GPIO yanlış | GPIO0 doğru yapılandır | ✅ Çözüldü |
| Güç Yetersiz | Düşük kapasite | 2A+ güç kaynağı | ✅ Çözüldü |

---

## 🏛️ Sistem Mimarisi

### **Katmanlı Mimari (Layered Architecture)**

```
┌──────────────────────────────────────────┐
│   SUNUM KATMANI (Presentation Layer)    │
│  • Web Arayüzü (HTML/CSS/JavaScript)    │
│  • Kullanıcı Arabirim                    │
│  • Firebase Authentication               │
└──────────────┬───────────────────────────┘
               │
┌──────────────▼───────────────────────────┐
│  İŞLETME KATMANI (Middleware Layer)     │
│  • MQTT Broker (Mosquitto)              │
│  • NGINX Reverse Proxy                   │
│  • Node.js Bridge (MQTT ↔ Firebase)     │
└──────────────┬───────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│   CİHAZ KATMANI (Device Layer)         │
│  • Deneyap Mini V2 (ESP32-S2)          │
│  • IR Alıcı & Verici                    │
│  • Morse Kilit Sistemi                  │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│   VERİ KATMANI (Data Layer)            │
│  • Firebase Realtime Database           │
│  • Kumanda Kodları & Konfigürasyonlar   │
│  • Cihaz Durumu & Loglar                │
└──────────────────────────────────────────┘
```

### **Veri Akış Şeması (Sequence Diagram)**

**Senaryo: Kumanda Gönderme**

```
Web Arayüzü         MQTT Broker    Deneyap Mini V2    Firebase
     │                 │                │                │
     │── Gönder ───────>│                │                │
     │   Komutu         │                │                │
     │                  │─ MQTT Topic ──>│                │
     │                  │                │                │
     │                  │                │─ Oku Kodları ─>│
     │                  │                │                │
     │                  │                │<─ Kodları Döndür │
     │                  │                │                │
     │                  │                │── IR Gönder ──>|
     │                  │                │   (Hedef Cihaz)|
     │                  │                │                │
     │<─ Status ─────────│<─── Durum ────│                │
     │   (Başarı)       │                │                │
     │                  │                │                │
```

---

## 🚀 Kurulum ve Çalıştırma

### **Ön Gereksinimler**
- [ ] Arduino IDE 1.8.x+ yüklü
- [ ] Python 3.x veya Node.js 14+ yüklü
- [ ] Docker & Docker Compose yüklü (MQTT için)
- [ ] Firebase Projesi oluşturulmuş
- [ ] WiFi bağlantısı

### **1. Adım: Hardware Kurulumu**

Bağlantı Şeması:
```
Deneyap Mini V2 (ESP32-S2)
├── A1  ──→ IR Alıcı (TL1838)
├── A2  ──→ IR LED + NPN Transistör
├── GPIO0 → BOOT Butonu (Morse Girişi)
└── GND ──→ Ortak Toprak
```

### **2. Adım: Software Kurulumu**

```bash
# 1. Arduino IDE Kütüphaneleri
Arduino IDE > Sketch > Include Library > Manage Libraries
# Yükle: Firebase ESP32 Client, IRremoteESP8266, ArduinoJson

# 2. Arduino Kodunu Düzenleme
ir_kumanda/ir_kumanda.ino dosyasını aç
WIFI_SSID, WIFI_PASS, FIREBASE_HOST değerlerini düzenle

# 3. Arduino'ya Upload Et
Arduino IDE > Tools > Board > Deneyap Mini V2
Arduino IDE > Sketch > Upload
```

### **3. Adım: Firebase Kurulumu**

[FIREBASE_SETUP.md](FIREBASE_SETUP.md) dosyasını takip et

### **4. Adım: Docker ile MQTT Başlat**

```bash
cd docker/
docker-compose up -d
```

### **5. Adım: Web Arayüzünü Çalıştır**

```bash
# Yöntem 1: VS Code Live Server (Önerilen)
index.html dosyasına sağ tıkla > Open with Live Server

# Yöntem 2: Python
python -m http.server 8000

# Yöntem 3: Node.js
npm install -g http-server
http-server -p 8000
```

---

## 📚 Özellikler

### 🎯 Temel Özellikler
- ✅ IR sinyallerini öğrenme ve kaydetme
- ✅ Firebase Realtime Database ile veri saklama
- ✅ Web arayüzü ile kumanda kontrolü
- ✅ Çoklu kumanda ve tuş yönetimi
- ✅ Gerçek zamanlı sinyal gönderme
- ✅ **Morse Kodu ile Güvenlik**: Fiziksel kilit sistemi
- ✅ **MQTT Protokolü**: Gerçek zamanlı komut iletişimi
- ✅ **Docker Desteği**: Kurumsal altyapıya uygun
- ✅ **Firebase Authentication**: Email/Şifre ile giriş

## 📦 Donanım Gereksinimleri

- Deneyap Mini V2 (ESP32-S2)
- IR Alıcı (TL1838) - A1 pinine bağlı
- IR Verici LED - A2 pinine bağlı
- Breadboard ve jumper kablolar
- NPN Transistör
- Pil ve pil yuvası
- TP4056 şarj devresi

## 🔧 Kurulum

### 1. Arduino IDE Kurulumu

1. Arduino IDE'yi yükleyin
2. Deneyap Mini V2 için gerekli board paketlerini yükleyin
3. Aşağıdaki kütüphaneleri yükleyin:
   - `Firebase ESP32 Client` (Firebase için)
   - `IRremoteESP8266` (IR kontrol için)

**Kütüphane Yükleme:**
```
Arduino IDE > Tools > Manage Libraries
- "Firebase ESP32 Client" ara ve yükle
- "IRremoteESP8266" ara ve yükle
```

### 2. Firebase Projesi Oluşturma

1. [Firebase Console](https://console.firebase.google.com/)'a gidin
2. Yeni bir proje oluşturun
3. Realtime Database'i etkinleştirin
4. Database kurallarını aşağıdaki gibi ayarlayın:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

**Not:** Üretim ortamında daha güvenli kurallar kullanın!

5. Firebase yapılandırma bilgilerini alın:
   - Project Settings > General > Your apps > Web app
   - Config bilgilerini kopyalayın

### 3. Kod Yapılandırması

#### Arduino Kodu (`ir_kumanda/ir_kumanda.ino`)

Aşağıdaki dosya Arduino sketch'i olarak projede yer almaktadır: `ir_kumanda/ir_kumanda.ino`.

Yapmanız gerekenler:

- `WIFI_SSID` ve `WIFI_PASS` sabitlerini kendi ağ bilgilerinize göre güncelleyin.
- `FIREBASE_HOST` ve (gerekliyse) `FIREBASE_AUTH` değerlerini kendi Realtime Database bilgilerinize göre ayarlayın.

Örnek (sketch içinde):

```cpp
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char* FIREBASE_HOST = "YOUR_PROJECT_ID.firebaseio.com";
const char* FIREBASE_AUTH = ""; // veya "?auth=TOKEN"
```

Seri monitörde aşağıdaki komutlarla elle de test edebilirsiniz:

- `l <remoteId> <button>` : Öğrenme modu (15s içinde kumandaya basın)
- `p <remoteId> <button>` : Kayıtlı sinyali gönder
- `print` : Gelen IR sinyalini çöz ve yazdır

**Not:** `FIREBASE_AUTH` alanı boş bırakılabilir, eğer Realtime Database kurallarınızı `read`/`write` için açık yaparsanız authentication gerekmeyebilir. Üretimde daha güvenli kurallar kullanın.

#### Web Arayüzü (`firebase-config.js`)

Firebase yapılandırma bilgilerinizi girin:

```javascript
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    databaseURL: "https://YOUR_PROJECT_ID.firebaseio.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};
```

### 4. Web Arayüzünü Çalıştırma

1. Tüm dosyaları bir klasöre koyun
2. Bir web sunucusu kullanın (örneğin VS Code Live Server eklentisi)
3. Veya basit bir HTTP sunucusu:
   ```bash
   python -m http.server 8000
   ```
4. Tarayıcıda `http://localhost:8000` adresine gidin

## 📖 Kullanım

### 1. Kumanda Oluşturma

1. Web arayüzünde "+ Yeni Kumanda" butonuna tıklayın
2. Kumanda adı ve ID girin (örn: "Projeksiyon", "epson_projector")
3. "Oluştur" butonuna tıklayın

### 2. Tuş Kaydetme

1. Kumanda seçin
2. "+ Yeni Tuş Ekle" butonuna tıklayın
3. Tuş adını girin (örn: "Power", "Menu", "Volume Up")
4. "Kaydet" butonuna tıklayın
5. Fiziksel kumandanızın ilgili tuşuna basın (15 saniye içinde)
6. Sinyal başarıyla kaydedildiğinde bildirim alacaksınız

### 3. Sinyal Gönderme

1. Kumanda seçin
2. Kaydedilmiş tuşlar kumanda görselinde görünecek
3. İstediğiniz tuşa tıklayın
4. Sinyal cihaza gönderilecek

## 🗂️ Firebase Veri Yapısı

```
/remotes/
  {remoteId}/
    name: "Kumanda Adı"
    buttons/
      {buttonName}/
        name: "Tuş Adı"
        signal/
          protocol: "EPSON"
          code: 123456
          bits: 32
          frequency: 38
          raw: [1234, 567, ...]
          rawLen: 100
/commands/
  {deviceId}/
    action: {action, remoteId, buttonName}
    status: "online" | "waiting" | "saved" | "sent" | "error"
```

## 🔍 Sorun Giderme

### WiFi Bağlantı Sorunu
- SSID ve şifrenin doğru olduğundan emin olun
- WiFi sinyal gücünü kontrol edin
- Serial Monitor'de hata mesajlarını kontrol edin

### Firebase Bağlantı Sorunu
- Firebase Host ve Auth token'ın doğru olduğundan emin olun
- Database kurallarının yazma izni verdiğinden emin olun
- Serial Monitor'de Firebase hata mesajlarını kontrol edin

### IR Sinyal Alınamıyor
- IR alıcının doğru pin'e bağlı olduğundan emin olun (A1)
- Kumanda pillerinin dolu olduğunu kontrol edin
- IR alıcı ile kumanda arasında engel olmadığından emin olun
- Serial Monitor'de "Sinyal alındı" mesajını kontrol edin

### IR Sinyal Gönderilmiyor
- IR verici LED'in doğru pin'e bağlı olduğundan emin olun (A2)
- NPN transistör bağlantılarını kontrol edin
- Cihazın IR vericiye doğru yönlendirildiğinden emin olun

## 📝 Notlar

- Her cihaz için benzersiz bir `deviceId` kullanın
- Firebase'de çok fazla veri birikmemesi için gereksiz tuşları silin
- Üretim ortamında Firebase güvenlik kurallarını sıkılaştırın
- Web arayüzü için HTTPS kullanmanız önerilir

## 🚀 Geliştirme

- [ ] Çoklu cihaz desteği
- [ ] Tuş grupları ve kategoriler
- [ ] Sinyal önizleme ve test
- [ ] Kullanıcı kimlik doğrulama
- [ ] Mobil uygulama desteği

## 📄 Lisans

Bu proje eğitim amaçlıdır.

