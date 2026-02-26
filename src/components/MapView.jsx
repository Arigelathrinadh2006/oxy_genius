import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Polygon, Circle, Popup, useMapEvents, useMap } from 'react-leaflet';
import { useSimulation } from '../context/SimulationContext';
import { computeBBox } from '../services/api';
import { INTERVENTION_ICONS, INTERVENTION_COLORS } from '../simulation/engine';
import 'leaflet/dist/leaflet.css';

function MapClickHandler({ onMapClick }) {
    useMapEvents({ click: (e) => onMapClick(e.latlng) });
    return null;
}

// Re-centres the map smoothly whenever the location prop changes
function MapRecenterer({ center }) {
    const map = useMap();
    useEffect(() => {
        map.flyTo(center, map.getZoom(), { duration: 1.2 });
    }, [center[0], center[1]]);
    return null;
}

export default function MapView() {
    const { state, dispatch, addLog } = useSimulation();
    const { buildings, heatZones, interventions, simGrid, location } = state;
    const mapRef = useRef(null);
    const [showLayers, setShowLayers] = useState({ buildings: true, heat: true, interventions: true });

    const handleMapClick = ({ lat, lng }) => {
        dispatch({
            type: 'SET_LOCATION',
            payload: { lat, lon: lng, name: `${lat.toFixed(4)}, ${lng.toFixed(4)}` }
        });
        addLog(`📍 Location set to ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    };

    const bbox = buildings.length > 0 ? computeBBox(buildings) : null;

    // Y-axis: grid row 0 = minLat (bottom), but our grid is built lat-increasing upward
    // so we flip: row 0 in the grid corresponds to maxLat
    function gridToLatLon(gx, gy) {
        if (!bbox) return [location.lat, location.lon];
        const gridSize = state.gridSize || 40;
        // lat: grid row 0 → maxLat, last row → minLat (flip Y)
        const lat = bbox.maxLat - (gy / gridSize) * (bbox.maxLat - bbox.minLat);
        const lon = bbox.minLon + (gx / gridSize) * (bbox.maxLon - bbox.minLon);
        return [lat, lon];
    }

    function tempToColor(temp) {
        const t = Math.min(Math.max((temp - 22) / 30, 0), 1);
        if (t < 0.25) return `rgba(0, 212, 255, ${0.3 + t * 0.5})`;
        if (t < 0.5) return `rgba(${Math.floor(255 * (t - 0.25) * 4)}, 212, 100, 0.55)`;
        if (t < 0.75) return `rgba(255, ${Math.floor(180 * (1 - (t - 0.5) * 4))}, 0, 0.65)`;
        return `rgba(255, 30, 30, 0.8)`;
    }

    function buildingTypeColor(type) {
        const colors = {
            residential: 'rgba(139, 92, 246, 0.4)',
            commercial: 'rgba(0, 212, 255, 0.4)',
            office: 'rgba(0, 255, 159, 0.35)',
            yes: 'rgba(100, 150, 200, 0.35)',
        };
        return colors[type] || 'rgba(100, 150, 200, 0.3)';
    }

    return (
        <div className="map-wrapper">
            {/* Layer toggles */}
            <div className="map-controls-overlay">
                <div className="map-layer-title">Layers</div>
                {Object.entries(showLayers).map(([key, val]) => (
                    <button key={key} className={`layer-btn ${val ? 'active' : ''}`}
                        onClick={() => setShowLayers(prev => ({ ...prev, [key]: !prev[key] }))}>
                        <span className="layer-dot" style={{
                            background: key === 'buildings' ? '#8b5cf6' : key === 'heat' ? '#ff6b35' : '#00ff9f'
                        }} />
                        {key.charAt(0).toUpperCase() + key.slice(1)}
                    </button>
                ))}
            </div>

            <MapContainer
                center={[location.lat, location.lon]}
                zoom={15}
                style={{ height: '100%', width: '100%' }}
                ref={mapRef}
            >
                <TileLayer
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                    attribution='&copy; <a href="https://carto.com/">CARTO</a>'
                    maxZoom={19}
                />
                <MapClickHandler onMapClick={handleMapClick} />

                <MapRecenterer center={[location.lat, location.lon]} />

                {/* Buildings */}
                {showLayers.buildings && buildings.map((b, i) => (
                    <Polygon
                        key={b.id || i}
                        positions={b.coords.map(([lon, lat]) => [lat, lon])}
                        pathOptions={{
                            color: buildingTypeColor(b.type).replace(/[\d.]+\)$/, '1)').replace('rgba', 'rgb'),
                            fillColor: buildingTypeColor(b.type),
                            fillOpacity: 0.7,
                            weight: 1.5
                        }}
                    >
                        <Popup>
                            <div style={{ fontFamily: 'var(--font-main)', minWidth: '160px' }}>
                                <div style={{ fontWeight: 700, marginBottom: 4 }}>{b.name}</div>
                                <div style={{ fontSize: 12 }}>Type: <b>{b.type}</b></div>
                                <div style={{ fontSize: 12 }}>Height: <b>{b.height}m</b> ({b.levels} floors)</div>
                            </div>
                        </Popup>
                    </Polygon>
                ))}

                {/* Heat Zones */}
                {showLayers.heat && heatZones.slice(0, 300).map((zone, i) => {
                    const [lat, lon] = gridToLatLon(zone.x, zone.y);
                    // Radius = exactly one grid cell width in metres
                    const gridSize = state.gridSize || 40;
                    const cellMetres = bbox
                        ? ((bbox.maxLon - bbox.minLon) / gridSize) * 111_319 * 0.55
                        : 12;
                    return (
                        <Circle key={i} center={[lat, lon]} radius={Math.max(cellMetres, 6)}
                            pathOptions={{ color: 'transparent', fillColor: tempToColor(zone.temp), fillOpacity: 0.7, weight: 0 }}>
                            <Popup>
                                <div style={{ fontFamily: 'var(--font-main)' }}>
                                    <div style={{ fontWeight: 700 }}>Heat Zone</div>
                                    <div>Temp: <b>{zone.temp.toFixed(1)}°C</b></div>
                                    <div>Severity: <b style={{ color: zone.severity === 'critical' ? '#ff3b5c' : '#ff6b35' }}>{zone.severity}</b></div>
                                    <div>Wind: <b>{zone.windSpeed.toFixed(2)} m/s</b></div>
                                    {zone.stagnant && <div style={{ color: '#ff3b5c' }}>⚠️ Stagnant air</div>}
                                </div>
                            </Popup>
                        </Circle>
                    );
                })}

                {/* Interventions */}
                {showLayers.interventions && interventions && interventions.map((iv, i) => {
                    const [lat, lon] = gridToLatLon(iv.x, iv.y);
                    return (
                        <Circle key={i} center={[lat, lon]} radius={20}
                            pathOptions={{ color: INTERVENTION_COLORS[iv.type], fillColor: INTERVENTION_COLORS[iv.type], fillOpacity: 0.6, weight: 2 }}>
                            <Popup>
                                <div style={{ fontFamily: 'var(--font-main)' }}>
                                    <div style={{ fontWeight: 700 }}>{INTERVENTION_ICONS[iv.type]} {iv.type.replace(/_/g, ' ')}</div>
                                    <div>Intensity: <b>{(iv.intensity * 100).toFixed(0)}%</b></div>
                                </div>
                            </Popup>
                        </Circle>
                    );
                })}
            </MapContainer>

            {/* Legend */}
            <div className="map-legend">
                <div className="legend-title">Temperature Scale</div>
                <div className="legend-bar" />
                <div className="legend-labels">
                    <span>22°C</span><span>35°C</span><span>45°C</span><span>55°C</span>
                </div>
                {heatZones.length > 0 && (
                    <div className="legend-stats">
                        <div className="legend-stat"><span className="stat-dot critical" />Critical ({heatZones.filter(z => z.severity === 'critical').length})</div>
                        <div className="legend-stat"><span className="stat-dot high" />High ({heatZones.filter(z => z.severity === 'high').length})</div>
                        <div className="legend-stat"><span className="stat-dot medium" />Medium ({heatZones.filter(z => z.severity === 'medium').length})</div>
                    </div>
                )}
            </div>

            <style>{`
        .map-wrapper {
          position: relative;
          height: 100%;
          width: 100%;
          border-radius: var(--radius-lg);
          overflow: hidden;
        }
        .map-controls-overlay {
          position: absolute;
          top: 12px;
          right: 12px;
          z-index: 1000;
          background: rgba(5, 10, 20, 0.9);
          backdrop-filter: blur(12px);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 10px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 120px;
        }
        .map-layer-title {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: var(--text-muted);
          margin-bottom: 4px;
        }
        .layer-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          background: transparent;
          border: 1px solid transparent;
          border-radius: var(--radius-sm);
          color: var(--text-muted);
          font-size: 12px;
          padding: 5px 8px;
          cursor: pointer;
          transition: var(--transition);
        }
        .layer-btn.active { color: var(--text-primary); border-color: var(--border-color); background: rgba(255,255,255,0.05); }
        .layer-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }
        .map-legend {
          position: absolute;
          bottom: 24px;
          left: 12px;
          z-index: 1000;
          background: rgba(5, 10, 20, 0.9);
          backdrop-filter: blur(12px);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 10px 14px;
          min-width: 200px;
        }
        .legend-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--text-muted); margin-bottom: 6px; }
        .legend-bar {
          height: 8px;
          border-radius: 4px;
          background: linear-gradient(90deg, #00d4ff, #00ff9f, #fbbf24, #ff6b35, #ff3b5c);
          margin-bottom: 4px;
        }
        .legend-labels { display: flex; justify-content: space-between; font-size: 10px; color: var(--text-muted); font-family: var(--font-mono); }
        .legend-stats { margin-top: 8px; display: flex; flex-direction: column; gap: 3px; }
        .legend-stat { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--text-secondary); }
        .stat-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
        .stat-dot.critical { background: #ff3b5c; box-shadow: 0 0 4px #ff3b5c; }
        .stat-dot.high { background: #ff6b35; }
        .stat-dot.medium { background: #fbbf24; }
        .leaflet-popup-content-wrapper {
          background: var(--bg-card) !important;
          color: var(--text-primary) !important;
          border: 1px solid var(--border-color) !important;
          border-radius: var(--radius-md) !important;
          box-shadow: var(--shadow-card) !important;
        }
        .leaflet-popup-tip { background: var(--bg-card) !important; }
      `}</style>
        </div>
    );
}
