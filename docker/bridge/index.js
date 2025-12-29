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
    console.log(`📨 Mesaj alındı [${topic}]:`, payload);
    
    // Topic'i parse et
    const parts = topic.split('/');
    const deviceId = parts[1];
    
    if (topic.includes('/status')) {
      // Cihaz durumu güncelleme
      await handleDeviceStatus(deviceId, payload);
    } else if (topic.includes('/ir/learned/')) {
      // Öğrenilen IR sinyali
      const remoteId = parts[3];
      const button = parts[4];
      await handleLearnedIR(deviceId, remoteId, button, payload);
    } else if (topic.includes('/event/')) {
      // Cihaz olayları (log)
      await handleDeviceEvent(deviceId, payload);
    }
  } catch (error) {
    console.error('❌ Mesaj işleme hatası:', error.message);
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
  
  // Yeni komutları dinle
  db.ref('commands').on('child_changed', (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    if (data && data.executed === false && data.remoteId && data.button) {
      console.log(`📤 Firebase komutu algılandı: ${deviceId}`);
      
      // MQTT'ye gönder
      mqttClient.publish(`home/${deviceId}/cmd/ir/send`, JSON.stringify({
        remoteId: data.remoteId,
        button: data.button,
        requestId: data.requestId || `fb_${Date.now()}`,
        timestamp: Date.now()
      }), { qos: 1 });
    }
  });
  
  // Kilit açma isteklerini dinle
  db.ref('unlock').on('child_changed', (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    if (data && data.unlock === true && data.handled === false) {
      console.log(`🔓 Firebase kilit açma isteği: ${deviceId}`);
      
      mqttClient.publish(`home/${deviceId}/cmd/unlock`, JSON.stringify({
        action: 'unlock',
        timestamp: Date.now()
      }), { qos: 1 });
    }
  });
  
  // Kilitleme isteklerini dinle
  db.ref('lockCommand').on('child_changed', (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    if (data && data.lock === true && data.handled === false) {
      console.log(`🔒 Firebase kilitleme isteği: ${deviceId}`);
      
      mqttClient.publish(`home/${deviceId}/cmd/lock`, JSON.stringify({
        action: 'lock',
        timestamp: Date.now()
      }), { qos: 1 });
    }
  });
  
  // IR öğrenme isteklerini dinle
  db.ref('learnRequests').on('child_changed', (snapshot) => {
    const deviceId = snapshot.key;
    const data = snapshot.val();
    
    if (data && data.handled === false && data.remoteId && data.button) {
      console.log(`📡 Firebase öğrenme isteği: ${deviceId}`);
      
      mqttClient.publish(`home/${deviceId}/cmd/ir/learn`, JSON.stringify({
        remoteId: data.remoteId,
        button: data.button,
        timestamp: Date.now()
      }), { qos: 1 });
    }
  });
  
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
