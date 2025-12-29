import React, { useState } from 'react';

const AddRemoteModal = ({ onClose, onAdd }) => {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim() || !id.trim()) {
      setError('Lütfen kumanda adı ve ID girin');
      return;
    }

    const cleanId = id.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
    
    if (cleanId.length === 0) {
      setError('Geçerli bir kumanda ID girin');
      return;
    }

    onAdd(name.trim(), cleanId);
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h2 className="modal-title">Yeni Kumanda Ekle</h2>

        {error && (
          <div className="auth-error" style={{ marginBottom: '15px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <input
            type="text"
            className="modal-input"
            placeholder="Kumanda Adı (örn: Samsung TV)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            type="text"
            className="modal-input"
            placeholder="Kumanda ID (örn: samsung_tv)"
            value={id}
            onChange={(e) => setId(e.target.value)}
          />

          <div className="modal-buttons">
            <button type="button" className="modal-btn cancel" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="modal-btn confirm">
              Oluştur
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddRemoteModal;
