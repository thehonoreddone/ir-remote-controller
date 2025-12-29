import React from 'react';

const StatusBar = ({ 
  selectedRemote, 
  remoteName, 
  selectedButton,
  isConnected 
}) => {
  return (
    <div className="status-bar">
      {/* Remote Status */}
      <div className="status-item">
        <div className="status-dot" style={{ background: selectedRemote ? '#4ade80' : '#888' }}></div>
        <div className="status-card">
          <span className="status-card-text">
            {selectedRemote ? `${remoteName} Seçildi` : 'Kumanda Seçilmedi'}
          </span>
        </div>
      </div>

      {/* Button Status */}
      <div className="status-item">
        <div className="status-dot" style={{ background: selectedButton ? '#4ade80' : '#888' }}></div>
        <div className="status-card">
          <span className="status-card-text">
            {selectedButton ? `${selectedButton} Tuşu Atanıldı` : 'Tuş Seçilmedi'}
          </span>
        </div>
      </div>

      {/* Connection Indicator */}
      <div className="status-indicator" style={{ 
        background: isConnected ? '#4ade80' : '#ff4444' 
      }}></div>
    </div>
  );
};

export default StatusBar;
