import React, { useEffect, useMemo, useState } from 'react';
import { FiArrowUpRight, FiClock, FiMapPin, FiNavigation } from 'react-icons/fi';
import { estimateRoute, getAnalyses, getLocations } from '../services/api';
import { LOCATIONS, VEHICLE_CATEGORIES, VEHICLE_DISPLAY } from '../services/trafficData';
import TrafficCharts from '../components/TrafficCharts';
import TrafficMap from '../components/TrafficMap';
import '../components/Portal.css';
import './TrafficMapPages.css';

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function categoryRows(counts = {}) {
  return VEHICLE_CATEGORIES.map((category) => <div className="vehicle-count-row" key={category}><span>{VEHICLE_DISPLAY[category]}</span><strong>{counts[category] == null ? 'Not supported' : counts[category]}</strong></div>);
}

export function TrafficMapPage() {
  const [locations, setLocations] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    Promise.all([getLocations(), getAnalyses()])
      .then(([locationResponse, records]) => {
        if (!mounted) return;
        setLocations(locationResponse.locations || []);
        setAnalyses(records || []);
        setSelected(locationResponse.locations?.[0]?.name || '');
      })
      .catch((requestError) => mounted && setError(requestError.response?.data?.error || 'Could not load verified map locations.'))
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, []);

  const selectedHistory = useMemo(() => analyses.filter((item) => item.location === selected), [analyses, selected]);
  const latest = selectedHistory[0];
  const selectedLocation = locations.find((item) => item.name === selected);

  return (
    <div className="portal-page">
      <header className="portal-page-head"><div><p className="portal-eyebrow">GEOGRAPHIC OBSERVATIONS</p><h1>Colour-coded traffic map</h1><p>Markers show verified locations and their latest saved video analysis.</p></div></header>
      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? <div className="loading-panel">Resolving locations from OpenStreetMap…</div> : <>
        <section className="panel map-legend"><div><i className="legend-dot low" />LOW recorded density</div><div><i className="legend-dot medium" />MEDIUM recorded density</div><div><i className="legend-dot high" />HIGH recorded density</div><div><i className="legend-dot unknown" />No saved analysis</div></section>
        <TrafficMap locations={locations} selectedLocation={selected} onSelectLocation={setSelected} />
        <div className="map-location-tabs">{locations.map((item) => <button key={item.name} className={selected === item.name ? 'active' : ''} onClick={() => setSelected(item.name)} disabled={!item.verified_place}><FiMapPin />{item.name}</button>)}</div>
        {selectedLocation && <section className="panel map-location-detail"><div className="panel-heading"><div><h2>{selected}</h2><p>{selectedLocation.verified_place?.display_name || 'Place could not be verified'}</p></div><span className={`status-pill ${(latest?.density || '').toLowerCase()}`}>{latest?.density || 'No saved analysis'}</span></div>
          {latest ? <><div className="map-observation-meta"><span><b>Recorded:</b> {formatDate(latest.recorded_at)}</span><span><b>Analyzed:</b> {formatDate(latest.analysis_completed_at)}</span><span><b>Average speed:</b> {latest.average_speed_kmh == null ? 'Not calibrated' : `${latest.average_speed_kmh} km/h`}</span><span><b>Vehicle-box occupancy:</b> {latest.occupancy_ratio == null ? 'Unavailable' : `${(latest.occupancy_ratio * 100).toFixed(1)}%`}</span></div><div className="map-counts">{categoryRows(latest.vehicle_counts)}</div><TrafficCharts analyses={selectedHistory} /><h3 className="map-history-title">Previous observations</h3><div className="map-history-list">{selectedHistory.slice(0, 10).map((item) => <div key={item.analysis_id}><span>{item.original_filename}</span><strong>{item.total_vehicles} vehicles · {item.density}</strong><small>Recorded {formatDate(item.recorded_at)}</small></div>)}</div></> : <div className="empty-panel"><strong>No video analysis for this location</strong><p>A marker without a saved analysis is neutral; no vehicle counts are inferred.</p></div>}
        </section>}
      </>}
    </div>
  );
}

export function RoutePlannerPage() {
  const [from, setFrom] = useState('Bannerghatta');
  const [to, setTo] = useState('Dairy Circle');
  const [locationData, setLocationData] = useState([]);
  const [routeData, setRouteData] = useState(null);
  const [routeIndex, setRouteIndex] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { getLocations().then((data) => setLocationData(data.locations || [])).catch(() => setLocationData([])); }, []);

  const search = async (event) => {
    event.preventDefault();
    if (from === to) { setError('Choose two different locations.'); return; }
    setBusy(true); setError(''); setRouteData(null);
    try { setRouteData(await estimateRoute(from, to)); setRouteIndex(0); }
    catch (requestError) { setError(requestError.response?.data?.error || 'Could not retrieve a road route.'); }
    finally { setBusy(false); }
  };

  const routes = routeData?.routes || [];
  const chosen = routes[routeIndex];
  const arrival = chosen ? new Date(Date.now() + chosen.baseline_seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <div className="portal-page">
      <header className="portal-page-head"><div><p className="portal-eyebrow">ROAD ROUTING</p><h1>From-to route search</h1><p>Road geometry and baseline duration come from OpenStreetMap and OSRM.</p></div></header>
      <section className="panel">
        <form className="route-search-form" onSubmit={search}>
          <label className="field"><span>From</span><select value={from} onChange={(event) => setFrom(event.target.value)}>{LOCATIONS.map((location) => <option key={location}>{location}</option>)}</select></label>
          <FiArrowUpRight className="route-direction-icon" />
          <label className="field"><span>To</span><select value={to} onChange={(event) => setTo(event.target.value)}>{LOCATIONS.map((location) => <option key={location}>{location}</option>)}</select></label>
          <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Finding route…' : 'Find route'} <FiNavigation /></button>
        </form>
      </section>
      {error && <div className="form-error" role="alert">{error}</div>}
      {chosen && <>
        <div className="route-result-grid">
          <section className="panel"><div className="panel-heading"><div><h2>{from} → {to}</h2><p>Selected route · {routeData.source}</p></div></div><div className="route-metrics"><div><span>Road distance</span><strong>{chosen.distance_km} km</strong></div><div><span>Estimated journey</span><strong>{chosen.journey_time_minutes} min</strong></div><div><span>Without congestion</span><strong>{chosen.journey_time_without_congestion_minutes} min</strong></div><div><span>Additional delay</span><strong>{chosen.additional_delay_minutes == null ? 'Unavailable' : `${chosen.additional_delay_minutes} min`}</strong></div><div><span>Baseline arrival</span><strong>{arrival}</strong></div><div><span>Traffic adjustment</span><strong>{routeData.traffic_adjustment_available ? 'Calibrated' : 'Not available'}</strong></div></div><p className="inline-note">{routeData.journey_time_note} Arrival time is an OSRM baseline estimate, not a live congestion prediction.</p></section>
          <section className="panel"><div className="panel-heading"><div><h2>Latest endpoint observations</h2><p>Historical uploads at route endpoints</p></div></div><div className="route-endpoint-list">{[from, to].map((location) => { const record = routeData.location_readings?.[location]; return <div key={location}><span>{location}</span><strong>{record ? `${record.density} · ${record.total_vehicles} vehicles` : 'No saved analysis'}</strong><small>{record ? `Recorded ${record.recorded_at}` : 'No traffic data available'}</small></div>; })}</div><p className="form-help">No road-section-level measurements are available from endpoint videos alone.</p></section>
        </div>
        <section className="panel"><div className="panel-heading"><div><h2>Verified road geometry</h2><p>OSRM driving route · OSM map</p></div></div><TrafficMap locations={locationData} route={chosen} selectedLocation={from} /></section>
        <section className="panel"><div className="panel-heading"><div><h2>Alternative routes</h2><p>Only alternatives returned by the routing provider are listed.</p></div></div>{routes.length > 1 ? <div className="route-alternatives">{routes.map((route, index) => <button key={route.route_id} className={index === routeIndex ? 'selected' : ''} onClick={() => setRouteIndex(index)}><strong>Route {index + 1}</strong><span>{route.distance_km} km</span><span>{Math.round(route.baseline_seconds / 60)} min baseline</span></button>)}</div> : <div className="empty-panel"><strong>No alternate route returned</strong><p>The routing service returned one route. No alternate road is suggested.</p></div>}</section>
      </>}
      {!chosen && !error && <section className="empty-panel"><strong><FiClock /> Journey estimates require verified routing data</strong><p>Traffic-adjusted delay remains unavailable until calibrated road-segment speeds are recorded.</p></section>}
    </div>
  );
}
