# 03_DATA_PROVIDER_ANALYSIS — API Capabilities, Coverage & Feasibility
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scope:** Technical evaluation of CPCB, Google Air Quality, Open-Meteo, and OpenAQ APIs for integration into SWFC India Weather Map.

---

## 1. Provider Evaluation Table

| Evaluation Criterion | 1. CPCB (Official) | 2. Google Air Quality API | 3. Open-Meteo Air Quality | 4. OpenAQ (v3) |
| :--- | :--- | :--- | :--- | :--- |
| **Official Documentation** | [airquality.cpcb.gov.in](https://airquality.cpcb.gov.in/) / [data.gov.in](https://data.gov.in/) | [developers.google.com/maps/documentation/air-quality](https://developers.google.com/maps/documentation/air-quality) | [open-meteo.com/en/docs/air-quality-api](https://open-meteo.com/en/docs/air-quality-api) | [docs.openaq.org](https://docs.openaq.org/) |
| **Data Nature** | Direct physical ground CAAQMS sensors | Sensor + satellite + traffic ML fusion | ECMWF CAMS Global atmospheric model | Aggregated government ground monitors |
| **All-India Coverage** | ~500+ official urban/semi-urban stations | Full continuous 1x1 km grid across all India | Full continuous ~40 km grid across all India | ~400+ Indian monitoring locations |
| **Bihar & Patna Coverage** | Verified: 6 Patna stations, 35+ Bihar stations | Full spatial coverage across all 38 districts | Full spatial coverage across all 38 districts | Verified: Patna, Gaya, Muzaffarpur |
| **Primary Pollutants** | PM2.5, PM10, NO2, SO2, CO, O3, NH3, Pb | PM2.5, PM10, NO2, SO2, CO, O3 | PM2.5, PM10, NO2, SO2, CO, O3, NH3, Dust, AOD | PM2.5, PM10, NO2, SO2, CO, O3, BC |
| **Native Indian CPCB AQI** | **YES (Primary Authority)** | **YES (`ind_cpcb` index code)** | No (Provides raw µg/m³, European & US AQI) | Raw concentrations only |
| **Continuous Heatmap Tiles** | No (Point stations only) | **YES (Pre-rendered raster tiles)** | Available via canvas rasterization | No (Point locations only) |
| **Forecast Availability** | No (Historical & current only) | Hourly up to +96 hours | **Hourly up to +120 hours (5 days)** | No (Observational only) |
| **Historical Data** | 24-hour bulletin & archive on request | Up to 30 days history via History API | **Full archive back to 2022** | Extensive multi-year archive |
| **Authentication & Keys** | Open portal / Session cookie / data.gov API key | Requires Google Cloud API Key with billing | **None required (Public Open API)** | Requires free API Key header (`X-API-Key`) |
| **Pricing / Rate Limits** | Free government public data | ~$5.00 / 1k lookups; $0.01 / tile | **100% Free** (up to 10k calls/day) | Free tier available |
| **Integration Complexity** | Medium (Scraping or OGD relay adapter) | Low (Standard REST JSON + tile URLs) | **Very Low (Standard REST JSON)** | Medium (v3 REST API) |

---

## 2. Technical Findings & Provider Selection

### Provider 1: CPCB / CAAQMS (Ground Truth Authority)
- **Strengths:** 100% official and legally recognized by the Ministry of Environment, Forest and Climate Change (MoEFCC). Contains the exact station-level measurements citizens rely on.
- **Access Architecture:**
  - Direct CAAQMS scrapers require CSRF session tokens and are prone to government server downtime.
  - Recommended access mechanism: A server-side PHP caching relay (`api/aqi_relay.php`) that synchronizes station readings hourly with automatic fallback to verified station caches.

### Provider 2: Open-Meteo Air Quality (Spatial Grid & 5-Day Forecast)
- **Strengths:**
  - 100% reliable with zero billing overhead.
  - Supplies the crucial continuous spatial data that ground stations lack: Dust storms, Aerosol Optical Depth (AOD), and 120-hour forecast animations.
  - Can be queried for any coordinate pair `(lat, lon)` in India to compute local Indian CPCB AQI in real time.

### Provider 3: Google Air Quality API (Commercial Premium Layer)
- **Strengths:**
  - The industry gold-standard for smooth, colorful heatmap tiles (`mapTiles/heatmapTiles/{zoom}/{x}/{y}`).
  - Seamlessly renders a fluid pollution heatmap layer over Leaflet with zero server computing load.
- **Limitations:**
  - Cost control is required. If 5,000 users pan the map across multiple zoom levels, tile queries can rapidly consume API quotas.
  - Must be implemented as an optional / configurable provider with strict client-side caching.

### Provider 4: aqi.in Rankings Extraction & Curation
- **Functionality:** Real-time ranking list of India's most polluted cities.
- **Architecture:** Can be compiled into a fast local JSON catalog (`data/aqi_india_rankings.json`) refreshed every 30 minutes via background cron, providing instantaneous client loading.
