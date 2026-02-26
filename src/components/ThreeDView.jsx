import { useRef, useMemo, Suspense } from 'react';
import { Canvas, useFrame, extend } from '@react-three/fiber';
import { OrbitControls, Environment, Grid, Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { useSimulation } from '../context/SimulationContext';
import { INTERVENTION_COLORS, INTERVENTION_ICONS } from '../simulation/engine';

function Building({ position, width, depth, height, type }) {
    const meshRef = useRef();
    const color = {
        residential: '#4a1d96',
        commercial: '#0e3a6e',
        office: '#064e3b',
        yes: '#1e3a5f',
    }[type] || '#1e3a5f';

    return (
        <group position={position}>
            <mesh ref={meshRef} castShadow receiveShadow>
                <boxGeometry args={[width, height, depth]} />
                <meshStandardMaterial
                    color={color}
                    emissive={color}
                    emissiveIntensity={0.15}
                    roughness={0.4}
                    metalness={0.6}
                />
            </mesh>
            {/* Glow edges */}
            <mesh>
                <boxGeometry args={[width + 0.02, height + 0.02, depth + 0.02]} />
                <meshStandardMaterial
                    color="#00d4ff"
                    emissive="#00d4ff"
                    emissiveIntensity={0.4}
                    wireframe
                    transparent
                    opacity={0.3}
                />
            </mesh>
        </group>
    );
}

function HeatZoneMesh({ x, z, temp, stagnant }) {
    const meshRef = useRef();
    const t = Math.min(Math.max((temp - 22) / 30, 0), 1);
    const color = new THREE.Color().setHSL(0.67 - t * 0.67, 1, 0.5);

    useFrame((state) => {
        if (meshRef.current) {
            meshRef.current.material.emissiveIntensity =
                0.3 + Math.sin(state.clock.elapsedTime * (stagnant ? 1.5 : 0.5) + x + z) * 0.2;
            meshRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.3 + x) * 0.02;
        }
    });

    return (
        <mesh ref={meshRef} position={[x, 0.02, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.6, 12]} />
            <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.3}
                transparent
                opacity={0.75}
            />
        </mesh>
    );
}

function WindArrow({ x, z, u, v, magnitude }) {
    const groupRef = useRef();
    const angle = Math.atan2(v, u);
    const scale = Math.min(magnitude / 5, 1.5);

    useFrame((state) => {
        if (groupRef.current) {
            groupRef.current.children.forEach(c => {
                if (c.userData.animated) {
                    c.position.x = Math.sin(state.clock.elapsedTime * 2 + x + z) * 0.05;
                }
            });
        }
    });

    if (magnitude < 0.1) return null;

    return (
        <group ref={groupRef} position={[x, 0.1, z]} rotation={[0, -angle + Math.PI, 0]}>
            <mesh userData={{ animated: true }}>
                <coneGeometry args={[0.12 * scale, 0.35 * scale, 6]} />
                <meshStandardMaterial color="#00d4ff" emissive="#00d4ff" emissiveIntensity={0.6} transparent opacity={0.8} />
            </mesh>
            <mesh position={[0, -0.2 * scale, 0]} userData={{ animated: true }}>
                <cylinderGeometry args={[0.03 * scale, 0.03 * scale, 0.3 * scale, 6]} />
                <meshStandardMaterial color="#00d4ff" emissive="#00d4ff" emissiveIntensity={0.4} transparent opacity={0.6} />
            </mesh>
        </group>
    );
}

function InterventionMarker({ x, z, type, intensity }) {
    const groupRef = useRef();
    const color = INTERVENTION_COLORS[type] || '#00ff9f';

    useFrame((state) => {
        if (groupRef.current) {
            groupRef.current.position.y = Math.sin(state.clock.elapsedTime + x * 0.5) * 0.1 + 0.5;
            groupRef.current.rotation.y = state.clock.elapsedTime * 0.5;
        }
    });

    return (
        <group ref={groupRef} position={[x, 0.5, z]}>
            <mesh>
                <octahedronGeometry args={[0.25 * (0.7 + intensity * 0.6), 0]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} transparent opacity={0.9} />
            </mesh>
            {/* Vertical beam */}
            <mesh position={[0, -0.5, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 1, 6]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} transparent opacity={0.5} />
            </mesh>
        </group>
    );
}

function Scene({ buildings, heatZones, windVectors, interventions, simGrid }) {
    const gridSize = simGrid ? simGrid[0].length : 40;

    const buildingMeshes = useMemo(() => {
        if (!buildings.length || !simGrid) return [];
        const gridH = simGrid.length;
        const gridW = simGrid[0].length;

        return buildings.slice(0, 80).map((b, i) => {
            // normalize coords to grid space
            const cx = b.center[0];
            const cy = b.center[1];
            const allLons = buildings.flatMap(b2 => b2.coords.map(c => c[0]));
            const allLats = buildings.flatMap(b2 => b2.coords.map(c => c[1]));
            const minLon = Math.min(...allLons), maxLon = Math.max(...allLons);
            const minLat = Math.min(...allLats), maxLat = Math.max(...allLats);
            const nx = ((cx - minLon) / (maxLon - minLon || 1)) * gridW - gridW / 2;
            const nz = ((cy - minLat) / (maxLat - minLat || 1)) * gridH - gridH / 2;
            const h = Math.max(0.5, b.height / 5);
            return { id: b.id || i, x: nx, z: nz, width: 0.8, depth: 0.8, height: h, type: b.type };
        });
    }, [buildings, simGrid]);

    return (
        <>
            <ambientLight intensity={0.2} />
            <directionalLight position={[10, 20, 10]} intensity={0.8} castShadow />
            <pointLight position={[0, 10, 0]} color="#00d4ff" intensity={0.5} />
            <pointLight position={[gridSize / 2, 5, 0]} color="#8b5cf6" intensity={0.3} />

            {/* Ground grid */}
            <Grid
                position={[0, 0, 0]}
                args={[gridSize, gridSize]}
                cellSize={1}
                cellThickness={0.5}
                cellColor="#00d4ff"
                sectionSize={5}
                sectionThickness={1}
                sectionColor="#4a6a8a"
                fadeDistance={60}
                infiniteGrid={false}
                renderOrder={-1}
            />

            {/* Ground plane */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
                <planeGeometry args={[gridSize, gridSize]} />
                <meshStandardMaterial color="#050a14" roughness={1} />
            </mesh>

            {/* Buildings */}
            {buildingMeshes.map((b) => (
                <Building key={b.id} position={[b.x, b.height / 2, b.z]}
                    width={b.width} depth={b.depth} height={b.height} type={b.type} />
            ))}

            {/* Heat Zones */}
            {heatZones.slice(0, 150).map((zone, i) => (
                <HeatZoneMesh key={i}
                    x={zone.x - gridSize / 2}
                    z={zone.y - gridSize / 2}
                    temp={zone.temp}
                    stagnant={zone.stagnant}
                />
            ))}

            {/* Wind Vectors */}
            {windVectors.slice(0, 100).map((v, i) => (
                <WindArrow key={i}
                    x={v.x - gridSize / 2}
                    z={v.y - gridSize / 2}
                    u={v.u} v={v.v}
                    magnitude={v.magnitude}
                />
            ))}

            {/* Interventions */}
            {interventions && interventions.map((iv, i) => (
                <InterventionMarker key={i}
                    x={iv.x - gridSize / 2}
                    z={iv.y - gridSize / 2}
                    type={iv.type}
                    intensity={iv.intensity}
                />
            ))}
        </>
    );
}

export default function ThreeDView() {
    const { state } = useSimulation();
    const { buildings, heatZones, windVectors, interventions, simGrid, status } = state;

    const isEmpty = !simGrid && buildings.length === 0;

    return (
        <div className="viewer-wrapper">
            {isEmpty && (
                <div className="viewer-empty">
                    <div className="empty-icon">🌆</div>
                    <div className="empty-title">3D Simulation View</div>
                    <div className="empty-sub">Run a simulation to visualize urban airflow, heat zones, and wind vectors in 3D</div>
                </div>
            )}

            <Canvas
                camera={{ position: [20, 25, 30], fov: 50 }}
                shadows
                style={{ background: 'transparent' }}
                gl={{ antialias: true, alpha: true }}
            >
                <Suspense fallback={null}>
                    <Scene
                        buildings={buildings}
                        heatZones={heatZones}
                        windVectors={windVectors}
                        interventions={interventions || []}
                        simGrid={simGrid}
                    />
                    <OrbitControls
                        enableDamping
                        dampingFactor={0.05}
                        minDistance={5}
                        maxDistance={100}
                        maxPolarAngle={Math.PI / 2 - 0.1}
                    />
                </Suspense>
            </Canvas>

            {/* Legend */}
            {(heatZones.length > 0 || windVectors.length > 0) && (
                <div className="viewer-legend">
                    <div className="vl-item"><div className="vl-dot" style={{ background: '#ff3b5c' }} />Heat Zone</div>
                    <div className="vl-item"><div className="vl-dot" style={{ background: '#00d4ff' }} />Wind Vector</div>
                    <div className="vl-item"><div className="vl-dot" style={{ background: '#00ff9f' }} />Intervention</div>
                    <div className="vl-item"><div className="vl-dot" style={{ background: '#8b5cf6' }} />Building</div>
                </div>
            )}

            {/* Controls hint */}
            <div className="viewer-hint">
                <span>🖱️ Orbit</span>
                <span>🖱️ Right-drag Pan</span>
                <span>🖱️ Scroll Zoom</span>
            </div>

            <style>{`
        .viewer-wrapper {
          position: relative;
          height: 100%;
          width: 100%;
          background: radial-gradient(ellipse at center, #0a1628 0%, #050a14 100%);
          border-radius: var(--radius-lg);
          overflow: hidden;
        }
        .viewer-empty {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          z-index: 10;
          pointer-events: none;
        }
        .empty-icon { font-size: 64px; margin-bottom: 16px; opacity: 0.5; }
        .empty-title { color: var(--text-secondary); font-size: 18px; font-weight: 600; }
        .empty-sub { color: var(--text-muted); font-size: 13px; margin-top: 8px; text-align: center; max-width: 280px; }
        .viewer-legend {
          position: absolute;
          bottom: 20px;
          right: 16px;
          background: rgba(5, 10, 20, 0.9);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 10px 14px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .vl-item { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--text-secondary); }
        .vl-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
        .viewer-hint {
          position: absolute;
          bottom: 20px;
          left: 16px;
          display: flex;
          gap: 12px;
          font-size: 11px;
          color: var(--text-muted);
        }
      `}</style>
        </div>
    );
}
