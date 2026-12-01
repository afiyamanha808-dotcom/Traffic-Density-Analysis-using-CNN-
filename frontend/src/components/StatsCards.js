import React from 'react';
import { FiTruck, FiActivity, FiAlertTriangle, FiLayers } from 'react-icons/fi';
import './StatsCards.css';

function StatsCards({ results }) {
  if (!results) return null;

  const { total_vehicles, density, congestion_level, avg_vehicles_per_frame } = results;

  const densityColor = {
    Low: '#10b981',
    Medium: '#f59e0b',
    High: '#ef4444',
  };

  const congestionPct = Math.round((congestion_level || 0) * 100);
  const congestionStatus = results.congestion_status || (
    congestionPct >= 67 ? 'Heavy congestion'
      : congestionPct >= 34 ? 'Moderate congestion'
      : 'Free-flow estimate'
  );

  const cards = [
    {
      title: 'Total Vehicles',
      value: total_vehicles,
      icon: <FiTruck />,
      gradient: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
      iconBg: 'rgba(59, 130, 246, 0.2)',
    },
    {
      title: 'Traffic Density',
      value: density,
      icon: <FiActivity />,
      gradient: `linear-gradient(135deg, ${densityColor[density] || '#3b82f6'}, ${densityColor[density] || '#1d4ed8'}88)`,
      iconBg: `${densityColor[density] || '#3b82f6'}33`,
    },
    {
      title: 'Congestion Level',
      value: `${congestionPct}%`,
      detail: congestionStatus,
      icon: <FiAlertTriangle />,
      gradient: congestionPct > 60
        ? 'linear-gradient(135deg, #ef4444, #dc2626)'
        : congestionPct > 30
        ? 'linear-gradient(135deg, #f59e0b, #d97706)'
        : 'linear-gradient(135deg, #10b981, #059669)',
      iconBg: congestionPct > 60 ? 'rgba(239,68,68,0.2)' : congestionPct > 30 ? 'rgba(245,158,11,0.2)' : 'rgba(16,185,129,0.2)',
    },
    {
      title: 'Avg Vehicles/Frame',
      value: avg_vehicles_per_frame || 0,
      icon: <FiLayers />,
      gradient: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
      iconBg: 'rgba(139, 92, 246, 0.2)',
    },
  ];

  return (
    <div className="stats-cards">
      {cards.map((card, idx) => (
        <div key={idx} className="stat-card">
          <div className="stat-card-inner">
            <div className="stat-icon-wrap" style={{ background: card.iconBg }}>
              {card.icon}
            </div>
            <div className="stat-info">
              <p className="stat-label">{card.title}</p>
              <h3 className="stat-value">{card.value}</h3>
              {card.detail && <p className="stat-detail">{card.detail}</p>}
            </div>
          </div>
          <div className="stat-bar" style={{ background: card.gradient }} />
        </div>
      ))}
    </div>
  );
}

export default StatsCards;
