import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FiDownload, FiEdit3, FiInfo, FiSave } from 'react-icons/fi';
import { getAnalysisById, getReportUrl, getVideoUrl, updateAnalysis } from '../services/api';
import { VEHICLE_CATEGORIES, VEHICLE_DISPLAY } from '../services/trafficData';
import { useAuth } from '../context/AuthContext';
import TrafficCharts from '../components/TrafficCharts';
import '../components/Portal.css';
import './AnalysisResultPage.css';

function formatDate(value) {
  if (!value) return 'Not recorded';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

export default function AnalysisResultPage() {
  const { analysisId } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [analysis, setAnalysis] = useState(null);
  const [draft, setDraft] = useState({});
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let mounted = true;
    getAnalysisById(analysisId)
      .then((record) => { if (mounted) { setAnalysis(record); setDraft(Object.fromEntries(VEHICLE_CATEGORIES.map((category) => [category, record.vehicle_counts?.[category] ?? '']))); } })
      .catch((requestError) => mounted && setError(requestError.response?.data?.error || 'Could not load this analysis.'));
    return () => { mounted = false; };
  }, [analysisId]);

  const saveCorrections = async (event) => {
    event.preventDefault();
    const counts = {};
    for (const category of VEHICLE_CATEGORIES) {
      const value = draft[category];
      if (value === '' && analysis.vehicle_counts?.[category] === null) {
        counts[category] = null;
        continue;
      }
      if (value === '' || !Number.isInteger(Number(value)) || Number(value) < 0) {
        setError(`Enter a whole-number count for ${VEHICLE_DISPLAY[category]}.`);
        return;
      }
      counts[category] = Number(value);
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const updated = await updateAnalysis(analysisId, counts);
      setAnalysis(updated);
      setDraft(counts);
      setEditing(false);
      setMessage('Manual corrections saved. This record is marked as admin-corrected.');
    } catch (requestError) { setError(requestError.response?.data?.error || 'Could not save corrections.'); }
    finally { setBusy(false); }
  };

  if (error && !analysis) return <div className="portal-page"><div className="form-error" role="alert">{error}</div><Link className="secondary-button" to={`/${user?.role}/history`}>Return to history</Link></div>;
  if (!analysis) return <div className="loading-panel">Loading analysis…</div>;

  const counts = analysis.vehicle_counts || {};
  return (
    <div className="portal-page">
      <header className="portal-page-head"><div><p className="portal-eyebrow">SAVED ANALYSIS · {analysis.admin_corrected ? 'ADMIN CORRECTED' : analysis.model_mode || 'MODEL OUTPUT'}</p><h1>{analysis.original_filename || 'Traffic video analysis'}</h1><p>{analysis.location || 'Unknown location'} · {analysis.travel_direction || 'Direction not recorded'}</p></div><div className="portal-actions"><a className="secondary-button" href={getReportUrl(analysis.processed_video, 'pdf')}><FiDownload /> PDF report</a>{isAdmin && !editing && <button className="primary-button" onClick={() => { setEditing(true); setError(''); }}><FiEdit3 /> Correct counts</button>}</div></header>
      {error && <div className="form-error" role="alert">{error}</div>}{message && <div className="form-success">{message}</div>}
      <div className="metric-grid analysis-metric-grid"><div className="metric-card"><div className="metric-top">Total supported vehicles</div><div className="metric-value">{analysis.total_vehicles ?? '—'}</div><div className="metric-note">Unique ByteTrack IDs in this video</div></div><div className="metric-card"><div className="metric-top">Traffic density estimate</div><div className="metric-value">{analysis.density || '—'}</div><div className="metric-note">Video-level count and box-occupancy proxy</div></div><div className="metric-card"><div className="metric-top">Average speed</div><div className="metric-value">{analysis.average_speed_kmh == null ? '—' : `${analysis.average_speed_kmh} km/h`}</div><div className="metric-note">{analysis.speed_status || 'Camera calibration required'}</div></div><div className="metric-card"><div className="metric-top">Analysis completed</div><div className="analysis-date-value">{formatDate(analysis.analysis_completed_at)}</div><div className="metric-note">Recorded {formatDate(analysis.recorded_at)}</div></div></div>
      <section className="panel analysis-result-video"><div className="panel-heading"><div><h2>Processed video</h2><p>H.264 output with detected vehicle boxes and ByteTrack IDs</p></div></div>{analysis.processed_video ? <video src={getVideoUrl(analysis.processed_video)} controls preload="metadata" /> : <div className="empty-panel"><strong>Processed video unavailable</strong></div>}</section>
      <div className="result-grid">
        <section className="panel"><div className="panel-heading"><div><h2>Seven vehicle categories</h2><p>Unavailable model classes are not interpreted as zero detections.</p></div></div>{editing ? <form className="count-edit-form" onSubmit={saveCorrections}>{VEHICLE_CATEGORIES.map((category) => <label className="field" key={category}><span>{VEHICLE_DISPLAY[category]} {counts[category] == null && <em>leave blank unless manually verified</em>}</span><input type="number" min="0" step="1" value={draft[category]} onChange={(event) => setDraft({ ...draft, [category]: event.target.value })} /></label>)}<div className="table-actions"><button className="primary-button" type="submit" disabled={busy}><FiSave /> {busy ? 'Saving…' : 'Save corrections'}</button><button className="secondary-button" type="button" onClick={() => { setEditing(false); setError(''); }}>Cancel</button></div></form> : <div className="vehicle-count-list">{VEHICLE_CATEGORIES.map((category) => <div className="vehicle-count-row" key={category}><span>{VEHICLE_DISPLAY[category]} {counts[category] == null && <small className="unsupported-label">Not supported by current model</small>}</span><strong>{counts[category] == null ? 'Not supported' : counts[category]}</strong></div>)}</div>}<p className="model-disclosure"><FiInfo /> Mode: {analysis.model_mode || 'unknown'}. COCO-pretrained YOLO supports five vehicle classes. A trained seven-class detector and compatible custom CNN are required for auto-rickshaw and van detections.</p></section>
        <section className="panel"><div className="panel-heading"><div><h2>Traffic alert</h2><p>Based on this recording only</p></div></div><div className={`analysis-alert ${(analysis.density || '').toLowerCase()}`}>{analysis.traffic_alert || (analysis.density === 'HIGH' ? 'HIGH density observed in this recorded video.' : analysis.density === 'MEDIUM' ? 'MEDIUM density observed in this recorded video.' : analysis.density === 'LOW' ? 'LOW density observed in this recorded video.' : 'Density unavailable.')}</div><dl className="analysis-detail-list"><div><dt>Recording date/time</dt><dd>{formatDate(analysis.recorded_at)}</dd></div><div><dt>Analysis completion</dt><dd>{formatDate(analysis.analysis_completed_at)}</dd></div><div><dt>Resolution</dt><dd>{analysis.resolution || '—'}</dd></div><div><dt>Frames processed</dt><dd>{analysis.processed_frames ?? '—'} of {analysis.total_frames ?? '—'}</dd></div><div><dt>Occupancy proxy</dt><dd>{analysis.occupancy_ratio == null ? 'Unavailable' : `${(analysis.occupancy_ratio * 100).toFixed(1)}%`}</dd></div></dl></section>
      </div>
      <section className="panel"><div className="panel-heading"><div><h2>Vehicle distribution</h2><p>Saved category counts for this video</p></div></div><TrafficCharts analyses={[analysis]} /></section>
    </div>
  );
}
