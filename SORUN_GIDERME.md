# Sorun Giderme Rehberi

## 1. Cihaz Reset Sorunu (Sinyal Gönderme Sırasında)

### Belirtiler:
- Sinyal gönderme sırasında COM bağlantısı kopuyor
- Cihaz sürekli reset oluyor
- Serial Monitor'de "🚀 Firebase Tabanlı IR Kumanda Sistemi Başlatılıyor..." mesajı tekrar görünüyor

### Olası Nedenler ve Çözümler:

#### A) Güç Kaynağı Yetersizliği
**Neden:** IR verici LED çok fazla akım çekiyor
**Çözüm:**
- Daha güçlü bir güç kaynağı kullanın (en az 2A)
- IR verici LED'e seri direnç ekleyin (220-330 ohm)
- NPN transistör bağlantılarını kontrol edin

#### B) Watchdog Timer
**Neden:** Loop çok uzun sürüyor
**Çözüm:** ✅ Kodda düzeltildi - `yield()` eklendi

#### C) Firebase İşlemleri
**Neden:** Firebase işlemleri uzun sürüyor
**Çözüm:** ✅ Kodda düzeltildi - Firebase işlemleri optimize edildi

### Test:
1. Arduino kodunu yükleyin
2. Serial Monitor'ü açın
3. Web arayüzünden bir tuşa tıklayın
4. Reset olmamalı

---

## 2. IR Sinyal Öğrenme Sorunu

### Belirtiler:
- 15 saniye bekliyor ama sinyal alınamıyor
- "⏱️ Kayıt zaman aşımı!" mesajı görünüyor

### Olası Nedenler:

#### A) IR Alıcı Bağlantısı
**Kontrol:**
- IR alıcı (TL1838) A1 pinine bağlı mı?
- IR alıcı doğru yönde mi? (VCC, GND, OUT)
- IR alıcı çalışıyor mu? (LED test edin)

#### B) IR Sinyal Kaynağı
**ÖNEMLİ:** Telefonların çoğunda IR gönderici yoktur!
- iPhone'lar IR gönderici içermez
- Bazı Android telefonlar IR gönderici içerir (Samsung Galaxy serisi, Xiaomi, vb.)
- Telefonunuzda IR gönderici olup olmadığını kontrol edin

**Test:**
- Gerçek bir IR kumanda kullanın (TV, klima, projeksiyon kumandası)
- IR alıcıya yakın tutun (5-10 cm)
- Kumanda tuşuna basın

#### C) IR Alıcı Pin Kontrolü
**Test Kodu:**
```cpp
// Serial Monitor'de test için
if (irAl.decode(&sonuc)) {
  Serial.println("✅ IR sinyal alındı!");
  Serial.println(resultToHumanReadableBasic(&sonuc));
  irAl.resume();
}
```

### Çözüm:
1. **Gerçek IR kumanda kullanın** (telefon değil)
2. IR alıcıya yakın tutun (5-10 cm)
3. Kumanda tuşuna basın
4. Serial Monitor'de "✅ Sinyal alındı!" mesajını bekleyin

---

## 3. Sinyal Gönderme Sorunu

### Belirtiler:
- Tuşa tıklanıyor ama cihaz reset oluyor
- Sinyal gönderilmiyor

### Çözüm:
✅ Kodda düzeltildi:
- Watchdog timer feed eklendi
- Firebase işlemleri optimize edildi
- Delay'ler optimize edildi

### Test:
1. Önce tuşu kaydedin (öğrenme)
2. Sonra tuşa tıklayın (gönderme)
3. Reset olmamalı

---

## 4. Genel Test Adımları

### Adım 1: Donanım Kontrolü
- [ ] IR alıcı A1 pinine bağlı
- [ ] IR verici A2 pinine bağlı (NPN transistör ile)
- [ ] Güç kaynağı yeterli (en az 2A)
- [ ] Tüm bağlantılar sağlam

### Adım 2: Yazılım Kontrolü
- [ ] Arduino kodu yüklendi
- [ ] WiFi bağlantısı çalışıyor
- [ ] Firebase bağlantısı çalışıyor
- [ ] Web arayüzü çalışıyor

### Adım 3: IR Test
- [ ] Gerçek IR kumanda kullanın (telefon değil!)
- [ ] IR alıcıya yakın tutun
- [ ] Tuşa basın ve sinyal alın
- [ ] Web arayüzünden tuşu test edin

---

## 5. Yaygın Hatalar

### ❌ "Telefonumda IR gönderici yok"
**Çözüm:** Gerçek IR kumanda kullanın (TV, klima, projeksiyon)

### ❌ "Cihaz reset oluyor"
**Çözüm:** 
- Güç kaynağını kontrol edin
- IR verici LED'e direnç ekleyin
- Kod güncellemesini yükleyin

### ❌ "Sinyal alınamıyor"
**Çözüm:**
- IR alıcı bağlantısını kontrol edin
- Gerçek IR kumanda kullanın
- IR alıcıya yakın tutun (5-10 cm)

---

## 6. İletişim

Sorun devam ederse:
1. Serial Monitor çıktısını paylaşın
2. Donanım bağlantı şemasını kontrol edin
3. Güç kaynağı özelliklerini kontrol edin

