import React, { useState } from 'react';

const Navbar = ({ user, onLogout, onShowAuth }) => {
  const [showUserMenu, setShowUserMenu] = useState(false);

  const getInitials = (email) => {
    if (!email) return '?';
    return email.charAt(0).toUpperCase();
  };

  return (
    <nav className="navbar">
      {/* Logo */}
      <div className="logo-container">
        <svg className="logo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
        <span className="logo-text">IR Kumanda Kopyalama</span>
      </div>

      {/* Navigation Links */}
      <div className="nav-links">
        <button className="nav-link active">Home</button>
        <button className="nav-link">
          Services
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <button className="nav-link">Forum</button>
        <button className="nav-link">Contact us</button>
      </div>

      {/* User Section */}
      <div className="user-section">
        <svg className="notification-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        <div className="user-dropdown">
          <div 
            className="user-avatar" 
            onClick={() => user ? setShowUserMenu(!showUserMenu) : onShowAuth()}
          >
            {user ? getInitials(user.email) : '?'}
          </div>
          
          {showUserMenu && user && (
            <div className="user-dropdown-menu">
              <div className="user-dropdown-item" style={{ fontSize: '12px', color: '#888' }}>
                {user.email}
              </div>
              <div className="user-dropdown-item" onClick={onLogout}>
                Çıkış Yap
              </div>
            </div>
          )}
        </div>

        <svg style={{ width: 20, height: 20, cursor: 'pointer' }} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </div>
    </nav>
  );
};

export default Navbar;
