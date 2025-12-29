import React, { useState, useEffect, useRef } from 'react';
import { 
  database, 
  auth, 
  ref, 
  onValue, 
  set, 
  get,
  remove,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  DEVICE_ID
} from '../config/firebase';

// Auth Hook
export const useAuth = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = async (email, password) => {
    try {
      setError(null);
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(getAuthErrorMessage(err.code));
      throw err;
    }
  };

  const register = async (email, password) => {
    try {
      setError(null);
      await createUserWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(getAuthErrorMessage(err.code));
      throw err;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      setError(err.message);
    }
  };

  return { user, loading, error, login, register, logout };
};

const getAuthErrorMessage = (code) => {
  switch (code) {
    case 'auth/user-not-found':
      return 'Kullanıcı bulunamadı';
    case 'auth/wrong-password':
      return 'Şifre yanlış';
    case 'auth/invalid-email':
      return 'Geçersiz e-posta';
    case 'auth/email-already-in-use':
      return 'Bu e-posta zaten kullanılıyor';
    case 'auth/weak-password':
      return 'Şifre çok zayıf';
    default:
      return 'Bir hata oluştu';
  }
};

// Remotes Hook
export const useRemotes = () => {
  const [remotes, setRemotes] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const remotesRef = ref(database, '/remotes');
    const unsubscribe = onValue(remotesRef, (snapshot) => {
      setRemotes(snapshot.val() || {});
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const addRemote = async (name, id) => {
    const remoteRef = ref(database, `/remotes/${id}/name`);
    await set(remoteRef, name);
  };

  return { remotes, loading, addRemote };
};

// Buttons Hook
export const useButtons = (remoteId) => {
  const [buttons, setButtons] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!remoteId) {
      setButtons({});
      setLoading(false);
      return;
    }

    const buttonsRef = ref(database, `/remotes/${remoteId}/buttons`);
    const unsubscribe = onValue(buttonsRef, (snapshot) => {
      setButtons(snapshot.val() || {});
      setLoading(false);
    });
    return () => unsubscribe();
  }, [remoteId]);

  const deleteButton = async (buttonName) => {
    if (!remoteId) return;
    const buttonRef = ref(database, `/remotes/${remoteId}/buttons/${buttonName}`);
    await remove(buttonRef);
  };

  return { buttons, loading, deleteButton };
};

// Connection Hook
export const useConnection = () => {
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const connectedRef = ref(database, '.info/connected');
    const unsubscribe = onValue(connectedRef, (snapshot) => {
      setIsConnected(snapshot.val() === true);
    });
    return () => unsubscribe();
  }, []);

  return isConnected;
};

// Learning Hook
export const useLearning = () => {
  const [isLearning, setIsLearning] = useState(false);
  const [learningButton, setLearningButton] = useState(null);
  const [learningStatus, setLearningStatus] = useState(null);
  const unsubscribeRef = useRef(null);
  const timeoutRef = useRef(null);

  const startLearning = async (remoteId, buttonName) => {
    if (!remoteId || !buttonName) {
      console.error('❌ remoteId veya buttonName eksik!');
      return;
    }

    console.log(`📡 Öğrenme başlatılıyor: ${remoteId}/${buttonName}`);
    
    // Önceki dinleyicileri temizle
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    setIsLearning(true);
    setLearningButton(buttonName);
    setLearningStatus('waiting');

    const learnRequestRef = ref(database, `/learnRequests/${DEVICE_ID}`);
    
    // Önce mevcut veriyi silip sonra yenisini yaz (Firebase'in değişikliği algılaması için)
    try {
      await remove(learnRequestRef);
      console.log('🗑️ Eski istek silindi');
    } catch (e) {
      // İlk sefer silinecek bir şey olmayabilir
    }
    
    // Kısa bir gecikme sonra yeni isteği yaz
    await new Promise(resolve => setTimeout(resolve, 100));
    
    const learnRequest = {
      remoteId: remoteId,
      button: buttonName,
      handled: false,
      handledAt: 0,
      success: false,
      requestedAt: Date.now()
    };

    await set(learnRequestRef, learnRequest);
    console.log('✅ Öğrenme isteği Firebase\'e yazıldı:', learnRequest);

    // Gerçek zamanlı dinleme - handled true olduğunda hemen tepki ver
    unsubscribeRef.current = onValue(learnRequestRef, (snapshot) => {
      const data = snapshot.val();
      console.log('📥 LearnRequest güncellendi:', data);
      
      if (data && data.handled === true) {
        console.log('✅ Öğrenme tamamlandı, success:', data.success);
        // Durum güncelle
        setLearningStatus(data.success ? 'success' : 'failed');
        
        // 2 saniye sonra overlay'i kapat
        setTimeout(() => {
          setIsLearning(false);
          setLearningButton(null);
          setLearningStatus(null);
          if (unsubscribeRef.current) {
            unsubscribeRef.current();
            unsubscribeRef.current = null;
          }
        }, 2000);
      }
    });

    // Güvenlik için 20 saniye timeout
    timeoutRef.current = setTimeout(() => {
      console.log('⏱️ Öğrenme timeout!');
      setLearningStatus('failed');
      setTimeout(() => {
        setIsLearning(false);
        setLearningButton(null);
        setLearningStatus(null);
        if (unsubscribeRef.current) {
          unsubscribeRef.current();
          unsubscribeRef.current = null;
        }
      }, 2000);
    }, 20000);
  };

  const cancelLearning = () => {
    setIsLearning(false);
    setLearningButton(null);
    setLearningStatus(null);
  };

  return { 
    isLearning, 
    learningButton, 
    learningStatus, 
    startLearning, 
    cancelLearning 
  };
};

// Send Signal Hook - Fast command sending with feedback
export const useSendSignal = () => {
  const [sending, setSending] = useState(false);
  const [lastSendResult, setLastSendResult] = useState(null);
  const [sendHistory, setSendHistory] = useState([]);

  const sendSignal = async (remoteId, buttonName) => {
    if (!remoteId || !buttonName) return;

    setSending(true);
    setLastSendResult(null);
    
    const timestamp = Date.now();
    const requestId = `web_${timestamp}`;
    
    // Send command immediately
    const commandRef = ref(database, `/commands/${DEVICE_ID}`);
    const command = {
      remoteId: remoteId,
      button: buttonName,
      executed: false,
      executedAt: 0,
      requestId: requestId,
      requestedAt: timestamp
    };

    try {
      await set(commandRef, command);
      console.log(`📤 Komut gönderildi: ${remoteId}/${buttonName}`);
      
      // Gönderim geçmişine ekle
      const historyItem = {
        id: requestId,
        remoteId,
        button: buttonName,
        timestamp,
        status: 'sent'
      };
      setSendHistory(prev => [historyItem, ...prev.slice(0, 9)]); // Son 10 komut
      
      // Komutun işlenip işlenmediğini izle (5 sn timeout)
      const unsubscribe = onValue(commandRef, (snapshot) => {
        const data = snapshot.val();
        if (data && data.executed === true) {
          setLastSendResult({ success: true, button: buttonName, remoteId });
          setSending(false);
          setSendHistory(prev => prev.map(item => 
            item.id === requestId ? { ...item, status: 'executed' } : item
          ));
          unsubscribe();
        }
      });
      
      // 5 saniye timeout
      setTimeout(() => {
        unsubscribe();
        setSending(false);
        // Timeout olduysa ve hala bekliyor ise
        setSendHistory(prev => prev.map(item => 
          item.id === requestId && item.status === 'sent' 
            ? { ...item, status: 'timeout' } 
            : item
        ));
      }, 5000);
      
    } catch (err) {
      console.error('Komut gönderme hatası:', err);
      setLastSendResult({ success: false, error: err.message });
      setSending(false);
    }
  };

  return { sending, sendSignal, lastSendResult, sendHistory };
};

// Device Status Hook
export const useDeviceStatus = () => {
  const [deviceLocked, setDeviceLocked] = useState(true);
  const [morseInput, setMorseInput] = useState('');
  const [lastActivity, setLastActivity] = useState(Date.now());

  useEffect(() => {
    const statusRef = ref(database, `/deviceStatus/${DEVICE_ID}`);
    const unsubscribe = onValue(statusRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setDeviceLocked(data.locked !== false);
        setMorseInput(data.morseInput || '');
        if (data.lastActivity) {
          setLastActivity(data.lastActivity);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const unlock = async () => {
    const unlockRef = ref(database, `/unlock/${DEVICE_ID}`);
    await set(unlockRef, {
      unlock: true,
      handled: false,
      timestamp: Date.now()
    });
  };

  const lock = async () => {
    const lockRef = ref(database, `/lockCommand/${DEVICE_ID}`);
    await set(lockRef, {
      lock: true,
      handled: false,
      timestamp: Date.now()
    });
  };

  return { deviceLocked, morseInput, unlock, lock, lastActivity };
};
