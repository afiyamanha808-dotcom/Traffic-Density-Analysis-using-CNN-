import React from 'react';
import {
  FiActivity,
  FiBarChart2,
  FiClock,
  FiFileText,
  FiLayers,
  FiMap,
  FiMenu,
  FiSettings,
  FiUpload,
  FiX,
} from 'react-icons/fi';
import './Sidebar.css';

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: <FiActivity /> },
  { id: 'upload', label: 'Upload video', icon: <FiUpload /> },
  { id: 'analysis', label: 'Traffic analysis', icon: <FiMap /> },
  { id: 'classification', label: 'Classification', icon: <FiLayers /> },
  { id: 'density', label: 'Traffic density', icon: <FiBarChart2 /> },
  { id: 'reports', label: 'Reports', icon: <FiFileText /> },
  { id: 'history', label: 'History', icon: <FiClock /> },
  { id: 'settings', label: 'Settings', icon: <FiSettings /> },
];

function Sidebar({ activePage, onNavigate, isOpen, onToggle }) {
  return (
    <>
      {/* Mobile toggle */}
      <button className="sidebar-mobile-toggle" onClick={onToggle} aria-label={isOpen ? 'Close navigation' : 'Open navigation'}>
        {isOpen ? <FiX size={22} /> : <FiMenu size={22} />}
      </button>

      {/* Overlay for mobile */}
      {isOpen && <div className="sidebar-overlay" onClick={onToggle} />}

      <aside className={`sidebar ${isOpen ? 'open' : 'collapsed'}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <span className="logo-icon">TA</span>
            {isOpen && <span className="logo-text">TrafficAI</span>}
          </div>
        </div>

        <nav className="sidebar-nav">
          {isOpen && <p className="nav-caption">WORKSPACE</p>}
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              aria-current={activePage === item.id ? 'page' : undefined}
              onClick={() => {
                onNavigate(item.id);
                if (window.innerWidth <= 768) onToggle();
              }}
              title={item.label}
            >
              <span className="nav-icon">{item.icon}</span>
              {isOpen && <span className="nav-label">{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          {isOpen && (
            <div className="footer-info">
              <span className="footer-model-dot" />
              <div>
                <p className="footer-title">YOLOv8n · COCO</p>
                <p className="footer-sub">5 vehicle classes</p>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
