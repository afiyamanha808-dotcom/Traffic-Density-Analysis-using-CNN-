import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  FiActivity,
  FiAlertTriangle,
  FiBarChart2,
  FiClock,
  FiFileText,
  FiMap,
  FiMenu,
  FiSettings,
  FiUpload,
  FiUsers,
  FiX,
} from 'react-icons/fi';
import './Portal.css';

const adminLinks = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: <FiActivity /> },
  { to: '/admin/upload', label: 'Video upload', icon: <FiUpload /> },
  { to: '/admin/history', label: 'Analysis history', icon: <FiClock /> },
  { to: '/admin/map', label: 'Traffic map', icon: <FiMap /> },
  { to: '/admin/users', label: 'User management', icon: <FiUsers /> },
  { to: '/admin/feedback', label: 'Feedback & complaints', icon: <FiAlertTriangle /> },
  { to: '/admin/settings', label: 'Model settings', icon: <FiSettings /> },
];

const userLinks = [
  { to: '/user/dashboard', label: 'Dashboard', icon: <FiActivity /> },
  { to: '/user/routes', label: 'Route planner', icon: <FiMap /> },
  { to: '/user/map', label: 'Traffic map', icon: <FiBarChart2 /> },
  { to: '/user/history', label: 'Traffic history', icon: <FiClock /> },
  { to: '/user/feedback', label: 'Feedback & complaints', icon: <FiFileText /> },
];

export default function PortalSidebar({ role }) {
  const [open, setOpen] = useState(false);
  const links = role === 'admin' ? adminLinks : userLinks;
  return (
    <>
      <button className="portal-menu-toggle" onClick={() => setOpen(!open)} aria-label={open ? 'Close navigation' : 'Open navigation'}>
        {open ? <FiX /> : <FiMenu />}
      </button>
      {open && <button className="portal-sidebar-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
      <aside className={`portal-sidebar ${open ? 'is-open' : ''}`}>
        <div className="portal-brand"><span className="brand-mark">ST</span><div><strong>Smart Traffic</strong><small>Analysis System</small></div></div>
        <p className="portal-nav-label">{role === 'admin' ? 'ADMINISTRATION' : 'TRAFFIC OVERVIEW'}</p>
        <nav className="portal-nav">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`} onClick={() => setOpen(false)}>
              <span>{link.icon}</span><span>{link.label}</span>
            </NavLink>
          ))}
        </nav>
        <footer className="portal-sidebar-footer"><span className="model-indicator" /><div><strong>Recorded-video analysis</strong><small>Historical, not live traffic</small></div></footer>
      </aside>
    </>
  );
}
