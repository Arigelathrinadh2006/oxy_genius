from fastapi import FastAPI, HTTPException, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import httpx
import math
import random
import asyncio
import io
from PIL import Image
import torch
from transformers import AutoImageProcessor, AutoModelForSemanticSegmentation

app = FastAPI(
    title="Oxy-Genius API",
    description="Urban Airflow & Heat Stagnation Analysis Backend",
    version="1.0.0"
)

processor = None
segmentation_model = None

@app.on_event("startup")
async def startup_event():
    global processor, segmentation_model
    try:
        processor = AutoImageProcessor.from_pretrained("nvidia/segformer-b0-finetuned-ade-512-512")
        segmentation_model = AutoModelForSemanticSegmentation.from_pretrained("nvidia/segformer-b0-finetuned-ade-512-512")
        print("Segmentation model loaded successfully.")
    except Exception as e:
        print(f"Failed to load segmentation model: {e}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Models ───────────────────────────────────────────────────────────────────

class SimulationRequest(BaseModel):
    lat: float
    lon: float
    radius: Optional[int] = 500
    grid_size: Optional[int] = 40
    wind_speed: Optional[float] = 3.0
    wind_direction: Optional[float] = 270.0
    heat_threshold: Optional[float] = 35.0
    weather_api_key: Optional[str] = ""

class InterventionRequest(BaseModel):
    heat_zones: List[Dict[str, Any]]
    grid_width: int
    grid_height: int
    population_size: Optional[int] = 30
    generations: Optional[int] = 50
    num_interventions: Optional[int] = 10

# ─── OSM Proxy ────────────────────────────────────────────────────────────────

@app.get("/api/buildings")
async def get_buildings(
    lat: float = Query(..., description="Latitude"),
    lon: float = Query(..., description="Longitude"),
    radius: int = Query(500, description="Radius in meters")
):
    query = f"""
    [out:json][timeout:25];
    (
      way["building"](around:{radius},{lat},{lon});
    );
    out body;
    >;
    out skel qt;
    """
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                "https://overpass-api.de/api/interpreter",
                content=f"data={query}",
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            response.raise_for_status()
            return response.json()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OSM fetch failed: {str(e)}")


# ─── Weather Proxy ────────────────────────────────────────────────────────────

@app.get("/api/weather")
async def get_weather(
    lat: float,
    lon: float,
    api_key: Optional[str] = ""
):
    if not api_key:
        # Return simulated data
        hour = __import__('datetime').datetime.now().hour
        is_day = 6 <= hour < 20
        return {
            "temperature": (28 + random.random() * 10) if is_day else (22 + random.random() * 5),
            "humidity": 40 + random.random() * 40,
            "wind_speed": 1 + random.random() * 8,
            "wind_direction": random.random() * 360,
            "feels_like": (32 + random.random() * 8) if is_day else (22 + random.random() * 4),
            "description": "Partly cloudy" if is_day else "Clear night",
            "city": f"{lat:.4f}, {lon:.4f}",
            "source": "Simulated"
        }

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(
                f"https://api.openweathermap.org/data/2.5/weather",
                params={"lat": lat, "lon": lon, "appid": api_key, "units": "metric"}
            )
            resp.raise_for_status()
            d = resp.json()
            return {
                "temperature": d["main"]["temp"],
                "humidity": d["main"]["humidity"],
                "wind_speed": d["wind"]["speed"],
                "wind_direction": d["wind"].get("deg", 0),
                "feels_like": d["main"]["feels_like"],
                "description": d["weather"][0]["description"],
                "city": d["name"],
                "source": "OpenWeather"
            }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── NASA POWER Proxy ─────────────────────────────────────────────────────────

@app.get("/api/nasa-power")
async def get_nasa_power(lat: float, lon: float):
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                "https://power.larc.nasa.gov/api/temporal/climatology/point",
                params={
                    "parameters": "T2M,WS2M,ALLSKY_SFC_SW_DWN",
                    "community": "RE",
                    "longitude": lon,
                    "latitude": lat,
                    "format": "JSON"
                }
            )
            resp.raise_for_status()
            data = resp.json()
            params = data["properties"]["parameter"]

            def avg(d):
                vals = [v for v in d.values() if v > -990]
                return sum(vals) / len(vals) if vals else 0

            return {
                "avg_temperature": avg(params.get("T2M", {})),
                "avg_wind_speed": avg(params.get("WS2M", {})),
                "solar_irradiance": avg(params.get("ALLSKY_SFC_SW_DWN", {})),
                "source": "NASA POWER"
            }
    except Exception as e:
        return {
            "avg_temperature": 25 + random.random() * 5,
            "avg_wind_speed": 2 + random.random() * 3,
            "solar_irradiance": 4 + random.random() * 3,
            "source": "Simulated (NASA unavailable)"
        }


# ─── Simulation Endpoint ──────────────────────────────────────────────────────

@app.post("/api/simulate")
async def run_simulation(req: SimulationRequest):
    """Full server-side simulation pipeline"""
    grid_size = req.grid_size
    
    # Create empty grid
    grid = create_simulation_grid(grid_size, grid_size)
    
    # Simulate airflow
    sim_grid = run_airflow_simulation(grid, req.wind_speed, req.wind_direction, 60)
    
    # Detect heat zones
    heat_zones = detect_heat_zones(sim_grid, req.heat_threshold)
    wind_vectors = get_wind_vectors(sim_grid, 3)
    
    return {
        "grid_size": grid_size,
        "heat_zones": heat_zones[:200],
        "wind_vectors": wind_vectors[:300],
        "stats": {
            "total_zones": len(heat_zones),
            "critical": len([z for z in heat_zones if z["severity"] == "critical"]),
            "high": len([z for z in heat_zones if z["severity"] == "high"]),
            "stagnant": len([z for z in heat_zones if z["stagnant"]]),
        }
    }


@app.post("/api/optimize")
async def run_optimization(req: InterventionRequest):
    """Run genetic algorithm optimization"""
    best_solution, best_fitness, history = genetic_algorithm(
        req.heat_zones,
        req.grid_width,
        req.grid_height,
        req.population_size,
        req.generations,
        req.num_interventions
    )
    return {
        "interventions": best_solution,
        "fitness": best_fitness,
        "convergence": history[-10:]
    }

# ─── Image Analysis Endpoint ──────────────────────────────────────────────────

@app.post("/api/analyze-image")
async def analyze_image(file: UploadFile = File(...)):
    if segmentation_model is None:
        raise HTTPException(status_code=500, detail="Segmentation model not loaded")
        
    contents = await file.read()
    try:
        image = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception:
        return {"error": "Invalid image format"}
        
    inputs = processor(images=image, return_tensors="pt")
    with torch.no_grad():
        outputs = segmentation_model(**inputs)
        
    logits = outputs.logits
    probs = torch.nn.functional.softmax(logits, dim=1)
    max_probs, preds = probs.max(dim=1)
    
    seg = preds[0]
    confidence_map = max_probs[0]
    mean_confidence = confidence_map.mean().item() * 100
    
    if mean_confidence < 60:
        return {"error": "Image unclear for analysis"}
        
    total_pixels = seg.numel()
    
    def calc_percent(labels):
        mask = sum([(seg == lbl) for lbl in labels]).bool()
        return round((mask.sum().item() / total_pixels) * 100, 2)

    surfaces = {
        "asphalt": calc_percent([6, 68]),
        "concrete": calc_percent([0, 11]),
        "rooftops": calc_percent([1, 25, 84]),
        "vegetation": calc_percent([4, 9, 17]),
        "water": calc_percent([21, 27, 60]),
        "open_ground": calc_percent([13, 29, 94]),
    }
    
    total_urban = surfaces["asphalt"] + surfaces["concrete"] + surfaces["rooftops"]
    if total_urban == 0:
        return {"error": "Not an urban environment"}
        
    # Heat Risk = (Asphalt% * 0.5) + (Metal Roof% * 0.3) - (Vegetation% * 0.4)
    heat_risk_val = (surfaces["asphalt"] * 0.5) + (surfaces["rooftops"] * 0.3) - (surfaces["vegetation"] * 0.4)
    heat_risk = max(0, min(100, round(heat_risk_val + 30)))  # Add 30 for baseline readability
    
    recs = []
    if surfaces["vegetation"] < 10:
        recs.append("tree_plantation")
    if surfaces["rooftops"] > 25:
        recs.append("green_roof")
    if surfaces["asphalt"] > 40:
        recs.append("reflective_paint")
        
    all_recs = ["vertical_garden", "wind_corridor", "permeable_paving", "water_features"]
    from random import shuffle
    shuffle(all_recs)
    while len(recs) < 3 and all_recs:
        recs.append(all_recs.pop())
        
    cooling_potential = min(95, round(len(recs) * 12 + surfaces["vegetation"] * 0.8))
        
    return {
        "surfaces": surfaces,
        "heat_risk": heat_risk,
        "cooling_potential": cooling_potential,
        "recommendations": recs[:5]
    }


# ─── Simulation Logic (Python) ────────────────────────────────────────────────

def create_simulation_grid(width, height):
    return [[{
        "u": 0.0, "v": 0.0,
        "temp": 25.0 + random.random() * 5,
        "pressure": 1.0,
        "obstacle": False
    } for _ in range(width)] for _ in range(height)]


def run_airflow_simulation(grid, wind_speed, wind_dir, iterations=50):
    import copy
    height = len(grid)
    width = len(grid[0])
    wind_rad = math.radians(wind_dir)
    wu = math.cos(wind_rad) * wind_speed
    wv = math.sin(wind_rad) * wind_speed

    sim = copy.deepcopy(grid)

    for row in sim:
        row[0]["u"] = wu
        row[0]["v"] = wv

    for it in range(iterations):
        alpha = 1 - it / iterations
        for y in range(1, height - 1):
            for x in range(1, width - 1):
                cell = sim[y][x]
                if cell["obstacle"]:
                    continue
                neighbors_u = [sim[y-1][x]["u"], sim[y+1][x]["u"], sim[y][x+1]["u"], sim[y][x-1]["u"]]
                neighbors_v = [sim[y-1][x]["v"], sim[y+1][x]["v"], sim[y][x+1]["v"], sim[y][x-1]["v"]]
                neighbors_t = [sim[y-1][x]["temp"], sim[y+1][x]["temp"], sim[y][x+1]["temp"], sim[y][x-1]["temp"]]

                cell["u"] = cell["u"] * 0.3 + sum(neighbors_u) / 4 * 0.5 + wu * 0.2 * alpha
                cell["v"] = cell["v"] * 0.3 + sum(neighbors_v) / 4 * 0.5 + wv * 0.2 * alpha

                wind_mag = math.sqrt(cell["u"]**2 + cell["v"]**2)
                cooling = min(wind_mag * 0.05, 0.3)
                cell["temp"] = sum(neighbors_t) / 4 * (1 - cooling) + 25 * cooling
                cell["temp"] = max(22, min(cell["temp"], 55))

    return sim


def detect_heat_zones(sim_grid, threshold=35):
    zones = []
    for y, row in enumerate(sim_grid):
        for x, cell in enumerate(row):
            if not cell["obstacle"] and cell["temp"] >= threshold:
                wind_mag = math.sqrt(cell["u"]**2 + cell["v"]**2)
                temp = cell["temp"]
                zones.append({
                    "x": x, "y": y,
                    "temp": round(temp, 2),
                    "wind_speed": round(wind_mag, 3),
                    "severity": "critical" if temp >= 45 else "high" if temp >= 40 else "medium" if temp >= 37 else "low",
                    "stagnant": wind_mag < 0.3
                })
    return sorted(zones, key=lambda z: -z["temp"])


def get_wind_vectors(sim_grid, sample_rate=4):
    vectors = []
    for y in range(0, len(sim_grid), sample_rate):
        for x in range(0, len(sim_grid[0]), sample_rate):
            cell = sim_grid[y][x]
            if not cell["obstacle"]:
                mag = math.sqrt(cell["u"]**2 + cell["v"]**2)
                vectors.append({"x": x, "y": y, "u": round(cell["u"], 3), "v": round(cell["v"], 3), "magnitude": round(mag, 3)})
    return vectors


def genetic_algorithm(heat_zones, grid_w, grid_h, pop_size=30, generations=50, n_interventions=10):
    intervention_types = ["tree", "green_roof", "mist_spray", "reflective_surface"]
    
    def random_solution():
        return [{"x": random.randint(0, grid_w-1), "y": random.randint(0, grid_h-1),
                 "type": random.choice(intervention_types), "intensity": random.random()} 
                for _ in range(n_interventions)]

    def fitness(sol):
        if not heat_zones:
            return 0
        total = 0
        for iv in sol:
            radius = {"tree": 5, "green_roof": 3, "mist_spray": 4, "reflective_surface": 6}.get(iv["type"], 4)
            effect = {"tree": 0.4, "green_roof": 0.25, "mist_spray": 0.55, "reflective_surface": 0.35}.get(iv["type"], 0.3)
            for zone in heat_zones:
                d = math.sqrt((zone["x"] - iv["x"])**2 + (zone["y"] - iv["y"])**2)
                if d <= radius:
                    total += effect * (1 - d/radius) * (zone["temp"] - 22) * iv["intensity"]
        return total

    population = [random_solution() for _ in range(pop_size)]
    best_sol, best_fit = None, -float("inf")
    history = []

    for gen in range(generations):
        fits = [fitness(s) for s in population]
        max_fit = max(fits)
        history.append({"generation": gen, "max": max_fit, "avg": sum(fits)/len(fits)})

        if max_fit > best_fit:
            best_fit = max_fit
            best_sol = population[fits.index(max_fit)]

        new_pop = [population[fits.index(max_fit)]]
        while len(new_pop) < pop_size:
            t = sorted(random.sample(range(pop_size), 4), key=lambda i: fits[i], reverse=True)
            p1, p2 = population[t[0]], population[t[1]]
            child = [p1[i] if random.random() > 0.5 else p2[i] for i in range(n_interventions)]
            child = [{"x": random.randint(0, grid_w-1), "y": random.randint(0, grid_h-1),
                      "type": random.choice(intervention_types), "intensity": random.random()} 
                     if random.random() < 0.1 else g for g in child]
            new_pop.append(child)
        population = new_pop

    return best_sol, best_fit, history


# ─── Health Check ─────────────────────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "Oxy-Genius API", "version": "1.0.0"}


@app.get("/")
async def root():
    return {"message": "Oxy-Genius Backend API - Urban Airflow Intelligence"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
