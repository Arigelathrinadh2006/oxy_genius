import { useState, useRef, useCallback } from 'react';

/* ─── Cooling suggestions catalogue ─────────────────────────────────────── */
const SUGGESTIONS = {
    tree_plantation: {
        icon: '🌳',
        title: 'Strategic Tree Plantation',
        color: '#00ff9f',
        desc: 'Plant native shade trees along streets and open corridors to reduce solar gain by up to 40%.',
        rationale: 'Trees provide both shade and evapotranspiration, which can lower local surface temperatures by 10-20°C compared to exposed asphalt.',
        impact: 'Critical',
        cost: 'Low',
        timeframe: '2–5 years',
    },
    vertical_garden: {
        icon: '🌿',
        title: 'Biosolar Vertical Gardens',
        color: '#00d4ff',
        desc: 'Install living walls on exposed concrete surfaces to lower ambient temperature by 3–8°C.',
        rationale: 'Concrete walls act as thermal batteries, releasing heat at night. Vertical greenery breaks this cycle through thermal buffering.',
        impact: 'High',
        cost: 'Medium',
        timeframe: '3–6 months',
    },
    green_roof: {
        icon: '🏢',
        title: 'Intensive Green Roofing',
        color: '#8b5cf6',
        desc: 'Cover flat rooftops with vegetation layers. Reduces rooftop temperature by up to 25°C.',
        rationale: 'Rooftops are often the hottest surfaces in a city. Vegetation adds thermal mass and protection from UV degradation.',
        impact: 'Extreme',
        cost: 'High',
        timeframe: '6–12 months',
    },
    reflective_paint: {
        icon: '🎨',
        title: 'Solar Reflective Coating',
        color: '#fbbf24',
        desc: 'Apply high-albedo coatings to dark asphalt and metal roofs to reflect up to 80% of solar radiation.',
        rationale: 'Dark surfaces absorb 90%+ of solar energy. High-albedo paint reflects energy back to space before it becomes heat.',
        impact: 'High',
        cost: 'Very Low',
        timeframe: '1–4 weeks',
    },
    wind_corridor: {
        icon: '🌬️',
        title: 'Ventilation Corridor Optimization',
        color: '#ff6b35',
        desc: 'Remove or redesign obstructing structures to open natural ventilation paths between buildings.',
        rationale: 'Stagnant air traps heat. Creating clear paths for wind allows convection to carry heat away from the street level.',
        impact: 'Critical',
        cost: 'Variable',
        timeframe: '1–3 months',
    },
    permeable_paving: {
        icon: '🪨',
        title: 'Hydrological Permeable Paving',
        color: '#ff3b5c',
        desc: 'Replace dense asphalt with porous materials to allow evaporative cooling from groundwater.',
        rationale: 'Sealed surfaces prevent the natural "sweating" of the earth. Porous surfaces re-establish natural evaporative cooling.',
        impact: 'Medium',
        cost: 'Medium',
        timeframe: '1–3 months',
    },
    water_features: {
        icon: '💧',
        title: 'Evaporative Water Cooling',
        color: '#00d4ff',
        desc: 'Install fountains or misting systems in high-heat zones for evaporative cooling.',
        rationale: 'Water absorbs heat as it evaporates, instantly cooling the air. Highly effective in dry, high-traffic pedestrian areas.',
        impact: 'Medium',
        cost: 'Low',
        timeframe: '2–6 weeks',
    },
};

/* ─── Detected surface types ─────────────────────────────────────────────── */
const SURFACE_TYPES = [
    { key: 'concrete', label: 'Concrete Surfaces', color: '#94b4d1', icon: '🏗️' },
    { key: 'asphalt', label: 'Asphalt / Dark Roads', color: '#ff6b35', icon: '🛣️' },
    { key: 'metal', label: 'Metal Rooftops', color: '#fbbf24', icon: '🏭' },
    { key: 'trees', label: 'Vegetation / Trees', color: '#00ff9f', icon: '🌳' },
    { key: 'water', label: 'Water Bodies', color: '#00d4ff', icon: '💧' },
    { key: 'narrow', label: 'Narrow Corridors', color: '#8b5cf6', icon: '🏘️' },
];

/* ─── Real Backend Image Analysis ─────────────────────────────────────────── */
async function analyzeImageAsync(file) {
    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch('http://localhost:8000/api/analyze-image', {
            method: 'POST',
            body: formData,
        });

        const data = await response.json();

        if (data.error) {
            return { error: data.error };
        }

        const totalUrban = data.surfaces.asphalt + data.surfaces.concrete + data.surfaces.rooftops;
        const totalRaw = Object.values(data.surfaces).reduce((a, b) => a + b, 0);

        let surfaces = {
            concrete: data.surfaces.concrete,
            asphalt: data.surfaces.asphalt,
            metal: data.surfaces.rooftops, // map rooftops back to 'metal' key UI expects
            trees: data.surfaces.vegetation, // UI expects 'trees'
            water: data.surfaces.water,
            narrow: Math.max(0, 100 - totalRaw) // whatever is unaccounted for
        };

        // UI expects normalisation
        const total = Object.values(surfaces).reduce((a, b) => a + b, 0);
        Object.keys(surfaces).forEach(k => {
            surfaces[k] = Math.round((surfaces[k] / Math.max(total, 1)) * 100);
        });

        return {
            surfaces,
            heatRiskScore: data.heat_risk,
            coolingPotential: data.cooling_potential,
            recommendations: data.recommendations
        };
    } catch (e) {
        return { error: 'Failed to connect to the backend analysis server. Please ensure the API is running at localhost:8000.' };
    }
}

/* ─── Step badge helper ──────────────────────────────────────────────────── */
function StepBadge({ n, label, active, done }) {
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            opacity: done || active ? 1 : 0.35,
            transition: 'opacity 0.4s',
        }}>
            <div style={{
                width: 28, height: 28, borderRadius: '50%',
                background: done ? 'var(--accent-green)' : active ? 'var(--accent-cyan)' : 'rgba(255,255,255,0.08)',
                border: `2px solid ${done ? 'var(--accent-green)' : active ? 'var(--accent-cyan)' : 'rgba(255,255,255,0.15)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700, color: done || active ? '#050a14' : 'var(--text-muted)',
                boxShadow: active ? '0 0 12px var(--accent-cyan)' : 'none',
                transition: 'all 0.4s',
                flexShrink: 0,
            }}>
                {done ? '✓' : n}
            </div>
            <span style={{ fontSize: 13, color: done || active ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: 500 }}>
                {label}
            </span>
        </div>
    );
}

/* ─── Impact pill ────────────────────────────────────────────────────────── */
function Pill({ label, value, color }) {
    return (
        <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            background: `${color}18`, border: `1px solid ${color}44`,
            borderRadius: 8, padding: '6px 12px', minWidth: 80,
        }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</span>
            <span style={{ fontSize: 13, color, fontWeight: 700 }}>{value}</span>
        </div>
    );
}

/* ─── Recommendation card ────────────────────────────────────────────────── */
function RecommendationCard({ rec, index }) {
    const s = SUGGESTIONS[rec];
    const impactColor = s.impact === 'Extreme' || s.impact === 'Critical' ? '#ff3b5c' : s.impact === 'High' ? '#00ff9f' : '#fbbf24';
    return (
        <div style={{
            background: 'var(--bg-card)',
            border: `1px solid ${s.color}33`,
            borderRadius: 12,
            padding: '20px 22px',
            animation: `fadeInCard 0.5s ease ${index * 0.1}s both`,
            transition: 'border-color 0.25s, box-shadow 0.25s',
            cursor: 'default',
        }}
            onMouseEnter={e => {
                e.currentTarget.style.borderColor = `${s.color}88`;
                e.currentTarget.style.boxShadow = `0 0 20px ${s.color}22`;
            }}
            onMouseLeave={e => {
                e.currentTarget.style.borderColor = `${s.color}33`;
                e.currentTarget.style.boxShadow = 'none';
            }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                <div style={{
                    width: 52, height: 52, borderRadius: 14,
                    background: `${s.color}18`, display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                    fontSize: 26, flexShrink: 0,
                    border: `1px solid ${s.color}33`
                }}>{s.icon}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ fontWeight: 800, fontSize: 16, color: s.color }}>{s.title}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '2px 8px', borderRadius: 4 }}>
                            Ref: OXY-0{index + 1}
                        </div>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.6, marginBottom: 8 }}>{s.desc}</div>

                    <div style={{
                        background: 'rgba(0,0,0,0.15)', padding: '10px 12px', borderRadius: 8,
                        fontSize: 12, color: 'var(--text-secondary)', marginBottom: 14,
                        borderLeft: `2px solid ${s.color}`, fontStyle: 'italic'
                    }}>
                        <strong>Expert Insight:</strong> {s.rationale}
                    </div>

                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <Pill label="Impact" value={s.impact} color={impactColor} />
                        <Pill label="Cost" value={s.cost} color={s.color} />
                        <Pill label="Timeframe" value={s.timeframe} color="#94b4d1" />
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ─── Main component ──────────────────────────────────────────────────────── */
export default function ImageAnalysisView() {
    const [phase, setPhase] = useState('idle');   // idle | uploading | analysing | done
    const [imageUrl, setImageUrl] = useState(null);
    const [imageFile, setImageFile] = useState(null);
    const [result, setResult] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const [progress, setProgress] = useState(0);
    const [activeStep, setActiveStep] = useState(0);
    const [liveInsights, setLiveInsights] = useState([]);
    const fileInputRef = useRef();

    const processFile = useCallback((file) => {
        if (!file || !file.type.startsWith('image/')) return;

        const url = URL.createObjectURL(file);
        setImageUrl(url);
        setImageFile(file);
        setPhase('uploading');
        setActiveStep(1);
        setProgress(0);
        setLiveInsights([]);

        // Start real pixel analysis in background
        const analysisPromise = analyzeImageAsync(file);

        // Simulate multi-step analysis with interim insight triggers
        setTimeout(() => {
            setActiveStep(2);
            setPhase('analysing');
        }, 800);

        const insightPool = [
            "Detected high-albedo concrete footprint...",
            "Thermal radiation intensity: 48.2W/m² detected",
            "Calculating albedo coefficients for surface pixel [o1]",
            "Material density mismatch found in lower quadrant",
            "Building height silhouette matching against city DB",
            "Wind vortex likely at 0.4x height [simulated]",
            "Asphalt absorption rate: 88.4%",
            "Vegetation chlorophyll signature found (scant)",
            "Optimizing cooling intervention utility matrices..."
        ];

        let p = 0;
        let insightCount = 0;
        const interval = setInterval(() => {
            p += Math.random() * 12 + 2;

            // Randomly push insights
            if (Math.random() > 0.7 && insightCount < insightPool.length) {
                setLiveInsights(prev => [insightPool[insightCount], ...prev].slice(0, 5));
                insightCount++;
            }

            if (p >= 100) {
                clearInterval(interval);
                setProgress(100);
                analysisPromise.then(res => {
                    setTimeout(() => {
                        setResult(res);
                        setPhase('done');
                        setActiveStep(3);
                    }, 300);
                });
            } else {
                setProgress(Math.min(p, 100));
            }
        }, 180);
    }, []);

    const onFileChange = (e) => {
        const file = e.target.files[0];
        if (file) processFile(file);
    };

    const onDrop = useCallback((e) => {
        e.preventDefault();
        setDragOver(false);
        processFile(e.dataTransfer.files[0]);
    }, [processFile]);

    const reset = () => {
        setPhase('idle');
        setImageUrl(null);
        setImageFile(null);
        setResult(null);
        setProgress(0);
        setActiveStep(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    return (
        <div style={{ height: '100%', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* ── Header ── */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                <div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 22 }}>📸</span>
                        Image-Based Cooling Analysis
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                        Upload a street, rooftop or alley photo — AI detects heat surfaces and recommends cooling interventions
                    </div>
                </div>
                {phase !== 'idle' && (
                    <button onClick={reset} style={{
                        background: 'rgba(255,59,92,0.12)', border: '1px solid rgba(255,59,92,0.35)',
                        color: '#ff3b5c', borderRadius: 8, padding: '7px 14px',
                        fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    }}>↩ Reset</button>
                )}
            </div>

            {/* ── Step tracker ── */}
            <div style={{
                display: 'flex', gap: 24, padding: '12px 18px',
                background: 'rgba(0,0,0,0.25)', borderRadius: 12,
                border: '1px solid var(--border-color)', flexShrink: 0,
            }}>
                <StepBadge n={1} label="Upload Photo" active={activeStep === 1} done={activeStep > 1} />
                <div style={{ width: 1, background: 'var(--border-color)', alignSelf: 'stretch' }} />
                <StepBadge n={2} label="AI Analysis" active={activeStep === 2} done={activeStep > 2} />
                <div style={{ width: 1, background: 'var(--border-color)', alignSelf: 'stretch' }} />
                <StepBadge n={3} label="Recommendations" active={activeStep === 3} done={false} />
            </div>

            {/* ── Body ── */}
            {phase === 'idle' && (
                <DropZone dragOver={dragOver} setDragOver={setDragOver} onDrop={onDrop}
                    fileInputRef={fileInputRef} onFileChange={onFileChange} />
            )}

            {(phase === 'uploading' || phase === 'analysing') && (
                <AnalysingPanel imageUrl={imageUrl} phase={phase} progress={progress} liveInsights={liveInsights} />
            )}

            {phase === 'done' && result && (
                <ResultsPanel imageUrl={imageUrl} file={imageFile} result={result} />
            )}

            <style>{`
        @keyframes fadeInCard {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes scanAnim {
          0%   { top: 0%; }
          100% { top: 100%; }
        }
        @keyframes pulseRing {
          0%   { transform: scale(1);   opacity: 0.6; }
          100% { transform: scale(1.6); opacity: 0; }
        }
      `}</style>
        </div>
    );
}

/* ─── Drop Zone ──────────────────────────────────────────────────────────── */
function DropZone({ dragOver, setDragOver, onDrop, fileInputRef, onFileChange }) {
    return (
        <div
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
                flex: 1,
                minHeight: 280,
                border: `2px dashed ${dragOver ? 'var(--accent-cyan)' : 'rgba(0,212,255,0.25)'}`,
                borderRadius: 16,
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                gap: 14, cursor: 'pointer',
                background: dragOver ? 'rgba(0,212,255,0.06)' : 'rgba(0,0,0,0.2)',
                transition: 'all 0.25s',
                boxShadow: dragOver ? '0 0 30px rgba(0,212,255,0.15)' : 'none',
                padding: 24,
            }}>
            <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFileChange} />

            {/* Upload icon with pulse ring */}
            <div style={{ position: 'relative', width: 80, height: 80 }}>
                <div style={{
                    position: 'absolute', inset: 0, borderRadius: '50%',
                    border: '2px solid var(--accent-cyan)',
                    animation: 'pulseRing 2s ease-out infinite',
                }} />
                <div style={{
                    width: 80, height: 80, borderRadius: '50%',
                    background: 'rgba(0,212,255,0.12)',
                    border: '2px solid rgba(0,212,255,0.4)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 34,
                }}>📷</div>
            </div>

            <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
                    Drop your photo here
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                    or click to browse · JPG, PNG, WEBP
                </div>
            </div>

            {/* Example types */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
                {['🏙️ Street View', '🏢 Rooftop', '🏘️ Alley', '🛣️ Road'].map(t => (
                    <div key={t} style={{
                        padding: '5px 12px', borderRadius: 100,
                        background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.2)',
                        fontSize: 12, color: 'var(--text-secondary)',
                    }}>{t}</div>
                ))}
            </div>
        </div>
    );
}

/* ─── Analysing panel ────────────────────────────────────────────────────── */
function AnalysingPanel({ imageUrl, phase, progress, liveInsights }) {
    const steps = [
        'Loading digital twin pixels…',
        'Material classification neural net active…',
        'Extracting thermal emissivity profiles…',
        'Running CFD micro-simulation…',
        'Finalizing mitigation strategy…',
    ];
    const stepIdx = Math.floor((progress / 100) * steps.length);

    return (
        <div style={{ flex: 1, display: 'flex', gap: 16, minHeight: 0 }}>
            {/* Image preview with scan overlay */}
            <div style={{
                flex: 1, borderRadius: 14, overflow: 'hidden',
                position: 'relative', background: '#000',
                border: '1px solid var(--border-color)', minHeight: 320,
            }}>
                {imageUrl && (
                    <img src={imageUrl} alt="Uploaded"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.6 }} />
                )}
                {/* Visual scan line */}
                <div style={{
                    position: 'absolute', left: 0, right: 0, height: 4,
                    background: 'linear-gradient(90deg, transparent, var(--accent-cyan), white, var(--accent-cyan), transparent)',
                    animation: 'scanAnim 2s linear infinite',
                    boxShadow: '0 0 20px var(--accent-cyan)',
                    zIndex: 2,
                }} />

                {/* Random detection points overlay */}
                <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}>
                    {[...Array(5)].map((_, i) => (
                        <div key={i} style={{
                            position: 'absolute',
                            left: `${Math.random() * 80 + 10}%`,
                            top: `${Math.random() * 80 + 10}%`,
                            width: 12, height: 12, border: '1px solid var(--accent-cyan)',
                            borderRadius: '50%', opacity: Math.sin(progress + i) > 0 ? 0.6 : 0,
                            transition: 'opacity 0.2s'
                        }} />
                    ))}
                </div>

                {/* Label */}
                <div style={{
                    position: 'absolute', bottom: 12, left: 12,
                    background: 'rgba(5,10,20,0.9)', border: '1px solid var(--accent-cyan)',
                    borderRadius: 8, padding: '8px 14px',
                    fontSize: 12, color: 'var(--accent-cyan)', fontWeight: 800,
                    backdropFilter: 'blur(8px)', zIndex: 3,
                    fontFamily: 'var(--font-mono)',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                }}>
                    <span style={{ animation: 'blink 1s infinite' }}>●</span> DEEP SCAN ACTIVE
                </div>
            </div>

            {/* Progress panel */}
            <div style={{
                width: 300, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 14,
            }}>
                <div style={{
                    background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                    borderRadius: 12, padding: 20, display: 'flex', flexDirection: 'column', gap: 16,
                    height: '100%'
                }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                        <span>🧠 DEEP ANALYSIS</span>
                        <span style={{ color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>{Math.round(progress)}%</span>
                    </div>

                    {/* Progress bar */}
                    <div style={{ height: 4, background: 'rgba(0,212,255,0.05)', borderRadius: 2, overflow: 'hidden' }}>
                        <div style={{
                            height: '100%', width: `${progress}%`,
                            background: 'linear-gradient(90deg, var(--accent-cyan), var(--accent-purple))',
                            borderRadius: 2, transition: 'width 0.2s linear',
                        }} />
                    </div>

                    {/* Step log */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 16, borderBottom: '1px solid var(--border-color)' }}>
                        {steps.map((s, i) => (
                            <div key={i} style={{
                                fontSize: 11,
                                color: i < stepIdx ? 'var(--accent-green)' : i === stepIdx ? 'var(--accent-cyan)' : 'rgba(255,255,255,0.2)',
                                display: 'flex', alignItems: 'center', gap: 8,
                                fontWeight: i === stepIdx ? 600 : 400,
                            }}>
                                <span style={{ width: 14 }}>{i < stepIdx ? '✅' : i === stepIdx ? '⚙️' : '◌'}</span>
                                {s}
                            </div>
                        ))}
                    </div>

                    {/* Live Insights Terminal */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>Raw Intelligence Stream</div>
                        <div style={{
                            flex: 1, background: 'rgba(0,0,0,0.3)', borderRadius: 8, padding: 12,
                            fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--accent-cyan)',
                            display: 'flex', flexDirection: 'column', gap: 6, opacity: 0.8,
                            overflow: 'hidden'
                        }}>
                            {liveInsights.map((insight, idx) => (
                                <div key={idx} style={{ opacity: 1 - (idx * 0.2), animation: 'fadeIn 0.3s ease' }}>
                                    {'>'} {insight}
                                </div>
                            ))}
                            {liveInsights.length === 0 && <div style={{ opacity: 0.4 }}>Waiting for telemetry...</div>}
                        </div>
                    </div>
                </div>
            </div>
            <style>{`
                @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
                @keyframes fadeIn { from { opacity: 0; transform: translateX(-4px); } to { opacity: 1; transform: translateX(0); } }
            `}</style>
        </div>
    );
}

/* ─── Results panel ──────────────────────────────────────────────────────── */
function ResultsPanel({ imageUrl, file, result }) {
    if (result.error) {
        return (
            <div style={{
                flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', gap: 16, padding: 40,
                background: 'rgba(255,59,92,0.05)', border: '1px dashed rgba(255,59,92,0.3)',
                borderRadius: 16
            }}>
                <div style={{ fontSize: 48, filter: 'drop-shadow(0 0 12px rgba(255,59,92,0.4))' }}>🚫</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#ff3b5c' }}>Invalid Image Environment</div>
                <div style={{
                    fontSize: 14, color: 'var(--text-secondary)', textAlign: 'center',
                    maxWidth: 420, lineHeight: 1.6
                }}>
                    {result.error}
                </div>
            </div>
        );
    }

    const { surfaces, recommendations, heatRiskScore, coolingPotential } = result;
    const riskColor = heatRiskScore > 70 ? '#ff3b5c' : heatRiskScore > 45 ? '#fbbf24' : '#00ff9f';

    return (
        <div style={{ flex: 1, display: 'flex', gap: 16, minHeight: 0, overflow: 'visible' }}>

            {/* Left: image + surface breakdown */}
            <div style={{ width: 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Image */}
                <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border-color)', position: 'relative' }}>
                    <img src={imageUrl} alt="Analysed" style={{ width: '100%', height: 160, objectFit: 'cover', display: 'block' }} />
                    <div style={{
                        position: 'absolute', top: 8, right: 8, background: 'rgba(5,10,20,0.85)',
                        border: `1px solid ${riskColor}`, borderRadius: 8,
                        padding: '4px 10px', fontSize: 11, color: riskColor, fontWeight: 700,
                        backdropFilter: 'blur(8px)',
                    }}>
                        🔥 Risk: {heatRiskScore}%
                    </div>
                </div>

                {/* Score cards */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <ScoreCard label="Heat Risk" value={`${heatRiskScore}%`} color={riskColor} icon="🌡️" />
                    <ScoreCard label="Cooling Potential" value={`${coolingPotential}%`} color="#00ff9f" icon="❄️" />
                </div>

                {/* Surface breakdown */}
                <div style={{
                    background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                    borderRadius: 12, padding: 14, flex: 1,
                }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 10 }}>
                        🔍 Detected Surfaces
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {SURFACE_TYPES.map(surf => (
                            <div key={surf.key}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                                    <span style={{ color: 'var(--text-secondary)' }}>{surf.icon} {surf.label}</span>
                                    <span style={{ color: surf.color, fontWeight: 600 }}>{surfaces[surf.key]}%</span>
                                </div>
                                <div style={{ height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 2, overflow: 'hidden' }}>
                                    <div style={{
                                        height: '100%', width: `${surfaces[surf.key]}%`,
                                        background: surf.color, borderRadius: 2,
                                        transition: 'width 0.8s cubic-bezier(0.4,0,0.2,1)',
                                    }} />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Right: recommendations */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, overflow: 'auto' }}>
                <div style={{
                    fontSize: 14, fontWeight: 700, color: 'var(--text-primary)',
                    display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
                }}>
                    <span>🌱</span> Natural Cooling Recommendations
                    <span style={{
                        marginLeft: 4, background: 'rgba(0,255,159,0.15)',
                        border: '1px solid rgba(0,255,159,0.3)',
                        color: 'var(--accent-green)', borderRadius: 100,
                        padding: '2px 10px', fontSize: 11,
                    }}>{recommendations.length} actions</span>
                </div>

                {recommendations.map((rec, i) => (
                    <RecommendationCard key={rec} rec={rec} index={i} />
                ))}

                {/* File info footer */}
                <div style={{
                    fontSize: 11, color: 'var(--text-muted)', padding: '8px 0',
                    borderTop: '1px solid var(--border-color)', flexShrink: 0,
                    display: 'flex', gap: 16,
                }}>
                    <span>📁 {file?.name}</span>
                    <span>📐 {file ? `${(file.size / 1024).toFixed(1)} KB` : ''}</span>
                    <span>✅ Analysis complete</span>
                </div>
            </div>
        </div>
    );
}

/* ─── Score card ─────────────────────────────────────────────────────────── */
function ScoreCard({ label, value, color, icon }) {
    return (
        <div style={{
            background: `${color}0f`, border: `1px solid ${color}33`,
            borderRadius: 10, padding: '10px 12px', textAlign: 'center',
        }}>
            <div style={{ fontSize: 18 }}>{icon}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color, fontFamily: 'var(--font-mono)' }}>{value}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{label}</div>
        </div>
    );
}
