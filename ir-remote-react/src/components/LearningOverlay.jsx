import React, { useEffect, useState } from 'react';

const LearningOverlay = ({ buttonName, learningStatus, onCancel }) => {
  const [timeLeft, setTimeLeft] = useState(15);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Durum mesajını belirle
  const getStatusMessage = () => {
    if (learningStatus === 'success') {
      return { text: '✅ Sinyal Başarıyla Kaydedildi!', color: '#4ade80' };
    }
    if (learningStatus === 'failed') {
      return { text: '❌ Sinyal Alınamadı!', color: '#ef4444' };
    }
    return { text: `Kalan süre: ${timeLeft} saniye`, color: '#4ade80' };
  };

  const status = getStatusMessage();

  return (
    <div className="learning-overlay">
      <div className="learning-content">
        <h2 className="learning-title">
          {learningStatus === 'success' ? '✅ Başarılı' : learningStatus === 'failed' ? '❌ Başarısız' : '📡 Sinyal Bekleniyor'}
        </h2>
        <div className="learning-button-name">{buttonName}</div>
        
        {learningStatus === 'waiting' && (
          <div className="learning-progress">
            <div className="learning-progress-fill"></div>
          </div>
        )}
        
        {learningStatus === 'waiting' && (
          <p className="learning-text">
            Lütfen kumandanızın "{buttonName}" tuşuna basın
          </p>
        )}
        
        <p className="learning-text" style={{ marginTop: '10px', color: status.color, fontSize: '18px', fontWeight: 'bold' }}>
          {status.text}
        </p>

        {learningStatus === 'waiting' && (
          <button 
            className="modal-btn cancel" 
            onClick={onCancel}
            style={{ marginTop: '30px' }}
          >
            İptal
          </button>
        )}
      </div>
    </div>
  );
};

export default LearningOverlay;
