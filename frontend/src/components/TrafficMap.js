import React, { useEffect } from 'react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import './TrafficMap.css';

const densityColor = { LOW: '#319b70', MEDIUM: '#d59c31', HIGH: 'rgb(199, 77, 77)' };

function MapCenter({ center }) {
  const map = useMap();
  useEffect(() => { if (center) map.setView(center, 13); }, [center, map]);
  return null;
}

export default function TrafficMap({ locations = [], route = null, selectedLocation, onSelectLocation }) {
  const verified = locations.filter((item) => item.verified_place);
  const firstPlace = verified[0]?.verified_place;
  const routeCoordinates = (route?.geometry?.coordinates || []).map(([longitude, latitude]) => [latitude, longitude]);
  if (!firstPlace) {
    return <div className="map-unavailable"><strong>Map data unavailable</strong><p>OpenStreetMap did not return verified coordinates for these locations. Map markers are hidden rather than estimated.</p></div>;
  }
  const center = [firstPlace.latitude, firstPlace.longitude];

  return (
    <div className="traffic-map-frame">
      <MapContainer center={center} zoom={13} scrollWheelZoom={false} className="traffic-leaflet-map">
        <MapCenter center={center} />
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {verified.map((item) => {
          const place = item.verified_place;
          const analysis = item.latest_analysis;
          const color = densityColor[analysis?.density] || '#71849a';
          const selected = selectedLocation === item.name;
          return <CircleMarker key={item.name} center={[place.latitude, place.longitude]} radius={selected ? 10 : 8} pathOptions={{ color, fillColor: color, fillOpacity: 0.8, weight: selected ? 3 : 2 }} eventHandlers={{ click: () => onSelectLocation?.(item.name) }}>
            <Popup><div className="map-popup"><strong>{item.name}</strong><span>{place.display_name}</span><b>Density: {analysis?.density || 'No saved analysis'}</b><span>Vehicles: {analysis?.total_vehicles ?? '—'}</span><span>Speed: {analysis?.average_speed_kmh == null ? 'Not calibrated' : `${analysis.average_speed_kmh} km/h`}</span><span>Last recorded: {analysis?.recorded_at || 'No analysis'}</span></div></Popup>
          </CircleMarker>;
        })}
        {routeCoordinates.length > 1 && <Polyline positions={routeCoordinates} pathOptions={{ color: '#287fb7', weight: 5, opacity: 0.82 }} />}
      </MapContainer>
      <div className="map-attribution-note">Map tiles and road geometry: OpenStreetMap · Route geometry: OSRM · Marker colors use saved video analysis, not live traffic.</div>
    </div>
  );
}
