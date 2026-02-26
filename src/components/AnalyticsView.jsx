import { useSimulation } from '../context/SimulationContext';

/* Wind direction label helper */
function windLabel(deg) {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
}

/* Temp comfort label */
function tempLabel(t) {
    if (t >= 45) return { text: 'Extreme Heat', color: '#ff3b5c' };
    if (t >= 38) return { text: 'Very Hot', color: '#ff6b35' };
    if (t >= 30) return { text: 'Hot', color: '#fbbf24' };
    if (t >= 22) return { text: 'Warm', color: '#00ff9f' };
    return { text: 'Cool', color: '#00d4ff' };
}

/* Humidity comfort label */
function humidLabel(h) {
    if (h >= 80) return { text: 'Very Humid', color: '#8b5cf6' };
    if (h >= 60) return { text: 'Humid', color: '#00d4ff' };
    if (h >= 40) return { text: 'Comfortable', color: '#00ff9f' };
    return { text: 'Dry', color: '#fbbf24' };
}

/* Wind strength label */
function windStrengthLabel(s) {
    if (s >= 10) return { text: 'Strong Wind', color: '#ff6b35' };
    if (s >= 5) return { text: 'Moderate', color: '#fbbf24' };
    if (s >= 1) return { text: 'Light Breeze', color: '#00d4ff' };
    return { text: 'Calm', color: '#94b4d1' };
}

/* Thin gauge bar */
function GaugeBar({ value, max, color }) {
    const pct = Math.min((value / max) * 100, 100);
    return (
        <div style={{ width: '100%', height: 6, background: 'rgba(255,255,255,0.07)', borderRadius: 3, overflow: 'hidden', marginTop: 8 }}>
            <div style={{
                height: '100%', width: `${pct}%`,
                background: color,
                borderRadius: 3,
                boxShadow: `0 0 8px ${color}88`,
                transition: 'width 1s cubic-bezier(.4,0,.2,1)',
            }} />
        </div>
    );
}

/* A single big KPI card */
function KPICard({ icon, value, unit, label, sub, color, badge, gauge }) {
    return (
        <div style={{
            flex: 1,
            minWidth: 200,
            background: 'var(--bg-card)',
            border: `1px solid ${color}28`,
            borderRadius: 18,
            padding: '28px 26px',
            display: 'flex',
            flexDirection: 'column',
            gap: 0,
            transition: 'all 0.3s ease',
            cursor: 'default',
            position: 'relative',
            overflow: 'hidden',
        }}
            onMouseEnter={e => {
                e.currentTarget.style.borderColor = `${color}66`;
                e.currentTarget.style.boxShadow = `0 0 32px ${color}22, 0 8px 32px rgba(0,0,0,0.3)`;
                e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={e => {
                e.currentTarget.style.borderColor = `${color}28`;
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.transform = 'translateY(0)';
            }}>
            {/* Glow blob in background */}
            <div style={{
                position: 'absolute', top: -40, right: -40,
                width: 120, height: 120, borderRadius: '50%',
                background: `radial-gradient(circle, ${color}22 0%, transparent 70%)`,
                pointerEvents: 'none',
            }} />

            {/* Icon + Badge row */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
                <div style={{
                    width: 52, height: 52, borderRadius: 14,
                    background: `${color}18`,
                    border: `1px solid ${color}33`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 26,
                    boxShadow: `0 0 12px ${color}22`,
                }}>
                    {icon}
                </div>
                {badge && (
                    <div style={{
                        padding: '4px 10px', borderRadius: 100,
                        background: `${badge.color}18`,
                        border: `1px solid ${badge.color}44`,
                        fontSize: 11, fontWeight: 700,
                        color: badge.color,
                        letterSpacing: '0.3px',
                    }}>
                        {badge.text}
                    </div>
                )}
            </div>

            {/* Value */}
            <div style={{
                fontFamily: 'var(--font-mono)', fontSize: 42, fontWeight: 800,
                color, lineHeight: 1, letterSpacing: '-1px',
                textShadow: `0 0 24px ${color}66`,
            }}>
                {value}<span style={{ fontSize: 20, fontWeight: 600, opacity: 0.7, marginLeft: 4 }}>{unit}</span>
            </div>

            {/* Label */}
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', marginTop: 10 }}>
                {label}
            </div>

            {/* Sub */}
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                {sub}
            </div>

            {/* Gauge bar */}
            {gauge && <GaugeBar value={gauge.value} max={gauge.max} color={color} />}
        </div>
    );
}

export default function AnalyticsView() {
    const { state } = useSimulation();
    const { heatZones, weatherData } = state;

    if (!weatherData) {
        return (
            <div style={{
                height: '100%', display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 12,
                color: 'var(--text-muted)',
            }}>
                <div style={{ fontSize: 48, opacity: 0.3 }}>📊</div>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)' }}>No Data Yet</div>
                <div style={{ fontSize: 12 }}>Run a simulation to populate analytics</div>
            </div>
        );
    }

    const tLabel = tempLabel(weatherData.temperature);
    const hLabel = humidLabel(weatherData.humidity);
    const wLabel = windStrengthLabel(weatherData.windSpeed);
    const critical = heatZones.filter(z => z.severity === 'critical').length;
    const high = heatZones.filter(z => z.severity === 'high').length;
    const heatRisk = heatZones.length === 0 ? 'No Data' :
        critical > 20 ? 'Critical' :
            critical > 5 ? 'High' :
                high > 10 ? 'Elevated' : 'Moderate';
    const heatRiskColor = critical > 20 ? '#ff3b5c' : critical > 5 ? '#ff6b35' : '#fbbf24';

    // ── Composite Risk Score (0–100) ──────────────────────────────────────────
    // Temp factor: 0pts@22°C → 100pts@50°C
    const tempScore = Math.min(Math.max(((weatherData.temperature - 22) / 28) * 100, 0), 100);
    // Humidity factor: >60% adds risk (0pts@0% → 100pts@100%)
    const humidScore = Math.min(weatherData.humidity, 100);
    // Airflow factor: LOW wind = HIGH risk; norm: 0m/s=100pts, 12m/s=0pts
    const airflowScore = Math.max(0, 100 - (weatherData.windSpeed / 12) * 100);
    // Heat zone factor: critical zones (capped at 100)
    const heatScore = heatZones.length === 0 ? 0 : Math.min((critical / Math.max(heatZones.length, 1)) * 100 + (heatZones.length / 500) * 50, 100);

    const composite = Math.round(
        tempScore * 0.30 +
        humidScore * 0.20 +
        airflowScore * 0.25 +
        heatScore * 0.25
    );

    const riskLevel = composite >= 75 ? 'CRITICAL' :
        composite >= 55 ? 'HIGH' :
            composite >= 35 ? 'MODERATE' : 'LOW';

    const riskMeta = {
        LOW: { color: '#00ff9f', bg: 'rgba(0,255,159,0.08)', border: 'rgba(0,255,159,0.25)', glyph: '✅', desc: 'Conditions are safe. Airflow is adequate and temperatures are manageable.' },
        MODERATE: { color: '#fbbf24', bg: 'rgba(251,191,36,0.08)', border: 'rgba(251,191,36,0.25)', glyph: '⚠️', desc: 'Some heat stress possible. Monitor stagnant zones and consider cooling interventions.' },
        HIGH: { color: '#ff6b35', bg: 'rgba(255,107,53,0.08)', border: 'rgba(255,107,53,0.25)', glyph: '🔶', desc: 'Significant urban heat stress. Cooling interventions are recommended immediately.' },
        CRITICAL: { color: '#ff3b5c', bg: 'rgba(255,59,92,0.08)', border: 'rgba(255,59,92,0.25)', glyph: '🔴', desc: 'Extreme heat risk. High temperature, humidity, and poor airflow threaten public health.' },
    };
    const rm = riskMeta[riskLevel];

    const factors = [
        { label: 'Temperature', score: Math.round(tempScore), icon: '🌡️', weight: '30%', color: '#ff6b35', detail: `${weatherData.temperature.toFixed(1)}°C` },
        { label: 'Humidity', score: Math.round(humidScore), icon: '💧', weight: '20%', color: '#00ff9f', detail: `${weatherData.humidity.toFixed(0)}%` },
        { label: 'Airflow Risk', score: Math.round(airflowScore), icon: '💨', weight: '25%', color: '#00d4ff', detail: `${weatherData.windSpeed.toFixed(1)} m/s` },
        { label: 'Heat Zones', score: Math.round(heatScore), icon: '🔥', weight: '25%', color: '#ff3b5c', detail: `${critical} critical` },
    ];


    return (
        <div style={{
            height: '100%', overflowY: 'auto',
            display: 'flex', flexDirection: 'column', gap: 0, padding: '2px 0',
        }}>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>

                <KPICard
                    icon="🌡️"
                    value={weatherData.temperature.toFixed(1)}
                    unit="°C"
                    label="Ambient Temperature"
                    sub={`Feels like ${weatherData.feelsLike?.toFixed(1) ?? weatherData.temperature.toFixed(1)}°C · ${weatherData.source}`}
                    color="#ff6b35"
                    badge={tLabel}
                    gauge={{ value: weatherData.temperature, max: 55 }}
                />

                <KPICard
                    icon="💨"
                    value={weatherData.windSpeed.toFixed(1)}
                    unit="m/s"
                    label="Wind Speed"
                    sub={`Blowing ${windLabel(weatherData.windDirection)} · ${weatherData.windDirection.toFixed(0)}°`}
                    color="#00d4ff"
                    badge={wLabel}
                    gauge={{ value: weatherData.windSpeed, max: 15 }}
                />

                <KPICard
                    icon="💧"
                    value={weatherData.humidity.toFixed(0)}
                    unit="%"
                    label="Relative Humidity"
                    sub="Measured at surface level"
                    color="#00ff9f"
                    badge={hLabel}
                    gauge={{ value: weatherData.humidity, max: 100 }}
                />

                <KPICard
                    icon="🔥"
                    value={heatZones.length}
                    unit=""
                    label="Heat Zones Detected"
                    sub={`${critical} critical · ${high} high · ${heatZones.filter(z => z.severity === 'medium').length} medium`}
                    color={heatRiskColor}
                    badge={{ text: heatRisk, color: heatRiskColor }}
                    gauge={{ value: critical, max: Math.max(heatZones.length, 1) }}
                />

            </div>

            {/* ── Risk Level Indicator ── */}
            <div style={{
                marginTop: 20,
                background: rm.bg,
                border: `1.5px solid ${rm.border}`,
                borderRadius: 20,
                padding: '28px 30px',
                position: 'relative',
                overflow: 'hidden',
                flexShrink: 0
            }}>
                {/* Glow accent */}
                <div style={{ position: 'absolute', top: -60, right: -60, width: 200, height: 200, borderRadius: '50%', background: `radial-gradient(circle, ${rm.color}18 0%, transparent 70%)`, pointerEvents: 'none' }} />

                {/* Title + Score circle */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
                    <div>
                        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1.5px', color: 'var(--text-muted)', marginBottom: 6 }}>
                            🛡️ Composite Risk Assessment
                        </div>
                        <div style={{ fontSize: 28, fontWeight: 900, color: rm.color, display: 'flex', alignItems: 'center', gap: 10, letterSpacing: '-0.5px' }}>
                            <span style={{ fontSize: 30 }}>{rm.glyph}</span>
                            {riskLevel} RISK
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                            Based on temperature · humidity · airflow
                        </div>
                    </div>

                    {/* Conic score dial */}
                    <div style={{
                        width: 90, height: 90, borderRadius: '50%', flexShrink: 0,
                        background: `conic-gradient(${rm.color} ${composite * 3.6}deg, rgba(255,255,255,0.06) 0deg)`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        boxShadow: `0 0 28px ${rm.color}55`,
                    }}>
                        <div style={{
                            width: 68, height: 68, borderRadius: '50%',
                            background: 'var(--bg-secondary)',
                            display: 'flex', flexDirection: 'column',
                            alignItems: 'center', justifyContent: 'center',
                        }}>
                            <span style={{ fontSize: 22, fontWeight: 900, color: rm.color, fontFamily: 'var(--font-mono)', lineHeight: 1 }}>{composite}</span>
                            <span style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 1 }}>/ 100</span>
                        </div>
                    </div>
                </div>

                {/* Stepped level bar */}
                <div style={{ marginBottom: 20 }}>
                    <div style={{ display: 'flex', gap: 6, height: 12, borderRadius: 8, marginBottom: 8 }}>
                        {[
                            { label: 'LOW', col: '#00ff9f' },
                            { label: 'MODERATE', col: '#fbbf24' },
                            { label: 'HIGH', col: '#ff6b35' },
                            { label: 'CRITICAL', col: '#ff3b5c' },
                        ].map((seg, i) => {
                            const levels = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'];
                            const active = i <= levels.indexOf(riskLevel);
                            const current = levels.indexOf(riskLevel) === i;
                            return (
                                <div key={i} style={{
                                    flex: 1, height: '100%', borderRadius: 5,
                                    background: active ? seg.col : 'rgba(255,255,255,0.07)',
                                    boxShadow: current ? `0 0 14px ${seg.col}99` : 'none',
                                    transition: 'all 0.4s',
                                    transform: current ? 'scaleY(1.25)' : 'scaleY(1)',
                                }} />
                            );
                        })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, paddingInline: 2 }}>
                        {['Low', 'Moderate', 'High', 'Critical'].map(l => (
                            <span key={l} style={{
                                color: l.toUpperCase() === riskLevel ? rm.color : 'var(--text-muted)',
                                fontWeight: l.toUpperCase() === riskLevel ? 800 : 400,
                                transition: 'color 0.3s',
                            }}>{l}</span>
                        ))}
                    </div>
                </div>

                {/* Description callout */}
                <div style={{
                    fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.65,
                    marginBottom: 24, padding: '13px 16px',
                    background: 'rgba(0,0,0,0.25)', borderRadius: 10,
                    borderLeft: `3px solid ${rm.color}`,
                }}>
                    {rm.desc}
                </div>

                {/* Factor breakdown */}
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1.2px', color: 'var(--text-muted)', marginBottom: 14 }}>
                    Factor Breakdown
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {factors.map(f => (
                        <div key={f.label}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 16 }}>{f.icon}</span>
                                    <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>{f.label}</span>
                                    <span style={{ fontSize: 10, color: 'var(--text-muted)', background: 'rgba(255,255,255,0.06)', padding: '2px 7px', borderRadius: 4 }}>
                                        weight {f.weight}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{f.detail}</span>
                                    <span style={{ fontSize: 14, fontWeight: 800, color: f.color, fontFamily: 'var(--font-mono)', minWidth: 32, textAlign: 'right' }}>
                                        {f.score}
                                    </span>
                                </div>
                            </div>
                            <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
                                <div style={{
                                    height: '100%', width: `${f.score}%`,
                                    background: f.color, borderRadius: 3,
                                    boxShadow: `0 0 8px ${f.color}88`,
                                    transition: 'width 1s cubic-bezier(.4,0,.2,1)',
                                }} />
                            </div>
                        </div>
                    ))}
                </div>
            </div>

        </div>
    );
}
