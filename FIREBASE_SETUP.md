# Firebase Kurulum Rehberi

Bu dosya Firebase projenizi kurmak için adım adım talimatlar içerir.

## 1. Firebase Projesi Oluşturma

1. [Firebase Console](https://console.firebase.google.com/) adresine gidin
2. "Add project" (Proje Ekle) butonuna tıklayın
3. Proje adını girin (örn: "ir-kumanda-sistemi")
4. Google Analytics'i isteğe bağlı olarak etkinleştirin
5. "Create project" (Proje Oluştur) butonuna tıklayın

## 2. Realtime Database Kurulumu

1. Sol menüden "Realtime Database" seçin
2. "Create Database" (Veritabanı Oluştur) butonuna tıklayın
3. Lokasyon seçin (en yakın bölgeyi seçin)
4. **ÖNEMLİ:** "Start in test mode" (Test modunda başlat) seçeneğini seçin
   - Bu, geliştirme aşamasında tüm okuma/yazma izinleri verir
   - Üretim ortamında güvenlik kurallarını sıkılaştırın!

## 3. Database Güvenlik Kuralları (Geliştirme)

Geliştirme aşamasında, Database > Rules sekmesinde şu kuralları kullanın:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

**UYARI:** Bu kurallar herkese açık erişim sağlar. Sadece geliştirme için kullanın!

## 4. Web App Yapılandırması

1. Project Settings (Proje Ayarları) > General (Genel) sekmesine gidin
2. "Your apps" (Uygulamalarınız) bölümünde Web ikonuna (</>) tıklayın
3. App nickname girin (örn: "IR Control Web")
4. "Register app" (Uygulamayı Kaydet) butonuna tıklayın
5. Config bilgilerini kopyalayın (firebase-config.js dosyasına yapıştıracaksınız)

## 5. Firebase Auth Token Alma (Arduino için)

Firebase Realtime Database için authentication token almanız gerekiyor. İki yöntem var:

### Yöntem 1: Database Secret (Önerilen - Basit)

1. Project Settings > Service Accounts sekmesine gidin
2. "Database secrets" bölümünde "Show" butonuna tıklayın
3. Secret'i kopyalayın
4. Bu secret'i Arduino kodundaki `FIREBASE_AUTH` değişkenine yapıştırın

**Not:** Bu yöntem sadece test modunda çalışır. Üretim için Yöntem 2'yi kullanın.

### Yöntem 2: Service Account (Üretim için)

1. Project Settings > Service Accounts sekmesine gidin
2. "Generate new private key" (Yeni özel anahtar oluştur) butonuna tıklayın
3. JSON dosyası indirilecek
4. Bu JSON dosyasındaki bilgileri kullanarak Firebase Admin SDK ile token oluşturun
   - Veya Firebase REST API kullanarak token alın

**Basit Yöntem (Yöntem 1):** Geliştirme için Database Secret kullanın.

## 6. Firebase Host URL Alma

1. Realtime Database sayfasına gidin
2. Üst kısımdaki URL'i kopyalayın
   - Örnek: `https://your-project-id-default-rtdb.firebaseio.com/`
3. Sadece hostname kısmını alın: `your-project-id-default-rtdb.firebaseio.com`
4. Bu değeri Arduino kodundaki `FIREBASE_HOST` değişkenine yapıştırın

## 7. Kod Yapılandırması

### Arduino Kodu (ir_kumanda.ino)

```cpp
#define WIFI_SSID "WiFi_Ağ_Adınız"
#define WIFI_PASSWORD "WiFi_Şifreniz"
#define FIREBASE_HOST "your-project-id-default-rtdb.firebaseio.com"
#define FIREBASE_AUTH "your-database-secret-here"
```

### Web Arayüzü (firebase-config.js)

```javascript
const firebaseConfig = {
    apiKey: "AIza...",
    authDomain: "your-project-id.firebaseapp.com",
    databaseURL: "https://your-project-id-default-rtdb.firebaseio.com",
    projectId: "your-project-id",
    storageBucket: "your-project-id.appspot.com",
    messagingSenderId: "123456789",
    appId: "1:123456789:web:abc123"
};
```

## 8. Test Etme

1. Arduino kodunu yükleyin ve Serial Monitor'ü açın
2. WiFi bağlantısını kontrol edin
3. Firebase bağlantısını kontrol edin
4. Web arayüzünü açın ve bağlantı durumunu kontrol edin
5. Test komutu gönderin

## Sorun Giderme

### "Permission denied" hatası
- Database Rules'ın doğru olduğundan emin olun
- Auth token'ın doğru olduğundan emin olun

### "Host not found" hatası
- FIREBASE_HOST'un doğru formatta olduğundan emin olun
- `https://` veya `/` karakterleri olmamalı

### Web arayüzü bağlanamıyor
- firebase-config.js dosyasının doğru yapılandırıldığından emin olun
- Tarayıcı konsolunda hata mesajlarını kontrol edin

## Güvenlik Notları

⚠️ **ÖNEMLİ:** Bu kurulum geliştirme/test amaçlıdır. Üretim ortamında:

1. Database Rules'ı sıkılaştırın
2. Authentication ekleyin
3. HTTPS kullanın
4. API anahtarlarını gizli tutun
5. Rate limiting ekleyin

## Örnek Güvenlik Kuralları (Üretim)

```json
{
  "rules": {
    "remotes": {
      ".read": "auth != null",
      ".write": "auth != null"
    },
    "commands": {
      "$deviceId": {
        ".read": true,
        ".write": true
      }
    }
  }
}
```

Bu kurallar:
- `remotes` verilerine sadece giriş yapmış kullanıcılar erişebilir
- `commands` verilerine herkes erişebilir (cihaz kontrolü için)

