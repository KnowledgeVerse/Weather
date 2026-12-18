# 02. Current Layer Analysis & Reusability Map

## 1. Purpose
To prevent duplication of existing Radar, Satellite, Rainfall, Forecast, and AQI capabilities (Checklist Item #6), this document maps the exact capabilities, data sources, and extension hooks of every existing module.

---

## 2. Detailed Module-by-Module Analysis

### 2.1 Lightning (`lightningAnalysisEngine.js`, `lightningFilterEngine.js`)
- **Capability**: Live IITM & ILDN strike plotting, spatial clustering, kA intensity filtering, time-slot playback (`5m` to `180m`), and stroke-to-3D projection.
- **Reuse Strategy**: Expose `toggleLightningMaster(state)` through the Central Layer Registry so Category 01 (`Storm & Hazards -> Lightning`) controls the exact same map overlay without creating a second strike layer.

### 2.2 Radar, TITAN, Rainfall & Hail (`imd-radar.js`, `radarLayerEngine.js`)
- **Capability**: Live IMD Doppler Weather Radar (DWR) stations across India, MAX(Z)/SRI/PPZ/PAC/PPV/VVP-2 scans, 3-hour dynamic loops, 3D Isosurface view, TITAN storm cell tracking, and MESH Hail guidance.
- **Reuse Strategy**: Category 01 (`TITAN`, `Hail`) and Category 02 (`Radar`, `Rainfall`) bind directly to `window.RadarLayerEngine` and `window.IMDRadar`.

### 2.3 Satellite (`himawariSatelliteEngine.js`)
- **Capability**: Real-time Himawari-9 GeoTIFF rendering across B01–B16 spectral bands (Visible, Water Vapor, Clean IR, Cloud Top Phase, CO₂) and IMD NOVA satellite products.
- **Reuse Strategy**: Category 02 (`Satellite`, `Cloud Intelligence`, and `Fog & Visibility` night-time B07–B13 difference) can reuse the GeoTIFF pipeline in `himawariSatelliteEngine.js`!

### 2.4 Numerical Model Forecast (`numericalModelForecastEngine.js`)
- **Capability**: GFS, ECMWF, and ICON forecast rendering, vertical sounding viewer, and timeline scrubbing.
- **Reuse Strategy**: Category 03 (`Wind Field`, `Atmospheric Instability`, `Upper Air`, `Atmospheric Moisture`) and Category 05 (`Numerical Weather Forecast`) should extend or share the existing NWP timeline and sounding modal rather than building a disconnected timeline.

### 2.5 DeepMind WeatherLab (`deepmindWeatherLabEngine.js`)
- **Capability**: AI cyclone tracks (64-member spaghetti tracks, 70% uncertainty cone, animated streamlines, ECMWF/GFS baselines).
- **Reuse Strategy**: Category 01 (`Cyclone Intelligence`) and Category 05 (`DeepMind WeatherLab`) directly invoke `window.DeepMindWeatherLabEngine`.

### 2.6 Air Quality Intelligence (`wls_aqi_engine.js`)
- **Capability**: 717 Indian cities across 36 States/UTs, 10 Copernicus CAMS parameters (AQI, PM2.5, PM10, NO₂, SO₂, Surface O₃, CO, Dust, AOD, Ozone Layer), IDW continuous canvas field, animated wind particles, and persistent bottom legend HUD.
- **Reuse Strategy**: Category 04 (`Air Quality (AQI)`) binds directly to `window.WeatherXAQIEngine`, and its **IDW Canvas + Particle Streamline renderer** can be generalized as a **Shared Map Rendering Service** for Wind Field, CAPE, Thermal Stress, and Soil Moisture!

### 2.7 3D Weather Explorer (`atmospheric_3d_viewer.js`)
- **Capability**: Interactive Three.js bounding-box volume inspector for Satellite thermal relief, Radar 3D echoes, and Hail.
- **Reuse Strategy**: Category 05 (`3D Weather Explorer`) triggers `window.Atmospheric3D`.
