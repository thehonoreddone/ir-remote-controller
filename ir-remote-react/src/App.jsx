import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import RemoteController from './components/RemoteController';
import RemoteSelector from './components/RemoteSelector';
import SavedButtonsPanel from './components/SavedButtonsPanel';
import LockPanel from './components/LockPanel';
import StatusBar from './components/StatusBar';
import AuthModal from './components/AuthModal';
import AddRemoteModal from './components/AddRemoteModal';
import LearningOverlay from './components/LearningOverlay';
import { 
  useAuth, 
  useRemotes, 
  useButtons, 
  useConnection,
  useLearning,
  useSendSignal,
  useDeviceStatus
} from './hooks/useFirebase';
import './App.css';

function App() {
  // State
  const [selectedRemote, setSelectedRemote] = useState(null);
  const [selectedButton, setSelectedButton] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAddRemoteModal, setShowAddRemoteModal] = useState(false);

  // Hooks
  const { user, loading: authLoading, error: authError, login, register, logout } = useAuth();
  const { remotes, loading: remotesLoading, addRemote } = useRemotes();
  const { buttons, loading: buttonsLoading, deleteButton } = useButtons(selectedRemote);
  const isConnected = useConnection();
  const { isLearning, learningButton, learningStatus, startLearning, cancelLearning } = useLearning();
  const { sendSignal, sending, lastSendResult, sendHistory } = useSendSignal();
  const { deviceLocked, morseInput, unlock, lock, lastActivity } = useDeviceStatus();
  
  // Debug panel state
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const [notification, setNotification] = useState(null);
  
  // Show notification when signal is sent
  useEffect(() => {
    if (lastSendResult) {
      if (lastSendResult.success) {
        setNotification({ type: 'success', message: `✅ ${lastSendResult.button} sinyali gönderildi!` });
      } else {
        setNotification({ type: 'error', message: `❌ Sinyal gönderilemedi: ${lastSendResult.error || 'Hata'}` });
      }
      setTimeout(() => setNotification(null), 3000);
    }
  }, [lastSendResult]);

  // Show auth modal if not logged in
  useEffect(() => {
    if (!authLoading && !user) {
      setShowAuthModal(true);
    }
  }, [authLoading, user]);

  // Get remote name
  const getRemoteName = () => {
    if (!selectedRemote || !remotes[selectedRemote]) return 'Kumanda İsmi';
    return remotes[selectedRemote].name || selectedRemote;
  };

  // Handlers
  const handleSelectRemote = (remoteId) => {
    setSelectedRemote(remoteId);
    setSelectedButton(null);
  };

  const handleAddRemote = async (name, id) => {
    await addRemote(name, id);
    setShowAddRemoteModal(false);
    setSelectedRemote(id);
  };

  const handleButtonSelect = (buttonId) => {
    setSelectedButton(buttonId);
  };

  const handleButtonClick = (buttonId) => {
    if (selectedRemote) {
      sendSignal(selectedRemote, buttonId);
    }
  };

  const handleDeleteButton = async (buttonName) => {
    if (window.confirm(`"${buttonName}" tuşunu silmek istediğinize emin misiniz?`)) {
      await deleteButton(buttonName);
    }
  };

  const handleStartLearning = () => {
    if (!selectedRemote) {
      alert('Lütfen önce bir kumanda seçin!');
      return;
    }
    if (!selectedButton) {
      alert('Lütfen kumandadan bir tuş seçin!');
      return;
    }
    startLearning(selectedRemote, selectedButton);
  };

  const handleLogin = async (email, password) => {
    try {
      await login(email, password);
      setShowAuthModal(false);
    } catch (err) {
      // Error handled in hook
    }
  };

  const handleRegister = async (email, password) => {
    try {
      await register(email, password);
      setShowAuthModal(false);
    } catch (err) {
      // Error handled in hook
    }
  };

  const handleLogout = async () => {
    await logout();
    setSelectedRemote(null);
    setSelectedButton(null);
  };

  // Check if button has saved signal
  const isButtonSaved = (buttonId) => {
    if (!buttons[buttonId]) return false;
    const data = buttons[buttonId];
    return (data.raw && data.raw.length > 0) || data.value;
  };

  if (authLoading) {
    return (
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        height: '100vh',
        background: '#0a0a0a',
        color: 'white'
      }}>
        <div>Yükleniyor...</div>
      </div>
    );
  }

  return (
    <div className="app">
      {/* Notification Toast */}
      {notification && (
        <div className={`notification-toast ${notification.type}`} style={{
          position: 'fixed',
          top: '80px',
          right: '20px',
          padding: '12px 24px',
          borderRadius: '8px',
          backgroundColor: notification.type === 'success' ? '#4ade80' : '#ef4444',
          color: 'white',
          fontWeight: 'bold',
          zIndex: 1000,
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          animation: 'slideIn 0.3s ease-out'
        }}>
          {notification.message}
        </div>
      )}
      
      {/* Debug Panel Toggle */}
      <button 
        onClick={() => setShowDebugPanel(!showDebugPanel)}
        style={{
          position: 'fixed',
          bottom: '20px',
          right: '20px',
          width: '50px',
          height: '50px',
          borderRadius: '50%',
          backgroundColor: '#6366f1',
          color: 'white',
          border: 'none',
          cursor: 'pointer',
          fontSize: '24px',
          zIndex: 999,
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
        }}
        title="Debug Panel"
      >
        🔧
      </button>
      
      {/* Debug Panel */}
      {showDebugPanel && (
        <div style={{
          position: 'fixed',
          bottom: '80px',
          right: '20px',
          width: '350px',
          maxHeight: '400px',
          backgroundColor: '#1a1a2e',
          border: '1px solid #4ade80',
          borderRadius: '12px',
          padding: '16px',
          zIndex: 998,
          overflowY: 'auto',
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)'
        }}>
          <h3 style={{ color: '#4ade80', marginTop: 0 }}>🔧 Debug Panel</h3>
          
          <div style={{ marginBottom: '16px' }}>
            <div style={{ color: '#888', fontSize: '12px' }}>Bağlantı Durumu</div>
            <div style={{ color: isConnected ? '#4ade80' : '#ef4444', fontWeight: 'bold' }}>
              {isConnected ? '🟢 Firebase Bağlı' : '🔴 Bağlantı Yok'}
            </div>
          </div>
          
          <div style={{ marginBottom: '16px' }}>
            <div style={{ color: '#888', fontSize: '12px' }}>Cihaz Durumu</div>
            <div style={{ color: deviceLocked ? '#ef4444' : '#4ade80', fontWeight: 'bold' }}>
              {deviceLocked ? '🔒 Kilitli' : '🔓 Açık'}
            </div>
          </div>
          
          <div style={{ marginBottom: '16px' }}>
            <div style={{ color: '#888', fontSize: '12px' }}>Seçili Kumanda</div>
            <div style={{ color: 'white' }}>{selectedRemote || 'Seçilmedi'}</div>
          </div>
          
          <div style={{ marginBottom: '16px' }}>
            <div style={{ color: '#888', fontSize: '12px' }}>Seçili Buton</div>
            <div style={{ color: 'white' }}>{selectedButton || 'Seçilmedi'}</div>
          </div>
          
          <div style={{ marginBottom: '16px' }}>
            <div style={{ color: '#888', fontSize: '12px' }}>Gönderim Durumu</div>
            <div style={{ color: sending ? '#fbbf24' : '#4ade80' }}>
              {sending ? '⏳ Gönderiliyor...' : '✅ Hazır'}
            </div>
          </div>
          
          <div>
            <div style={{ color: '#888', fontSize: '12px', marginBottom: '8px' }}>Son Komutlar</div>
            {sendHistory.length === 0 ? (
              <div style={{ color: '#666', fontSize: '12px' }}>Henüz komut gönderilmedi</div>
            ) : (
              sendHistory.map((item, index) => (
                <div key={item.id} style={{
                  padding: '8px',
                  marginBottom: '4px',
                  backgroundColor: '#0f0f1a',
                  borderRadius: '6px',
                  fontSize: '12px'
                }}>
                  <div style={{ color: 'white', fontWeight: 'bold' }}>{item.button}</div>
                  <div style={{ color: '#888' }}>{item.remoteId}</div>
                  <div style={{ 
                    color: item.status === 'executed' ? '#4ade80' : 
                           item.status === 'timeout' ? '#ef4444' : '#fbbf24'
                  }}>
                    {item.status === 'executed' ? '✅ Çalıştı' : 
                     item.status === 'timeout' ? '⏱️ Zaman Aşımı' : '⏳ Gönderildi'}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
      
      {/* Navbar */}
      <Navbar 
        user={user} 
        onLogout={handleLogout}
        onShowAuth={() => setShowAuthModal(true)}
      />

      {/* Tam Ekran Kilit Ekranı */}
      {deviceLocked && (
        <LockPanel
          deviceLocked={deviceLocked}
          morseInput={morseInput}
          onUnlock={unlock}
          onLock={lock}
          lastActivity={lastActivity}
          fullScreen={true}
        />
      )}

      {/* Main Content - 3 Panel Layout - Sadece kilit açıksa göster */}
      {!deviceLocked && (
      <main className="main-content three-panel">
        {/* Left Panel - Controls */}
        <div className="left-panel">
          {/* Remote Selection */}
          <section>
            <h2 className="section-title">Lütfen Kumanda Seçiniz</h2>
            <RemoteSelector
              remotes={remotes}
              selectedRemote={selectedRemote}
              onSelectRemote={handleSelectRemote}
              onAddRemote={() => setShowAddRemoteModal(true)}
            />
          </section>

          {/* Action Instructions */}
          <section style={{ marginTop: '24px' }}>
            <p className="section-title" style={{ opacity: 0.7, fontSize: '14px' }}>
              Tuş ataması yapmak için kumandadan kaydetmek istediğiniz tuşu seçiniz
            </p>

            {/* Action Buttons */}
            <div className="action-buttons">
              <button 
                className="action-btn primary"
                onClick={handleStartLearning}
                disabled={!selectedButton || !selectedRemote}
              >
                📡 Sinyal Yakalama Başlat
              </button>
              <button 
                className="action-btn send"
                onClick={() => handleButtonClick(selectedButton)}
                disabled={!selectedButton || !selectedRemote || !isButtonSaved(selectedButton)}
              >
                📤 Sinyal Gönder
              </button>
            </div>
          </section>

          {/* Show Signal Section */}
          <section style={{ marginTop: '20px' }}>
            <h3 className="section-title" style={{ fontSize: '14px' }}>
              Yakalanan Sinyali Göster
            </h3>
            <button 
              className="action-btn"
              onClick={() => {
                if (selectedButton && buttons[selectedButton]) {
                  const data = buttons[selectedButton];
                  alert(JSON.stringify(data, null, 2));
                } else {
                  alert('Lütfen kaydedilmiş bir tuş seçin');
                }
              }}
            >
              Göster
            </button>
          </section>

          {/* Lock Panel */}
          <LockPanel
            deviceLocked={deviceLocked}
            morseInput={morseInput}
            onUnlock={unlock}
            onLock={lock}
            lastActivity={lastActivity}
          />
        </div>

        {/* Center Panel - Saved Buttons */}
        <div className="center-panel">
          <SavedButtonsPanel
            remoteName={getRemoteName()}
            buttons={buttons}
            selectedButton={selectedButton}
            onDeleteButton={handleDeleteButton}
            onButtonSelect={handleButtonSelect}
          />
        </div>

        {/* Right Panel - Remote Controller */}
        <div className="right-panel">
          <RemoteController
            remoteName={getRemoteName()}
            selectedButton={selectedButton}
            savedButtons={buttons}
            onButtonClick={handleButtonClick}
            onButtonSelect={handleButtonSelect}
          />
        </div>
      </main>
      )}

      {/* Status Bar - Sadece kilit açıksa göster */}
      {!deviceLocked && (
      <StatusBar
        selectedRemote={selectedRemote}
        remoteName={getRemoteName()}
        selectedButton={selectedButton}
        isConnected={isConnected}
      />
      )}

      {/* Modals */}
      {showAuthModal && !user && (
        <AuthModal
          onLogin={handleLogin}
          onRegister={handleRegister}
          onClose={() => setShowAuthModal(false)}
          error={authError}
        />
      )}

      {showAddRemoteModal && (
        <AddRemoteModal
          onClose={() => setShowAddRemoteModal(false)}
          onAdd={handleAddRemote}
        />
      )}

      {isLearning && (
        <LearningOverlay
          buttonName={learningButton}
          learningStatus={learningStatus}
          onCancel={cancelLearning}
        />
      )}
    </div>
  );
}

export default App;
