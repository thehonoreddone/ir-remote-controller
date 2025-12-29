# IR Kumanda Projesi - Çalıştırma Rehberi

## 🏗️ Sistem Mimarisi

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   React Web     │────▶│    Firebase      │◀────│    Arduino      │
│   Arayüzü       │     │   (Realtime DB)  │     │   (ESP32-S2)    │
└─────────────────┘     └────────┬─────────┘     └────────┬────────┘
                                 │                        │
                                 ▼                        │
                        ┌──────────────────┐              │
                        │  MQTT Bridge     │──────────────┘
                        │  (Docker)        │      MQTT
                        └────────┬─────────┘
                                 │
                                 ▼
                        ┌──────────────────┐
                        │  Mosquitto       │
                        │  MQTT Broker     │
                        └──────────────────┘
```

## 📋 Gereksinimler

1. **Node.js** (v18+)
2. **Docker & Docker Compose**
3. **Arduino IDE** (ESP32 desteği)
4. **Firebase Projesi** (Realtime Database aktif)

---

## 🚀 Adım Adım Çalıştırma

### 1️⃣ React Web Arayüzü

```bash
cd ir-remote-react
npm install
npm run dev
```

Tarayıcıda `http://localhost:5173` adresinde açılır.

### 2️⃣ Docker Servisleri (MQTT + Bridge)

```bash
cd docker
docker-compose up --build
```

Bu komut şunları başlatır:
- **Mosquitto MQTT Broker** (Port 1883, 9001)
- **MQTT-Firebase Bridge** (Firebase ile senkronizasyon)
- **Nginx** (Üretim için React sunumu - Port 8080)

### 3️⃣ Arduino (ESP32-S2 / Deneyap Mini)

1. `ir_kumanda/ir_kumanda.ino` dosyasını Arduino IDE'de açın
2. **AYARLAR** bölümünü düzenleyin:

```cpp
const char* WIFI_SSID = "WiFi_Adınız";
const char* WIFI_PASS = "WiFi_Şifreniz";
const char* MQTT_SERVER = "DOCKER_HOST_IP";  // Örn: 192.168.1.100
```

3. Kartı seçin: **Tools > Board > ESP32 > ESP32-S2 Dev Module**
4. **Upload** butonuna basın

---

## 🔍 Debug ve İzleme

### Arduino Serial Monitor
- Baud Rate: **115200**
- Tüm MQTT mesajları, IR sinyalleri ve hata mesajları görünür

Örnek çıktı:
```
════════════════════════════════════
  📩 MQTT MESAJI ALINDI
════════════════════════════════════
Topic: home/deneyap-mini-1/cmd/ir/send
Payload: {"remoteId":"tv","button":"POWER"}

════════════════════════════════════
  📤 IR SİNYAL GÖNDERİMİ
════════════════════════════════════
Remote: tv
Button: POWER
Protokol: NEC
Value: 0x20DF10EF
Bits: 32

✅ IR SİNYALİ GÖNDERİLDİ!
```

### React Debug Panel
- Sağ alt köşedeki 🔧 butonuna tıklayın
- Firebase bağlantı durumu
- Cihaz kilit durumu
- Son gönderilen komutlar
- Komut işlenme durumu (sent/executed/timeout)

### Docker Bridge Logları
```bash
docker logs -f ir-mqtt-bridge
```

Örnek çıktı:
```
══════════════════════════════════════════════════
📥 FIREBASE COMMANDS DEĞİŞİKLİĞİ
══════════════════════════════════════════════════
Device ID: deneyap-mini-1
Data: {
  "remoteId": "tv",
  "button": "POWER",
  "executed": false
}
📤 MQTT'ye iletiliyor: home/deneyap-mini-1/cmd/ir/send
✅ MQTT mesajı gönderildi!
```

---

## ⚡ Sinyal Akışı

### Sinyal Gönderme (Web → Cihaz)
1. Web arayüzünde butona tıkla
2. Firebase `/commands/deneyap-mini-1` güncellenir
3. Bridge Firebase'i dinler, MQTT'ye iletir
4. Arduino MQTT mesajını alır
5. IR sinyalini gönderir
6. Arduino Firebase'i `executed: true` olarak günceller
7. Web arayüzü geri bildirim alır

### Sinyal Öğrenme (Cihaz → Firebase)
1. Web arayüzünde "Sinyal Yakalama Başlat" tıkla
2. Firebase `/learnRequests/deneyap-mini-1` yazılır
3. Bridge MQTT'ye iletir
4. Arduino öğrenme moduna geçer (LED 5x yanıp söner)
5. Kumandaya basılır, IR sinyal algılanır
6. Arduino sinyali Firebase `/remotes/[id]/buttons/[btn]` kaydeder
7. `/learnRequests` handled=true olarak güncellenir
8. Web arayüzü başarı mesajı gösterir

---

## 🔧 Sorun Giderme

### "Sinyal bulunamadı" hatası
- Firebase'de `/remotes/[kumanda_id]/buttons/[buton]` yolunu kontrol edin
- Önce sinyal öğrenin, sonra gönderin

### MQTT bağlantı hatası
- `MQTT_SERVER` IP adresini kontrol edin (localhost değil, gerçek IP)
- Docker'ın çalıştığından emin olun: `docker ps`
- Port 1883'ün açık olduğunu kontrol edin

### Firebase bağlantı hatası
- `serviceAccountKey.json` dosyasının doğru olduğundan emin olun
- Database URL'sinin doğru olduğunu kontrol edin

### IR sinyali çalışmıyor
- LED'in doğru pine bağlı olduğunu kontrol edin (A2)
- Protokolün desteklendiğinden emin olun (NEC, Samsung, Sony, LG, Epson)
- Raw sinyal boyutunun 1024'ü aşmadığından emin olun

---

## 📌 Önemli Portlar

| Servis | Port | Açıklama |
|--------|------|----------|
| React Dev | 5173 | Geliştirme sunucusu |
| Nginx | 8080 | Üretim sunucusu |
| MQTT TCP | 1883 | MQTT bağlantısı |
| MQTT WS | 9001 | WebSocket bağlantısı |
| Bridge Health | 3000 | Sağlık kontrolü |

---

## 🔐 Morse Kilit Sistemi

- Varsayılan şifre: `.-` (kısa-uzun)
- Kısa basış (<300ms) = nokta (.)
- Uzun basış (>=300ms) = çizgi (-)
- 1 saniye bekle = şifre kontrolü

### Fiziksel Kontrol (Kilit Açıkken)
- Çift tıklama = IR Öğrenme modu
- Uzun basış (1.5sn+) = Son öğrenilen sinyali gönder
