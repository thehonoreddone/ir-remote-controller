import React, { useState } from 'react';

const RemoteSelector = ({ 
  remotes = {}, 
  selectedRemote, 
  onSelectRemote, 
  onAddRemote 
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const getSelectedRemoteName = () => {
    if (!selectedRemote) return 'Kumanda seçin...';
    const remote = remotes[selectedRemote];
    return remote?.name || selectedRemote;
  };

  return (
    <div className="remote-select-container">
      <div className="remote-dropdown">
        <button 
          className="remote-dropdown-button"
          onClick={() => setIsOpen(!isOpen)}
        >
          <span>{getSelectedRemoteName()}</span>
          <svg 
            width="20" 
            height="20" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2"
            style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>

        {isOpen && (
          <div className="remote-dropdown-menu">
            {Object.keys(remotes).length === 0 ? (
              <div className="remote-dropdown-item" style={{ color: '#888' }}>
                Henüz kumanda yok
              </div>
            ) : (
              Object.entries(remotes).map(([id, data]) => (
                <div 
                  key={id}
                  className="remote-dropdown-item"
                  onClick={() => {
                    onSelectRemote(id);
                    setIsOpen(false);
                  }}
                  style={{ 
                    background: selectedRemote === id ? '#3a3a3a' : 'transparent'
                  }}
                >
                  {data.name || id}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <button className="add-remote-btn" onClick={onAddRemote}>
        + Yeni Kumanda
      </button>
    </div>
  );
};

export default RemoteSelector;
