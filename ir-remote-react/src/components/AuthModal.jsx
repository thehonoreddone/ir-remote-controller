import React, { useState } from 'react';

const AuthModal = ({ onLogin, onRegister, onClose, error }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setLocalError('');

    if (!email || !password) {
      setLocalError('Lütfen tüm alanları doldurun');
      return;
    }

    if (!isLogin) {
      if (password !== confirmPassword) {
        setLocalError('Şifreler eşleşmiyor');
        return;
      }
      if (password.length < 6) {
        setLocalError('Şifre en az 6 karakter olmalıdır');
        return;
      }
      onRegister(email, password);
    } else {
      onLogin(email, password);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h2 className="modal-title">
          {isLogin ? 'Giriş Yap' : 'Kayıt Ol'}
        </h2>

        {/* Tabs */}
        <div className="auth-tabs">
          <button 
            className={`auth-tab ${isLogin ? 'active' : ''}`}
            onClick={() => setIsLogin(true)}
          >
            Giriş
          </button>
          <button 
            className={`auth-tab ${!isLogin ? 'active' : ''}`}
            onClick={() => setIsLogin(false)}
          >
            Kayıt
          </button>
        </div>

        {/* Error */}
        {(error || localError) && (
          <div className="auth-error">
            {error || localError}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="auth-container">
          <input
            type="email"
            className="modal-input"
            placeholder="E-posta"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            className="modal-input"
            placeholder="Şifre"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {!isLogin && (
            <input
              type="password"
              className="modal-input"
              placeholder="Şifre Tekrar"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          )}

          <div className="modal-buttons">
            <button type="button" className="modal-btn cancel" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="modal-btn confirm">
              {isLogin ? 'Giriş Yap' : 'Kayıt Ol'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AuthModal;
