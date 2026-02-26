// API service layer for Oxy-Genius
// Handles OpenStreetMap, OpenWeather, NASA POWER data fetching

const OSM_OVERPASS = 'https://overpass-api.de/api/interpreter';
const OPENWEATHER_KEY = 'demo'; // replace with real key
const NASA_POWER_BASE = 'https://power.larc.nasa.gov/api/temporal/climatology/point';

// ─── OpenStreetMap ─────────────────────────────────────────────────────────────

export async function fetchBuildingsOSM(lat, lon, radiusMeters = 500) {
    const query = `
    [out:json][timeout:25];
    (
      way["building"](around:${radiusMeters},${lat},${lon});
      relation["building"](around:${radiusMeters},${lat},${lon});
    );
    out body;
    >;
    out skel qt;
  `;

    const response = await fetch(OSM_OVERPASS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`
    });

    if (!response.ok) throw new Error(`OSM API error: ${response.status}`);
    const data = await response.json();
    return parseOSMBuildings(data, lat, lon);
}

function parseOSMBuildings(data, centerLat, centerLon) {
    const nodes = {};
    const buildings = [];

    data.elements.forEach(el => {
        if (el.type === 'node') {
            nodes[el.id] = { lat: el.lat, lon: el.lon };
        }
    });

    data.elements.forEach(el => {
        if (el.type === 'way' && el.tags?.building) {
            const coords = el.nodes
                .map(nid => nodes[nid] ? [nodes[nid].lon, nodes[nid].lat] : null)
                .filter(Boolean);

            if (coords.length >= 3) {
                const lons = coords.map(c => c[0]);
                const lats = coords.map(c => c[1]);
                const centerX = lons.reduce((a, b) => a + b, 0) / lons.length;
                const centerY = lats.reduce((a, b) => a + b, 0) / lats.length;

                buildings.push({
                    id: el.id,
                    coords,
                    center: [centerX, centerY],
                    type: el.tags.building,
                    height: parseInt(el.tags['building:height'] || el.tags['height'] || '10'),
                    levels: parseInt(el.tags['building:levels'] || '3'),
                    name: el.tags.name || `Building ${el.id}`,
                    tags: el.tags
                });
            }
        }
    });

    return buildings;
}

export function computeBBox(buildings) {
    let minLon = Infinity, maxLon = -Infinity;
    let minLat = Infinity, maxLat = -Infinity;

    buildings.forEach(b => {
        b.coords.forEach(([lon, lat]) => {
            minLon = Math.min(minLon, lon);
            maxLon = Math.max(maxLon, lon);
            minLat = Math.min(minLat, lat);
            maxLat = Math.max(maxLat, lat);
        });
    });

    // Add margin
    const margin = 0.0005;
    return {
        minLon: minLon - margin,
        maxLon: maxLon + margin,
        minLat: minLat - margin,
        maxLat: maxLat + margin
    };
}

export function generateMockBuildings(lat, lon, count = 30) {
    const buildings = [];
    for (let i = 0; i < count; i++) {
        const offsetLon = (Math.random() - 0.5) * 0.01;
        const offsetLat = (Math.random() - 0.5) * 0.01;
        const cx = lon + offsetLon;
        const cy = lat + offsetLat;
        const size = 0.0005 + Math.random() * 0.001;
        const coords = [
            [cx - size, cy - size],
            [cx + size, cy - size],
            [cx + size, cy + size],
            [cx - size, cy + size],
            [cx - size, cy - size]
        ];
        buildings.push({
            id: i,
            coords,
            center: [cx, cy],
            type: ['yes', 'residential', 'commercial', 'office'][Math.floor(Math.random() * 4)],
            height: 10 + Math.floor(Math.random() * 50),
            levels: 2 + Math.floor(Math.random() * 15),
            name: `Building ${i + 1}`,
            tags: {}
        });
    }
    return buildings;
}

// ─── OpenWeather ───────────────────────────────────────────────────────────────

export async function fetchWeatherData(lat, lon, apiKey) {
    if (!apiKey || apiKey === 'demo') {
        return generateMockWeather(lat, lon);
    }

    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`;
    const response = await fetch(url);
    if (!response.ok) return generateMockWeather(lat, lon);
    const data = await response.json();

    return {
        temperature: data.main.temp,
        humidity: data.main.humidity,
        windSpeed: data.wind.speed,
        windDirection: data.wind.deg,
        feelsLike: data.main.feels_like,
        description: data.weather[0].description,
        city: data.name,
        source: 'OpenWeather'
    };
}

export function generateMockWeather(lat, lon) {
    const hour = new Date().getHours();
    const isDaytime = hour >= 6 && hour < 20;
    return {
        temperature: isDaytime ? 28 + Math.random() * 10 : 22 + Math.random() * 5,
        humidity: 40 + Math.random() * 40,
        windSpeed: 1 + Math.random() * 8,
        windDirection: Math.random() * 360,
        feelsLike: isDaytime ? 32 + Math.random() * 8 : 22 + Math.random() * 4,
        description: isDaytime ? 'Partly cloudy' : 'Clear night',
        city: 'Selected Location',
        source: 'Simulated'
    };
}

// ─── NASA POWER ────────────────────────────────────────────────────────────────

export async function fetchNASAPowerData(lat, lon) {
    try {
        const url = `${NASA_POWER_BASE}?parameters=T2M,WS2M,ALLSKY_SFC_SW_DWN&community=RE&longitude=${lon}&latitude=${lat}&format=JSON`;
        const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error();
        const data = await response.json();
        const params = data.properties.parameter;
        const annualTemp = Object.values(params.T2M || {}).filter(v => v > -990);
        const annualWind = Object.values(params.WS2M || {}).filter(v => v > -990);
        const annualSolar = Object.values(params.ALLSKY_SFC_SW_DWN || {}).filter(v => v > -990);

        return {
            avgTemperature: annualTemp.reduce((a, b) => a + b, 0) / annualTemp.length || 25,
            avgWindSpeed: annualWind.reduce((a, b) => a + b, 0) / annualWind.length || 3,
            solarIrradiance: annualSolar.reduce((a, b) => a + b, 0) / annualSolar.length || 5,
            source: 'NASA POWER'
        };
    } catch {
        return {
            avgTemperature: 25 + Math.random() * 5,
            avgWindSpeed: 2 + Math.random() * 3,
            solarIrradiance: 4 + Math.random() * 3,
            source: 'Simulated'
        };
    }
}

// ─── Geocoding ─────────────────────────────────────────────────────────────────

export async function geocodeCity(query) {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`;
    const response = await fetch(url, {
        headers: { 'User-Agent': 'OxyGenius-Platform/1.0' }
    });
    if (!response.ok) throw new Error('Geocoding failed');
    return response.json();
}
