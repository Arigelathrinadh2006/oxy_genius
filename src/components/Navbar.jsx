import { useSimulation } from '../context/SimulationContext';
import { Wind, Thermometer, Activity, Cpu, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export default function Navbar() {
    const { state } = useSimulation();
    const { status, heatZones, buildings, windVectors } = state;

    const statusConfig = {
        idle: { color: '#4a6a8a', label: 'Ready', icon: <span className="status-dot idle" /> },
        fetching: { color: '#fbbf24', label: 'Fetching Data...', icon: <Loader2 size={12} className="animate-spin-slow" style={{ color: '#fbbf24' }} /> },
        simulating: { color: '#00d4ff', label: 'Simulating...', icon: <Loader2 size={12} className="animate-spin-slow" style={{ color: '#00d4ff' }} /> },
        optimizing: { color: '#8b5cf6', label: 'Optimizing (GA)...', icon: <Loader2 size={12} className="animate-spin-slow" style={{ color: '#8b5cf6' }} /> },
        done: { color: '#00ff9f', label: 'Complete', icon: <span className="status-dot active" /> },
        error: { color: '#ff3b5c', label: 'Error', icon: <span className="status-dot error" /> },
    };

    const cfg = statusConfig[status] || statusConfig.idle;

    return (
        <nav className="navbar">
            <div className="navbar-logo">
                <div className="logo-icon">
                    <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                        <circle cx="14" cy="14" r="12" stroke="url(#grad)" strokeWidth="2" />
                        <path d="M8 14 Q11 8 14 14 Q17 20 20 14" stroke="#00d4ff" strokeWidth="2" fill="none" strokeLinecap="round" />
                        <circle cx="14" cy="14" r="3" fill="#00ff9f" opacity="0.8" />
                        <defs>
                            <linearGradient id="grad" x1="0" y1="0" x2="28" y2="28">
                                <stop offset="0%" stopColor="#00d4ff" />
                                <stop offset="100%" stopColor="#00ff9f" />
                            </linearGradient>
                        </defs>
                    </svg>
                </div>
                <div>
                    <div className="logo-text">Oxy<span className="text-gradient">Genius</span></div>
                    <div className="logo-sub">Urban Airflow Intelligence</div>
                </div>
            </div>

            <div className="navbar-stats">
                <div className="nav-stat tooltip">
                    <Wind size={14} color="#00d4ff" />
                    <span>{buildings.length}</span>
                    <span className="nav-stat-label">Buildings</span>
                    <div className="tooltip-content">Buildings loaded from OSM</div>
                </div>
                <div className="nav-stat tooltip">
                    <Thermometer size={14} color="#ff6b35" />
                    <span>{heatZones.length}</span>
                    <span className="nav-stat-label">Heat Zones</span>
                    <div className="tooltip-content">Detected heat stagnation zones</div>
                </div>
                <div className="nav-stat tooltip">
                    <Activity size={14} color="#8b5cf6" />
                    <span>{windVectors.length}</span>
                    <span className="nav-stat-label">Vectors</span>
                    <div className="tooltip-content">Wind flow vectors computed</div>
                </div>
            </div>

            <div className="navbar-status" style={{ color: cfg.color }}>
                {cfg.icon}
                <span className="status-label">{cfg.label}</span>
            </div>

            <style>{`
        .navbar {
          position: sticky;
          top: 0;
          z-index: 100;
          display: flex;
          align-items: center;
          gap: 24px;
          padding: 12px 24px;
          background: rgba(5, 10, 20, 0.9);
          backdrop-filter: blur(20px);
          border-bottom: 1px solid rgba(0, 212, 255, 0.12);
        }
        .navbar-logo {
          display: flex;
          align-items: center;
          gap: 12px;
          text-decoration: none;
          flex-shrink: 0;
        }
        .logo-icon {
          animation: float 3s ease-in-out infinite;
        }
        .logo-text {
          font-family: var(--font-display);
          font-size: 22px;
          font-weight: 700;
          color: var(--text-primary);
          line-height: 1;
        }
        .logo-sub {
          font-size: 10px;
          color: var(--text-muted);
          letter-spacing: 1.5px;
          text-transform: uppercase;
          margin-top: 2px;
        }
        .navbar-stats {
          display: flex;
          gap: 12px;
          margin-left: auto;
        }
        .nav-stat {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          background: rgba(0, 0, 0, 0.3);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          font-size: 13px;
          font-weight: 600;
          color: var(--text-primary);
          cursor: default;
        }
        .nav-stat-label {
          font-size: 11px;
          font-weight: 400;
          color: var(--text-muted);
        }
        .navbar-status {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          font-weight: 500;
          padding: 6px 12px;
          background: rgba(0,0,0,0.3);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          flex-shrink: 0;
        }
        .status-label {
          white-space: nowrap;
        }
        @media (max-width: 768px) {
          .navbar-stats { display: none; }
          .nav-stat-label { display: none; }
        }
      `}</style>
        </nav>
    );
}
