// Simplified Airflow & Heat Simulation Engine
// Based on computational fluid dynamics principles

export function createSimulationGrid(width, height) {
  const grid = [];
  for (let y = 0; y < height; y++) {
    grid[y] = [];
    for (let x = 0; x < width; x++) {
      grid[y][x] = {
        u: 0,        // velocity x
        v: 0,        // velocity y
        temp: 25,    // temperature (Celsius)
        pressure: 1, // pressure
        obstacle: false,
        heatSource: false,
        type: 'air'
      };
    }
  }
  return grid;
}

export function buildingToGrid(buildings, gridWidth, gridHeight, bbox) {
  const grid = createSimulationGrid(gridWidth, gridHeight);
  const { minLon, maxLon, minLat, maxLat } = bbox;
  const lonRange = maxLon - minLon;
  const latRange = maxLat - minLat;

  buildings.forEach((building) => {
    if (!building.coords || building.coords.length < 3) return;

    // Convert polygon coords to grid pixel coords
    const pts = building.coords.map(([lon, lat]) => ({
      gx: ((lon - minLon) / lonRange) * (gridWidth - 1),
      gy: ((lat - minLat) / latRange) * (gridHeight - 1),
    }));

    // Scanline fill: find y-range of polygon
    const minGY = Math.max(0, Math.floor(Math.min(...pts.map(p => p.gy))));
    const maxGY = Math.min(gridHeight - 1, Math.ceil(Math.max(...pts.map(p => p.gy))));

    for (let gy = minGY; gy <= maxGY; gy++) {
      // Ray-cast: find all x-intersections at this scanline y
      const xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const pi = pts[i], pj = pts[j];
        if ((pi.gy <= gy && pj.gy > gy) || (pj.gy <= gy && pi.gy > gy)) {
          const t = (gy - pi.gy) / (pj.gy - pi.gy);
          xs.push(pi.gx + t * (pj.gx - pi.gx));
        }
      }
      xs.sort((a, b) => a - b);

      // Fill pixels between each pair of intersections
      for (let k = 0; k < xs.length - 1; k += 2) {
        const x0 = Math.max(0, Math.floor(xs[k]));
        const x1 = Math.min(gridWidth - 1, Math.ceil(xs[k + 1]));
        for (let gx = x0; gx <= x1; gx++) {
          grid[gy][gx].obstacle = true;
          grid[gy][gx].type = 'building';
          grid[gy][gx].temp = 35 + Math.random() * 15;
        }
      }
    }
  });

  return grid;
}

export function runAirflowSimulation(grid, windSpeed, windDir, iterations = 50) {
  const height = grid.length;
  const width = grid[0].length;
  const windRad = (windDir * Math.PI) / 180;
  const wu = Math.cos(windRad) * windSpeed;
  const wv = Math.sin(windRad) * windSpeed;

  // Deep clone grid
  let simGrid = grid.map(row => row.map(cell => ({ ...cell })));

  // Initialize wind at boundaries
  for (let y = 0; y < height; y++) {
    simGrid[y][0].u = wu;
    simGrid[y][0].v = wv;
    simGrid[y][width - 1].u = wu * 0.5;
    simGrid[y][width - 1].v = wv * 0.5;
  }
  for (let x = 0; x < width; x++) {
    simGrid[0][x].u = wu;
    simGrid[0][x].v = wv;
  }

  // Iterative relaxation (Gauss-Seidel style)
  for (let iter = 0; iter < iterations; iter++) {
    const alpha = 1 - iter / iterations; // Decay factor

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const cell = simGrid[y][x];
        if (cell.obstacle) continue;

        // Neighbors
        const n = simGrid[y - 1][x];
        const s = simGrid[y + 1][x];
        const e = simGrid[y][x + 1];
        const w = simGrid[y][x - 1];

        // Velocity diffusion (channel flow around obstacles)
        const neighborU = (
          (n.obstacle ? 0 : n.u) +
          (s.obstacle ? 0 : s.u) +
          (e.obstacle ? 0 : e.u) +
          (w.obstacle ? 0 : w.u)
        ) / 4;

        const neighborV = (
          (n.obstacle ? 0 : n.v) +
          (s.obstacle ? 0 : s.v) +
          (e.obstacle ? 0 : e.v) +
          (w.obstacle ? 0 : w.v)
        ) / 4;

        cell.u = cell.u * 0.3 + neighborU * 0.5 + wu * 0.2 * alpha;
        cell.v = cell.v * 0.3 + neighborV * 0.5 + wv * 0.2 * alpha;

        // Temperature diffusion
        const neighborTemp = (
          (n.obstacle ? n.temp : n.temp) +
          (s.obstacle ? s.temp : s.temp) +
          (e.obstacle ? e.temp : e.temp) +
          (w.obstacle ? w.temp : w.temp)
        ) / 4;

        // Wind carries heat away
        const windMag = Math.sqrt(cell.u * cell.u + cell.v * cell.v);
        const coolingFactor = Math.min(windMag * 0.05, 0.3);
        cell.temp = neighborTemp * (1 - coolingFactor) + 25 * coolingFactor;

        // Ensure min ambient
        cell.temp = Math.max(22, Math.min(cell.temp, 55));
      }
    }
  }

  return simGrid;
}

export function detectHeatZones(simGrid, threshold = 35) {
  const zones = [];
  const height = simGrid.length;
  const width = simGrid[0].length;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = simGrid[y][x];
      if (!cell.obstacle && cell.temp >= threshold) {
        const windMag = Math.sqrt(cell.u ** 2 + cell.v ** 2);
        zones.push({
          x, y,
          temp: cell.temp,
          windSpeed: windMag,
          severity: cell.temp >= 45 ? 'critical' :
            cell.temp >= 40 ? 'high' :
              cell.temp >= 37 ? 'medium' : 'low',
          stagnant: windMag < 0.3
        });
      }
    }
  }

  return zones.sort((a, b) => b.temp - a.temp);
}

export function getWindVectors(simGrid, sampleRate = 4) {
  const vectors = [];
  for (let y = 0; y < simGrid.length; y += sampleRate) {
    for (let x = 0; x < simGrid[0].length; x += sampleRate) {
      const cell = simGrid[y][x];
      if (!cell.obstacle) {
        vectors.push({
          x, y,
          u: cell.u,
          v: cell.v,
          magnitude: Math.sqrt(cell.u ** 2 + cell.v ** 2)
        });
      }
    }
  }
  return vectors;
}

// ─── Genetic Algorithm for Cooling Optimization ───────────────────────────────

// Smart seed: place ~40% of genes directly on/near top heat zones
export function generateSmartSolution(gridWidth, gridHeight, numInterventions, heatZones = []) {
  const types = ['tree', 'green_roof', 'mist_spray', 'reflective_surface'];
  // Weighted pool — tree appears 3× more so it wins more slots
  const weightedTypes = ['tree', 'tree', 'tree', 'green_roof', 'mist_spray', 'reflective_surface'];
  const hotZones = heatZones.slice(0, 30); // top 30 hottest zones
  return Array.from({ length: numInterventions }, (_, i) => {
    const useHotSeed = hotZones.length > 0 && Math.random() < 0.55;
    const zone = hotZones[Math.floor(Math.random() * hotZones.length)];
    const jitter = () => Math.floor((Math.random() - 0.5) * 4);
    return {
      x: Math.min(gridWidth - 1, Math.max(0, useHotSeed ? zone.x + jitter() : Math.floor(Math.random() * gridWidth))),
      y: Math.min(gridHeight - 1, Math.max(0, useHotSeed ? zone.y + jitter() : Math.floor(Math.random() * gridHeight))),
      type: weightedTypes[Math.floor(Math.random() * weightedTypes.length)],
      intensity: 0.6 + Math.random() * 0.4  // start with higher intensities
    };
  });
}

export function generateRandomSolution(gridWidth, gridHeight, numInterventions) {
  const weightedTypes = ['tree', 'tree', 'tree', 'green_roof', 'mist_spray', 'reflective_surface'];
  return Array.from({ length: numInterventions }, () => ({
    x: Math.floor(Math.random() * gridWidth),
    y: Math.floor(Math.random() * gridHeight),
    type: weightedTypes[Math.floor(Math.random() * weightedTypes.length)],
    intensity: Math.random()
  }));
}

function evaluateFitness(solution, heatZones, simGrid) {
  if (!heatZones.length) return 0;
  let totalCooling = 0;
  const coveredZones = new Set();

  solution.forEach(intervention => {
    const coolingRadius = getCoolingRadius(intervention.type);
    const coolingEffect = getCoolingEffect(intervention.type, intervention.intensity);
    const isTree = intervention.type === 'tree';

    heatZones.forEach((zone, idx) => {
      const dist = Math.sqrt((zone.x - intervention.x) ** 2 + (zone.y - intervention.y) ** 2);
      if (dist <= coolingRadius) {
        const proximityFactor = 1 - dist / coolingRadius;
        let impact = coolingEffect * proximityFactor * (zone.temp - 22);
        // Trees get bonus for covering stagnant-air zones (evapotranspiration effect)
        if (isTree && zone.stagnant) impact *= 1.6;
        // Trees get bonus for high-severity zones (shade dominates direct sun)
        if (isTree && zone.severity === 'critical') impact *= 1.3;
        if (isTree && zone.severity === 'high') impact *= 1.15;
        totalCooling += impact;
        coveredZones.add(idx);
      }
    });
  });

  const coverage = coveredZones.size / heatZones.length;
  // Penalise heavily duplicated intervention types slightly to encourage diversity
  const typeCounts = {};
  solution.forEach(iv => { typeCounts[iv.type] = (typeCounts[iv.type] || 0) + 1; });
  const maxCount = Math.max(...Object.values(typeCounts));
  const diversityPenalty = maxCount > solution.length * 0.7 ? 0.85 : 1.0;
  return totalCooling * coverage * diversityPenalty;
}

function getCoolingRadius(type) {
  // Trees have the widest natural shade + evapotranspiration radius
  return { tree: 7, green_roof: 4, mist_spray: 5, reflective_surface: 6 }[type] || 4;
}

function getCoolingEffect(type, intensity) {
  // Trees: highest base effect via shade + latent heat (evapotranspiration)
  const base = { tree: 0.58, green_roof: 0.32, mist_spray: 0.52, reflective_surface: 0.38 }[type] || 0.3;
  return base * (0.5 + intensity * 0.5);
}

// Estimate how many °C a single tree at given intensity could cool nearby air
export function estimateTreeCooling(intensity) {
  return (getCoolingEffect('tree', intensity) * 4).toFixed(1);
}

// Returns rich metadata for display in intervention cards
export function buildInterventionDetails(interventions, heatZones) {
  const typeDescriptions = {
    tree: {
      label: 'Tree Planting', icon: '🌳', color: '#00ff9f',
      benefit: 'Evapotranspiration + shade reduces ambient temp by 2–8°C within 7-cell radius',
      whyHere: 'Stagnant hot air pocket — shade and moisture release breaks thermal trap'
    },
    green_roof: {
      label: 'Green Roof', icon: '🏠', color: '#4ade80',
      benefit: 'Insulates building surface, reduces heat re-radiation to street level',
      whyHere: 'Building cluster emitting stored heat — green roof cuts re-radiation by ~30%'
    },
    mist_spray: {
      label: 'Mist Spray System', icon: '💧', color: '#00d4ff',
      benefit: 'Evaporative cooling drops local temp 3–6°C instantly in immediate radius',
      whyHere: 'High-density pedestrian zone with no airflow — mist provides rapid relief'
    },
    reflective_surface: {
      label: 'Reflective Pavement', icon: '🪞', color: '#c4b5fd',
      benefit: 'High-albedo coating reflects 50-70% of solar radiation, reducing UHI',
      whyHere: 'Open hard-surface area absorbing solar energy — albedo boost lowers ground temp'
    },
  };

  return (interventions || []).map((iv, i) => {
    const desc = typeDescriptions[iv.type] || typeDescriptions.tree;
    const nearbyZones = heatZones.filter(z =>
      Math.sqrt((z.x - iv.x) ** 2 + (z.y - iv.y) ** 2) <= getCoolingRadius(iv.type)
    );
    const avgNearbyTemp = nearbyZones.length
      ? (nearbyZones.reduce((s, z) => s + z.temp, 0) / nearbyZones.length).toFixed(1)
      : '—';
    const stagnantCount = nearbyZones.filter(z => z.stagnant).length;
    const estimatedCooling = (getCoolingEffect(iv.type, iv.intensity) * 5).toFixed(1);
    return {
      ...iv,
      ...desc,
      rank: i + 1,
      nearbyZones: nearbyZones.length,
      avgNearbyTemp,
      stagnantCount,
      estimatedCooling,
      reason: stagnantCount > 0
        ? `Covers ${stagnantCount} stagnant air pocket${stagnantCount > 1 ? 's' : ''} @ avg ${avgNearbyTemp}°C`
        : `Covers ${nearbyZones.length} heat zone${nearbyZones.length !== 1 ? 's' : ''} @ avg ${avgNearbyTemp}°C`,
    };
  });
}

function crossover(parent1, parent2) {
  return parent1.map((gene, i) => (Math.random() > 0.5 ? { ...gene } : { ...parent2[i] }));
}

function mutate(solution, gridWidth, gridHeight, rate = 0.12, heatZones = []) {
  const weightedTypes = ['tree', 'tree', 'tree', 'green_roof', 'mist_spray', 'reflective_surface'];
  const hotZones = heatZones.slice(0, 20);
  return solution.map(gene => {
    if (Math.random() < rate) {
      // 50% chance of mutating position toward a hot zone
      const useHot = hotZones.length > 0 && Math.random() < 0.5;
      const zone = hotZones[Math.floor(Math.random() * hotZones.length)];
      const jitter = () => Math.floor((Math.random() - 0.5) * 6);
      return {
        ...gene,
        x: Math.min(gridWidth - 1, Math.max(0, useHot ? zone.x + jitter() : Math.floor(Math.random() * gridWidth))),
        y: Math.min(gridHeight - 1, Math.max(0, useHot ? zone.y + jitter() : Math.floor(Math.random() * gridHeight))),
        // When changing type, use weighted pool so trees appear more often
        type: Math.random() > 0.65
          ? weightedTypes[Math.floor(Math.random() * weightedTypes.length)]
          : gene.type,
        intensity: Math.min(1, Math.max(0.3, gene.intensity + (Math.random() - 0.5) * 0.3))
      };
    }
    return gene;
  });
}

export function runGeneticAlgorithm(
  heatZones,
  simGrid,
  gridWidth,
  gridHeight,
  { populationSize = 30, generations = 40, numInterventions = 8 } = {},
  onProgress
) {
  // Mixed init: 70% smart-seeded (heat-zone-aware), 30% random
  const smartCount = Math.floor(populationSize * 0.7);
  let population = [
    ...Array.from({ length: smartCount }, () =>
      generateSmartSolution(gridWidth, gridHeight, numInterventions, heatZones)
    ),
    ...Array.from({ length: populationSize - smartCount }, () =>
      generateRandomSolution(gridWidth, gridHeight, numInterventions)
    )
  ];

  let bestSolution = null;
  let bestFitness = -Infinity;
  const history = [];

  for (let gen = 0; gen < generations; gen++) {
    const fitness = population.map(sol => evaluateFitness(sol, heatZones, simGrid));
    const maxFit = Math.max(...fitness);
    const avgFit = fitness.reduce((a, b) => a + b, 0) / fitness.length;
    history.push({ generation: gen, max: maxFit, avg: avgFit });

    const bestIdx = fitness.indexOf(maxFit);
    if (maxFit > bestFitness) {
      bestFitness = maxFit;
      bestSolution = population[bestIdx];
    }

    if (onProgress) onProgress({ gen, generations, bestFitness, history });

    // Elitism: keep top 2
    const sortedIdxs = fitness.map((f, i) => i).sort((a, b) => fitness[b] - fitness[a]);
    const newPop = [population[sortedIdxs[0]], population[sortedIdxs[1]]];

    while (newPop.length < populationSize) {
      // Tournament selection (size 3 for better pressure)
      const pick = () => {
        const candidates = Array.from({ length: 3 }, () => Math.floor(Math.random() * populationSize));
        return population[candidates.reduce((best, i) => fitness[i] > fitness[best] ? i : best, candidates[0])];
      };
      const child = mutate(crossover(pick(), pick()), gridWidth, gridHeight, 0.12, heatZones);
      newPop.push(child);
    }
    population = newPop;
  }

  return { bestSolution, bestFitness, history };
}

export const INTERVENTION_COLORS = {
  tree: '#00ff9f',
  green_roof: '#4ade80',
  mist_spray: '#00d4ff',
  reflective_surface: '#c4b5fd'
};

export const INTERVENTION_ICONS = {
  tree: '🌳',
  green_roof: '🏠',
  mist_spray: '💧',
  reflective_surface: '🪞'
};
