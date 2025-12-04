# Kütüphane Yükleme Rehberi

## FirebaseESP32.h Hatası Çözümü

Bu hata, Firebase ESP32 kütüphanesinin yüklü olmadığını gösterir. Aşağıdaki adımları takip edin:

## Yöntem 1: Arduino IDE Library Manager (Önerilen)

### Adım 1: Arduino IDE'yi Açın
- Arduino IDE'yi açın

### Adım 2: Library Manager'ı Açın
- Üst menüden: **Sketch** > **Include Library** > **Manage Libraries...**
- Veya kısayol: **Ctrl + Shift + I** (Windows) veya **Cmd + Shift + I** (Mac)

### Adım 3: Firebase Kütüphanesini Arayın
- Arama kutusuna şunu yazın: **"Firebase ESP32 Client"**
- Veya sadece: **"Firebase ESP32"**

### Adım 4: Kütüphaneyi Yükleyin
- **"Firebase ESP32 Client"** kütüphanesini bulun
- Yazar: **Mobizt**
- **"Install"** (Yükle) butonuna tıklayın
- En son sürümü yükleyin (genellikle 4.x.x veya daha yeni)

### Adım 5: IRremoteESP8266 Kütüphanesini Yükleyin
- Aynı şekilde arama kutusuna: **"IRremoteESP8266"** yazın
- Yazar: **David Conran, Mark Szabo, Ken Shirriff**
- **"Install"** butonuna tıklayın

### Adım 6: Arduino IDE'yi Yeniden Başlatın
- Kütüphaneleri yükledikten sonra Arduino IDE'yi kapatıp tekrar açın

## Yöntem 2: Manuel Yükleme (Eğer Yöntem 1 Çalışmazsa)

### Adım 1: GitHub'dan İndirin
1. [Firebase ESP32 Client GitHub](https://github.com/mobizt/Firebase-ESP32) sayfasına gidin
2. Yeşil **"Code"** butonuna tıklayın
3. **"Download ZIP"** seçeneğini seçin

### Adım 2: Arduino Kütüphane Klasörüne Kopyalayın
1. İndirdiğiniz ZIP dosyasını açın
2. Arduino IDE'de: **File** > **Preferences** (Tercihler)
3. **"Sketchbook location"** (Sketchbook konumu) yolunu kopyalayın
4. Bu klasöre gidin ve **"libraries"** klasörünü açın
5. ZIP'ten çıkardığınız klasörü buraya kopyalayın
6. Klasör adının **"Firebase-ESP32"** olduğundan emin olun

### Adım 3: Arduino IDE'yi Yeniden Başlatın

## Yöntem 3: PlatformIO Kullanıyorsanız

Eğer PlatformIO kullanıyorsanız, `platformio.ini` dosyasına ekleyin:

```ini
[env:deneyap_mini_v2]
platform = espressif32
board = deneyap_mini_v2
lib_deps = 
    mobizt/Firebase ESP32 Client@^4.0.0
    crankyoldgit/IRremoteESP8266@^2.8.0
```

## Kontrol Etme

Kütüphanelerin yüklendiğini kontrol etmek için:

1. Arduino IDE'de: **File** > **Examples** (Örnekler)
2. Aşağıdaki kütüphaneleri görmelisiniz:
   - **FirebaseESP32** > **FirebaseRealtimeDatabase** > **Basic**
   - **IRremoteESP8266** > **IRrecvDumpV2**

Eğer bunları görebiliyorsanız, kütüphaneler başarıyla yüklenmiştir!

## Yükleme Sonrası

1. Arduino IDE'yi yeniden başlatın
2. Kodunuzu tekrar derlemeyi deneyin
3. Eğer hala hata alırsanız:
   - **Tools** > **Board** > Doğru kartı seçtiğinizden emin olun (Deneyap Mini V2)
   - **Tools** > **Board Manager**'dan Deneyap Mini V2 board paketinin yüklü olduğundan emin olun

## Gerekli Kütüphaneler Listesi

Projeyi çalıştırmak için aşağıdaki kütüphaneler önerilir (Arduino IDE Library Manager üzerinden yükleyin):

- ✅ `Firebase ESP32 Client` (mobizt) — Firebase Realtime Database REST/SDK bağlantısı. (ör: 4.x)
- ✅ `IRremoteESP8266` (crankyoldgit / IRremoteESP8266) — IR alıcı/gönderici desteği. (ör: ^2.8.0 veya güncel stabil)
- ✅ `ArduinoJson` (Benoit Blanchon) — JSON serileştirme/deserileştirme (v6.x önerilir)
- ✅ `WiFi` ve `HTTPClient` — ESP32 core ile gelir, ayrı yüklemeye gerek yok

Not: PlatformIO kullanıyorsanız `platformio.ini` içine uygun `lib_deps` satırlarını ekleyin.

## Sorun Giderme

### "No such file or directory" hatası devam ediyorsa:
1. Kütüphane klasörünün doğru yerde olduğundan emin olun
2. Klasör adının doğru olduğundan emin olun (büyük/küçük harf duyarlı)
3. Arduino IDE'yi tamamen kapatıp açın
4. Bilgisayarınızı yeniden başlatın

### "Multiple libraries found" hatası:
- Arduino IDE birden fazla kütüphane buluyor demektir
- Eski sürümleri silin, sadece en yeni sürümü tutun

### Kütüphane bulunamıyor:
- İnternet bağlantınızı kontrol edin
- Arduino IDE'nin en son sürümünü kullandığınızdan emin olun
- Library Manager'da farklı isimlerle arayın

