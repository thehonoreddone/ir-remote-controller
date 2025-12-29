import React from 'react';

const SavedButtonsPanel = ({ 
  remoteName = 'Kumanda', 
  buttons = {}, 
  selectedButton,
  onDeleteButton,
  onButtonSelect
}) => {
  // Kaydedilmiş tuşları filtrele
  const savedButtons = Object.entries(buttons).filter(([name, data]) => 
    (data.raw && data.raw.length > 0) || data.value
  );

  return (
    <div className="saved-buttons-panel">
      {/* Header */}
      <div className="panel-header">
        <span className="panel-header-text">
          {remoteName} Kumandasında Kaydedilen Tuşlar
        </span>
      </div>

      {/* Saved Buttons */}
      {savedButtons.length === 0 ? (
        <div className="empty-state" style={{ background: '#fff', borderRadius: '4px', border: '2px solid #000' }}>
          <div className="empty-state-icon" style={{ color: '#888' }}>📡</div>
          <div className="empty-state-text" style={{ color: '#666' }}>
            Henüz kaydedilmiş tuş yok
          </div>
        </div>
      ) : (
        savedButtons.map(([buttonName, buttonData]) => (
          <div 
            key={buttonName} 
            className={`saved-button-card ${selectedButton === buttonName ? 'selected' : ''}`}
            onClick={() => onButtonSelect && onButtonSelect(buttonName)}
          >
            <div className="saved-button-content">
              <span className="saved-button-name">{buttonName}</span>
              <span className="saved-button-status">✓ Kaydedildi</span>
            </div>
            <button 
              className="delete-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteButton(buttonName);
              }}
            >
              Kaydı Sil
            </button>
          </div>
        ))
      )}
    </div>
  );
};

export default SavedButtonsPanel;
