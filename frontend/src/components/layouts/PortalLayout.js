import React, { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { FiLogOut } from 'react-icons/fi';
import PortalSidebar from '../PortalSidebar';
import { useAuth } from '../../context/AuthContext';
import { healthCheck } from '../../services/api';
import '../Portal.css';

export default function PortalLayout({ role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let mounted = true;
    const refresh = () => healthCheck().then((result) => mounted && setHealth(result)).catch(() => mounted && setHealth(null));
    refresh();
    const interval = window.setInterval(refresh, 30000);
    return () => { mounted = false; window.clearInterval(interval); };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="portal-shell">
      <PortalSidebar role={role} />
      <main className="portal-main">
        <header className="portal-topbar">
          <div className="portal-crumb"><span>{role === 'admin' ? 'CONTROL ROOM' : 'TRAFFIC INTELLIGENCE'}</span><strong>{role === 'admin' ? 'Admin workspace' : 'User workspace'}</strong></div>
          <div className="portal-userbar">
            <span className={`db-status ${health?.database === 'connected' ? 'online' : 'offline'}`}><i />{health?.database === 'connected' ? 'MongoDB connected' : 'Database unavailable'}</span>
            <span className="portal-user-name">{user?.name}</span>
            <button className="logout-button" onClick={handleLogout} title="Sign out" aria-label="Sign out"><FiLogOut /></button>
          </div>
        </header>
        <div className="portal-content"><Outlet /></div>
      </main>
    </div>
  );
}
