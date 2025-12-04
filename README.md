# IR Tabanlı Kumanda Kopyalama Uygulaması

Firebase tabanlı IR (kızılötesi) kumanda kopyalama ve kontrol sistemi. Deneyap Mini V2 kartı ile IR sinyallerini öğrenip, web arayüzü üzerinden kontrol edebilirsiniz.

## 🎯 Özellikler

- ✅ IR sinyallerini öğrenme ve kaydetme
- ✅ Firebase Realtime Database ile veri saklama
- ✅ Web arayüzü ile kumanda kontrolü
- ✅ Çoklu kumanda ve tuş yönetimi
- ✅ Gerçek zamanlı sinyal gönderme

## 📦 Donanım Gereksinimleri

- Deneyap Mini V2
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

