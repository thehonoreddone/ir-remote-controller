# 🔐 Morse Kodu ile Kilit Sistemi

Bu döküman, IR Kumanda Kontrol Sistemi'ne eklenen Morse kodu güvenlik özelliklerini açıklar.

## 📋 Özellikler

### 1. Morse Kodu ile Fiziksel Kilit Açma
- **Dahili buton** (D0 pini) kullanılarak morse kodu girişi yapılır
- Kısa basış (< 300ms) = **nokta (•)**
- Uzun basış (≥ 300ms) = **çizgi (—)**
- Karakter girişi tamamlandıktan sonra **1.5 saniye** bekleyin
- Varsayılan şifre: `.-` (A harfi)

### 2. Web Arayüzünden Giriş
- E-posta ve şifre ile Firebase Authentication
- Giriş yapılmadan sistem kullanılamaz
- Web'den de kilit açma/kilitleme yapılabilir

### 3. Otomatik Kilitleme
- **2 dakika** işlemsizlik durumunda sistem otomatik kilitlenir
- Sistem başlangıçta **kilitli** başlar
- IR komutları sadece kilit açıkken çalışır

## 🔘 Buton Kullanımı

```
KISA BASIŞLAR (< 300ms):  Nokta (•)
UZUN BASIŞLAR (≥ 300ms):  Çizgi (—)

Örnek "A" harfi girişi:
1. Kısa bas (•)
2. Uzun bas (—)
3. 1.5 saniye bekle
```

## 📖 Morse Alfabesi

| Harf | Morse | Harf | Morse | Harf | Morse |
|------|-------|------|-------|------|-------|
| A | •— | J | •——— | S | ••• |
| B | —••• | K | —•— | T | — |
| C | —•—• | L | •—•• | U | ••— |
| D | —•• | M | —— | V | •••— |
| E | • | N | —• | W | •—— |
| F | ••—• | O | ——— | X | —••— |
| G | ——• | P | •——• | Y | —•—— |
| H | •••• | Q | ——•— | Z | ——•• |
| I | •• | R | •—• | | |

### Rakamlar
| Rakam | Morse |
|-------|-------|
| 1 | •———— |
| 2 | ••——— |
| 3 | •••—— |
| 4 | ••••— |
| 5 | ••••• |
| 6 | —•••• |
| 7 | ——••• |
| 8 | ———•• |
| 9 | ————• |
| 0 | ————— |

## ⚙️ Ayarlar

### Şifre Değiştirme
1. Web arayüzünde **"⚙️ Morse Ayarları"** butonuna tıklayın
2. Yeni şifreyi girin (• ve — kullanarak)
3. Veya alfabeden bir harf seçin
4. **"💾 Kaydet"** butonuna tıklayın

### Seri Port Komutları (Debug)
```
unlock   - Kilidi aç
lock     - Kilitle
morse    - Mevcut morse şifresini göster
status   - Sistem durumunu göster
```

## 🔧 Donanım Bağlantıları

```
Deneyap Mini V2 (ESP32-S2)
├── D0  → Dahili Buton (Morse girişi - INPUT_PULLUP)
├── A1  → IR Alıcı (TL1838)
├── A2  → IR Verici (IR LED + NPN + direnç)
└── GND → Ortak toprak
```

## 📊 Firebase Veritabanı Yapısı

```
Firebase Realtime Database
├── /deviceStatus/{deviceId}
│   ├── locked: true/false
│   ├── lastActivity: timestamp
│   ├── morseInput: ".-"  (canlı giriş)
│   └── uptime: millis()
│
├── /settings/{deviceId}
│   └── morsePassword: ".-"
│
├── /unlock/{deviceId}
│   ├── unlock: true
│   ├── handled: false
│   └── timestamp: ...
│
└── /lockCommand/{deviceId}
    ├── lock: true
    ├── handled: false
    └── timestamp: ...
```

## 🔄 Sistem Akışı

```
┌─────────────────┐
│  Sistem Başlar  │
│   (Kilitli)     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Morse Girişi   │◄──────────────┐
│  Bekleniyor     │               │
└────────┬────────┘               │
         │                        │
         ▼                        │
┌─────────────────┐    Yanlış     │
│ Şifre Doğrula   │───────────────┘
└────────┬────────┘
         │ Doğru
         ▼
┌─────────────────┐
│  Sistem Açık    │
│ (IR Aktif)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 2 dk işlemsiz   │
│ veya Web'den    │
│ kilitleme       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Sistem Kilitli │
└─────────────────┘
```

## ⚠️ Önemli Notlar

1. **Uzun morse kodlarında**: Basışlar arasındaki süre 500ms'yi geçmemelidir
2. **Şifre girişi**: Son karakterden sonra 1.5 saniye bekleyin
3. **Web bağlantısı**: Firebase bağlantısı yoksa sadece seri port ile debug yapılabilir
4. **Güvenlik**: Şifreyi basit tutmayın, en az 3-4 karakterlik kombinasyonlar kullanın

## 🧪 Test Senaryoları

### Senaryo 1: Temel Kilit Açma
1. Sistem kilitli başlar
2. D0 butonundan `.-` girin (kısa-uzun)
3. 1.5 saniye bekleyin
4. ✅ Sistem açılır

### Senaryo 2: Yanlış Şifre
1. Yanlış kombinasyon girin
2. 1.5 saniye bekleyin
3. ❌ "Şifre YANLIŞ" mesajı
4. Girişi tekrar deneyin

### Senaryo 3: Otomatik Kilitleme
1. Sistemi açın
2. 2 dakika bekleyin
3. ✅ Sistem otomatik kilitlenir

### Senaryo 4: Web'den Kilitleme
1. Web arayüzünden "🔒 Kilitle" butonuna tıklayın
2. ✅ Sistem kilitlenir
