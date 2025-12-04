# Firebase Authentication Kurulum Rehberi

Web arayüzünde giriş/kayıt sistemi için Firebase Authentication'ı etkinleştirmeniz gerekiyor.

## Adım 1: Firebase Console'da Authentication'ı Etkinleştirin

1. [Firebase Console](https://console.firebase.google.com/)'a gidin
2. Projenizi seçin: **ir-project-5e628**
3. Sol menüden **Authentication** (Kimlik Doğrulama) seçin
4. **Get Started** (Başlayın) butonuna tıklayın

## Adım 2: Email/Password Authentication'ı Etkinleştirin

1. Authentication sayfasında **Sign-in method** (Giriş yöntemi) sekmesine gidin
2. **Email/Password** seçeneğini bulun
3. Üzerine tıklayın
4. **Enable** (Etkinleştir) toggle'ını açın
5. **Save** (Kaydet) butonuna tıklayın

## Adım 3: Database Rules'ı Güncelleyin

Authentication eklediğiniz için Database Rules'ı güncellemeniz gerekiyor:

1. Sol menüden **Realtime Database** seçin
2. **Rules** (Kurallar) sekmesine gidin
3. Kuralları şu şekilde güncelleyin:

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

4. **Publish** (Yayınla) butonuna tıklayın

## Adım 4: Test Edin

1. Web arayüzünü açın
2. Yeni bir hesap oluşturun (Kayıt Ol)
3. Giriş yapın
4. Kumanda oluşturup tuş ekleyin

## Sorun Giderme

### "auth/email-already-in-use" hatası
- Bu e-posta zaten kullanılıyor
- Farklı bir e-posta kullanın veya giriş yapın

### "auth/weak-password" hatası
- Şifre en az 6 karakter olmalıdır
- Daha güçlü bir şifre kullanın

### "Permission denied" hatası
- Database Rules'ı kontrol edin
- Authentication'ın etkin olduğundan emin olun

## Güvenlik Notları

⚠️ **ÖNEMLİ:**
- Üretim ortamında daha güvenli kurallar kullanın
- Email doğrulama ekleyebilirsiniz
- Şifre sıfırlama özelliği ekleyebilirsiniz

