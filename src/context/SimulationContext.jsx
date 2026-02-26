import { createContext, useContext, useReducer, useCallback } from 'react';

const SimulationContext = createContext(null);

const initialState = {
    // Location
    location: { lat: 28.6139, lon: 77.2090, name: 'New Delhi, India' },

    // Data
    buildings: [],
    weatherData: null,
    nasaData: null,

    // Simulation
    simGrid: null,
    heatZones: [],
    windVectors: [],
    interventions: [],
    gaHistory: [],

    // Settings
    gridSize: 40,
    windSpeed: 3,
    windDirection: 270,
    heatThreshold: 35,
    weatherApiKey: '',

    // Status
    status: 'idle', // idle | fetching | simulating | optimizing | done
    progress: 0,
    error: null,
    logs: [],

    // UI
    activeView: 'map', // map | 3d | heatmap | analytics
    activeTab: 'setup',
};

function reducer(state, action) {
    switch (action.type) {
        case 'SET_LOCATION':
            return { ...state, location: action.payload, buildings: [], simGrid: null, heatZones: [], windVectors: [] };
        case 'SET_BUILDINGS':
            return { ...state, buildings: action.payload };
        case 'SET_WEATHER':
            return { ...state, weatherData: action.payload };
        case 'SET_NASA':
            return { ...state, nasaData: action.payload };
        case 'SET_SIM_GRID':
            return { ...state, simGrid: action.payload };
        case 'SET_HEAT_ZONES':
            return { ...state, heatZones: action.payload };
        case 'SET_WIND_VECTORS':
            return { ...state, windVectors: action.payload };
        case 'SET_INTERVENTIONS':
            return { ...state, interventions: action.payload };
        case 'SET_GA_HISTORY':
            return { ...state, gaHistory: action.payload };
        case 'SET_STATUS':
            return { ...state, status: action.payload };
        case 'SET_PROGRESS':
            return { ...state, progress: action.payload };
        case 'SET_ERROR':
            return { ...state, error: action.payload };
        case 'ADD_LOG':
            return { ...state, logs: [...state.logs.slice(-50), { time: new Date().toLocaleTimeString(), msg: action.payload }] };
        case 'SET_SETTING':
            return { ...state, [action.key]: action.value };
        case 'SET_ACTIVE_VIEW':
            return { ...state, activeView: action.payload };
        case 'SET_ACTIVE_TAB':
            return { ...state, activeTab: action.payload };
        case 'RESET':
            return { ...initialState, location: state.location, weatherApiKey: state.weatherApiKey };
        default:
            return state;
    }
}

export function SimulationProvider({ children }) {
    const [state, dispatch] = useReducer(reducer, initialState);

    const addLog = useCallback((msg) => dispatch({ type: 'ADD_LOG', payload: msg }), []);
    const setSetting = useCallback((key, value) => dispatch({ type: 'SET_SETTING', key, value }), []);

    return (
        <SimulationContext.Provider value={{ state, dispatch, addLog, setSetting }}>
            {children}
        </SimulationContext.Provider>
    );
}

export function useSimulation() {
    const ctx = useContext(SimulationContext);
    if (!ctx) throw new Error('useSimulation must be used inside SimulationProvider');
    return ctx;
}
