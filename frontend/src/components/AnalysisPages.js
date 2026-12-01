import React from 'react';
import { FiArrowUpRight, FiCheckCircle, FiClock, FiFilm, FiInfo } from 'react-icons/fi';
import Charts from './Charts';
import StatsCards from './StatsCards';
import VideoPlayer from './VideoPlayer';
import './AnalysisPages.css';

function PageHeading({ eyebrow, title, description }) {
  return (
    <header className="content-page-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

function EmptyAnalysis({ title, description }) {
  return (
    <div className="page-empty-state">
      <FiInfo />
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export function AnalysisPage({ results, processedVideo }) {
  if (!results) {
    return <><PageHeading eyebrow="ANALYSIS" title="Traffic analysis" description="Detection output and video-level traffic signals." /><EmptyAnalysis title="No selected analysis" description="Upload a video to generate an analysis." /></>;
  }

  return (
    <div className="content-page">
      <PageHeading eyebrow="ANALYSIS" title="Traffic analysis" description="Detection output and video-level traffic signals." />
      <StatsCards results={results} />
      <section className="analysis-metadata">
        <div><span>Source video</span><strong>{results.original_filename || 'Uploaded video'}</strong></div>
        <div><span>Frame size</span><strong>{results.resolution || '—'}</strong></div>
        <div><span>Frame rate</span><strong>{results.fps || '—'} FPS</strong></div>
        <div><span>Frames analyzed</span><strong>{results.processed_frames || results.total_frames || 0}</strong></div>
      </section>
      {processedVideo && <section className="content-section"><div className="section-heading"><div><p className="eyebrow">ANNOTATED OUTPUT</p><h2 className="section-title">Detected vehicles</h2></div><span className="inline-status"><FiCheckCircle /> Analysis complete</span></div><VideoPlayer filename={processedVideo} /></section>}
      <section className="content-section"><p className="eyebrow">BREAKDOWN</p><h2 className="section-title">Traffic composition</h2><Charts results={results} /></section>
    </div>
  );
}

export function ClassificationPage({ results }) {
  return (
    <div className="content-page">
      <PageHeading eyebrow="VEHICLES" title="Vehicle classification" description="Unique tracked detections grouped by the pretrained model's supported classes." />
      {results ? <><div className="classification-total"><span>Total tracked vehicles</span><strong>{results.total_vehicles || 0}</strong><span>across {results.processed_frames || results.total_frames || 0} analyzed frames</span></div><Charts results={results} /><p className="model-note"><FiInfo /> YOLOv8n uses COCO labels: bicycle, car, motorcycle, bus and truck. Auto-rickshaws and other unsupported classes are not counted.</p></> : <EmptyAnalysis title="Classification is waiting for video" description="Vehicle counts will appear here after a video is processed." />}
    </div>
  );
}

export function DensityPage({ results }) {
  const congestion = Math.round((results?.congestion_level || 0) * 100);
  const status = results?.congestion_status || (congestion >= 67 ? 'Heavy congestion' : congestion >= 34 ? 'Moderate congestion' : 'Free-flow estimate');
  const densityClass = (results?.density || 'low').toLowerCase();

  return (
    <div className="content-page">
      <PageHeading eyebrow="ROAD CONDITIONS" title="Traffic density" description="A video-level estimate from tracked vehicles and sampled-frame detections." />
      {results ? <>
        <section className={`density-overview density-${densityClass}`}>
          <div className="density-reading"><span>Estimated density</span><strong>{results.density}</strong><span>{results.total_vehicles || 0} unique vehicles tracked</span></div>
          <div className="density-meter-wrap"><div className="meter-label"><span>Congestion indicator</span><strong>{congestion}%</strong></div><div className="density-meter"><span style={{ width: `${congestion}%` }} /></div><p>{status}</p></div>
        </section>
        <div className="density-facts">
          <div><span>Average detections / sampled frame</span><strong>{results.avg_vehicles_per_frame || 0}</strong></div>
          <div><span>Frames analyzed</span><strong>{results.processed_frames || results.total_frames || 0}</strong></div>
          <div><span>Video resolution</span><strong>{results.resolution || '—'}</strong></div>
        </div>
        <p className="model-note"><FiInfo /> LOW is fewer than 20 unique vehicles; MEDIUM begins at 20, and HIGH at 50. Bounding-box occupancy affects a density band only with sustained frame detections. It is an image-area proxy, not a road-surface mask. Congestion normalizes sampled-frame detections against 30.</p>
      </> : <EmptyAnalysis title="No density estimate yet" description="Upload and process a traffic video to calculate density and congestion indicators." />}
    </div>
  );
}

export function HistoryPage({ history, onSelectAnalysis }) {
  return (
    <div className="content-page">
      <PageHeading eyebrow="ARCHIVE" title="Analysis history" description="Previously processed videos and their saved results." />
      {history.length ? <div className="history-table-wrap"><table className="history-table"><thead><tr><th>Video</th><th>Analyzed</th><th>Vehicles</th><th>Density</th><th /></tr></thead><tbody>{history.map((item) => <tr key={item.processed_video}><td><span className="history-video"><FiFilm />{item.original_filename || item.processed_video}</span></td><td>{item.created_at ? new Date(item.created_at).toLocaleString() : '—'}</td><td>{item.total_vehicles ?? 0}</td><td><span className={`density-tag ${(item.density || 'low').toLowerCase()}`}>{item.density || '—'}</span></td><td><button className="table-action" onClick={() => onSelectAnalysis(item)} title="Open analysis" aria-label={`Open ${item.original_filename || 'analysis'}`}><FiArrowUpRight /></button></td></tr>)}</tbody></table></div> : <EmptyAnalysis title="No saved analyses" description="Completed video analyses will be retained here." />}
      <p className="history-retention"><FiClock /> Results are stored locally in the backend processed folder.</p>
    </div>
  );
}

export function SettingsPage({ apiStatus, configuration }) {
  const vehicleClasses = configuration?.supported_vehicles || ['Car', 'Motorcycle', 'Bus', 'Truck', 'Bicycle'];
  return (
    <div className="content-page">
      <PageHeading eyebrow="SYSTEM" title="Settings" description="Current detector and upload configuration for this local instance." />
      <section className="settings-section">
        <div className="settings-section-heading"><div><p className="eyebrow">RUNTIME</p><h2>Service configuration</h2></div><span className={`settings-status ${apiStatus}`}><span className="status-dot" />{apiStatus === 'online' ? 'Connected' : apiStatus === 'checking' ? 'Checking' : 'Unavailable'}</span></div>
        <div className="settings-grid">
          <div><span>Detection model</span><strong>{configuration?.model || 'YOLOv8n · COCO pretrained'}</strong></div>
          <div><span>Confidence threshold</span><strong>{configuration?.confidence ?? 0.4}</strong></div>
          <div><span>Frame sampling</span><strong>Every {configuration?.frame_stride || 3}rd frame</strong></div>
          <div><span>Upload limit</span><strong>{configuration?.max_upload_mb || 500} MB</strong></div>
          <div><span>Accepted formats</span><strong>{(configuration?.formats || ['MP4', 'AVI']).join(', ')}</strong></div>
        </div>
      </section>
      <section className="settings-section"><div className="settings-section-heading"><div><p className="eyebrow">MODEL SCOPE</p><h2>Supported vehicle classes</h2></div></div><div className="supported-classes">{vehicleClasses.map((name) => <span key={name}>{name}</span>)}</div><p className="model-note"><FiInfo /> The pretrained COCO weights do not include auto-rickshaw detection. Add a custom-trained model before enabling additional classes.</p></section>
    </div>
  );
}