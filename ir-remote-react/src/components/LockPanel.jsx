import React, { useState, useEffect } from 'react';

const LOCK_TIMEOUT = 120000; // 2 dakika

const LockPanel = ({ deviceLocked, morseInput, onUnlock, onLock, lastActivity, fullScreen = false }) => {
  const [remainingTime, setRemainingTime] = useState(LOCK_TIMEOUT);

  // Timeout countdown
  useEffect(() => {
    if (deviceLocked) {
      setRemainingTime(LOCK_TIMEOUT);
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const elapsed = lastActivity ? now - lastActivity : 0;
      const remaining = Math.max(0, LOCK_TIMEOUT - elapsed);
      setRemainingTime(remaining);
    }, 1000);

    return () => clearInterval(interval);
  }, [deviceLocked, lastActivity]);

  const formatTime = (ms) => {
    const seconds = Math.ceil(ms / 1000);
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const progressPercent = ((LOCK_TIMEOUT - remainingTime) / LOCK_TIMEOUT) * 100;

  // Tam ekran kilit ekranı
  if (fullScreen && deviceLocked) {
    return (
      <div className="fullscreen-lock">
        <div className="fullscreen-lock-content">
          <div className="lock-icon-big">🔒</div>
          <h1 className="lock-title-big">Sistem Kilitli</h1>
          <p className="lock-subtitle">Devam etmek için kilidi açın</p>
          
          <button className="unlock-btn-big" onClick={onUnlock}>
            🔓 Kilidi Aç
          </button>
          
          <p className="lock-hint">Cihazınızdaki BOOT butonuna basarak da kilidi açabilirsiniz</p>
        </div>
      </div>
    );
  }

  return (
    <div className="lock-panel">
      <h3 className="lock-title">
        {deviceLocked ? '🔒' : '🔓'} Kilit Durumu
      </h3>

      <div className={`lock-status ${deviceLocked ? 'locked' : 'unlocked'}`}>
        <span className="lock-icon">{deviceLocked ? '🔒' : '🔓'}</span>
        <span className="lock-text">
          {deviceLocked ? 'Cihaz Kilitli' : 'Cihaz Açık'}
        </span>
      </div>

      {/* Timeout Bar - Only show when unlocked */}
      {!deviceLocked && (
        <div className="timeout-section">
          <div className="timeout-header">
            <span>Otomatik Kilit</span>
            <span className="timeout-time">{formatTime(remainingTime)}</span>
          </div>
          <div className="timeout-bar">
            <div 
              className="timeout-progress" 
              style={{ width: `${100 - progressPercent}%` }}
            />
          </div>
          <div className="timeout-info">
            2 dakika işlemsizlikte otomatik kilitlenir
          </div>
        </div>
      )}

      {/* Lock/Unlock Buttons */}
      <div className="lock-actions">
        {deviceLocked ? (
          <button className="lock-btn unlock" onClick={onUnlock}>
            🔓 Kilidi Aç
          </button>
        ) : (
          <button className="lock-btn lock" onClick={onLock}>
            🔒 Kilitle
          </button>
        )}
      </div>
    </div>
  );
};

export default LockPanel;
