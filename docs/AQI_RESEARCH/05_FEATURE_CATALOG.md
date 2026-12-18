# 05_FEATURE_CATALOG — Comprehensive Environmental Intelligence Feature Catalog
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scope:** Systematic cataloging of all candidate AQI and environmental intelligence features across Modules A through G.

---

## MODULE A: AQI MONITORING & GROUND OBSERVATIONS

### Feature A.1: CPCB Live CAAQMS Station Markers
- **Description:** Interactive circular map pins for all ~500+ official Indian ground monitoring stations. Pin background matches CPCB category color; center displays the numeric AQI value.
- **Scientific Purpose:** Presents empirical ground-truth measurements verified by State Pollution Control Boards and CPCB.
- **Data Source:** CPCB CCR / OpenAQ / CAAQMS relay.
- **Rendering Method:** Leaflet `L.divIcon` with pulsing halo on Severe/Hazardous stations.
- **Technical Complexity:** Low.

### Feature A.2: Live Real-Time Indian Most Polluted Cities Rankings (aqi.in Style)
- **Description:** Real-time top 50 / top 100 rankings table and city cards showing Rank, City, State, AQI, Dominant Pollutant, and 24-hr delta (🔺/🔻).
- **Scientific Purpose:** Identifies acute regional pollution episodes, severe winter smog hotspots, and seasonal agricultural burning impacts.
- **Data Source:** Curated CAAQMS real-time observations + Open-Meteo city grid lookup.
- **Rendering Method:** Standalone tab / slide-out rankings drawer with live search and filter by state (Bihar, Delhi, UP, Punjab, Haryana, etc.).
- **Technical Complexity:** Low–Medium.

### Feature A.3: Station Detail Health Advisory Card
- **Description:** Rich popup and slide-out panel when clicking any station pin. Displays: Station Name, Operating Agency (e.g. Bihar SPCB), Last Update Timestamp, Breakdown of all 8 sub-indices, Dominant Pollutant banner, and WHO/CPCB medical advisory (Elderly, Children, Asthmatics, Outdoor Exercise).
- **Scientific Purpose:** Contextualizes raw pollution numbers into actionable public health guidance.
- **Technical Complexity:** Low.

---

## MODULE B: POLLUTANT LAYER ISOLATION

| Feature Code | Layer Name | Physical Parameter | Ground Obs | Gridded Model | Primary Significance |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **B.1** | Fine Particulate Matter ($PM_{2.5}$) | Mass concentration ($\mu g/m^3$) | CAAQMS | CAMS Global | Primary driver of cardiovascular and respiratory mortality. |
| **B.2** | Coarse Dust Matter ($PM_{10}$) | Mass concentration ($\mu g/m^3$) | CAAQMS | CAMS Global | Road dust, construction debris, mechanical friction. |
| **B.3** | Nitrogen Dioxide ($NO_2$) | Trace gas concentration ($\mu g/m^3$) | CAAQMS | CAMS Global | Vehicular exhaust, diesel combustion, industrial boilers. |
| **B.4** | Sulphur Dioxide ($SO_2$) | Trace gas concentration ($\mu g/m^3$) | CAAQMS | CAMS Global | Coal-fired thermal power plants, industrial smelting. |
| **B.5** | Surface Ozone ($O_3$) | Photochemical oxidant ($\mu g/m^3$) | CAAQMS | CAMS Global | Afternoon secondary smog created by sunlight + VOCs + NOx. |
| **B.6** | Carbon Monoxide ($CO$) | Incomplete combustion ($mg/m^3$) | CAAQMS | CAMS Global | Biomass burning, vehicular cold-start idling. |
| **B.7** | Ammonia ($NH_3$) | Agricultural emission ($\mu g/m^3$) | CAAQMS | CAMS Global | Fertilizer application, livestock manure, secondary aerosol precursor. |
| **B.8** | Aerosol Optical Depth (AOD) | Unitless optical thickness (550nm) | Ground Sunphotometers | CAMS / Himawari | Column atmospheric haze, total sunlight extinction. |
| **B.9** | Desert Dust Concentration | Particulate dust ($\mu g/m^3$) | Rare ground | CAMS Global | Thar desert dust storms and long-range transboundary transport. |

---

## MODULE C: SPATIAL CONTINUOUS VISUALIZATION

### Feature C.1: Google Air Quality Heatmap Tiles (Option 1 - Commercial High-Res)
- **Description:** Seamless 1x1 km resolution raster tiles overlaying Leaflet (`mapTiles/heatmapTiles/{zoom}/{x}/{y}?key=...`).
- **Rendering:** Zero server load, rendered via standard Leaflet `L.tileLayer`.
- **Limitation:** Requires billing key; must be rate-limited and cached.

### Feature C.2: Open-Meteo Interpolated IDW / Bilinear Raster Canvas (Option 2 - Open & Free)
- **Description:** Client-side HTML5 Canvas GridLayer (`L.GridLayer`) that samples gridded pollutant data and renders a continuous Indian subcontinent pollution heatmap with CPCB color scale.
- **Rendering:** Smooth bilinear interpolation with alpha-masked coastline clipping.
- **Cost:** 100% Free; zero external tile charges.

---

## MODULE D: 5-DAY AQI & POLLUTANT FORECASTING

### Feature D.1: Hourly Pollution Timeline Player (0h to +120h)
- **Description:** Play/Pause timeline controller allowing the user to scrub forward 5 days in 1-hour steps to observe anticipated pollution build-up, diurnal nocturnal inversions, and post-rain washouts.
- **Data Source:** Copernicus CAMS Global via Open-Meteo Air Quality API.
- **Key Parameters:** Forecasted $PM_{2.5}$, $PM_{10}$, and computed Indian CPCB AQI.

---

## MODULE E: HISTORICAL ARCHIVE & TREND ANALYTICS

### Feature E.1: 24-Hour / 7-Day Station History Sparklines
- **Description:** Compact micro-charts inside station popups displaying diurnal pollution fluctuations (e.g., severe midnight-to-morning peaks due to temperature inversion vs afternoon mixing).
- **Data Source:** Local station cache + Open-Meteo historical archive.

---

## MODULE F: METEOROLOGICAL DISPERSION & CORRELATION

### Feature F.1: Wind Transport & Pollution Dispersion Overlays
- **Description:** Synchronized display of WeatherX's existing wind vector stream particles over the AQI layer to reveal pollution advection corridors (e.g. crop residue smoke moving down the Indo-Gangetic Plains from Punjab/Haryana through UP and Bihar).

---

## MODULE G: 3D ENVIRONMENTAL EXPLORER INTEGRATION

### Feature G.1: 3D Aerosol & Smog Volume in WeatherX 3D Viewer
- **Description:** Integration into `js/atmospheric_3d_viewer.js`: Renders a translucent, volumetric 3D haze layer over selected regional terrain, visually representing boundary layer height and surface smog trapping.
