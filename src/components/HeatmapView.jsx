import { useMemo, useRef, useEffect } from 'react';
import { useSimulation } from '../context/SimulationContext';
import { INTERVENTION_COLORS, INTERVENTION_ICONS } from '../simulation/engine';

function tempToRGB(temp) {
    const t = Math.min(Math.max((temp - 22) / 33, 0), 1);
    let r, g, b;
    if (t < 0.25) { r = 0; g = Math.floor(t * 4 * 212); b = 255; }
    else if (t < 0.5) { r = Math.floor((t - 0.25) * 4 * 255); g = 212; b = Math.floor(255 - (t - 0.25) * 4 * 255); }
    else if (t < 0.75) { r = 255; g = Math.floor(212 - (t - 0.5) * 4 * 180); b = 0; }
    else { r = 255; g = Math.floor((1 - t) * 4 * 30); b = Math.floor((1 - t) * 4 * 30); }
    return `rgb(${r},${g},${b})`;
}

export default function HeatmapView() {
    const { state } = useSimulation();
    const { simGrid, heatZones, windVectors, interventions, buildings } = state;
    const canvasRef = useRef(null);
    const windCanvasRef = useRef(null);

    const gridSize = simGrid ? simGrid[0].length : 40;

    // Draw heat map
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !simGrid) return;
        const ctx = canvas.getContext('2d');
        const size = simGrid[0].length;
        const cellW = canvas.width / size;
        const cellH = canvas.height / size;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (let y = 0; y < simGrid.length; y++) {
            for (let x = 0; x < size; x++) {
                const cell = simGrid[y][x];
                if (cell.obstacle) {
                    ctx.fillStyle = '#1a2a4a';
                    ctx.fillRect(x * cellW, y * cellH, cellW, cellH);
                    ctx.strokeStyle = 'rgba(0, 212, 255, 0.3)';
                    ctx.lineWidth = 0.5;
                    ctx.strokeRect(x * cellW, y * cellH, cellW, cellH);
                } else {
                    const rgb = tempToRGB(cell.temp);
                    ctx.fillStyle = rgb.replace('rgb', 'rgba').replace(')', ', 0.85)');
                    ctx.fillRect(x * cellW, y * cellH, cellW, cellH);
                }
            }
        }

        // Wind vectors
        if (windVectors.length > 0) {
            ctx.strokeStyle = 'rgba(0, 212, 255, 0.7)';
            ctx.lineWidth = 1.5;
            windVectors.slice(0, 200).forEach(v => {
                if (v.magnitude < 0.1) return;
                const px = v.x * cellW + cellW / 2;
                const py = v.y * cellH + cellH / 2;
                const len = Math.min(v.magnitude * 4, 12);
                const angle = Math.atan2(v.v, v.u);
                const ex = px + Math.cos(angle) * len;
                const ey = py + Math.sin(angle) * len;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(ex, ey);
                ctx.stroke();
                // Arrowhead
                const headLen = 4;
                ctx.beginPath();
                ctx.moveTo(ex, ey);
                ctx.lineTo(ex - headLen * Math.cos(angle - 0.5), ey - headLen * Math.sin(angle - 0.5));
                ctx.lineTo(ex - headLen * Math.cos(angle + 0.5), ey - headLen * Math.sin(angle + 0.5));
                ctx.closePath();
                ctx.fillStyle = 'rgba(0, 212, 255, 0.8)';
                ctx.fill();
            });
        }

        // Interventions
        if (interventions) {
            interventions.forEach(iv => {
                const px = iv.x * cellW + cellW / 2;
                const py = iv.y * cellH + cellH / 2;
                const color = INTERVENTION_COLORS[iv.type] || '#00ff9f';
                ctx.beginPath();
                ctx.arc(px, py, 8, 0, Math.PI * 2);
                ctx.fillStyle = color + 'aa';
                ctx.fill();
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.stroke();
            });
        }
    }, [simGrid, windVectors, interventions]);

    const stats = useMemo(() => {
        if (!heatZones.length) return null;
        const temps = heatZones.map(z => z.temp);
        const critical = heatZones.filter(z => z.severity === 'critical');
        const stagnant = heatZones.filter(z => z.stagnant);
        return {
            maxTemp: Math.max(...temps).toFixed(1),
            avgTemp: (temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1),
            criticalCount: critical.length,
            stagnantCount: stagnant.length,
            totalZones: heatZones.length,
        };
    }, [heatZones]);

    const isEmpty = !simGrid;

    return (
        <div className="heatmap-view">
            {isEmpty ? (
                <div className="hm-empty">
                    <div className="empty-icon">🌡️</div>
                    <div className="empty-title">Heat Map View</div>
                    <div className="empty-sub">Run the simulation to see the thermal distribution and wind flow vectors across the urban grid</div>
                </div>
            ) : (
                <div className="hm-layout">
                    {/* Canvas */}
                    <div className="hm-canvas-wrapper">
                        <canvas
                            ref={canvasRef}
                            width={600}
                            height={600}
                            className="hm-canvas"
                        />
                        {/* Axis labels */}
                        <div className="hm-label-x">West → East</div>
                        <div className="hm-label-y">South → North</div>
                    </div>

                    {/* Right panel */}
                    <div className="hm-right">
                        {stats && (
                            <>
                                <div className="hm-section-title">Thermal Statistics</div>
                                <div className="hm-stat-grid">
                                    <div className="hm-stat-card" style={{ '--accent': '#ff3b5c' }}>
                                        <div className="hm-stat-value" style={{ color: '#ff3b5c' }}>{stats.maxTemp}°C</div>
                                        <div className="hm-stat-label">Max Temperature</div>
                                    </div>
                                    <div className="hm-stat-card" style={{ '--accent': '#ff6b35' }}>
                                        <div className="hm-stat-value" style={{ color: '#ff6b35' }}>{stats.avgTemp}°C</div>
                                        <div className="hm-stat-label">Avg Temperature</div>
                                    </div>
                                    <div className="hm-stat-card" style={{ '--accent': '#ff3b5c' }}>
                                        <div className="hm-stat-value" style={{ color: '#ff3b5c' }}>{stats.criticalCount}</div>
                                        <div className="hm-stat-label">Critical Zones</div>
                                    </div>
                                    <div className="hm-stat-card" style={{ '--accent': '#fbbf24' }}>
                                        <div className="hm-stat-value" style={{ color: '#fbbf24' }}>{stats.stagnantCount}</div>
                                        <div className="hm-stat-label">Stagnant Air Zones</div>
                                    </div>
                                </div>

                                <div className="divider" />

                                {/* Top heat zones */}
                                <div className="hm-section-title">Top Heat Zones</div>
                                <div className="hm-zones-list">
                                    {heatZones.slice(0, 8).map((zone, i) => (
                                        <div key={i} className="hm-zone-row">
                                            <div className="hm-zone-rank">#{i + 1}</div>
                                            <div className="hm-zone-info">
                                                <div className="hm-zone-temp">{zone.temp.toFixed(1)}°C</div>
                                                <div className="hm-zone-pos">({zone.x}, {zone.y})</div>
                                            </div>
                                            <div className={`badge badge-${zone.severity === 'critical' ? 'red' : zone.severity === 'high' ? 'orange' : 'purple'}`}>
                                                {zone.severity}
                                            </div>
                                            {zone.stagnant && <span title="Stagnant air">💨</span>}
                                        </div>
                                    ))}
                                </div>

                                <div className="divider" />

                                {/* Interventions */}
                                {interventions && interventions.length > 0 && (
                                    <>
                                        <div className="hm-section-title">Cooling Interventions</div>
                                        <div className="hm-interventions">
                                            {interventions.map((iv, i) => (
                                                <div key={i} className="hm-intervention-row">
                                                    <span style={{ fontSize: 16 }}>{INTERVENTION_ICONS[iv.type]}</span>
                                                    <div>
                                                        <div className="hm-iv-type">{iv.type.replace(/_/g, ' ')}</div>
                                                        <div className="hm-iv-pos">Grid ({iv.x}, {iv.y}) • {(iv.intensity * 100).toFixed(0)}% intensity</div>
                                                    </div>
                                                    <div className="hm-iv-bar">
                                                        <div style={{ width: `${iv.intensity * 100}%`, background: INTERVENTION_COLORS[iv.type], height: '100%', borderRadius: 2 }} />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}

                                {/* Color Scale */}
                                <div className="divider" />
                                <div className="hm-section-title">Color Scale</div>
                                <div className="hm-colorscale">
                                    <div className="hm-colorbar" />
                                    <div className="hm-colorlabels">
                                        <span>22°C</span><span>32°C</span><span>42°C</span><span>55°C</span>
                                    </div>
                                </div>
                                <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#00d4ff' }} />Cool
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#fbbf24' }} />Warm
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#ff3b5c' }} />Critical
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#1a2a4a' }} />Building
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            <style>{`
        .heatmap-view { height: 100%; display: flex; flex-direction: column; }
        .hm-empty {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }
        .empty-icon { font-size: 64px; margin-bottom: 16px; opacity: 0.5; }
        .empty-title { color: var(--text-secondary); font-size: 18px; font-weight: 600; }
        .empty-sub { color: var(--text-muted); font-size: 13px; margin-top: 8px; text-align: center; max-width: 300px; }
        .hm-layout {
          display: flex;
          gap: 16px;
          height: 100%;
          overflow: hidden;
        }
        .hm-canvas-wrapper {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          flex: 1;
          min-width: 0;
        }
        .hm-canvas {
          width: 100%;
          height: 100%;
          object-fit: contain;
          border-radius: var(--radius-md);
          border: 1px solid var(--border-color);
          image-rendering: pixelated;
          max-width: 600px;
          max-height: 600px;
        }
        .hm-label-x {
          position: absolute;
          bottom: 4px;
          left: 50%;
          transform: translateX(-50%);
          font-size: 10px;
          color: var(--text-muted);
          letter-spacing: 1px;
        }
        .hm-label-y {
          position: absolute;
          left: 4px;
          top: 50%;
          transform: translateY(-50%) rotate(-90deg);
          font-size: 10px;
          color: var(--text-muted);
          letter-spacing: 1px;
          white-space: nowrap;
        }
        .hm-right {
          width: 270px;
          flex-shrink: 0;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 0;
        }
        .hm-section-title {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 1.5px;
          color: var(--text-muted);
          margin-bottom: 10px;
        }
        .hm-stat-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          margin-bottom: 8px;
        }
        .hm-stat-card {
          background: rgba(0,0,0,0.3);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 10px;
        }
        .hm-stat-value { font-family: var(--font-mono); font-size: 18px; font-weight: 700; }
        .hm-stat-label { font-size: 10px; color: var(--text-muted); margin-top: 2px; }
        .hm-zones-list { display: flex; flex-direction: column; gap: 6px; margin-bottom: 8px; }
        .hm-zone-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          background: rgba(0,0,0,0.2);
          border-radius: var(--radius-sm);
          border: 1px solid rgba(255,255,255,0.04);
          font-size: 12px;
        }
        .hm-zone-rank { color: var(--text-muted); font-weight: 700; font-size: 11px; width: 24px; }
        .hm-zone-info { flex: 1; }
        .hm-zone-temp { font-family: var(--font-mono); font-weight: 600; color: var(--text-primary); }
        .hm-zone-pos { font-size: 10px; color: var(--text-muted); }
        .hm-interventions { display: flex; flex-direction: column; gap: 6px; margin-bottom: 8px; }
        .hm-intervention-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          background: rgba(0,0,0,0.2);
          border: 1px solid rgba(255,255,255,0.04);
          border-radius: var(--radius-sm);
        }
        .hm-iv-type { font-size: 12px; font-weight: 600; color: var(--text-primary); text-transform: capitalize; }
        .hm-iv-pos { font-size: 10px; color: var(--text-muted); font-family: var(--font-mono); }
        .hm-iv-bar { width: 50px; height: 4px; background: rgba(255,255,255,0.1); border-radius: 2px; margin-left: auto; flex-shrink: 0; overflow: hidden; }
        .hm-colorscale { margin-bottom: 6px; }
        .hm-colorbar { height: 10px; border-radius: 5px; background: linear-gradient(90deg, #00d4ff, #00ff9f, #fbbf24, #ff6b35, #ff3b5c); margin-bottom: 4px; }
        .hm-colorlabels { display: flex; justify-content: space-between; font-size: 10px; color: var(--text-muted); font-family: var(--font-mono); }
      `}</style>
        </div>
    );
}
