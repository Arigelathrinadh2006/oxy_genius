import { useCallback, useState, useEffect, useRef } from 'react';
import { useSimulation } from '../context/SimulationContext';
import {
    fetchBuildingsOSM, fetchWeatherData, fetchNASAPowerData,
    computeBBox, generateMockBuildings, geocodeCity
} from '../services/api';
import {
    buildingToGrid, runAirflowSimulation, detectHeatZones,
    getWindVectors, runGeneticAlgorithm
} from '../simulation/engine';
import {
    MapPin, Wind, Thermometer, Cpu, Play, RotateCcw,
    Search, ChevronRight, Zap, Globe, Database, Loader
} from 'lucide-react';

const GRID_SIZE = 40;

export default function ControlPanel() {
    const { state, dispatch, addLog, setSetting } = useSimulation();
    const [searchQuery, setSearchQuery] = useState(state.location.name);
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [highlightIdx, setHighlightIdx] = useState(-1);
    const searchContainerRef = useRef(null);
    const debounceRef = useRef(null);
    const [clock, setClock] = useState(new Date());

    useEffect(() => {
        const t = setInterval(() => setClock(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    // Keep input in sync when location changes externally (e.g. RESET)
    useEffect(() => {
        setSearchQuery(state.location.name);
    }, [state.location.name]);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handler = (e) => {
            if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
                setSearchResults([]);
                setHighlightIdx(-1);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // Debounced auto-suggest (fires 400ms after user stops typing)
    const handleSearchInput = (value) => {
        setSearchQuery(value);
        setHighlightIdx(-1);
        clearTimeout(debounceRef.current);
        if (!value.trim() || value.trim().length < 2) { setSearchResults([]); return; }
        debounceRef.current = setTimeout(async () => {
            setSearching(true);
            try {
                const results = await geocodeCity(value);
                setSearchResults(results.slice(0, 5));
            } catch {
                setSearchResults([]);
            }
            setSearching(false);
        }, 400);
    };

    // Manual trigger (Enter key or button click)
    const runSearch = async () => {
        if (!searchQuery.trim()) return;
        clearTimeout(debounceRef.current);
        setSearching(true);
        try {
            const results = await geocodeCity(searchQuery);
            setSearchResults(results.slice(0, 5));
        } catch {
            addLog('⚠️ Geocoding failed, check your connection');
        }
        setSearching(false);
    };

    // Keyboard navigation inside the dropdown
    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            if (highlightIdx >= 0 && searchResults[highlightIdx]) {
                selectLocation(searchResults[highlightIdx]);
            } else {
                runSearch();
            }
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightIdx(i => Math.min(i + 1, searchResults.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightIdx(i => Math.max(i - 1, 0));
        } else if (e.key === 'Escape') {
            setSearchResults([]);
            setHighlightIdx(-1);
        }
    };

    const { status, windSpeed, windDirection, heatThreshold, weatherApiKey, location } = state;

    const selectLocation = (result) => {
        const name = result.display_name.split(',').slice(0, 2).join(', ');
        dispatch({
            type: 'SET_LOCATION',
            payload: { lat: parseFloat(result.lat), lon: parseFloat(result.lon), name }
        });
        addLog(`📍 Location set to ${name}`);
        setSearchResults([]);
        setHighlightIdx(-1);
        setSearchQuery(name);
        // Switch to map view so user sees the new location
        dispatch({ type: 'SET_ACTIVE_VIEW', payload: 'map' });
    };

    const runFullPipeline = useCallback(async () => {
        dispatch({ type: 'RESET' });
        dispatch({ type: 'SET_STATUS', payload: 'fetching' });
        dispatch({ type: 'SET_PROGRESS', payload: 5 });
        addLog(`🚀 Starting pipeline for ${location.name}`);

        try {
            // Step 1: Fetch buildings
            addLog('📡 Fetching buildings from OpenStreetMap...');
            dispatch({ type: 'SET_PROGRESS', payload: 15 });
            let buildings;
            try {
                buildings = await fetchBuildingsOSM(location.lat, location.lon, 600);
                if (buildings.length < 5) throw new Error('Too few buildings');
                addLog(`✅ Loaded ${buildings.length} buildings from OSM`);
            } catch {
                addLog('⚠️ OSM fetch failed, using generated data');
                buildings = generateMockBuildings(location.lat, location.lon, 35);
                addLog(`✅ Generated ${buildings.length} mock buildings`);
            }
            dispatch({ type: 'SET_BUILDINGS', payload: buildings });
            dispatch({ type: 'SET_PROGRESS', payload: 30 });

            // Step 2: Fetch weather
            addLog('🌤️ Fetching weather data...');
            const [weather, nasa] = await Promise.all([
                fetchWeatherData(location.lat, location.lon, weatherApiKey),
                fetchNASAPowerData(location.lat, location.lon)
            ]);
            dispatch({ type: 'SET_WEATHER', payload: weather });
            dispatch({ type: 'SET_NASA', payload: nasa });
            addLog(`✅ Weather: ${weather.temperature.toFixed(1)}°C, Wind: ${weather.windSpeed.toFixed(1)} m/s @ ${weather.windDirection.toFixed(0)}°`);
            dispatch({ type: 'SET_PROGRESS', payload: 45 });

            // Step 3: Build grid + simulate
            dispatch({ type: 'SET_STATUS', payload: 'simulating' });
            addLog('🔄 Building simulation grid...');
            const bbox = computeBBox(buildings);
            const grid = buildingToGrid(buildings, GRID_SIZE, GRID_SIZE, bbox);

            addLog(`🌬️ Running airflow simulation (wind: ${weather.windSpeed.toFixed(1)} m/s @ ${weather.windDirection.toFixed(0)}°)...`);
            const simGrid = runAirflowSimulation(grid, weather.windSpeed, weather.windDirection, 60);
            dispatch({ type: 'SET_SIM_GRID', payload: simGrid });
            dispatch({ type: 'SET_PROGRESS', payload: 65 });

            // Step 4: Detect heat zones
            addLog('🌡️ Detecting heat stagnation zones...');
            const zones = detectHeatZones(simGrid, heatThreshold);
            const vectors = getWindVectors(simGrid, 3);
            dispatch({ type: 'SET_HEAT_ZONES', payload: zones });
            dispatch({ type: 'SET_WIND_VECTORS', payload: vectors });
            addLog(`✅ Found ${zones.length} heat zones, ${vectors.length} wind vectors`);
            dispatch({ type: 'SET_PROGRESS', payload: 75 });

            // Step 5: Genetic algorithm
            dispatch({ type: 'SET_STATUS', payload: 'optimizing' });
            addLog('🧬 Running Genetic Algorithm for cooling optimization...');

            let gaHistoryAcc = [];
            const { bestSolution, bestFitness, history } = runGeneticAlgorithm(
                zones,
                simGrid,
                GRID_SIZE,
                GRID_SIZE,
                { populationSize: 30, generations: 50, numInterventions: 10 },
                ({ gen, generations, bestFitness: bf, history: h }) => {
                    gaHistoryAcc = h;
                    dispatch({ type: 'SET_PROGRESS', payload: 75 + Math.floor((gen / generations) * 20) });
                }
            );

            dispatch({ type: 'SET_INTERVENTIONS', payload: bestSolution || [] });
            dispatch({ type: 'SET_GA_HISTORY', payload: history });
            addLog(`✅ GA complete! Best fitness: ${bestFitness.toFixed(2)}, ${bestSolution?.length || 0} interventions`);
            dispatch({ type: 'SET_PROGRESS', payload: 100 });
            dispatch({ type: 'SET_STATUS', payload: 'done' });
            addLog('🎉 Simulation complete! Switch to visualization tabs to explore results.');

        } catch (err) {
            addLog(`❌ Error: ${err.message}`);
            dispatch({ type: 'SET_ERROR', payload: err.message });
            dispatch({ type: 'SET_STATUS', payload: 'error' });
        }
    }, [location, windSpeed, windDirection, heatThreshold, weatherApiKey, dispatch, addLog]);

    const isRunning = ['fetching', 'simulating', 'optimizing'].includes(status);

    return (
        <div className="control-panel">
            {/* Location Search */}
            <section className="cp-section">
                <div className="cp-section-title">
                    <Globe size={14} />
                    Location
                </div>
                <div className="search-box" ref={searchContainerRef} style={{ position: 'relative' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                        <input
                            className="input"
                            value={searchQuery}
                            onChange={e => handleSearchInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Search city or location..."
                            autoComplete="off"
                            spellCheck={false}
                        />
                        {searching && (
                            <div style={{
                                position: 'absolute', right: 10, top: '50%',
                                transform: 'translateY(-50%)',
                                color: 'var(--accent-cyan)', display: 'flex',
                                animation: 'spin-slow 1s linear infinite',
                            }}>
                                <Loader size={14} />
                            </div>
                        )}
                    </div>
                    <button
                        className="btn btn-secondary search-btn"
                        onClick={runSearch}
                        disabled={searching}
                        title="Search"
                    >
                        <Search size={14} />
                    </button>

                    {searchResults.length > 0 && (
                        <div className="search-results">
                            {searchResults.map((r, i) => (
                                <button
                                    key={i}
                                    className={`search-result-item ${i === highlightIdx ? 'highlighted' : ''}`}
                                    onMouseEnter={() => setHighlightIdx(i)}
                                    onClick={() => selectLocation(r)}
                                    tabIndex={-1}
                                >
                                    <MapPin size={12} />
                                    <span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {r.display_name.split(',').slice(0, 3).join(', ')}
                                    </span>
                                    <ChevronRight size={12} style={{ opacity: 0.5, flexShrink: 0 }} />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="location-display">
                    <MapPin size={12} color="#00d4ff" />
                    <span>{location.name}</span>
                    <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '11px' }}>
                        {location.lat.toFixed(4)}, {location.lon.toFixed(4)}
                    </span>
                </div>
            </section>

            <div className="divider" />

            {/* Wind Settings */}
            <section className="cp-section">
                <div className="cp-section-title">
                    <Wind size={14} />
                    Wind Parameters
                </div>
                <div className="param-row">
                    <label>Speed: <span className="param-value">{windSpeed} m/s</span></label>
                    <input type="range" min="0.5" max="15" step="0.5" value={windSpeed}
                        onChange={e => setSetting('windSpeed', parseFloat(e.target.value))} className="slider" />
                </div>
                <div className="param-row">
                    <label>Direction: <span className="param-value">{windDirection}°</span>
                        <span style={{ marginLeft: 4, fontSize: 10, color: 'var(--text-muted)' }}>
                            {['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(windDirection / 45) % 8]}
                        </span>
                    </label>
                    <input type="range" min="0" max="359" step="1" value={windDirection}
                        onChange={e => setSetting('windDirection', parseFloat(e.target.value))} className="slider" />
                </div>
            </section>

            <div className="divider" />

            {/* Thermal Settings */}
            <section className="cp-section">
                <div className="cp-section-title">
                    <Thermometer size={14} />
                    Thermal Parameters
                </div>
                <div className="param-row">
                    <label>Heat Threshold: <span className="param-value" style={{ color: '#ff6b35' }}>{heatThreshold}°C</span></label>
                    <input type="range" min="28" max="50" step="1" value={heatThreshold}
                        onChange={e => setSetting('heatThreshold', parseFloat(e.target.value))} className="slider slider-heat" />
                </div>
            </section>

            <div className="divider" />

            {/* Run Button */}
            <button
                className="btn btn-primary run-btn"
                onClick={runFullPipeline}
                disabled={isRunning}
            >
                {isRunning ? (
                    <>
                        <Cpu size={16} className="animate-spin-slow" />
                        {status === 'fetching' ? 'Fetching Data...' :
                            status === 'simulating' ? 'Simulating...' :
                                'Optimizing GA...'}
                    </>
                ) : (
                    <>
                        <Play size={16} />
                        Run Simulation
                    </>
                )}
            </button>

            {status !== 'idle' && (
                <button
                    className="btn btn-secondary"
                    style={{ marginTop: 8, width: '100%', justifyContent: 'center' }}
                    onClick={() => { dispatch({ type: 'RESET' }); addLog('🔄 Simulation reset'); }}
                    disabled={isRunning}
                >
                    <RotateCcw size={14} />
                    Reset
                </button>
            )}

            {/* Progress */}
            {isRunning && (
                <div style={{ marginTop: 12 }}>
                    <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${state.progress}%` }} />
                    </div>
                    <div style={{ marginTop: 4, fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>
                        {state.progress}%
                    </div>
                </div>
            )}

            {/* Live Clock */}
            <div className="clock-widget">
                <div className="clock-label">
                    <Zap size={11} color="#fbbf24" />
                    Local Time
                </div>
                <div className="clock-time">
                    {clock.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
                </div>
                <div className="clock-sub">
                    <span>{clock.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</span>
                    <span>{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
                </div>
            </div>

            <style>{`
        .control-panel {
          display: flex;
          flex-direction: column;
          gap: 0;
          height: 100%;
          overflow-y: auto;
          padding: 16px;
        }
        .cp-section { margin-bottom: 4px; }
        .cp-section-title {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: var(--text-muted);
          margin-bottom: 10px;
        }
        .search-box {
          display: flex;
          gap: 8px;
        }
        .search-btn { padding: 10px 12px; flex-shrink: 0; }
        .search-results {
          position: absolute;
          top: calc(100% + 4px);
          left: 0;
          right: 0;
          background: var(--bg-card);
          border: 1px solid var(--border-hover);
          border-radius: var(--radius-md);
          overflow: hidden;
          z-index: 1000;
          box-shadow: 0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px rgba(0,212,255,0.1);
          animation: fadeIn 0.15s ease;
        }
        .search-result-item {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 10px 12px;
          background: transparent;
          border: none;
          border-bottom: 1px solid var(--border-color);
          color: var(--text-secondary);
          font-size: 12px;
          text-align: left;
          cursor: pointer;
          transition: var(--transition);
        }
        .search-result-item:last-child { border-bottom: none; }
        .search-result-item:hover,
        .search-result-item.highlighted { background: rgba(0, 212, 255, 0.08); color: var(--text-primary); }
        .location-display {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 8px;
          font-size: 12px;
          color: var(--text-secondary);
        }
        .param-row { margin-bottom: 10px; }
        .param-row label {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: var(--text-secondary);
          margin-bottom: 6px;
        }
        .param-value {
          font-family: var(--font-mono);
          font-size: 12px;
          color: var(--accent-cyan);
          font-weight: 600;
        }
        .slider {
          width: 100%;
          -webkit-appearance: none;
          height: 4px;
          background: rgba(0, 212, 255, 0.2);
          border-radius: 2px;
          outline: none;
          cursor: pointer;
        }
        .slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: var(--accent-cyan);
          box-shadow: 0 0 8px var(--accent-cyan);
          cursor: pointer;
        }
        .slider-heat::-webkit-slider-thumb { background: var(--accent-orange); box-shadow: 0 0 8px var(--accent-orange); }
        .run-btn {
          width: 100%;
          justify-content: center;
          padding: 14px;
          font-size: 15px;
          border-radius: var(--radius-md);
        }
        .clock-widget {
          margin-top: 16px;
          background: rgba(0,0,0,0.35);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 14px 16px;
          flex-shrink: 0;
          text-align: center;
        }
        .clock-label {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: var(--text-muted);
          margin-bottom: 10px;
          font-family: var(--font-main);
          font-weight: 700;
        }
        .clock-time {
          font-family: var(--font-mono);
          font-size: 32px;
          font-weight: 700;
          color: var(--accent-cyan);
          letter-spacing: 3px;
          text-shadow: 0 0 18px rgba(0,212,255,0.5);
          line-height: 1;
          margin-bottom: 8px;
        }
        .clock-sub {
          display: flex;
          justify-content: space-between;
          font-size: 10px;
          color: var(--text-muted);
          font-family: var(--font-mono);
        }
      `}</style>
        </div>
    );
}
