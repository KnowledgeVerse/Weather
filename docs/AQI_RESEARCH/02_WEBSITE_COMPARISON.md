# 02_WEBSITE_COMPARISON — Competitor & Platform Analysis
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scope:** In-depth comparative analysis of leading international and domestic air quality platforms: CPCB, Google AQI, Open-Meteo, OpenAQ, IQAir, WAQI, and Earth Nullschool.

---

## 1. Executive Comparison Matrix

| Platform | Primary Data Nature | Spatial Coverage | Update Cycle | Visual Paradigm | Strengths | Limitations for WeatherX |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CPCB (National AQI)** | Official ground CAAQMS | India only (~500+ stations) | Hourly / 24-hr bulletin | Tabular, city cards, station pins | Official Indian standard, legally recognized | No continuous raster, no forecast, legacy server infrastructure |
| **Google Air Quality API** | Hybrid (Ground + CAMS + Satellite + Traffic) | Global (India high-res 1x1 km) | Hourly | Continuous heatmap tiles, station lookup | High resolution, native `ind_cpcb` index support | Paid API ($5/1k calls), strictly gated behind billing |
| **Open-Meteo Air Quality** | Chemical transport model (CAMS Global) | Global (~40 km grid) | Hourly, 5-day forecast | Time-series, point queries, hourly arrays | 100% free for open use, rich atmospheric pollutants (PM, NO2, Dust, AOD) | Modelled coarse resolution, does not reflect hyper-local roadside sensors |
| **OpenAQ** | Ground reference stations aggregator | Global (Government monitors) | Near real-time | GeoJSON station points, raw measurements | Open source, physical units (µg/m³), no blackbox | Requires v3 API key, does not compute continuous surfaces |
| **IQAir (AirVisual)** | Ground sensors + model interpolation | Global | Hourly | Hexagonal station pins + interpolated heatmaps | City rankings, health recommendations, clean UI | Commercial platform, high enterprise API fees |
| **WAQI / AQICN** | Station aggregation | Global (30,000+ stations) | Hourly | Colored pin markers with numeric AQI | Instant station lookups, historical charts | Station-only markers, restrictive free tier token limits |
| **Earth Nullschool** | Global model grids (GEOS-5 / CAMS) | Global | 3-hourly | Animated WebGL particle vector field | Stunning fluid dynamics visualization of aerosol transport | Heavy GPU consumption, requires specialized custom shaders |

---

## 2. In-Depth Platform Analysis

### A. CPCB – Central Pollution Control Board (`https://airquality.cpcb.gov.in/`)
- **Core Architecture:** Central Control Room for Air Quality Management (CCR). Aggregates continuous CAAQMS monitors installed by CPCB and State Pollution Control Boards (BSPCB, DPCC, UPPCB, etc.).
- **Visual Design:** City-wise color-coded badges, bulletin PDF reports, Leaflet/Mapbox base map with station circles.
- **Data Availability in Bihar:** ~35+ active monitoring stations across Patna (6 stations: Samanpura, DRM Office Danapur, Shikarpur, Muradpur, Rajbansi Nagar, IGSC Planetarium), Gaya, Muzaffarpur, Hajipur, Begusarai, etc.
- **Key Takeaway:** Any numbers claimed as "Official Indian AQI" on WeatherX **must mathematically match CPCB NAQI breakpoints**.

### B. Google Air Quality API (`developers.google.com/maps/documentation/air-quality`)
- **Core Architecture:** Multimodal machine learning fusion combining ground sensors, Copernicus CAMS model, Himawari/GOES satellite AOD, and real-time live traffic congestion.
- **Key Capabilities:**
  - `currentConditions:lookup`: Instant coordinates lookup returning Universal AQI + Local `ind_cpcb` (1 to 500 scale).
  - `mapTiles/heatmapTiles`: Pre-rendered raster tiles for zoom levels 0–16. Supports color palette `IND_CPCB` (Good green to Severe maroon).
  - `forecast:lookup`: Hourly forecast up to 96 hours.
- **Feasibility:** Phenomenal quality, but requires Google Cloud billing and an active API key with quota controls.

### C. Open-Meteo Air Quality API (`open-meteo.com/en/docs/air-quality-api`)
- **Core Architecture:** Direct extraction from ECMWF Copernicus Atmosphere Monitoring Service (CAMS Global atmospheric composition model) and SILAM / EURAD regional models.
- **Provided Parameters:**
  - Particulate: `pm10`, `pm2_5` (µg/m³)
  - Gaseous: `carbon_monoxide` (µg/m³), `nitrogen_dioxide`, `sulphur_dioxide`, `ozone`
  - Environmental: `aerosol_optical_depth` (550nm AOD), `dust` (µg/m³), `uv_index`
- **Forecast Horizon:** Hourly predictions from Current Hour (`+0h`) out to `+120h` (5 full days).
- **Cost & Terms:** Completely free for non-commercial research and open portals up to 10,000 calls/day. Attribution to Copernicus & Open-Meteo required.

### D. aqi.in (`https://www.aqi.in/in/world-most-polluted-cities`)
- **User Specific Feature:** "Real-Time Most Polluted Cities in India & Globally".
- **Design Structure:**
  - Real-time tabular rankings with rank change indicators (🔺 / 🔻).
  - City card layout displaying: City Name, State/Country, Current AQI, Dominant Pollutant (predominantly PM2.5 in North India), Status Badge (e.g., "Severe - 432"), and 24-hr historical sparkline.
  - Indian context: Dominance of Indo-Gangetic Plain cities (Begusarai, Patna, Delhi NCR, Muzaffarpur, Siwan, Chhapra, Greater Noida, Rohtak) during winter inversion months.

### E. Earth Nullschool (`earth.nullschool.net`)
- **Visualization Breakthrough:** GPU WebGL particle animation showing the physical transport and dispersion of aerosols, dust storms, and smoke plumes driven by surface wind vectors.
- **Application to WeatherX:** Can be combined with WeatherX's existing wind vector fields to display **Aerosol & Dust Long-Range Transport** across the Thar Desert, Indo-Gangetic Plains, and Bay of Bengal.
