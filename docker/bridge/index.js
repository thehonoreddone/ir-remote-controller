/**
 * IR Remote MQTT-Firebase Bridge
 * 
 * Bu servis MQTT broker ile Firebase arasında köprü görevi görür:
 * - Device'dan gelen IR learned sinyallerini Firebase'e kaydeder
 * - Firebase'deki komutları MQTT'ye çevirir (opsiyonel)
 * - Cihaz durumlarını senkronize eder
 */

const mqtt = require('mqtt');
const admin = require('firebase-admin');
const http = require('http');

// ==================== YAPILANDIRMA ====================
const CONFIG = {
  mqtt: {
    brokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883',
    username: process.env.MQTT_USERNAME || 'bridge_service',
    password: process.env.MQTT_PASSWORD || 'bridge_secret_password',
    clientId: `bridge_${Date.now()}`,
    reconnectPeriod: 5000,
    keepalive: 60
  },
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID || 'ir-project-5e628',
    databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://ir-project-5e628-default-rtdb.firebaseio.com'
  },
  healthPort: 3000
};

// ==================== FIREBASE BAŞLATMA ====================
let db;
try {
  const serviceAccount = require('./serviceAccountKey.json');
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: CONFIG.firebase.databaseURL
  });
  db = admin.database();
  console.log('✅ Firebase bağlantısı başarılı');
} catch (error) {
  console.error('⚠️ Firebase başlatılamadı:', error.message);
  console.log('ℹ️ Firebase olmadan devam ediliyor (sadece MQTT)');
}

// ==================== MQTT CLIENT ====================
const mqttClient = mqtt.connect(CONFIG.mqtt.brokerUrl, {
  username: CONFIG.mqtt.username,
  password: CONFIG.mqtt.password,
  clientId: CONFIG.mqtt.clientId,
  reconnectPeriod: CONFIG.mqtt.reconnectPeriod,
  keepalive: CONFIG.mqtt.keepalive,
  will: {
    topic: 'bridge/status',
    payload: JSON.stringify({ status: 'offline', timestamp: Date.now() }),
    qos: 1,
    retain: true
  }
});

// ==================== MQTT OLAYLARI ====================
mqttClient.on('connect', () => {
  console.log('✅ MQTT Broker\'a bağlandı:', CONFIG.mqtt.brokerUrl);
  
  // Bridge durumunu yayınla
  mqttClient.publish('bridge/status', JSON.stringify({
    status: 'online',
    timestamp: Date.now()
  }), { qos: 1, retain: true });
  
  // Topic'lere abone ol
  const subscriptions = [
    'home/+/status',           // Cihaz durumları
    'home/+/ir/learned/#',     // Öğrenilen IR sinyalleri
    'home/+/event/#'           // Cihaz olayları
  ];
  
  subscriptions.forEach(topic => {
    mqttClient.subscribe(topic, { qos: 1 }, (err) => {
      if (err) {
        console.error(`❌ Abone olunamadı: ${topic}`, err);
      } else {
        console.log(`📡 Abone olundu: ${topic}`);
      }
    });
  });
});

mqttClient.on('message', async (topic, message) => {
  try {
    const payload = JSON.parse(message.toString());
    
    console.log(`\n${'═'.repeat(50)}`);
    console.log('📨 MQTT MESAJI ALINDI');
    console.log(`${'═'.repeat(50)}`);
    console.log(`Topic: ${topic}`);
    console.log(`Payload:`, JSON.stringify(payload, null, 2));
    
    // Topic'i parse et
    const parts = topic.split('/');
    const deviceId = parts[1];
    console.log(`Device ID: ${deviceId}`);
    
    if (topic.includes('/status')) {
      console.log('📊 İşlem Tipi: Cihaz Durumu Güncelleme');
      // Cihaz durumu güncelleme
      await handleDeviceStatus(deviceId, payload);
    } else if (topic.includes('/ir/learned/')) {
      console.log('📡 İşlem Tipi: Öğrenilen IR Sinyali');
      // Öğrenilen IR sinyali
      const remoteId = parts[3];
      const button = parts[4];
      console.log(`Remote ID: ${remoteId}, Button: ${button}`);
      await handleLearnedIR(deviceId, remoteId, button, payload);
    } else if (topic.includes('/event/')) {
      console.log('📝 İşlem Tipi: Cihaz Olayı');
      // Cihaz olayları (log)
      await handleDeviceEvent(deviceId, payload);
    }
    console.log(`${'─'.repeat(50)}\n`);
  } catch (error) {
    console.error('❌ Mesaj işleme hatası:', error.message);
    console.error('Raw message:', message.toString());
  }
});

mqttClient.on('error', (error) => {
  console.error('❌ MQTT Hatası:', error);
});

mqttClient.on('reconnect', () => {
  console.log('🔄 MQTT yeniden bağlanıyor...');
});

mqttClient.on('offline', () => {
  console.log('⚠️ MQTT çevrimdışı');
});

// ==================== MESAJ İŞLEYİCİLERİ ====================

/**
 * Cihaz durumu güncelleme
 */
async function handleDeviceStatus(deviceId, payload) {
  if (!db) return;
  
  try {
    const statusData = {
      ...payload,
      lastSeen: admin.database.ServerValue.TIMESTAMP,
      source: 'mqtt'
    };
    
    await db.ref(`deviceStatus/${deviceId}`).update(statusData);
    console.log(`✅ Cihaz durumu güncellendi: ${deviceId}`);
  } catch (error) {
    console.error(`❌ Durum güncelleme hatası [${deviceId}]:`, error.message);
  }
}

/**
 * Öğrenilen IR sinyalini Firebase'e kaydet
 */
async function handleLearnedIR(deviceId, remoteId, button, payload) {
  if (!db) return;
  
  try {
    const irData = {
      ...payload,
      learnedAt: admin.database.ServerValue.TIMESTAMP,
      deviceId: deviceId
    };
    
    await db.ref(`remotes/${remoteId}/buttons/${button}`).set(irData);
    console.log(`✅ IR sinyali kaydedildi: ${remoteId}/${button}`);
    
    // Başarı mesajı gönder
    mqttClient.publish(`home/${deviceId}/event/log`, JSON.stringify({
      type: 'ir_learned',
      remoteId,
      button,
      success: true,
      timestamp: Date.now()
    }), { qos: 1 });
  } catch (error) {
    console.error(`❌ IR kayıt hatası:`, error.message);
  }
}

/**
 * Cihaz olaylarını logla
 */
async function handleDeviceEvent(deviceId, payload) {
  if (!db) return;
  
  try {
    const eventData = {
      ...payload,
      timestamp: admin.database.ServerValue.TIMESTAMP,
      deviceId
    };
    
    await db.ref(`events/${deviceId}`).push(eventData);
    console.log(`📝 Olay kaydedildi: ${deviceId}`);
  } catch (error) {
    console.error(`❌ Olay kayıt hatası:`, error.message);
  }
}

// ==================== FIREBASE'DEN MQTT'YE KÖPRÜ ====================

/**
 * Firebase'deki komutları dinle ve MQTT'ye çevir
 */
function setupFirebaseListeners() {
  if (!db) return;
  
  console.log('🔧 Firebase dinleyicileri başlatılıyor...');
  
  // Komutları sadece ilk eklendiğinde ve executed=false ise MQTT'ye gönder
  db.ref('commands').on('child_added', (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    if (data && data.executed === false && data.remoteId && data.button) {
      console.log(`\n${'═'.repeat(50)}`);
      console.log('📥 FIREBASE COMMANDS YENİ EKLENDİ');
      console.log(`${'═'.repeat(50)}`);
      console.log(`Device ID: ${deviceId}`);
      console.log(`Data:`, JSON.stringify(data, null, 2));
      const mqttPayload = {
        remoteId: data.remoteId,
        button: data.button,
        requestId: data.requestId || `fb_${Date.now()}`,
        timestamp: Date.now()
      };
      console.log(`Payload:`, JSON.stringify(mqttPayload, null, 2));
      mqttClient.publish(`home/${deviceId}/cmd/ir/send`, JSON.stringify(mqttPayload), { qos: 1 }, (err) => {
        if (err) {
          console.error(`❌ MQTT publish hatası:`, err);
        } else {
          console.log(`✅ MQTT mesajı gönderildi!`);
        }
      });
      console.log(`${'─'.repeat(50)}\n`);
    }
  });

  // child_changed: YENİ KOMUT (executed=false) veya işlenmiş komut (executed=true)
  db.ref('commands').on('child_changed', (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    // YENİ KOMUT - executed=false ise MQTT'ye gönder
    if (data && data.executed === false && data.remoteId && data.button) {
      console.log(`\n${'═'.repeat(50)}`);
      console.log('📥 FIREBASE COMMANDS GÜNCELLENDİ (YENİ KOMUT)');
      console.log(`${'═'.repeat(50)}`);
      console.log(`Device ID: ${deviceId}`);
      console.log(`Data:`, JSON.stringify(data, null, 2));
      const mqttPayload = {
        remoteId: data.remoteId,
        button: data.button,
        requestId: data.requestId || `fb_${Date.now()}`,
        timestamp: Date.now()
      };
      console.log(`Payload:`, JSON.stringify(mqttPayload, null, 2));
      mqttClient.publish(`home/${deviceId}/cmd/ir/send`, JSON.stringify(mqttPayload), { qos: 1 }, (err) => {
        if (err) {
          console.error(`❌ MQTT publish hatası:`, err);
        } else {
          console.log(`✅ MQTT mesajı gönderildi!`);
        }
      });
      console.log(`${'─'.repeat(50)}\n`);
    }
    // İŞLENMİŞ KOMUT - sadece log
    else if (data && data.executed === true) {
      console.log(`\n${'═'.repeat(50)}`);
      console.log('✅ Komut işlendi (executed=true)');
      console.log(`${'═'.repeat(50)}`);
      console.log(`Device ID: ${deviceId}`);
      console.log(`Data:`, JSON.stringify(data, null, 2));
      console.log(`${'─'.repeat(50)}\n`);
    }
  });
  
  // Kilit açma isteklerini dinle - hem yeni hem değişen
  const handleUnlockRequest = (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    console.log(`\n${'═'.repeat(50)}`);
    console.log('🔓 FIREBASE UNLOCK İSTEĞİ');
    console.log(`${'═'.repeat(50)}`);
    console.log(`Device ID: ${deviceId}`);
    console.log(`Data:`, JSON.stringify(data, null, 2));
    
    if (data && data.unlock === true && data.handled === false) {
      console.log(`📤 MQTT'ye iletiliyor: home/${deviceId}/cmd/unlock`);
      
      mqttClient.publish(`home/${deviceId}/cmd/unlock`, JSON.stringify({
        action: 'unlock',
        timestamp: Date.now()
      }), { qos: 1 }, (err) => {
        if (err) {
          console.error(`❌ MQTT publish hatası:`, err);
        } else {
          console.log(`✅ MQTT mesajı gönderildi!`);
        }
      });
    }
    console.log(`${'─'.repeat(50)}\n`);
  };
  
  db.ref('unlock').on('child_added', handleUnlockRequest);
  db.ref('unlock').on('child_changed', handleUnlockRequest);
  
  // Kilitleme isteklerini dinle - hem yeni hem değişen
  const handleLockRequest = (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    console.log(`\n${'═'.repeat(50)}`);
    console.log('🔒 FIREBASE LOCK İSTEĞİ');
    console.log(`${'═'.repeat(50)}`);
    console.log(`Device ID: ${deviceId}`);
    console.log(`Data:`, JSON.stringify(data, null, 2));
    
    if (data && data.lock === true && data.handled === false) {
      console.log(`📤 MQTT'ye iletiliyor: home/${deviceId}/cmd/lock`);
      
      mqttClient.publish(`home/${deviceId}/cmd/lock`, JSON.stringify({
        action: 'lock',
        timestamp: Date.now()
      }), { qos: 1 }, (err) => {
        if (err) {
          console.error(`❌ MQTT publish hatası:`, err);
        } else {
          console.log(`✅ MQTT mesajı gönderildi!`);
        }
      });
    }
    console.log(`${'─'.repeat(50)}\n`);
  };
  
  db.ref('lockCommand').on('child_added', handleLockRequest);
  db.ref('lockCommand').on('child_changed', handleLockRequest);
  
  // IR öğrenme isteklerini dinle - hem yeni eklenen hem değişen için
  const handleLearnRequest = (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    console.log(`\n${'═'.repeat(50)}`);
    console.log('📡 FIREBASE LEARN İSTEĞİ ALGILANDI');
    console.log(`${'═'.repeat(50)}`);
    console.log(`Device ID: ${deviceId}`);
    console.log(`Data:`, JSON.stringify(data, null, 2));
    
    if (data && data.handled === false && data.remoteId && data.button) {
      console.log(`📤 MQTT'ye iletiliyor: home/${deviceId}/cmd/ir/learn`);
      
      mqttClient.publish(`home/${deviceId}/cmd/ir/learn`, JSON.stringify({
        remoteId: data.remoteId,
        button: data.button,
        timestamp: Date.now()
      }), { qos: 1 }, (err) => {
        if (err) {
          console.error(`❌ MQTT publish hatası:`, err);
        } else {
          console.log(`✅ MQTT mesajı gönderildi!`);
        }
      });
    } else {
      console.log('⏭️ İstek zaten işlenmiş veya eksik veri (handled=' + (data?.handled) + ')');
    }
    console.log(`${'─'.repeat(50)}\n`);
  };
  
  db.ref('learnRequests').on('child_added', handleLearnRequest);
  db.ref('learnRequests').on('child_changed', handleLearnRequest);
  
  console.log('✅ Firebase dinleyicileri aktif');
}

// Firebase dinleyicilerini başlat
if (db) {
  setupFirebaseListeners();
}

// ==================== HEALTH CHECK SERVER ====================
const healthServer = http.createServer((req, res) => {
  if (req.url === '/health') {
    const health = {
      status: 'ok',
      mqtt: mqttClient.connected ? 'connected' : 'disconnected',
      firebase: db ? 'initialized' : 'not_initialized',
      uptime: process.uptime(),
      timestamp: Date.now()
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(health));
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

healthServer.listen(CONFIG.healthPort, () => {
  console.log(`🏥 Health check server: http://localhost:${CONFIG.healthPort}/health`);
});

// ==================== GRACEFUL SHUTDOWN ====================
process.on('SIGINT', () => {
  console.log('\n🛑 Kapatılıyor...');
  
  mqttClient.publish('bridge/status', JSON.stringify({
    status: 'offline',
    timestamp: Date.now()
  }), { qos: 1, retain: true }, () => {
    mqttClient.end();
    healthServer.close();
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  process.emit('SIGINT');
});

console.log('🚀 IR MQTT-Firebase Bridge başlatıldı');
console.log(`📡 MQTT Broker: ${CONFIG.mqtt.brokerUrl}`);
console.log(`🔥 Firebase Project: ${CONFIG.firebase.projectId}`);
