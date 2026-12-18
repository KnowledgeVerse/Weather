# 01. Existing Project Technical Audit

## 1. Executive Audit Summary
**Target Application:** SWFC – India Weather Map (`India.html`)  
**Live Reference:** `https://biharmausam.com/swfc/Weather/India.html`  
**Audit Scope:** Complete inspection of mapping framework, sidebar architecture, JavaScript engines, PHP backend relays, and caching infrastructure.

---

## 2. Core Mapping & Visualization Stack
| Component | Verified Technology | Notes |
| :--- | :--- | :--- |
| **2D Mapping Library** | **Leaflet.js 1.9.4** | Loaded via CDN in `India.html` (`L.map`, `L.tileLayer`, `L.imageOverlay`, `L.divIcon`, `L.circleMarker`, `L.layerGroup`). |
| **Clustering & Heat** | **Leaflet.markercluster 1.5.3** & **Leaflet.heat 0.2.0** | Used by Lightning & AQI engines. |
| **3D Engine** | **Three.js r128** + `OrbitControls.js` | Powers `js/atmospheric_3d_viewer.js` (295 KB) for volumetric radar/satellite relief & 3D storm cones. |
| **GeoTIFF Parser** | **geotiff.js 2.0.7** (with local `vendor/geotiff.js` fallback) | Used by `js/himawariSatelliteEngine.js` to decode Himawari-9 B01–B16 GeoTIFFs. |
| **Base Maps** | OpenStreetMap, CartoDB DarkMatter, Esri World Imagery, Topographic | Managed inside `India.html` base-layer switcher. |

---

## 3. Existing Priority Layers Inventory (`India.html` Lines 4662–4852)
The `.wls-priority-segment` container in `#weatherLayersSidebar` currently houses **11 Priority Layer cards**:

| # | Card DOM ID | Layer Name | Primary JS Module(s) | Backend PHP Relay |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `wlsCardLightning` | **Lightning** | `lightningAnalysisEngine.js`, `lightningFilterEngine.js` | `api/get_lightning.php`, `api/sync_lightning_feed.php` |
| 2 | `wlsCardTitan` | **TITAN** | `storm_cell_tracker.js`, `radarLayerEngine.js` | `api/radar_relay.php` |
| 3 | `wlsCardRainfall` | **Rainfall** | `radarLayerEngine.js` | `api/radar_relay.php` |
| 4 | `wlsCardRadar` | **Radar** | `imd-radar.js`, `radarLayerEngine.js` | `api/get_imd_radar.php`, `api/get_radar_3d_isosurface.php` |
| 5 | `wlsCardSatellite` | **Satellite** | `himawariSatelliteEngine.js` | `api/satellite_relay.php` |
| 6 | `wlsCardHail` | **Hail** | `radarLayerEngine.js` | `api/radar_relay.php` |
| 7 | `wlsCardDistrictWarnings` | **District Warning** | `districtWarningsEngine.js` | `api/get_district_warnings.php` |
| 8 | `wlsCardModelForecast` | **Forecast (GFS/ECMWF)** | `numericalModelForecastEngine.js` | `api/model_forecast_relay.php` |
| 9 | `wlsCardDeepMind` | **DeepMind WeatherLab** | `deepmindWeatherLabEngine.js`, `deepmindWeatherLabUI.js` | `api/deepmind_weather_relay.php` |
| 10 | `wlsCardAQI` | **Air Quality (AQI)** | `wls_aqi_engine.js` | `api/get_aqi_data.php` |
| 11 | `wlsCard3DExplore` | **3D Explorer** | `atmospheric_3d_viewer.js` | `api/get_radar_3d_isosurface.php` |

---

## 4. Architectural Observations & Reuse Findings
1. **Global Mode Switcher**: `selectSidebarWeatherMode(mode)` in `India.html` currently handles mutually exclusive primary sidebar sections (`lightning`, `satellite`, `model_forecast`, `deepmind`, `radar`, `aqi`) while allowing overlay toggles (`titan`, `rainfall`, `hail`, `district_warnings`).
2. **Backend Caching Pattern**: Every PHP relay writes flat-file JSON/binary caches to `data/cache/`, `data/deepmind_cache/`, `data/model_cache/`, or `data/raster_cache/`. This zero-database pattern is proven on Hostinger.
3. **Critical Constraint**: Existing 11 Priority Layers are tightly coupled to their card IDs and `selectSidebarWeatherMode()`. Therefore, any new **More Layers & Categorized Layer Explorer** must wrap or reference these existing controllers via a **Shared Layer Adapter** rather than rewriting or duplicating them.
