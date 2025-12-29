import React from 'react';

const RemoteController = ({ 
  remoteName = 'Kumanda İsmi', 
  selectedButton, 
  savedButtons = {},
  onButtonClick,
  onButtonSelect 
}) => {
  
  // Kumanda üzerindeki tüm butonlar
  const allButtons = [
    // Numara tuşları
    { id: '1', label: '1', type: 'number' },
    { id: '2', label: '2', type: 'number' },
    { id: '3', label: '3', type: 'number' },
    { id: '4', label: '4', type: 'number' },
    { id: '5', label: '5', type: 'number' },
    { id: '6', label: '6', type: 'number' },
    { id: '7', label: '7', type: 'number' },
    { id: '8', label: '8', type: 'number' },
    { id: '9', label: '9', type: 'number' },
    // Kontrol tuşları
    { id: 'POWER', label: '', type: 'power' },
    { id: 'CH+', label: '+', type: 'channel-up' },
    { id: 'CH-', label: '-', type: 'channel-down' },
    { id: 'VOL+', label: '+', type: 'volume-up' },
    { id: 'VOL-', label: '-', type: 'volume-down' },
    { id: 'MENU', label: 'MENU', type: 'menu' },
    { id: 'INFO', label: 'INFO', type: 'info' },
    // D-Pad
    { id: 'UP', label: '▲', type: 'dpad' },
    { id: 'DOWN', label: '▼', type: 'dpad' },
    { id: 'LEFT', label: '◄', type: 'dpad' },
    { id: 'RIGHT', label: '►', type: 'dpad' },
    { id: 'OK', label: 'OK', type: 'ok' },
    // Fonksiyon tuşları
    { id: 'BACK', label: 'BACK', type: 'function' },
    { id: 'EXIT', label: 'EXIT', type: 'function' },
    { id: 'MUTE', label: '🔇', type: 'mute' },
    // Alt tuşlar
    { id: 'MEDIA', label: 'Media', type: 'bottom' },
    { id: 'SOURCE', label: 'Source', type: 'bottom' },
    { id: '?', label: '?', type: 'bottom' },
    // Media kontrolleri
    { id: 'REWIND', label: '⏪', type: 'media' },
    { id: 'STOP', label: '⏹', type: 'media' },
    { id: 'PLAY', label: '⏯', type: 'media' },
    { id: 'FORWARD', label: '⏩', type: 'media' },
  ];

  const isButtonSaved = (buttonId) => {
    const buttonData = savedButtons[buttonId];
    return buttonData && ((buttonData.raw && buttonData.raw.length > 0) || buttonData.value);
  };

  const handleButtonClick = (buttonId) => {
    if (onButtonSelect) {
      onButtonSelect(buttonId);
    }
    // Send signal on click if button is saved
    if (onButtonClick && isButtonSaved(buttonId)) {
      onButtonClick(buttonId);
    }
  };

  const getButtonClass = (buttonId) => {
    let classes = 'remote-btn';
    if (selectedButton === buttonId) {
      classes += ' selected';
    }
    // Removed 'saved' class - no more checkmark indicator
    return classes;
  };

  return (
    <div className="remote-controller">
      {/* Yan buton (volume/channel) */}
      <div className="remote-side-button"></div>

      {/* Power Section */}
      <div className="power-section">
        <div className="ir-led"></div>
        <button 
          className={`power-btn ${getButtonClass('POWER')}`}
          onClick={() => handleButtonClick('POWER')}
          style={{ background: 'transparent' }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="1.5">
            <circle cx="12" cy="12" r="9" />
            <line x1="12" y1="3" x2="12" y2="9" />
          </svg>
        </button>
      </div>

      {/* Number Pad */}
      <div className="number-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(num => (
          <button
            key={num}
            className={`${getButtonClass(num)} round number-btn`}
            onClick={() => handleButtonClick(num)}
          >
            {num}
          </button>
        ))}
      </div>

      {/* Control Section - CH, MENU/INFO, VOL */}
      <div className="control-section">
        {/* Channel */}
        <div className="plus-minus-btn" style={{ cursor: 'default' }}>
          <button 
            className={getButtonClass('CH+')}
            onClick={() => handleButtonClick('CH+')}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              color: '#cdcdcd',
              fontSize: '24px',
              cursor: 'pointer',
              padding: '5px'
            }}
          >
            +
          </button>
          <span className="label-text">CH</span>
          <button 
            className={getButtonClass('CH-')}
            onClick={() => handleButtonClick('CH-')}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              color: '#cdcdcd',
              fontSize: '24px',
              cursor: 'pointer',
              padding: '5px'
            }}
          >
            −
          </button>
        </div>

        {/* Menu & Info */}
        <div className="menu-info-section">
          <button 
            className={`${getButtonClass('MENU')} round`}
            onClick={() => handleButtonClick('MENU')}
            style={{ fontSize: '16px' }}
          >
            MENU
          </button>
          <button 
            className={`${getButtonClass('INFO')} round`}
            onClick={() => handleButtonClick('INFO')}
            style={{ fontSize: '16px' }}
          >
            INFO
          </button>
        </div>

        {/* Volume */}
        <div className="plus-minus-btn" style={{ cursor: 'default' }}>
          <button 
            className={getButtonClass('VOL+')}
            onClick={() => handleButtonClick('VOL+')}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              color: '#cdcdcd',
              fontSize: '24px',
              cursor: 'pointer',
              padding: '5px'
            }}
          >
            +
          </button>
          <span className="label-text">VOL</span>
          <button 
            className={getButtonClass('VOL-')}
            onClick={() => handleButtonClick('VOL-')}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              color: '#cdcdcd',
              fontSize: '24px',
              cursor: 'pointer',
              padding: '5px'
            }}
          >
            −
          </button>
        </div>
      </div>

      {/* D-Pad */}
      <div className="dpad-container">
        <button 
          className={`dpad-arrow up ${selectedButton === 'UP' ? 'selected' : ''}`}
          onClick={() => handleButtonClick('UP')}
        />
        <button 
          className={`dpad-arrow down ${selectedButton === 'DOWN' ? 'selected' : ''}`}
          onClick={() => handleButtonClick('DOWN')}
        />
        <button 
          className={`dpad-arrow left ${selectedButton === 'LEFT' ? 'selected' : ''}`}
          onClick={() => handleButtonClick('LEFT')}
        />
        <button 
          className={`dpad-arrow right ${selectedButton === 'RIGHT' ? 'selected' : ''}`}
          onClick={() => handleButtonClick('RIGHT')}
        />
        <button 
          className={`dpad-center ${selectedButton === 'OK' ? 'selected' : ''}`}
          onClick={() => handleButtonClick('OK')}
        >
          OK
        </button>
      </div>

      {/* Function Row - BACK, MUTE, EXIT */}
      <div className="function-row">
        <button 
          className={`${getButtonClass('BACK')} round`}
          onClick={() => handleButtonClick('BACK')}
          style={{ fontSize: '20px' }}
        >
          BACK
        </button>
        <button 
          className={`${getButtonClass('MUTE')} round`}
          onClick={() => handleButtonClick('MUTE')}
          style={{ fontSize: '20px' }}
        >
          🔇
        </button>
        <button 
          className={`${getButtonClass('EXIT')} round`}
          onClick={() => handleButtonClick('EXIT')}
          style={{ fontSize: '20px' }}
        >
          EXIT
        </button>
      </div>

      {/* Bottom Section */}
      <div className="bottom-section">
        {/* Media, Source, ? */}
        <div className="bottom-row">
          <button 
            className={`${getButtonClass('MEDIA')} round`}
            onClick={() => handleButtonClick('MEDIA')}
            style={{ fontSize: '16px' }}
          >
            Media
          </button>
          <button 
            className={`${getButtonClass('SOURCE')} round`}
            onClick={() => handleButtonClick('SOURCE')}
            style={{ fontSize: '16px' }}
          >
            Source
          </button>
          <button 
            className={`${getButtonClass('?')} round`}
            onClick={() => handleButtonClick('?')}
            style={{ fontSize: '40px' }}
          >
            ?
          </button>
        </div>

        {/* Media Controls */}
        <div className="media-controls">
          <button 
            className={`${getButtonClass('REWIND')} round-sm`}
            onClick={() => handleButtonClick('REWIND')}
            style={{ fontSize: '14px' }}
          >
            ⏪
          </button>
          <button 
            className={`${getButtonClass('STOP')} round-sm`}
            onClick={() => handleButtonClick('STOP')}
            style={{ background: 'linear-gradient(180deg, #1C1C1B 0%, #191919 100%)' }}
          >
            <div style={{ 
              width: '14px', 
              height: '14px', 
              background: '#ED4141',
              border: '2px solid #ED4141'
            }}></div>
          </button>
          <button 
            className={`${getButtonClass('PLAY')} round-sm`}
            onClick={() => handleButtonClick('PLAY')}
            style={{ fontSize: '14px' }}
          >
            ⏯
          </button>
          <button 
            className={`${getButtonClass('FORWARD')} round-sm`}
            onClick={() => handleButtonClick('FORWARD')}
            style={{ fontSize: '14px' }}
          >
            ⏩
          </button>
        </div>
      </div>

      {/* Remote Name */}
      <div className="remote-name">
        {remoteName}
      </div>
    </div>
  );
};

export default RemoteController;
