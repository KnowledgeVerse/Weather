# 07. Layer Functionality Matrix (P1–P4 Classification & Controls)

Every existing and proposed layer is mapped below with its category, verified provider, rendering engine, supported controls, priority tier, and recommendation.

| Layer | Category | Data Provider | API / Source | Feasibility | Complexity | Cost | Reusability | Priority | Recommendation |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- | :---: | :--- |
| **Lightning / TITAN / Hail / Radar / Satellite / Warnings / Forecast / DeepMind / AQI / 3D Explorer** | Priority (Shared across Cat 01–05) | Existing SWFC Relays | Existing PHP endpoints | **Live** | — | Free | **100% Existing** | **P0** | **Keep & Wrap in Registry** |
| **Wind Field** (10m–100m, Gusts, Streamlines) | 02 Observation | Open-Meteo GFS/ECMWF | `api.open-meteo.com` | **Verified** | Medium | Free | Reuses IDW Canvas + Particle Engine | **P1** | **Implement First** |
| **Severe Weather & Instability** (CAPE, CIN, LI, Shear) | 01 Storm / 03 Atmo | Open-Meteo GFS | `api.open-meteo.com` | **Verified** | Medium | Free | Reuses IDW Canvas + Legend HUD | **P1** | **Merge & Implement** |
| **Fog & Visibility** (Visibility, Low Cloud, B13–B07) | 02 Observation | Open-Meteo + Himawari | `api.open-meteo.com` + `satellite_relay.php` | **Verified** | Medium | Free | Reuses GeoTIFF & IDW Canvas | **P1** | **Implement** |
| **Atmospheric Moisture** (TPW, RH, Dew Point) | 03 Atmosphere | Open-Meteo GFS/ECMWF | `api.open-meteo.com` | **Verified** | Low | Free | Reuses IDW Canvas | **P1** | **Implement** |
| **Thermal Stress** (Heat Index, Wet Bulb, Heatwave) | 04 Environment | Open-Meteo | `api.open-meteo.com` | **Verified** | Low | Free | Reuses IDW Canvas | **P1** | **Implement** |
| **Layer Combination Studio** | 05 Forecast & AI | Frontend Registry | LocalState + Presets | **Verified** | Medium | Free | Orchestrates all controllers | **P1** | **Implement** |
| **Flood Intelligence** (GloFAS River Discharge) | 04 Environment | Open-Meteo Flood | `flood-api.open-meteo.com` | **Verified** | Medium | Free | GeoJSON + River Markers | **P2** | **Implement** |
| **Soil & Drought** (Moisture, Temp, ET₀) | 04 Environment | Open-Meteo | `api.open-meteo.com` | **Verified** | Low | Free | Reuses IDW Canvas | **P2** | **Implement** |
| **Solar & Radiation** (UV Index, Shortwave, Sunshine) | 04 Environment | Open-Meteo | `api.open-meteo.com` | **Verified** | Low | Free | Reuses IDW Canvas | **P2** | **Implement** |
| **Upper Air & Skew-T** (Pressure Levels, Freezing Level) | 03 Atmosphere | Open-Meteo Pressure | `api.open-meteo.com` | **Verified** | High | Free | Extends NWP Sounding Viewer | **P2** | **Implement** |
| **Precipitation QPF** (1h/3h/6h/24h) | 02 Observation | Open-Meteo + Radar | `api.open-meteo.com` + `radar_relay.php` | **Verified** | Medium | Free | Reuses Radar & IDW Canvas | **P2** | **Implement** |
| **Fire & Hotspots** (VIIRS/MODIS FRP) | 04 Environment | NASA FIRMS | `firms.modaps.eosdis.nasa.gov` | **Conditional** | Medium | Free Key | Point Markers + Popup | **P3** | **Implement with Key** |
| **Ensemble Intelligence** (GEFS/ECMWF Spread) | 05 Forecast & AI | Open-Meteo Ensemble | `ensemble-api.open-meteo.com` | **Verified** | High | Free | Probability Contours + Modal | **P3** | **Implement Phase 8** |
| **Dynamic Atmosphere** (Vorticity, Omega, 500hPa) | 03 Atmosphere | Open-Meteo Pressure | `api.open-meteo.com` | **Partial** | High | Free | Finite-diff Grid Math | **P3** | **Implement Phase 7** |
| **Cloud Intelligence** (Optical Thickness, Motion Vectors) | 02 Observation | Himawari-9 + Open-Meteo | `satellite_relay.php` | **Partial** | Very High | Free | Extends `himawariSatelliteEngine.js` | **P4** | **Research / Defer** |
| **Google Air Quality Commercial Tiles** | 04 Environment | Google Maps Platform | Air Quality Tiles API | **Verified** | Low | **Paid** | None | **P4** | **Defer (Use Free CAMS)** |

---

## Mandatory Working Controls & State Machine per Layer
Every registered layer must implement:
1. **Toggle**: `activate()` / `deactivate()` (idempotent — repeated clicks never create duplicate Leaflet layers).
2. **State Machine**: `idle` → `loading` → `loaded` | `delayed` | `stale` | `no_data` | `unavailable` | `error`.
3. **Metadata Badge**: Data Source, Model Run Time, Valid Time, Spatial Resolution.
4. **Controls**: Only render controls that actually work (Opacity slider, Parameter selector, Forecast timeline, Play/Pause).
