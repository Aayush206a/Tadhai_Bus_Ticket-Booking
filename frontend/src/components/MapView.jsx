import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Leaflet's default marker icons reference image paths that don't survive
// a bundler; rebuild them from CDN URLs so pins actually render.
const startIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41],
});
const endIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41],
});
const waypointIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-orange.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [22, 36], iconAnchor: [11, 36],
});

// Re-fits the map viewport whenever the set of points changes
const FitBounds = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 8);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
    }
  }, [JSON.stringify(points)]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

/**
 * Draws start/end (and optional waypoint) markers, then fetches the actual
 * road-following path between consecutive points from OSRM's public demo
 * routing server (no API key needed) and renders it as a polyline. Falls
 * back to a straight dashed line if OSRM is unreachable, so the map is
 * still useful offline/without network.
 *
 * legs: [{ start: {lat,lng,label}, end: {lat,lng,label} }, ...]
 *   Pass a single leg for a normal point-to-point route, or multiple legs
 *   for a multi-hop A* itinerary — each leg gets its own road-path segment.
 *
 * We deliberately only use OSRM for the road *geometry* (the shape of the
 * line drawn), never for its travel-time estimate. OSRM assumes generic
 * car speeds for whatever a road is tagged as (e.g. "trunk road" ≈
 * 60-80 km/h) — it has no idea the road is a winding mountain highway with
 * landslide-prone single lanes, checkpoints, and bus stops, so its
 * duration is often wildly wrong for real Nepali long-distance routes (a
 * real 9-hour trip can come back as "2 hours"). Rather than show a
 * confidently wrong number, this component only ever displays a duration
 * when the caller passes real data: the agency's entered schedule
 * duration, or an actual departure/arrival difference. No real duration
 * available → no duration shown, just distance.
 *
 * actualDurationHours: optional. When provided, shown as the trip time.
 * When omitted, no duration is displayed at all.
 */
const MapView = ({ legs = [], height = 340, actualDurationHours = null }) => {
  const [segments, setSegments] = useState([]); // [{ positions, distanceKm }]
  const [loadingRoad, setLoadingRoad] = useState(false);
  const [roadError, setRoadError] = useState(false);

  const validLegs = legs.filter(l => l.start?.lat != null && l.start?.lng != null && l.end?.lat != null && l.end?.lng != null);

  useEffect(() => {
    let cancelled = false;
    if (validLegs.length === 0) {
      setSegments([]);
      return;
    }

    (async () => {
      setLoadingRoad(true);
      setRoadError(false);
      try {
        const results = await Promise.all(
          validLegs.map(async (leg) => {
            const coords = `${leg.start.lng},${leg.start.lat};${leg.end.lng},${leg.end.lat}`;
            // overview=full for the road shape; we ignore data.routes[0].duration
            // entirely on purpose — see component doc comment above.
            const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`);
            const data = await res.json();
            if (data.code !== 'Ok' || !data.routes?.[0]) throw new Error('no route');
            const geom = data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]);
            return {
              positions: geom,
              distanceKm: data.routes[0].distance / 1000,
              fallback: false,
            };
          })
        );
        if (!cancelled) setSegments(results);
      } catch {
        if (!cancelled) {
          setRoadError(true);
          // Fallback: straight line per leg
          setSegments(validLegs.map(leg => ({
            positions: [[leg.start.lat, leg.start.lng], [leg.end.lat, leg.end.lng]],
            distanceKm: null,
            fallback: true,
          })));
        }
      } finally {
        if (!cancelled) setLoadingRoad(false);
      }
    })();

    return () => { cancelled = true; };
  }, [JSON.stringify(validLegs.map(l => [l.start.lat, l.start.lng, l.end.lat, l.end.lng]))]); // eslint-disable-line react-hooks/exhaustive-deps

  if (validLegs.length === 0) {
    return (
      <div style={{
        height, borderRadius: 'var(--radius-md)', border: '1px dashed var(--line-strong)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--slate-light)', fontSize: '0.88rem',
      }}>
        Set a start and end location to preview the route
      </div>
    );
  }

  const allPoints = validLegs.flatMap(l => [[l.start.lat, l.start.lng], [l.end.lat, l.end.lng]]);
  const center = allPoints[0];

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ height, borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--line)' }}>
        <MapContainer center={center} zoom={7} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds points={allPoints} />

          {segments.map((seg, i) => (
            <Polyline
              key={i}
              positions={seg.positions}
              pathOptions={{
                color: seg.fallback ? '#8b90a3' : '#f5a623',
                weight: 5,
                opacity: 0.85,
                dashArray: seg.fallback ? '6 8' : undefined,
              }}
            />
          ))}

          {validLegs.map((leg, i) => (
            <React.Fragment key={i}>
              <Marker position={[leg.start.lat, leg.start.lng]} icon={i === 0 ? startIcon : waypointIcon} />
              <Marker position={[leg.end.lat, leg.end.lng]} icon={i === validLegs.length - 1 ? endIcon : waypointIcon} />
            </React.Fragment>
          ))}
        </MapContainer>
      </div>

      {loadingRoad && (
        <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 500 }} className="badge badge-slate">
          Drawing road route…
        </div>
      )}
      {roadError && !loadingRoad && (
        <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 500 }} className="badge badge-sindoor">
          Road routing unavailable — showing straight line
        </div>
      )}
      {!loadingRoad && !roadError && segments.some(s => s.distanceKm) && (
        <div style={{ position: 'absolute', bottom: 10, left: 10, zIndex: 500 }} className="badge badge-dark mono">
          {Math.round(segments.reduce((sum, s) => sum + (s.distanceKm || 0), 0))} km
          {actualDurationHours != null ? ` · ${actualDurationHours} hrs (scheduled)` : ''}
        </div>
      )}
      {actualDurationHours == null && !loadingRoad && !roadError && segments.some(s => s.distanceKm) && (
        <div style={{ position: 'absolute', bottom: 10, right: 10, zIndex: 500 }} className="badge badge-slate" title="Travel time isn't estimated from the road — it comes from the agency's actual schedule, which isn't set yet here.">
          Duration not set
        </div>
      )}
    </div>
  );
};

export default MapView;
