# Deneyap Mini V2 — MQTT + Firebase Geçiş Rehberi

*Yazar:* Yusuf Enes için hazırlanmıştır
*Amaç:* Mevcut Firebase polling tabanlı sistemini gerçek zamanlı, düşük güç tüketimli ve güvenli bir mimariye dönüştürmek. MQTT ile anlık komut teslimi; Firebase ile kalıcı veri saklama.

---

## İçindekiler

1. Hedefler
2. Önerilen mimari (yüksek seviye)
3. MQTT detayları
4. Firebase rolü ve veri şeması
5. Cihaz tarafı (ESP32 / Deneyap Mini V2) — donanım & yazılım
6. React (web) tarafı — entegrasyon
7. Güvenlik ve kimlik doğrulama
8. Güç yönetimi ve pil hesapları
9. Geçiş planı (adım adım)
10. Test planı ve geri dönüş mekanizmaları
11. Ek notlar ve tavsiyeler

---

## 1. Hedefler

* Gerçek zamanlı komut iletimi (kilit aç/kapa, IR gönder/öğren) — latensi < 1 s
* Cihaz pil ömrünü maksimize etmek (uyku/deep-sleep ve minimal Wi‑Fi aktif süresi)
* Kalıcı verileri (IR kodları, cihaz ayarları, loglar) Firebase'de saklamak
* Cihazın belleğinin kontrolsüz dolmasını engellemek (MQTT ile mesaj bazlı akış)
* Güvenli bağlantılar (TLS) ve yetkilendirme

---

## 2. Önerilen mimari (yüksek seviye)


Web(React) <--MQTT-over-WSS--> MQTT Broker (Mosquitto/EMQX/HiveMQ) <--TCP/TLS--> Device(ESP32)
                                      |
                                      +--> Firebase Realtime DB / Firestore (kalıcı veri saklama / yönetim)
                                      |
                                      +--> Optional: Backend (Node.js) for admin workflows, bridging, audit logs


* *MQTT Broker*: Gerçek zamanlı komut ve durum yayınları.
* *Firebase*: Kalıcı saklama; IR raw verilerin backup'ı; kullanıcı arayüzü ayarlarını saklama.
* *Backend (opsiyonel)*: Eğer kompleks izin/iş akışları ve logging gerekirse, broker ile Firebase arasında köprü kurar.

---

## 3. MQTT detayları

### 3.1 Broker Seçimi

* *Mosquitto (Docker)* — hafif, kolay. Tek cihaz/az sayıda cihaz için yeterli.
* *EMQX / HiveMQ / VerneMQ* — ölçeklenebilir, yönetilen çözümler.
* *Cloud Broker* (HiveMQ Cloud, CloudMQTT) — TLS, servis SLA isteniyorsa.

### 3.2 Topic Tasarımı (öneri)


home/{deviceId}/cmd/{action}        -> web -> device (ör: home/deneyap-mini-1/cmd/lock)
home/{deviceId}/cmd/ir/send
home/{deviceId}/cmd/ir/learn

home/{deviceId}/status             -> device -> web (retained: true)
home/{deviceId}/event/log
home/{deviceId}/ir/learned/{btn}   -> device -> web


### 3.3 QoS & Retained

* *QoS 0*: anlık fakat garanti gerektirmeyen loglar.
* *QoS 1*: komutlar (lock/unlock, ir/send) — en az 1 kez teslim
* *Retained messages*: home/{deviceId}/status için kullan (soyun yeniden bağlandığında cihaz durumu hemen görünür).

### 3.4 LWT (Last Will and Testament)

* Device çevrimdışıysa broker home/{deviceId}/status kanalına offline mesajı koysun.
* Örnek LWT payload: {"status":"offline","lastSeen":163...}

### 3.5 Payload Örnekleri (JSON)

*lock komutu (web -> device)*

json
{ "action": "lock" , "requestId":"uuid-1234", "ts": 169... }


*device status (device -> web) retained*

json
{ "status":"online","locked":true,"battery":3.84, "lastSeen":169... }


*ir/send*

json
{ "remoteId":"tv1","button":"power","requestId":"..." }


*ir/learned (device -> backend/firebase)*

json
{ "remoteId":"tv1","button":"power","protocol":"NEC","raw":[...],"ts":169... }


---

## 4. Firebase rolü ve veri şeması

* Firebase sadece *kalıcı* veri tutar: remotes, learned IR codes, audit logs, kullanıcı ayarları.
* *Örnek DB Yapısı (Realtime DB)*


/remotes/{remoteId}/buttons/{button} -> raw json
/deviceStatus/{deviceId} -> {locked: true/false, lastSeen: ...}
/commands/{deviceId}/history -> list of executed commands (archived)
/learnRequests/{deviceId} -> queue for learn requests (optional)


* *Not:* MQTT ile switch komut gönderilip, cihaz çalıştıktan sonra öğrenilen raw veriyi Firebase'e upload et. Böylece web UI her zaman güncel kalır.

---

## 5. Cihaz tarafı (ESP32 / Deneyap Mini V2)

### 5.1 Donanım bağlantısı özet

* TK19 (IR alıcı): VCC -> 3.3V, GND -> GND, OUT -> A1
* IR LED (verici): 5V -> seri direnç (örn. 220Ω) -> LED anodu -> LED katodu -> NPN kolektör; emitter -> GND. Transistor base: GPIO (through 1kΩ). Or better: logic-level N-MOSFET.
* Ortak GND zorunlu: Pil/5V kaynağı ve Deneyap GND ortak olsun.
* Pil: LiPo (3.7V nominal) + şarj & koruma, buck regülatör veya Deneyap’in LiPo girişi kullanılmalı.

### 5.2 Yazılım mimarisi — ana hatlar

* *MQTT client (over WSS/TLS)* — persistent connection.
* *Topic subscribe*: home/{deviceId}/cmd/#
* *Publish*: home/{deviceId}/status (retained), home/{deviceId}/event/log.
* *LWT*: set to offline message.
* *KeepAlive: 60s (veya broker önerisine göre). Ancak *keepalive ping interval cihazın uyku stratejisine göre ayarlanmalı.
* *Power strategy*:

  * Normal çalışma: Wi‑Fi bağlı, MQTT bağlı.
  * Idle/power-save: Wi‑Fi light-sleep veya Wi‑Fi off + wake on timer/interrupt.
  * Eğer deep-sleep kullanılacaksa: açıldığında broker’a yeniden bağlanıp retained status publish et.

### 5.3 Cihaz davranış akışı (örnek)

1. Power on -> connect Wi-Fi -> connect MQTT -> publish retained status: online
2. Listen home/{deviceId}/cmd/#
3. Komut = lock/unlock -> execute -> publish status update + ack on home/{deviceId}/event/log
4. IR learn -> enter learn mode locally -> when IR captured -> publish raw to Firebase via backend bridge OR directly to Firebase via HTTPS (opsiyonel)

### 5.4 Kod iskeleti (pseudo-summary)

* Kütüphaneler: PubSubClient (MQTT), WiFiClientSecure, ArduinoJson, IRremoteESP8266.
* Bağlantı ve reconnect logic (exponential backoff)
* Handlers for commands: onLockCmd, onIRSend, onIRLearn
* Power manager: enterLightSleep() and wakeHandler()

> Gerçek kod örnekleri istersen, ESP32 için WSS+MQTT ve hafif power yönetimi ile tam bir sketch hazırlarım.

---

## 6. React (web) tarafı — entegrasyon

* *MQTT over WebSocket (WSS)* client: mqtt.js (npm package: mqtt).
* Web arayüzü kullanıcı aksiyonunu -> publish('home/{deviceId}/cmd/lock', payload, {qos:1}) yapar.
* Web ayrıca subscribe('home/{deviceId}/status') ile anlık cihaz durumu gösterir.
* Firebase kullanımı: Web UI, kalıcı verileri (remote list, kayıtlar) Firebase’den okur ve IR öğrenme sonuçları oraya kaydedilir.

### 6.1 React kod snippet (kısa)

js
import mqtt from 'mqtt';
const client = mqtt.connect('wss://broker.example.com:8083', { username, password });
client.on('connect', () => { client.subscribe(`home/${deviceId}/status`); });
client.publish(`home/${deviceId}/cmd/lock`, JSON.stringify({action:'lock', requestId}));


---

## 7. Güvenlik ve kimlik doğrulama

* *TLS (WSS)*: Broker mutlaka TLS desteklemeli. WebSocket TLS üzerinden bağlanmalı.
* *Authentication*: Her cihazın benzersiz credentials (JWT veya username/password). Token-based auth (JWT) + short TTL önerilir.
* *Authorization*: Broker veya backend üzerinde topic bazlı izinler — web kullanıcıları sadece cmd gönderme, device sadece status publish.
* *MQTT ACLs*: Her client için ACL kuralları (ör. home/device1/# yaz/oku yetkileri).
* *Firewall & rate limit*: Broker’ı doğrudan internet’e açmadan önce güvenlik duvarı ve throttle ayarları.

---

## 8. Güç yönetimi ve pil hesapları

### 8.1 Özet strateji

* *MQTT persistent* connection ile: device çoğunlukla uyur (light-sleep), broker mesaj geldiğinde wake-up veya kısa polling gerektirmez.
* *KeepAlive*: 60s iyi başlangıç, ama light-sleep ile uyumlu olması lazım.
* *IR LED peak*: pulse akımlar yüksek olabilir; kısa pulse ve düşük duty kullan.

### 8.2 Örnek enerji hesapları (yaklaşık)

* Wi-Fi TX peak: 200–300 mA
* Idle MCU: 5–20 mA
* TK19 alıcı: 3–5 mA
* Ortalama scenario (MQTT persistent + light-sleep): ort. 10–30 mA

*Pil örneği (2000 mAh):*

* Ortalama 20 mA → ~100 saat (~4 gün)
* Ortalama 10 mA → ~200 saat (~8 gün)

> Gerçekçi hedef: doğru uyku ve MQTT ile *günlerce* çalıştırmak mümkün. Eğer haftalar istiyorsan pil kapasitesini büyüt (5000–10000 mAh) veya güneş/battery combo ekle.

---

## 9. Geçiş planı (adım adım)

1. *Broker kurulum (test)*: Lokal Mosquitto Docker üzerinde kur. Test publish/subscribe ile latency ölç.
2. *Minimal device client*: ESP32 ile MQTT over WSS connect, subscribe home/{deviceId}/cmd/#, publish status retained.
3. *React client*: mqtt.js ile broker’a bağlan, lock/unlock publish ve status subscribe et.
4. *Bridge*: Basit Node.js servis yaz: MQTT -> Firebase sync (örneğin, ir/learned mesajlarını alıp Firebase’e kaydeder). Aynı servis Firebase -> MQTT bridge görevini de yapabilir (ör: web UI Firebase’e yazdığında MQTT’ye çevir).
5. *IR logic taşıma*: Mevcut polling checkIRCommands()'ı kaldır; yerine home/{deviceId}/cmd/ir/send topic'e abone ol.
6. *Güvenlik & ACL*: Broker için TLS sertifikası ve ACL kur.
7. *Power optimizasyon*: light-sleep + keepalive + kısa reconnect stratejileri test et.
8. *Kademeli deploy*: 1 cihazla canlı test, telemetri topla, ardından diğer cihazlara dağıt.

---

## 10. Test planı ve geri dönüş mekanizmaları

* *Fonksiyonel testler*: lock/unlock, ir/send, ir/learn
* *Gecikme ölçümleri*: web -> broker -> device round-trip (ms)
* *Pil testleri*: farklı keepalive ve sleep stratejileri ile çalışma süreleri
* *Fault tests*: broker offline, Wi-Fi drop, device reconnect
* *Rollback*: Eğer MQTT mig. başarısızsa, cihazlarda kısa bir fallback polling modunu tut (daha seyrek, 30s+).

---

## 11. Ek notlar ve tavsiyeler

* *MQTT ile daha az veri gönder*: minimal JSON, küçük payload.
* *IR öğrenme verisini* doğrudan cihaz => bridge => Firebase yoluyla kaydet. Cihazın belleğine çok az veri yaz.
* *Güvenlik*: sertifika yönetimi ve token yenileme planla.
* *Monitoring*: Broker loglarını topla; cihazların online/offline oranlarını takip et.

---

### Ek kaynaklar (kendin kurarken işine yarayacak çabuk komutlar)

*Mosquitto Docker (örnek)*

bash
docker run -it -p 1883:1883 -p 9001:9001 eclipse-mosquitto


Bu default, TLS ve ACL eklemen gerekir. Production için nginx reverse-proxy + certbot/ACME ile TLS önerilir.

---

## Project Plan for an Agent (Cursor-like) — Step-by-step, Actionable Checklist

*Amaç:* Bu plan, bir otomasyon/agent (ör. Cursor) kullanarak MQTT+Firebase geçişini eksiksiz ve hatasız gerçekleştirecek şekilde tasarlanmıştır. Her adım, agent tarafından otomatik veya yarı-otomatik (insan müdahalesi gerektiren) olarak uygulanabilir. Her adımın "başarı kriteri", "beklenen çıktı", "geri alma (rollback) adımı" ve "kontrol listesi" içerir.

> Not: Agent'in erişim izinleri (SSH, Docker, Firebase, MQTT Broker yönetimi) hazır olmalı. Gizli anahtarlar/kimlik bilgileri güvenli bir şekilde agent'a aktarılmalı (ör: Vault, environment secrets).

---

### Genel İş Akışı Özeti

1. Hazırlık: Erişim, yedekleme, test ortamı kurulumu.
2. Broker kurulumu (Docker + Mosquitto) ve TLS/ACL yapılandırması.
3. Minimal bridge (Node.js) geliştirme — MQTT ↔ Firebase senkronizasyonu.
4. Cihaz kodu: Minimal MQTT client implementasyonu, retain/LWT, topic handler'lar.
5. Web (React) entegrasyonu: mqtt.js bağlanma ve UI değişiklikleri.
6. Testler: Fonksiyonel, yük, gecikme, pil tüketimi.
7. Güvenlik incelemesi, sertifika yaygınlaştırma, ACL son kontrolleri.
8. Kademeli üretim dağıtımı ve izleme (monitoring, alerting).

Her aşama aşağıda detaylı.

---

### A. Hazırlık (Pre-requisites)

*Sorumluluk:* Agent (otomatik) ancak hassas kimlik bilgileri için insan onayı gerekebilir.

*Gerekenler:*

* SSH erişimi olan bir sunucu (Ubuntu 22.04 önerilir) veya Docker-host.
* Alan adı (FQDN) ve DNS kaydı (ör: mqtt.example.com).
* TLS sertifikası (Let's Encrypt veya ticari). Agent sertifika otomasyonu yapabilecekse ACME kullanılacak.
* Firebase proje erişimi (service account JSON). Agent bu dosyayı güvenli yöntemle almalı.
* Git repo erişimi (mevcut kod için).
* Cihaz test cihazı: 1 adet Deneyap Mini V2 hazır.

*Başarı kriteri:* Tüm erişimler doğrulandı; agent test bağlantılarını geçiyor.

*Kontrol listesi:*

* [ ] SSH erişimi doğrulandı (agent için key pair yüklü)
* [ ] Docker çalışıyor (docker info dönüyor)
* [ ] Alan adı DNS A kaydı doğru
* [ ] Service account JSON agent'a güvenli şekilde yüklendi
* [ ] Git repo klonlanabildi

*Beklenen çıktı:* Agent log'unda "prechecks passed" mesajı.

*Rollback:* Erişim sorununda agent durur; insan müdahalesi ile kimlik bilgileri el ile yüklenir.

---

### B. Test Ortamı Oluşturma (Isolated)

*Adımlar (agent tarafından yapılacak):*

1. Yeni bir Docker Compose dizini oluştur: /opt/ir-project/test-env.
2. docker-compose.yml oluştur ve Mosquitto, MQTT Explorer (opsiyonel), küçük Node.js bridge container'ı ekle.
3. Mosquitto default config ile çalışsın; broker portları 1883 (TCP) ve 9001 (WS)
4. Local React uygulaması için test frontend branch'i checkout et.

*Örnek docker-compose.yml*

yaml
version: '3.8'
services:
  mosquitto:
    image: eclipse-mosquitto:latest
    ports:
      - "1883:1883"
      - "9001:9001"
    volumes:
      - ./mosquitto/config:/mosquitto/config
      - ./mosquitto/data:/mosquitto/data
      - ./mosquitto/log:/mosquitto/log
  bridge:
    build: ./bridge
    depends_on:
      - mosquitto


*Başarı kriteri:* Mosquitto container docker ps içinde çalışıyor ve WebSocket portu 9001 erişilebilir.

*Kontrol listesi:*

* [ ] docker-compose up başarılı
* [ ] mosquitto_sub -h localhost -t '#' ile subscribe testi başarılı
* [ ] React test frontend local olarak mqtt ws ile bağlanabiliyor

*Rollback:* docker-compose down ve volume temizliği.

---

### C. Broker Production Kurulumu ve TLS/ACL

*Adımlar (agent + insan onayı):*

1. Production host üzerine Mosquitto kur (container veya paket). Agent TLS sertifika almak için ACME kullanılmasını önerecek.
2. Mosquitto config oluştur: listener 8883 (TLS), listener 9001 (WSS). ACL dosyası oluştur.

*Örnek mosquitto.conf (özet):*


listener 8883
protocol mqtt
cafile /mosquitto/certs/ca.crt
certfile /mosquitto/certs/server.crt
keyfile /mosquitto/certs/server.key

listener 9001
protocol websockets
cafile /mosquitto/certs/ca.crt
certfile /mosquitto/certs/server.crt
keyfile /mosquitto/certs/server.key

allow_anonymous false
password_file /mosquitto/config/passwords.txt
acl_file /mosquitto/config/aclfile


*ACL Örnekleri (aclfile):*


user device_#
topic write home/device_#/cmd/#
topic read home/device_#/status

user web_frontend
topic write home/+/cmd/#
topic read home/+/status


*Başarı kriteri:* TLS üzerinden websocket bağlantısı kurulup publish/subscribe testleri geçiyor.

*Kontroller:*

* [ ] Certs mevcut (Let's Encrypt)
* [ ] Broker restart sorunsuz
* [ ] ACL kuralları doğru çalışıyor (yetkisiz publish reddediliyor)

*Rollback:* Eski mosquitto.conf geri yüklenir, service restart edilir.

---

### D. Node.js Bridge (MQTT ↔ Firebase)

*Amaç:* MQTT mesajlarını alıp Firebase'e yazacak; Firebase'deki belirli path'leri dinleyip MQTT topic'lerine çeviren köprü.

*Adımlar:*

1. Bridge skeleton oluştur (Express optional): bridge/index.js.
2. Bağlan: mqtt.connect('mqtts://mqtt.example.com:8883', {username, password, ca}) ve Firebase admin SDK ile admin.initializeApp({ credential: admin.credential.cert(serviceAccount) }).
3. Subscribe patterns: home/+/ir/learned (device -> bridge -> firebase), home/+/cmd/# (optional: persist commands into Firebase history)
4. When bridge receives ir/learned publish: call firebase.database().ref('/remotes/...').set(payload)
5. When Firebase receives a write to /commands/{deviceId} (admin-driven), bridge publishes to home/{deviceId}/cmd/... topic.

*Başarı kriteri:* Testte bir mock IR payload gönderildiğinde bridge Firebase'e kaydediyor; UI'dan yazdığında device'a MQTT ile ulaşıyor (via test device sim).

*Kontrol listesi:*

* [ ] Bridge container build success
* [ ] Bridge connects MQTT and Firebase
* [ ] End-to-end test: web -> Firebase -> bridge -> MQTT -> device (or simulated client)

*Rollback:* Bridge servisi stop edilir; eski bridge versiyonu geri alınır.

---

### E. Device (ESP32) Kod Hazırlığı ve Flash

*Adımlar (agent ile otomatik, fakat cihaz fiziksel erişim gerekebilir):*

1. Git'ten device sketch (ESP32) repo'sunu clone et.
2. config.h içinde DEVICE_ID, MQTT_BROKER, TLS_CERT_PATH gibi ayarları güncelle.
3. Minimal test: cihazı USB ile bağla, seri konsoldan Wi-Fi ve MQTT connect log'larını doğrula.
4. Fonksiyonel testler:

   * home/{deviceId}/cmd/lock topic'ine {"action":"lock","requestId":"..."} atılınca cihaz lock durumunu değiştirip home/{deviceId}/status publish etmeli.
   * LWT ve retained status doğrulanmalı.
5. Power test: cihazı pil ile çalıştırıp MQTT persistent bağlantı ve ping/keepalive davranışını ölç.

*Önerilen otomasyon (-agent yapabilir):*

* Eğer cihazlar seri flash destekli ise esptool.py üzerinden otomatik firmware flash.

*Başarı kriteri:* Device stable olarak MQTT'ye bağlanıyor; komutları algılıyor ve status publish ediyor.

*Kontrol listesi:*

* [ ] Firmware build success
* [ ] Serial logs show WiFi and MQTT connected
* [ ] LWT message set and tested
* [ ] Retained status visible in broker

*Rollback:* Eğer hata varsa eski firmware geri flash edilir.

---

### F. Web (React) Entegrasyonu

*Adımlar (agent otomatik deploy + insan onayı):*

1. mqtt.js client ekle: mqtt.connect('wss://mqtt.example.com:9001', { username, password, rejectUnauthorized:true }).
2. Web UI'de lock/unlock butonları publish yapacak şekilde güncelle.
3. Status için subscribe('home/{deviceId}/status') ve UI'da gerçek zamanlı göster.
4. Firebase kullanımını koru: remotes listesinin CRUD işlemleri Firebase'den okunmaya devam etsin.

*Başarı kriteri:* Webden bir lock komutu atıldığında device 1 sn içinde yanıt veriyor.

*Kontrol listesi:*

* [ ] Web client bağlanabiliyor (WSS)
* [ ] Publish ve subscribe senkron çalışıyor
* [ ] UI fallback (broker unreachable) düzgün görünüyor

*Rollback:* Eski web branch'e geri dön.

---

### G. Testler ve Doğrulama

*Test tipleri:*

1. Unit tests (bridge logic)
2. Integration tests (end-to-end)
3. Load test (100 cihaz simülasyonu) — broker limitlerini ölç
4. Latency tests (web → broker → device roundtrip)
5. Battery tests (1 tam pil döngüsü ile gerçek veri)

*Başarı kriterleri (örnek):*

* Roundtrip latency < 500 ms (tercihen <200 ms)
* Broker CPU < 70% under load
* Device reconnect time < 10 s after WiFi drop
* Pil: hedef çalışma zamanı (örn. 7 gün) sağlanıyorsa geç

*Rollback:* Eğer test fail ise kademeli geri çekme: ilk önce web UI fallback poll modunu aç, broker trafikini azalt, gerekirse production değişikliklerini geri al.

---

### H. Güvenlik, Monitoring ve Production Rollout

*Yapılacaklar:*

* TLS sertifikalarının otomatik yenilenmesi (Certbot)
* Broker için Prometheus exporter / Grafana dashboard
* Bridge için logs to ELK veya Papertrail
* Alerting: offline cihaz sayısı, auth failures

*Rollout:*

1. Canary: 1 cihaz
2. 10 cihaz
3. %20 fleet
4. Full

Her adımda telemetri kontrolü yap. Hata bulunursa bir önceki kademeye dön.

---

### I. Deliverables (Agent tarfından üretilmesi gereken dosyalar)

* docker-compose.yml (test & prod)
* mosquitto.conf, aclfile, passwords.txt örnekleri
* Node.js bridge kaynak kodu + Dockerfile
* ESP32 firmware binary (.bin) + kaynak
* React patch/PR veya branch
* Deployment runbook: rollback adımları, health checks, monitoring URLs
* Test reports (latency, battery, load)

---

### J. Zaman Çizelgesi Önerisi (örnek)

* Gün 0: Hazırlık ve test ortamı kurulumu (1 gün)
* Gün 1: Broker prod kurulumu ve TLS (1 gün)
* Gün 2: Bridge skeleton + E2E test (1 gün)
* Gün 3: Device kodu uyarlama + flash (1 gün)
* Gün 4: Web entegrasyonu + UI test (1 gün)
* Gün 5: Load & battery test (1-2 gün)
* Gün 7: Canary rollout + monitoring (1 gün)

