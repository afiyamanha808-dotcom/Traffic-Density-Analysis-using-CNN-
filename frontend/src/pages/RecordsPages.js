import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiDownload, FiRefreshCw, FiSearch, FiSend, FiUserCheck, FiUserX } from 'react-icons/fi';
import { createManagedUser, deleteUser, getAdminUsers, getAnalyses, getFeedback, getReportUrl, healthCheck, submitFeedback, updateFeedback, updateUser } from '../services/api';
import { VEHICLE_CATEGORIES } from '../services/trafficData';
import '../components/Portal.css';
import './RecordsPages.css';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function AnalysisHistoryPage({ role }) {
  const [analyses, setAnalyses] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = () => getAnalyses().then(setAnalyses).catch((requestError) => setError(requestError.response?.data?.error || 'Could not load analysis history.')).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);
  return <div className="portal-page">
    <header className="portal-page-head"><div><p className="portal-eyebrow">ARCHIVE</p><h1>{role === 'admin' ? 'Analysis history' : 'Traffic history'}</h1><p>Every record includes the original recording time and analysis completion time.</p></div><button className="secondary-button" onClick={load}><FiRefreshCw /> Refresh</button></header>
    {error && <div className="form-error" role="alert">{error}</div>}
    <section className="panel">{loading ? <div className="loading-panel">Loading MongoDB records…</div> : analyses.length ? <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>Video</th><th>Location</th><th>Recorded</th><th>Analyzed</th><th>Vehicles</th><th>Density</th><th>Report</th><th /></tr></thead><tbody>{analyses.map((record) => <tr key={record.analysis_id}><td><strong>{record.original_filename}</strong></td><td>{record.location}</td><td>{formatDate(record.recorded_at)}</td><td>{formatDate(record.analysis_completed_at)}</td><td>{record.total_vehicles ?? '—'}</td><td><span className={`status-pill ${(record.density || '').toLowerCase()}`}>{record.density || '—'}</span></td><td><a className="table-action-link" href={getReportUrl(record.processed_video, 'pdf')}><FiDownload /> PDF</a></td><td><Link className="table-action-link" to={`/${role}/analysis/${record.analysis_id}`}>Details</Link></td></tr>)}</tbody></table></div> : <div className="empty-panel"><strong>No analyses saved</strong><p>Completed videos and historical traffic observations will appear here.</p></div>}</section>
  </div>;
}

export function UserManagementPage() {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'user' });
  const [creating, setCreating] = useState(false);

  const refresh = async (term = query) => {
    try { setUsers(await getAdminUsers(term)); setError(''); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not load accounts.'); }
  };
  useEffect(() => { refresh(''); }, []);

  const create = async (event) => {
    event.preventDefault(); setCreating(true); setError(''); setMessage('');
    try {
      await createManagedUser(newUser);
      setNewUser({ name: '', email: '', password: '', role: 'user' });
      setMessage('Account created.'); await refresh('');
    } catch (requestError) { setError(requestError.response?.data?.error || 'Could not create account.'); }
    finally { setCreating(false); }
  };

  const toggle = async (user) => {
    try { await updateUser(user.id, { active: !user.active }); await refresh(); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not update account.'); }
  };

  const remove = async (user) => {
    if (!window.confirm(`Delete the User account for ${user.email}? This cannot be undone.`)) return;
    try { await deleteUser(user.id); await refresh(); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not delete account.'); }
  };

  return <div className="portal-page">
    <header className="portal-page-head"><div><p className="portal-eyebrow">ADMINISTRATION</p><h1>User management</h1><p>Search accounts, change User account access, and provision accounts securely.</p></div></header>
    {error && <div className="form-error" role="alert">{error}</div>}{message && <div className="form-success">{message}</div>}
    <div className="records-grid">
      <section className="panel"><div className="panel-heading"><div><h2>Create account</h2><p>New public registrations are always assigned User role.</p></div></div><form className="portal-form" onSubmit={create}><label className="field"><span>Name</span><input required maxLength="100" value={newUser.name} onChange={(event) => setNewUser({ ...newUser, name: event.target.value })} /></label><label className="field"><span>Email</span><input type="email" required maxLength="254" value={newUser.email} onChange={(event) => setNewUser({ ...newUser, email: event.target.value })} /></label><label className="field"><span>Temporary password</span><input type="password" required minLength="8" maxLength="128" value={newUser.password} onChange={(event) => setNewUser({ ...newUser, password: event.target.value })} /></label><label className="field"><span>Provisioning role</span><select value={newUser.role} onChange={(event) => setNewUser({ ...newUser, role: event.target.value })}><option value="user">User</option><option value="admin">Admin</option></select></label><button className="primary-button" disabled={creating}>{creating ? 'Creating…' : 'Create account'}</button></form></section>
      <section className="panel"><div className="panel-heading"><div><h2>Accounts</h2><p>Deactivated accounts cannot authenticate.</p></div></div><form className="user-search" onSubmit={(event) => { event.preventDefault(); refresh(); }}><input aria-label="Search users" placeholder="Search name or email" value={query} onChange={(event) => setQuery(event.target.value)} /><button className="secondary-button"><FiSearch /> Search</button></form><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td><span className={`status-pill ${user.active ? 'active' : 'inactive'}`}>{user.active ? 'Active' : 'Inactive'}</span></td><td><div className="table-actions"><button className="table-action" onClick={() => toggle(user)}>{user.active ? <><FiUserX /> Deactivate</> : <><FiUserCheck /> Activate</>}</button>{user.role === 'user' && <button className="table-action delete-action" onClick={() => remove(user)}>Delete</button>}</div></td></tr>)}</tbody></table></div></section>
    </div>
  </div>;
}

export function FeedbackPage({ role }) {
  const isAdmin = role === 'admin';
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('feedback');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const refresh = () => getFeedback().then(setItems).catch((requestError) => setError(requestError.response?.data?.error || 'Could not load feedback.'));
  useEffect(() => { refresh(); }, []);

  const submit = async (event) => {
    event.preventDefault(); setError(''); setMessage('');
    try { await submitFeedback({ category, description }); setDescription(''); setMessage('Your report was saved. You can track its status below.'); await refresh(); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not submit feedback.'); }
  };

  const update = async (item, status, reply) => {
    try { await updateFeedback(item.complaint_id, { status, admin_reply: reply }); await refresh(); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not update complaint.'); }
  };

  return <div className="portal-page">
    <header className="portal-page-head"><div><p className="portal-eyebrow">{isAdmin ? 'ADMIN REVIEW' : 'COMMUNITY REPORTS'}</p><h1>{isAdmin ? 'Feedback & complaints' : 'Report a road issue'}</h1><p>{isAdmin ? 'Reply to user feedback and update complaint status.' : 'Report incorrect analysis information or a road problem. Reports are not emergency alerts.'}</p></div></header>
    {error && <div className="form-error" role="alert">{error}</div>}{message && <div className="form-success">{message}</div>}
    {!isAdmin && <section className="panel"><form className="portal-form feedback-form" onSubmit={submit}><label className="field"><span>Report type</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="feedback">Feedback</option><option value="incorrect_information">Incorrect traffic information</option><option value="road_problem">Road problem</option></select></label><label className="field"><span>Description</span><textarea required minLength="10" maxLength="3000" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the issue and the location or recording it relates to." /></label><button className="primary-button" type="submit"><FiSend /> Submit report</button></form></section>}
    <section className="panel"><div className="panel-heading"><div><h2>{isAdmin ? 'Submitted reports' : 'Your reports'}</h2><p>Status updates are saved in MongoDB.</p></div></div>{items.length ? <div className="complaint-list">{items.map((item) => <ComplaintItem key={item.complaint_id} item={item} isAdmin={isAdmin} onUpdate={update} />)}</div> : <div className="empty-panel"><strong>No reports submitted</strong><p>New feedback and road problem reports will appear here.</p></div>}</section>
  </div>;
}

function ComplaintItem({ item, isAdmin, onUpdate }) {
  const [status, setStatus] = useState(item.status);
  const [reply, setReply] = useState(item.admin_reply || '');
  return <article className="complaint-item"><div className="complaint-head"><div><strong>{item.category.replaceAll('_', ' ')}</strong><span> · {item.user_name || 'User'} · {new Date(item.created_at).toLocaleString()}</span></div><span className={`status-pill ${item.status}`}>{item.status.replace('_', ' ')}</span></div><p>{item.description}</p>{isAdmin ? <div className="complaint-admin-controls"><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select><input aria-label="Admin reply" value={reply} maxLength="3000" onChange={(event) => setReply(event.target.value)} placeholder="Reply to this report" /><button className="secondary-button" onClick={() => onUpdate(item, status, reply)}>Save reply</button></div> : item.admin_reply && <div className="complaint-reply"><strong>Admin reply</strong><p>{item.admin_reply}</p></div>}</article>;
}

export function ModelSettingsPage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { healthCheck().then(setHealth).catch((requestError) => setError(requestError.response?.data?.error || 'Could not load model status.')); }, []);
  return <div className="portal-page"><header className="portal-page-head"><div><p className="portal-eyebrow">MODEL CONFIGURATION</p><h1>Detection settings</h1><p>Read-only runtime configuration and model availability.</p></div></header>{error && <div className="form-error" role="alert">{error}</div>}{health && <><section className="panel"><div className="panel-heading"><div><h2>Active configuration</h2><p>Values reported by the running Flask service</p></div></div><div className="settings-readout">{[['MongoDB',health.database],['Detector',health.model],['Model mode',health.model_mode],['Custom CNN',health.custom_cnn_ready ? 'Loaded' : 'Not configured'],['Confidence',health.confidence],['Frame stride',`Every ${health.frame_stride} frames`],['Upload limit',`${health.max_upload_mb} MB`],['Formats',health.formats.join(', ')]].map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></section><section className="panel"><div className="panel-heading"><div><h2>Seven requested categories</h2><p>Support depends on configured trained weights</p></div></div><div className="supported-category-grid">{health.vehicle_categories.map((category) => <div key={category}><strong>{category}</strong><span>{health.supported_vehicles.includes(category) ? 'Pretrained COCO class' : health.model_mode === 'custom detector configured' ? 'Verify custom class map' : 'Training required'}</span></div>)}</div><p className="inline-note">The default pretrained weights do not detect auto-rickshaws or vans. Configure and evaluate trained detector weights and a compatible TorchScript CNN before claiming those detections.</p></section></>}</div>;
}
