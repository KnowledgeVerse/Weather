# 11. Backend & Data Architecture (Hostinger-Ready)

## 1. Architecture Diagram

```mermaid
flowchart LR
    UI["WeatherX Frontend<br>(India.html + Layer Registry)"] --> GW["Unified PHP API Gateway<br>(api/weather_intel_relay.php)"]
    GW --> CACHE["Flat-File Cache Layer<br>(data/cache/intel_cache/)"]
    CACHE -->|Cache Miss| AD1["Open-Meteo Grid Adapter<br>(Wind, CAPE, Moisture, Soil, UV)"]
    CACHE -->|Cache Miss| AD2["Open-Meteo Flood & Ensemble<br>(GloFAS River + GEFS)"]
    CACHE -->|Cache Miss| AD3["NASA FIRMS Adapter<br>(Active Fires - Keyed)"]
    GW -.->|Existing Relays| EX["satellite_relay.php / get_imd_radar.php / get_aqi_data.php"]
```

---

## 2. Proposed Folder & File Structure
```text
WeatherX/
├── js/
│   ├── weather_layer_registry.js      # Declarative config for all 30+ layers
│   ├── weather_layer_controller.js    # Shared ON/OFF, z-index, opacity, state manager
│   ├── weather_grid_renderer.js       # Reusable IDW/Bilinear Canvas & Particle engine
│   ├── weather_combination_studio.js  # Multi-layer presets & conflict resolver
│   └── (existing 17 JS engines untouched)
├── api/
│   ├── weather_intel_relay.php        # Unified batch Open-Meteo / GloFAS / Ensemble proxy
│   └── (existing 20 PHP relays untouched)
└── data/
    └── cache/intel_cache/             # 15–60 min TTL JSON grid caches
```

---

## 3. Unified API Endpoint Design (`api/weather_intel_relay.php`)
- `GET ?action=grid&group=atmosphere&fh=0`: Returns 7×7 (49-node) South Asia batch grid for Wind, CAPE, CIN, TPW, RH, Visibility, Thermal Stress, Soil Moisture, UV. (1 single Open-Meteo batch HTTP call, cached 30 min!).
- `GET ?action=flood_basins`: Returns GloFAS river discharge for major Indian & Bihar gauge coordinates (Patna, Bhagalpur, Buxar, Supaul/Kosi, Valmikinagar/Gandak, Farakka, Varanasi, Guwahati).
- `GET ?action=ensemble&lat=X&lon=Y`: Returns GEFS/ECMWF probability & spread for clicked point.
- `GET ?action=fires`: Proxies NASA FIRMS VIIRS India bounding box (if `FIRMS_MAP_KEY` is configured).
