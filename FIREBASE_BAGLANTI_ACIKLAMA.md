# Firebase Bağlantısı Açıklaması

## Arduino Tarafı (ESP32)

**SORU:** API key gerekli mi?

**CEVAP:** Hayır! Arduino/ESP32 tarafında API key gerekmez.

### Neden?

Firebase ESP32 Client kütüphanesi, Firebase Realtime Database'e bağlanmak için sadece iki şeye ihtiyaç duyar:

1. **Database URL**: `https://ir-project-5e628-default-rtdb.firebaseio.com`
2. **Legacy Token (Database Secret)**: `DW3mKBuISbOsQ9zSFZLdIFqWH0h2CIdw1hGxpLRK`

Bu iki bilgi yeterlidir çünkü:
- Firebase ESP32 Client kütüphanesi, Realtime Database REST API kullanır
- REST API için sadece database URL ve authentication token gerekir
- API key, web SDK için gereklidir (tarayıcıda çalışan JavaScript için)

### Kodda Nasıl Kullanılıyor?

```cpp
// Firebase Bağlantısı
firebaseConfig.database_url = "https://" + String(FIREBASE_HOST);
firebaseConfig.signer.tokens.legacy_token = FIREBASE_AUTH;

Firebase.begin(&firebaseConfig, &firebaseAuth);
```

Bu kod:
- Database URL'yi ayarlar
- Legacy token (database secret) ile kimlik doğrulama yapar
- Firebase bağlantısını başlatır

## Web Tarafı (JavaScript)

Web tarafında ise API key gereklidir çünkü:
- Firebase Web SDK kullanılıyor
- Web SDK, API key ile projeyi tanımlar
- Tarayıcı güvenliği için API key gereklidir

### Web Tarafında Kullanılan Bilgiler:

```javascript
const firebaseConfig = {
    apiKey: "AIzaSyAGJPvnaEo7ZkvnL6VadY1gTR7_MdFvD0I",  // Web için gerekli
    authDomain: "ir-project-5e628.firebaseapp.com",
    databaseURL: "https://ir-project-5e628-default-rtdb.firebaseio.com",
    projectId: "ir-project-5e628",
    storageBucket: "ir-project-5e628.firebasestorage.app",
    messagingSenderId: "129917951462",
    appId: "1:129917951462:web:8e6035b4d15651710f0a27"
};
```

## Özet

| Platform | Gerekli Bilgiler |
|----------|------------------|
| **Arduino/ESP32** | Database URL + Legacy Token (Database Secret) |
| **Web (JavaScript)** | API Key + Database URL + Diğer config bilgileri |

## Güvenlik Notu

⚠️ **ÖNEMLİ:**
- Database Secret (Legacy Token) çok hassastır!
- Asla GitHub'a veya herkese açık yerlere yüklemeyin
- Web tarafındaki API key daha az hassastır ama yine de dikkatli olun
- Üretim ortamında daha güvenli authentication yöntemleri kullanın

## Sorun Giderme

### Arduino bağlanamıyorsa:
1. `FIREBASE_HOST` doğru mu? (https:// olmadan)
2. `FIREBASE_AUTH` (Database Secret) doğru mu?
3. WiFi bağlantısı var mı?
4. Serial Monitor'de hata mesajlarını kontrol edin

### Web bağlanamıyorsa:
1. `firebase-config.js` dosyası doğru mu?
2. Database Rules yazma izni veriyor mu?
3. Tarayıcı konsolunda (F12) hata mesajlarını kontrol edin

