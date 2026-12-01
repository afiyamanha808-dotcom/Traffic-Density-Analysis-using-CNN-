import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiActivity, FiAlertTriangle, FiArrowUpRight, FiClock, FiFilm, FiMapPin, FiUsers } from 'react-icons/fi';
import { getAdminDashboard, getAnalyses, getUserDashboard,createTrafficRequest,getUserTrafficRequests,getAdminTrafficRequests } from '../services/api';
import { VEHICLE_CATEGORIES, VEHICLE_DISPLAY } from '../services/trafficData';
import LocationTrafficChart from '../components/LocationTrafficChart';
import '../components/Portal.css';

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function MetricCard({ label, value, note, icon }) {
  return <section className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value ?? '—'}</div>{note && <div className="metric-note">{note}</div>}</section>;
}

function AlertPanel({ alerts = [] }) {
  return (
    <section className="panel">
      <div className="panel-heading"><div><h2>Traffic alerts</h2><p>High-density observations from recorded videos</p></div><FiAlertTriangle /></div>
      {alerts.length ? <div className="alert-list">{alerts.map((alert) => <div className="traffic-alert" key={`${alert.analysis_id}-${alert.location}`}><strong>High density · {alert.location}</strong><span>{alert.message}</span><small>{formatDate(alert.recorded_at)}</small></div>)}</div> : <div className="empty-panel"><strong>No high-density alerts</strong><p>Alerts appear when a completed analysis records HIGH density. No live feed is used.</p></div>}
    </section>
  );
}

function VehicleCounts({ counts = {} }) {
  return (
    <div className="vehicle-count-list">{VEHICLE_CATEGORIES.map((category) => {
      const count = counts[category];
      return <div className="vehicle-count-row" key={category}><span>{VEHICLE_DISPLAY[category]}</span><strong>{count === null || count === undefined ? 'Not supported' : count}</strong></div>;
    })}</div>
  );
}

function AnalysisTable({ analyses = [], admin = false }) {
  return (
    <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>Video</th><th>Location</th><th>Recorded</th><th>Vehicles</th><th>Density</th><th>Analysis</th></tr></thead><tbody>
      {analyses.slice(0, 8).map((analysis) => <tr key={analysis.analysis_id || analysis.video_id}>
        <td><strong>{analysis.original_filename || 'Uploaded video'}</strong></td><td>{analysis.location || '—'}</td><td>{formatDate(analysis.recorded_at)}</td><td>{analysis.total_vehicles ?? '—'}</td><td><span className={`status-pill ${(analysis.density || '').toLowerCase()}`}>{analysis.density || '—'}</span></td><td><Link className="table-action-link" to={`/${admin ? 'admin' : 'user'}/analysis/${analysis.analysis_id || analysis.video_id}`}>Open</Link></td>
      </tr>)}
    </tbody></table></div>
  );
}

export function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [analyses, setAnalyses] = useState([]);
  const [trafficRequests, setTrafficRequests] = useState([]);
  const [error, setError] = useState('');

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      try {
        const [summary, history] = await Promise.all([getAdminDashboard(), getAnalyses()]);
        if (mounted) { setDashboard(summary); setAnalyses(history); setError(''); }
      } catch (requestError) {
        if (mounted) setError(requestError.response?.data?.error || 'Could not load the admin dashboard.');
      } finally { if (mounted) setLoading(false); }
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    const loadRequests =  async ()=>{
      try{
        console.log("ADMIN REQUEST EFFECT STARTED");
        const requests=await
      getAdminTrafficRequests();
      console.log("ADMIN TRAFFIC REQUESTS:",requests);
      setTrafficRequests(requests);
      } catch(err){
        console.error("error loading requests:",err);
      }
    };
       

    loadRequests();
    const timer = window.setInterval(loadRequests, 30000);

    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="portal-page">
      <header className="portal-page-head"><div><p className="portal-eyebrow">ADMIN OVERVIEW</p><h1>Traffic operations</h1><p>Summary of manually recorded videos and saved analyses.</p></div><div className="portal-actions"><Link className="primary-button" to="/admin/upload"><FiFilm /> Upload road video</Link></div></header>
      {error && <div className="form-error" role="alert">{error}</div>}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>User Traffic Requests</h2>
            <p>Traffic analysis requests submitted by users.</p>
          </div>
        </div>

        
    {trafficRequests.length > 0 ? (
  trafficRequests.map((item) => (
    <article className="location-observation" key={item.request_id}>
      <strong>{item.location}</strong>
      <p>User: {item.user_name || 'Registered user'}</p>
      <p>Status: {(item.status || 'pending').toUpperCase()}</p>
      <small>Requested: {formatDate(item.created_at)}</small>
    </article>
  ))
) : (
  <div className="empty-panel">
    <strong>No traffic requests yet</strong>
    <p>User requests will appear here.</p>
  </div>
)}
      </section>
      {loading ? <div className="loading-panel">Loading MongoDB analysis data…</div> : <>
        <div className="metric-grid">
          <MetricCard label="Registered users" value={dashboard?.users_total} icon={<FiUsers />} />
          <MetricCard label="Active accounts" value={dashboard?.users_active} note="Enabled accounts" icon={<FiActivity />} />
          <MetricCard label="Videos analysed" value={dashboard?.analyses_total} icon={<FiFilm />} />
          <MetricCard label="Vehicles detected" value={dashboard?.vehicles_total} note="Supported model classes only" icon={<FiArrowUpRight />} />
        </div>
        <div className="panel-grid">
          <AlertPanel alerts={dashboard?.traffic_alerts} />
          <section className="panel"><div className="panel-heading"><div><h2>Traffic density overview</h2><p>Number of saved analyses by estimated density</p></div></div><div className="density-overview-row">{['LOW', 'MEDIUM', 'HIGH'].map((level) => <div className="density-overview-item" key={level}><span className={`status-pill ${level.toLowerCase()}`}>{level}</span><strong>{dashboard?.density_overview?.[level] ?? 0}</strong></div>)}</div></section>
        </div>
        <section className="panel"><div className="panel-heading"><div><h2>Recent analysis activity</h2><p>Recording time and analysis output are separate timestamps.</p></div><Link className="table-action-link" to="/admin/history">All history <FiArrowUpRight /></Link></div>{analyses.length ? <AnalysisTable analyses={analyses} admin /> : <div className="empty-panel"><strong>No analyses saved</strong><p>Upload a manually recorded traffic video to begin.</p></div>}</section>
        <section className="panel">
  <div className="panel-heading">
    <div>
      <h2>Traffic Level by Location</h2>
      <p>Latest recorded traffic level at each location.</p>
    </div>
  </div>
  <LocationTrafficChart locations={analyses} />
</section>
      </>}
    </div>
  );
}

export function UserDashboardPage() {
  const [selectedLocation, setSelectedLocation] = useState('Bannerghatta');
  const [trafficRequests, setTrafficRequests] = useState([]);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestLoading, setRequestLoading] = useState(false);
  const submitTrafficRequest = async () => {
    setRequestLoading(true);
    setRequestMessage('');

    try {
      await createTrafficRequest(selectedLocation);
      setRequestMessage('Your traffic request was submitted successfully!');
      const requests = await getUserTrafficRequests();
      setTrafficRequests(requests);
    } catch (err) {
      setRequestMessage(
        err.response?.data?.error || 'Could not submit your request.'
      );
    } finally {
      setRequestLoading(false);
    }
  };
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const refresh = () => getUserDashboard()
      .then((data) => { if (mounted) { setDashboard(data); setError(''); } })
      .catch((requestError) => mounted && setError(requestError.response?.data?.error || 'Could not load traffic history.'))
      .finally(() => mounted && setLoading(false));
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    const loadRequests = () => {
      getUserTrafficRequests()
        .then((data) => setTrafficRequests(data))
        .catch(() => {});
    };

    loadRequests();
    const timer = window.setInterval(loadRequests, 30000);

    return () => window.clearInterval(timer);
  }, []);

  const hasData = Boolean(dashboard?.locations?.length);
  const locations = dashboard?.locations || [];
  const latestDensity = locations.map((item) => item.density).filter(Boolean).sort((a, b) => ['LOW', 'MEDIUM', 'HIGH'].indexOf(b) - ['LOW', 'MEDIUM', 'HIGH'].indexOf(a))[0];

  return (
    <div className="portal-page">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Request Traffic Analysis</h2>
            <p>Select a location to request recorded traffic information from Admin.</p>
          </div>
        </div>

        <input
  type="text"
  value={selectedLocation}
  onChange={(e) => setSelectedLocation(e.target.value)}
  placeholder="Enter any location name"
/>

        <button
          className="primary-button"
          onClick={submitTrafficRequest}
          disabled={requestLoading}
        >
          {requestLoading ? 'Submitting...' : 'Request Traffic Analysis'}
        </button>

        {requestMessage && <p>{requestMessage}</p>}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>My Traffic Requests</h2>
            <p>Track the progress of your requests.</p>
          </div>
        </div>

        {trafficRequests.length > 0 ? (
          trafficRequests.map((item) => (
            <article className="location-observation" key={item.request_id}>
              <strong>{item.location}</strong>
              <p>
                Status:{' '}
                <span className="status-pill">
                  {(item.status || 'pending').replace('_', ' ').toUpperCase()}
                </span>
              </p>
              <small>Requested: {formatDate(item.created_at)}</small>
            </article>
          ))
        ) : (
          <div className="empty-panel">
            <strong>No requests yet</strong>
            <p>Your submitted traffic requests will appear here.</p>
          </div>
        )}
      </section>
      <header className="portal-page-head"><div><p className="portal-eyebrow">ROUTE TRAFFIC SUMMARY</p><h1>Recorded traffic overview</h1><p>Historical observations from administrator-uploaded road videos.</p></div><div className="portal-actions"><Link className="secondary-button" to="/user/routes"><FiMapPin /> Plan a route</Link></div></header>
      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? <div className="loading-panel">Loading saved traffic observations…</div> : <>
        <div className="metric-grid">
          <MetricCard label="Vehicles in latest location snapshots" value={hasData ? dashboard.total_vehicles : '—'} note={hasData ? `${locations.length} analyzed locations` : 'No recorded analyses yet'} icon={<FiActivity />} />
          <MetricCard label="Highest recorded density" value={hasData ? latestDensity : '—'} note="Historical estimate, not live" icon={<FiAlertTriangle />} />
          <MetricCard label="Latest recording" value={dashboard?.latest_recorded_at ? formatDate(dashboard.latest_recorded_at) : '—'} note="Recording timestamp" icon={<FiClock />} />
          <MetricCard label="Locations with analysis" value={locations.length || 0} note="Of 4 configured locations" icon={<FiMapPin />} />
        </div>
        {dashboard?.traffic_alerts?.length > 0 && <AlertPanel alerts={dashboard.traffic_alerts} />}
        <div className="panel-grid">
          <section className="panel"><div className="panel-heading"><div><h2>Location observations</h2><p>Last analyzed video for each measured location</p></div><Link className="table-action-link" to="/user/map">Open traffic map <FiArrowUpRight /></Link></div>{hasData ? <div className="location-observation-grid">{locations.map((item) => <article className="location-observation" key={item.location}><div className="location-observation-top"><strong>{item.location}</strong><span className={`status-pill ${(item.density || '').toLowerCase()}`}>{item.density || '—'}</span></div><span className="observation-total">{item.total_vehicles ?? '—'} <small>supported vehicles</small></span><span className="observation-meta">Recorded {formatDate(item.recorded_at)}</span><VehicleCounts counts={item.vehicle_counts} /><Link className="table-action-link" to={`/user/analysis/${item.analysis_id}`}>View analysis <FiArrowUpRight /></Link></article>)}</div> : <div className="empty-panel"><strong>No traffic observations yet</strong><p>Admin-uploaded road videos will appear here after analysis. No sample values are presented as actual traffic.</p></div>}</section>
          <section className="panel"><div className="panel-heading"><div><h2>Vehicle categories</h2><p>Latest saved location snapshots</p></div></div>{hasData ? <VehicleCounts counts={dashboard.vehicle_counts} /> : <div className="empty-panel"><strong>Counts unavailable</strong><p>Counts will populate from completed, saved video analyses.</p></div>}</section>
        </div>
        <section className="panel">
  <div className="panel-heading">
    <div>
      <h2>Traffic Level by Location</h2>
      <p>Latest recorded traffic level at each location.</p>
    </div>
  </div>
  <LocationTrafficChart locations={locations} />
</section>
        <section className="panel"><div className="panel-heading"><div><h2>Recent traffic history</h2><p>Source video and recording timestamp</p></div><Link className="table-action-link" to="/user/history">Full history <FiArrowUpRight /></Link></div>{dashboard?.history?.length ? <AnalysisTable analyses={dashboard.history} /> : <div className="empty-panel"><strong>No history available</strong><p>There are no saved analyses to display.</p></div>}</section>
      </>}
    </div>
  );
}
