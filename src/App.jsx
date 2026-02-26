import { SimulationProvider } from './context/SimulationContext';
import Navbar from './components/Navbar';
import ControlPanel from './components/ControlPanel';
import MapView from './components/MapView';
import ThreeDView from './components/ThreeDView';
import HeatmapView from './components/HeatmapView';
import AnalyticsView from './components/AnalyticsView';
import ImageAnalysisView from './components/ImageAnalysisView';
import { useSimulation } from './context/SimulationContext';
import { Map, Box, Thermometer, BarChart2, Camera } from 'lucide-react';
import './index.css';

const VIEWS = [
  { id: 'map', label: 'Map View', icon: <Map size={14} />, component: MapView },
  { id: '3d', label: '3D Scene', icon: <Box size={14} />, component: ThreeDView },
  { id: 'heatmap', label: 'Heat Map', icon: <Thermometer size={14} />, component: HeatmapView },
  { id: 'image-analysis', label: 'Image AI', icon: <Camera size={14} />, component: ImageAnalysisView },
  { id: 'analytics', label: 'Analytics', icon: <BarChart2 size={14} />, component: AnalyticsView },
];

function AppContent() {
  const { state, dispatch } = useSimulation();
  const ActiveView = VIEWS.find(v => v.id === state.activeView)?.component || MapView;

  return (
    <div className="app-layout">
      {/* Background grid */}
      <div className="grid-bg" />

      {/* Navbar */}
      <Navbar />

      {/* Main content */}
      <div className="main-content">
        {/* Left sidebar - Control Panel */}
        <aside className="sidebar">
          <ControlPanel />
        </aside>

        {/* Right - View area */}
        <main className="view-area">
          {/* Tabs */}
          <div className="view-tabs">
            <div className="tab-bar">
              {VIEWS.map(view => (
                <button
                  key={view.id}
                  className={`tab-btn ${state.activeView === view.id ? 'active' : ''}`}
                  onClick={() => dispatch({ type: 'SET_ACTIVE_VIEW', payload: view.id })}
                  id={`tab-${view.id}`}
                >
                  {view.icon}
                  {view.label}
                </button>
              ))}
            </div>
          </div>

          {/* View container */}
          <div className="view-container">
            <ActiveView />
          </div>
        </main>
      </div>

      <style>{`
        .app-layout {
          display: flex;
          flex-direction: column;
          height: 100vh;
          overflow: hidden;
          position: relative;
          z-index: 1;
        }
        .main-content {
          display: flex;
          flex: 1;
          overflow: hidden;
          gap: 0;
        }
        .sidebar {
          width: 300px;
          flex-shrink: 0;
          border-right: 1px solid var(--border-color);
          background: rgba(5, 10, 20, 0.6);
          backdrop-filter: blur(10px);
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }
        .view-area {
          flex: 1;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          min-width: 0;
        }
        .view-tabs {
          padding: 12px 16px;
          border-bottom: 1px solid var(--border-color);
          background: rgba(5, 10, 20, 0.5);
          flex-shrink: 0;
        }
        .view-container {
          flex: 1;
          overflow: hidden;
          padding: 16px;
          position: relative;
        }
      `}</style>
    </div>
  );
}

function App() {
  return (
    <SimulationProvider>
      <AppContent />
    </SimulationProvider>
  );
}

export default App;
