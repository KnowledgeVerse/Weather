# 01_PROJECT_AUDIT — SWFC India Weather Map Architecture Audit
**Platform:** SWFC India Weather Map (`https://biharmausam.com/swfc/Weather/India.html`)  
**Audit Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Document Purpose:** Baseline technical audit of existing frontend, backend, layer-management, and rendering architecture to assess feasibility and placement of the Air Quality Intelligence (AQI) subsystem.

---

## 1. Mapping Framework & Core Infrastructure

### A. Mapping Engine & Library
- **Core Library:** Leaflet.js (`v1.9.4`) with extended Canvas and custom `L.GridLayer` subclasses.
- **CRS / Projection:** Standard Web Mercator (`EPSG:3857`), with internal data transformations handling `EPSG:4326` (WGS84 Lat/Lon).
- **Primary Geographies:**
  - Nationwide Indian Subcontinent bounding box: `[-6.0°S, 58.0°E] to [43.0°N, 106.0°E]`.
  - Regional High-Resolution Focal Zone: Bihar & adjoining Indo-Gangetic Plains (`[21.5°N, 83.0°E] to [27.8°N, 88.5°E]`).
- **Base-Map Layers:**
  - Dark Meteorological Basemap (CartoDB Dark Matter / Stadia Alidade Smooth Dark).
  - OpenStreetMap standard and satellite imagery fallbacks.
  - Custom SVG district boundaries overlay (`Geojson/` and `js/districts.js`).

### B. Panes & Layer-Management Architecture
- **Dedicated Leaflet Panes:**
  - `lightningClusterPane` (Z-Index: 450)
  - `radarSurfacePane` (Z-Index: 420)
  - `satelliteSurfacePane` (Z-Index: 410)
  - `modelOverlayPane` (Z-Index: 400)
  - Standard `markerPane` (Z-Index: 600) and `popupPane` (Z-Index: 700)
- **Viewport Event Listeners:**
  - `moveend` and `zoomend` triggers dynamic clustering, bounding-box queries, and tile resolution adjustments.
  - Debounced viewport updates prevent render thrashing during pan/zoom.

---

## 2. Sidebar & Navigation Architecture

### A. Priority Layers Segment (`#weatherLayersSidebar .wls-priority-segment`)
- **Location:** Top of the left slide-out sidebar, positioned above secondary meteorological drawers.
- **Current Component Order:**
  1. `⚡ Lightning` (`#wlsCardLightning`): Real-time lightning strikes, clusters, discharge types (CG/IC).
  2. `🛰️ Satellite` (`#wlsCardSatellite`): Himawari-9 AHI 16-channel infrared, visible, and BD-curve cloud-top temperature raster.
  3. `🧊 3D Explorer` (`#wlsCard3D`): Three.js-powered atmospheric volumetric explorer (radar isosurfaces & satellite thermal relief).
- **Requested Target Order:**
  1. `⚡ Lightning`
  2. `🛰️ Satellite`
  3. `🍃 AQI (Air Quality)` *(New Priority Core Option)*
  4. `🧊 3D Explorer`
- **Toggle Mechanism:** Dual-state interaction — card click expands settings/presets drawer; embedded switch toggle (`.wls-toggle-switch input[type="checkbox"]`) controls map layer visibility directly.

### B. Secondary Feature Drawers
- IMD Doppler Weather Radar Studio (`js/imd-radar.js`, 26 nationwide radars with 3-column matrix & 3D isosurfaces).
- Numerical Weather Prediction Models (`js/numericalModelForecastEngine.js`, GFS / ECMWF / Open-Meteo).
- District Weather Warnings (`js/districtWarningsEngine.js`, IMD color-coded alert bulletins).
- DeepMind WeatherLab (`js/deepmindWeatherLabEngine.js`, AI-based nowcasting models).
- TITAN Storm Tracker (`js/storm_cell_tracker.js`, convective storm tracking objects).

---

## 3. Existing Backend & Data Pipeline

| API Endpoint | Role | Upstream Source | Caching Strategy |
| :--- | :--- | :--- | :--- |
| `api/satellite_relay.php` | Himawari-9 AHI GeoTIFF & frames relay | IMD NOVA Tracking Portal (`nova.imd.gov.in`) | Local file cache (`data/raster_cache/`), 1-hr TTL |
| `api/get_imd_radar.php` | 26 DWR stations static scans & 3-hr loops | IMD Mausam Portal (`mausam.imd.gov.in`) | Local cache (`data/cache/radar/`), 300s TTL |
| `api/get_radar_3d_isosurface.php` | 3D Volumetric Radar voxels & PNG | Local Python marching cubes / IMD radar raw | Local JSON & PNG cache, 600s TTL |
| `api/model_forecast_relay.php` | NWP gridded forecasts | Open-Meteo / ECMWF / GFS | In-memory & JSON file cache, 3-hr TTL |
| `api/get_lightning.php` | Real-time stroke positions & clusters | MySQL `weatherx_lightning` / Live Sensor Feed | In-memory buffer + DB indexes |

---

## 4. Code Structure & Dependency Map

```mermaid
graph TD
    India_HTML["India.html<br/>Main Meteorological Dashboard"]
    
    subgraph UI_Components["Sidebar & Priority Layers"]
        WLS_Priority["wls-priority-segment<br/>Lightning | Satellite | [Proposed AQI] | 3D Explorer"]
        Sidebar_Comp["js/sidebar_component.js<br/>Drawer accordion & layer states"]
        Active_Metrics["js/activeLayersMetricsPanel.js<br/>Floating HUD metrics"]
    end

    subgraph Core_Engines["Meteorological Frontend Engines"]
        Sat_Engine["js/himawariSatelliteEngine.js<br/>GeoTIFF Parser + Canvas GridLayer"]
        Radar_Engine["js/imd-radar.js<br/>Leaflet Radar Raster + DWR Studio"]
        ThreeD_Viewer["js/atmospheric_3d_viewer.js<br/>Three.js WebGL Volumetric Scene"]
        NWP_Engine["js/numericalModelForecastEngine.js<br/>Open-Meteo & Model Vectors"]
    end

    subgraph Backend_Relays["PHP Backend Relays & Caching"]
        Sat_Relay["api/satellite_relay.php"]
        Radar_Relay["api/get_imd_radar.php"]
        NWP_Relay["api/model_forecast_relay.php"]
    end

    India_HTML --> UI_Components
    UI_Components --> Core_Engines
    Core_Engines --> Backend_Relays
```

---

## 5. Architectural Assessment for AQI Integration
1. **Zero Global Namespace Pollution:** All existing systems encapsulate states inside modular namespaces (`HimawariSatelliteEngine`, `IMDRadar`, `Atmospheric3D`, `NumericalModelForecastEngine`). An AQI engine must follow this exact convention: `window.AQIEngine`.
2. **Layer Lifecycle Concurrency:** Toggling the proposed AQI layer must cleanly co-exist with Satellite tiles, Lightning clusters, and Radar overlays without z-index collisions or Leaflet canvas context exhaustion.
3. **No Heavy Frontend Dependencies:** The project leverages vanilla JavaScript (ES6+), Leaflet, and Three.js with zero npm/webpack build step. AQI visualizers must follow this native zero-build philosophy.
