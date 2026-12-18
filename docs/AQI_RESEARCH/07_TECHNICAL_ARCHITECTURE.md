# 07_TECHNICAL_ARCHITECTURE — Frontend, Backend & Data Architecture
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scope:** Modular technical blueprint for future implementation of the AQI subsystem without disturbing existing weather map modules.

---

## 1. System Architecture Overview

```mermaid
flowchart TD
    subgraph Client_Browser["Client Browser (WeatherX Dashboard)"]
        UI_Sidebar["Sidebar Priority Layers<br/>#wlsCardAQI & Drawer"]
        AQI_Engine["js/aqiEngine.js<br/>window.AQIEngine"]
        Marker_Cluster["Leaflet MarkerClusterGroup<br/>CPCB Stations"]
        Canvas_Raster["L.GridLayer Canvas<br/>Continuous Pollution Heatmap"]
    end

    subgraph Server_Backend["Local Web Server Backend (PHP 8+)"]
        AQI_Relay["api/aqi_relay.php<br/>Secure Relay & Cache Engine"]
        Rankings_Relay["api/aqi_rankings_relay.php<br/>City Ranking Curation"]
    end

    subgraph Data_Storage["Server Cache & Persistence"]
        Station_Cache["data/cache/aqi/stations.json<br/>TTL: 1800s"]
        Rankings_Cache["data/cache/aqi/rankings.json<br/>TTL: 1800s"]
        Raster_Cache["data/cache/aqi/cams_grid.json<br/>TTL: 3600s"]
    end

    subgraph External_Providers["Upstream Providers"]
        OpenMeteo["Open-Meteo Air Quality API<br/>Copernicus CAMS Model (Free)"]
        CPCB_Portal["CPCB / CAAQMS CCR Portal<br/>Official Ground Sensors"]
        Google_AQI["Google Air Quality API<br/>(Optional Tile Provider)"]
    end

    UI_Sidebar --> AQI_Engine
    AQI_Engine --> Marker_Cluster
    AQI_Engine --> Canvas_Raster
    AQI_Engine --> AQI_Relay
    AQI_Engine --> Rankings_Relay

    AQI_Relay <--> Station_Cache
    Rankings_Relay <--> Rankings_Cache
    AQI_Relay <--> Raster_Cache

    AQI_Relay --> OpenMeteo
    AQI_Relay --> CPCB_Portal
    AQI_Relay -.-> Google_AQI
```

---

## 2. Frontend Module Specification: `js/aqiEngine.js`

- **Namespace:** `window.AQIEngine`
- **Responsibilities:**
  1. Manages station markers (`L.markerClusterGroup`), popup generators, and CPCB palette styling.
  2. Renders continuous CAMS pollution surface via `L.GridLayer` or Google tile overlay.
  3. Controls pollutant switching (`pm2_5`, `pm10`, `no2`, `so2`, `co`, `o3`, `aod`, `dust`).
  4. Manages the 5-day hourly forecast timeline scrubber.
  5. Coordinates with `window.Atmospheric3D` when user wants to view 3D smog volumes.
- **Key Methods Proposed:**
  - `init(map)`
  - `setLayerActive(boolean)`
  - `setPollutant(pollutantCode)`
  - `setForecastHour(hourOffset)`
  - `openRankingsModal()`
  - `fetchStationData()`

---

## 3. Backend Relay Specification: `api/aqi_relay.php`

- **Action Routes:**
  - `?action=stations`: Serves JSON array of all active CPCB stations in India with coordinates, current AQI, dominant pollutant, and individual sub-indices.
  - `?action=rankings`: Serves sorted array of Top 50 Most Polluted Cities in India and Top 20 Global Cities.
  - `?action=forecast&lat=...&lon=...`: Queries Open-Meteo / CAMS for point or regional 5-day hourly forecast.
  - `?action=grid&pollutant=pm2_5`: Serves downsampled regional grid for canvas heatmap rendering.
- **Caching Mechanism:**
  - Standard file-based caching inside `data/cache/aqi/`.
  - Cache TTL: 1,800 seconds (30 minutes), matching CPCB and CAMS publication intervals.
  - Fail-safe fallback: If an upstream provider times out, cached data is served with an `X-Cache: STALE` header so the user interface never breaks.

---

## 4. Proposed File Hierarchy

```
WeatherX/
├── api/
│   ├── aqi_relay.php              <-- New backend relay (Proposed)
│   └── aqi_rankings_relay.php     <-- New ranking curator (Proposed)
├── js/
│   ├── aqiEngine.js               <-- New client engine (Proposed)
│   └── aqiRankingsModal.js        <-- In-dashboard ranking viewer (Proposed)
├── css/
│   └── aqi.css                    <-- Dedicated glassmorphic AQI styles (Proposed)
├── data/
│   └── cache/
│       └── aqi/                   <-- Local cache store (Auto-created)
└── docs/
    └── AQI_RESEARCH/
        └── INDIA_AQI_RANKINGS_VIEWER.html <-- Standalone Research Viewer
```
