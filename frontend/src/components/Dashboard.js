import React from 'react';
import StatsCards from './StatsCards';
import Charts from './Charts';
import VideoPlayer from './VideoPlayer';
import { FiArrowUpRight, FiClock, FiFilm, FiUpload } from 'react-icons/fi';
import './Dashboard.css';

function Dashboard({ results, processedVideo, history = [], onNavigate, onSelectAnalysis }) {
  const counts = results?.vehicle_counts || {};

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1 className="dashboard-title">Traffic dashboard</h1>
          <p className="dashboard-subtitle">Vehicle activity across your analyzed footage.</p>
        </div>
        <div className="header-badge">
          <span className="badge-dot"></span>
          {results ? 'Latest analysis ready' : 'No analysis yet'}
        </div>
      </div>

      {!results ? (
        <div className="dashboard-empty">
          <div className="empty-icon"><FiFilm /></div>
          <h2>Your traffic workspace is ready</h2>
          <p>Upload a road video to create a detection summary, processed playback and report.</p>
          <button className="action-button" onClick={() => onNavigate('upload')}><FiUpload /> Upload a video</button>
        </div>
      ) : (
        <>
          <StatsCards results={results} />

          <section className="vehicle-strip" aria-label="Vehicle counts">
            {['Car', 'Motorcycle', 'Bus', 'Truck'].map((type) => (
              <div className="vehicle-total" key={type}>
                <span>{type}</span><strong>{counts[type] || 0}</strong>
              </div>
            ))}
          </section>

          <section className="video-summary">
            <div className="summary-icon"><FiFilm /></div>
            <div className="summary-main">
              <span className="summary-label">LATEST VIDEO</span>
              <strong>{results.original_filename || 'Uploaded traffic video'}</strong>
            </div>
            <div className="summary-meta"><span>{results.resolution || 'Resolution unavailable'}</span><span>{results.fps || '—'} FPS · {results.total_frames || 0} frames</span></div>
            <button className="icon-link" onClick={() => onNavigate('analysis')} aria-label="Open traffic analysis" title="Open traffic analysis"><FiArrowUpRight /></button>
          </section>

          <div className="dashboard-grid">
            <div className="dashboard-charts">
              <Charts results={results} />
            </div>
          </div>

          {processedVideo && (
            <div className="dashboard-video-section">
              <div className="section-heading"><div><h2 className="section-title">Processed footage</h2><p className="section-subtitle">YOLO vehicle detections and labels</p></div><button className="text-action" onClick={() => onNavigate('analysis')}>Open analysis <FiArrowUpRight /></button></div>
              <VideoPlayer filename={processedVideo} />
            </div>
          )}
        </>
      )}

      <section className="recent-section">
        <div className="section-heading">
          <div><p className="eyebrow">ACTIVITY</p><h2 className="section-title">Recent analyses</h2></div>
          <button className="text-action" onClick={() => onNavigate('history')}>View history <FiArrowUpRight /></button>
        </div>
        {history.length ? (
          <div className="recent-list">
            {history.slice(0, 4).map((item) => (
              <button className="recent-item" key={item.processed_video} onClick={() => onSelectAnalysis(item)}>
                <span className="recent-item-icon"><FiClock /></span>
                <span className="recent-item-name">{item.original_filename || item.processed_video}</span>
                <span className="recent-item-count">{item.total_vehicles || 0} vehicles</span>
                <span className="recent-item-density">{item.density || '—'} density</span>
                <FiArrowUpRight className="recent-arrow" />
              </button>
            ))}
          </div>
        ) : <p className="muted-copy">Completed analyses will appear here.</p>}
      </section>
    </div>
  );
}

export default Dashboard;
