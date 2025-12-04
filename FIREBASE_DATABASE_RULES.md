# Firebase Database Rules Kontrolü

Eğer web arayüzünde kumanda oluşturamıyorsanız, muhtemelen Firebase Database Rules izin vermiyordur.

## Hızlı Çözüm (Geliştirme için)

1. [Firebase Console](https://console.firebase.google.com/)'a gidin
2. Projenizi seçin: **ir-project-5e628**
3. Sol menüden **Realtime Database** seçin
4. **Rules** (Kurallar) sekmesine tıklayın
5. Kuralları şu şekilde ayarlayın:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

6. **Publish** (Yayınla) butonuna tıklayın

⚠️ **UYARI:** Bu kurallar herkese açık erişim sağlar. Sadece geliştirme/test için kullanın!

## Test Etme

1. Web arayüzünü yenileyin (F5)
2. "+ Yeni Kumanda" butonuna tıklayın
3. Kumanda adı ve ID girin
4. "Oluştur" butonuna tıklayın
5. Tarayıcı konsolunu açın (F12) ve hata mesajlarını kontrol edin

## Tarayıcı Konsolunu Kontrol Etme

1. Tarayıcıda **F12** tuşuna basın
2. **Console** (Konsol) sekmesine gidin
3. Kumanda oluşturmayı deneyin
4. Kırmızı hata mesajlarını kontrol edin

### Yaygın Hatalar:

- **"Permission denied"**: Database Rules yazma izni vermiyor
- **"Network error"**: İnternet bağlantısı veya Firebase bağlantı sorunu
- **"Invalid data"**: Gönderilen veri formatı hatalı

## Üretim için Güvenli Kurallar

Geliştirme tamamlandıktan sonra, daha güvenli kurallar kullanın:

```json
{
  "rules": {
    "remotes": {
      ".read": true,
      ".write": true,
      "$remoteId": {
        ".validate": "newData.hasChildren(['name'])"
      }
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
- `remotes` verilerine herkes okuyup yazabilir (kumanda yönetimi için)
- `commands` verilerine herkes okuyup yazabilir (cihaz kontrolü için)
- `remotes` altında her kumanda için `name` alanı zorunludur

