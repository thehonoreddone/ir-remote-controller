# Web Arayüzünü Çalıştırma Rehberi

Web arayüzünü çalıştırmak için birkaç yöntem var. En kolay yöntemler:

## Yöntem 1: VS Code Live Server (Önerilen - En Kolay)

### Adım 1: VS Code'u Yükleyin
- [VS Code](https://code.visualstudio.com/) indirip yükleyin

### Adım 2: Live Server Eklentisini Yükleyin
1. VS Code'u açın
2. Sol taraftaki Extensions (Eklentiler) ikonuna tıklayın (veya `Ctrl+Shift+X`)
3. Arama kutusuna "Live Server" yazın
4. **"Live Server"** (Ritwick Dey tarafından) eklentisini bulun
5. **"Install"** (Yükle) butonuna tıklayın

### Adım 3: Web Arayüzünü Açın
1. VS Code'da proje klasörünü açın (`File > Open Folder`)
2. `index.html` dosyasına sağ tıklayın
3. **"Open with Live Server"** seçeneğini seçin
4. Tarayıcı otomatik olarak açılacak (genellikle `http://127.0.0.1:5500`)

✅ **Hazır!** Web arayüzü çalışıyor.

---

## Yöntem 2: Python HTTP Sunucusu (Basit)

### Python 3 Yüklüyse:
1. Terminal/Command Prompt'u açın
2. Proje klasörüne gidin:
   ```bash
   cd C:\Users\User\Desktop\irr_project
   ```
3. HTTP sunucusunu başlatın:
   ```bash
   python -m http.server 8000
   ```
   veya Python 2 için:
   ```bash
   python -m SimpleHTTPServer 8000
   ```
4. Tarayıcıda şu adrese gidin:
   ```
   http://localhost:8000
   ```

### Python Yüklü Değilse:
- [Python](https://www.python.org/downloads/) indirip yükleyin
- Yukarıdaki adımları takip edin

---

## Yöntem 3: Node.js HTTP-Server (Gelişmiş)

### Adım 1: Node.js Yükleyin
- [Node.js](https://nodejs.org/) indirip yükleyin

### Adım 2: http-server Paketini Yükleyin
Terminal'de:
```bash
npm install -g http-server
```

### Adım 3: Sunucuyu Başlatın
Proje klasöründe:
```bash
cd C:\Users\User\Desktop\irr_project
http-server -p 8000
```

### Adım 4: Tarayıcıda Açın
```
http://localhost:8000
```

---

## Yöntem 4: Chrome/Edge ile Doğrudan Açma (Sınırlı)

⚠️ **Not:** Bu yöntem Firebase bağlantısında CORS hatası verebilir.

1. `index.html` dosyasına çift tıklayın
2. Tarayıcıda açılacak
3. Eğer Firebase hatası alırsanız, yukarıdaki yöntemlerden birini kullanın

---

## Sorun Giderme

### "Firebase bağlantı hatası" görüyorsanız:
1. `firebase-config.js` dosyasının doğru yapılandırıldığından emin olun
2. Tarayıcı konsolunu açın (F12) ve hata mesajlarını kontrol edin
3. Firebase Console'da Database Rules'ın doğru olduğundan emin olun

### "CORS hatası" görüyorsanız:
- Mutlaka bir HTTP sunucusu kullanın (Yöntem 1, 2 veya 3)
- Doğrudan dosya açma (Yöntem 4) CORS hatasına neden olur

### Port zaten kullanılıyor hatası:
- Farklı bir port kullanın (örn: 8001, 8080)
- Veya kullanan programı kapatın

---

## Hızlı Başlangıç (Önerilen)

1. **VS Code + Live Server** yükleyin (5 dakika)
2. `index.html`'e sağ tıklayıp "Open with Live Server" seçin
3. Hazır! 🎉

Bu en kolay ve en sorunsuz yöntemdir.

