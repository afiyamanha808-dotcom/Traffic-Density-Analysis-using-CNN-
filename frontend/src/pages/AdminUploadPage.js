import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiAlertCircle, FiCheckCircle, FiFilm, FiPlay, FiUploadCloud } from 'react-icons/fi';
import { checkJobStatus, getAdminVideos, startVideoAnalysis, uploadAdminVideo } from '../services/api';
import { VEHICLE_CATEGORIES, VEHICLE_DISPLAY } from '../services/trafficData';
import '../components/Portal.css';
import './AdminUploadPage.css';

const directions = ['Northbound', 'Southbound', 'Eastbound', 'Westbound', 'Unknown'];

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function AdminUploadPage() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [location, setLocation] = useState('');
  const [recordingDate, setRecordingDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [recordingTime, setRecordingTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [direction, setDirection] = useState('Northbound');
  const [automatic, setAutomatic] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [liveResults, setLiveResults] = useState(null);
  const [status, setStatus] = useState('idle');
  const [videoId, setVideoId] = useState('');
  const [error, setError] = useState('');
  const [videos, setVideos] = useState([]);
  const [busyVideo, setBusyVideo] = useState('');

  useEffect(() => {
    if (!file) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const refreshVideos = async () => {
    try { setVideos(await getAdminVideos()); } catch (requestError) { setError(requestError.response?.data?.error || 'Could not load uploaded videos.'); }
  };

  useEffect(() => { refreshVideos(); }, []);

  const pollJob = async (id) => {
    const deadline = Date.now() + 10 * 60 * 1000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
      try {
        const job = await checkJobStatus(id);
        setProcessingProgress(job.progress || 0);
        if (job.live_results) setLiveResults(job.live_results);
        if (job.status === 'completed') {
          setStatus('completed');
          await refreshVideos();
          navigate(`/admin/analysis/${id}`);
          return;
        }
        if (job.status === 'error') throw new Error(job.error || 'Analysis failed.');
      } catch (pollError) {
        setStatus('error');
        setError(pollError.response?.data?.error || pollError.message || 'Lost connection to the analysis job.');
        await refreshVideos();
        return;
      }
    }
    setStatus('error');
    setError('Analysis timed out. The uploaded video remains saved and can be analyzed again.');
    await refreshVideos();
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!file) { setError('Choose an MP4 or AVI video.'); return; }
    if (file.size > 500 * 1024 * 1024) { setError('Maximum upload size is 500 MB.'); return; }
    setError(''); setStatus('uploading'); setUploadProgress(0);
    setLiveResults(null);
    try {
      const uploaded = await uploadAdminVideo(file, {
        location,
        recording_date: recordingDate,
        recording_time: recordingTime,
        travel_direction: direction,
        automatic_analysis: String(automatic),
      }, setUploadProgress);
      setVideoId(uploaded.video_id);
      await refreshVideos();
     if (uploaded.status === 'queued') {
  setStatus('processing');
  await pollJob(uploaded.job_id);
} else {
  setStatus('uploaded');
}
    } catch (requestError) {
      setStatus('error');
      setError(requestError.response?.data?.error || requestError.message || 'Could not upload the video.');
    }
  };

  const handleManualAnalysis = async (id) => {
    setBusyVideo(id); setError(''); setProcessingProgress(0);
    setLiveResults(null);
    try {
      await startVideoAnalysis(id);
      setVideoId(id); setStatus('processing');
      await pollJob(id);
    } catch (requestError) {
      setError(requestError.response?.data?.error || requestError.message || 'Could not start analysis.');
      await refreshVideos();
    } finally { setBusyVideo(''); }
  };

  const reset = () => {
    setFile(null); setStatus('idle'); setVideoId(''); setError(''); setUploadProgress(0); setProcessingProgress(0);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="portal-page">
      <header className="portal-page-head"><div><p className="portal-eyebrow">ADMIN · VIDEO INGESTION</p><h1>Upload a road recording</h1><p>Manually recorded videos only. Recording time is stored separately from analysis time.</p></div></header>
      {error && <div className="form-error" role="alert"><FiAlertCircle /> {error}</div>}
      <div className="upload-layout">
        <section className="panel upload-panel">
          <form className="portal-form" onSubmit={handleUpload}>
            <div className="form-grid">
              <label className="field">
  <span>Location</span>
  <input
    type="text"
    placeholder="Enter location (e.g. Silk Board)"
    value={location}
    onChange={(event) => setLocation(event.target.value)}
    required
  />
</label>
              <label className="field"><span>Travel direction</span><select value={direction} onChange={(event) => setDirection(event.target.value)}>{directions.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="field"><span>Recording date</span><input type="date" required value={recordingDate} onChange={(event) => setRecordingDate(event.target.value)} /></label>
              <label className="field"><span>Recording time</span><input type="time" required value={recordingTime} onChange={(event) => setRecordingTime(event.target.value)} /></label>
            </div>
            <div className="field">
              <span className="field-label">Video file</span>
              <div className={`upload-drop-area${file ? ' has-file' : ''}`} onClick={() => fileRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const dropped = event.dataTransfer.files[0]; if (dropped) setFile(dropped); }}>
                <input ref={fileRef} type="file" accept=".mp4,.avi,video/mp4,video/x-msvideo" onChange={(event) => setFile(event.target.files?.[0] || null)} />
                <FiUploadCloud /><strong>{file?.name || 'Drop a traffic recording here'}</strong><span>MP4 or AVI · maximum 500 MB</span>
                {!file && <button className="secondary-button" type="button" onClick={(event) => { event.stopPropagation(); fileRef.current?.click(); }}>Browse files</button>}
              </div>
            </div>
            {preview && <video className="admin-upload-preview" src={preview} controls muted />}
            {file && status === 'idle' && <div className="check-field"><input id="automatic-analysis" type="checkbox" checked={automatic} onChange={(event) => setAutomatic(event.target.checked)} /><label htmlFor="automatic-analysis">Start analysis automatically after upload</label></div>}
            {status === 'uploading' && <Progress title="Uploading video" value={uploadProgress} />}
            {status === 'processing' && <><Progress title="Analyzing sampled frames with YOLO + ByteTrack" value={processingProgress} />{liveResults && <div className="live-detection-preview"><strong>In-progress unique track counts</strong><span>Preliminary until analysis completes</span><div>{VEHICLE_CATEGORIES.map((category) => <div key={category}><span>{VEHICLE_DISPLAY[category]}</span><b>{liveResults.vehicle_counts?.[category] == null ? 'Not supported' : liveResults.vehicle_counts[category]}</b></div>)}</div></div>}</>}
            {status === 'completed' && <div className="form-success"><FiCheckCircle /> Analysis completed and saved.</div>}
            <div className="upload-form-actions">
              {status === 'idle' && <button className="primary-button" type="submit" disabled={!file}>Upload video</button>}
              {status === 'uploaded' && videoId && <button className="primary-button" type="button" onClick={() => handleManualAnalysis(videoId)}><FiPlay /> Start analysis</button>}
              {(status === 'error' || status === 'uploaded' || status === 'completed') && <button className="secondary-button" type="button" onClick={reset}>Choose another video</button>}
            </div>
          </form>
        </section>
        <aside className="panel upload-guidance"><h2>Recording details</h2><p>Video duration is read from the uploaded file. The recording date, time, location, and direction are supplied by the administrator.</p><div className="inline-note">The default COCO model supports five vehicle categories. Auto-rickshaws and vans remain unavailable until compatible trained detector weights are configured.</div><div className="upload-model-state"><span>Current mode</span><strong>Pretrained COCO demo</strong><small>Illustrative model capability, not a trained seven-class system</small></div></aside>
      </div>
      <section className="panel"><div className="panel-heading"><div><h2>Uploaded videos</h2><p>Stored in backend/uploads/videos/ with their recording metadata.</p></div><button className="secondary-button" type="button" onClick={refreshVideos}>Refresh</button></div>
        {videos.length ? <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>Filename</th><th>Location</th><th>Recorded</th><th>Direction</th><th>Duration</th><th>Status</th><th>Action</th></tr></thead><tbody>{videos.map((video) => <tr key={video.video_id}><td><strong>{video.original_filename}</strong></td><td>{video.location}</td><td>{video.recording_date} {video.recording_time}</td><td>{video.travel_direction}</td><td>{video.duration_seconds == null ? '—' : `${video.duration_seconds}s`}</td><td><span className="status-pill">{video.status}</span></td><td>{['uploaded', 'error'].includes(video.status) ? <button className="table-action" disabled={busyVideo === video.video_id} onClick={() => handleManualAnalysis(video.video_id)}>{busyVideo === video.video_id ? 'Starting…' : 'Start analysis'}</button> : video.status === 'completed' ? <button className="table-action" onClick={() => navigate(`/admin/analysis/${video.video_id}`)}>View results</button> : '—'}</td></tr>)}</tbody></table></div> : <div className="empty-panel"><strong>No uploaded videos</strong><p>Admin-uploaded road footage and its recording metadata will appear here.</p></div>}
      </section>
    </div>
  );
}

function Progress({ title, value }) {
  return <div className="upload-progress"><div><span>{title}</span><strong>{value}%</strong></div><div className="upload-progress-track"><span style={{ width: `${value}%` }} /></div></div>;
}
