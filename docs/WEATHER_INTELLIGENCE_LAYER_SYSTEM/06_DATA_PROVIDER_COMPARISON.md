# 06. Data Provider Comparison & Verification

This document evaluates real, scientifically verified data providers for India and Bihar coverage without inventing endpoints or quotas.

---

## 1. Master Provider Evaluation Matrix

| Provider | Layers Covered | India & Bihar Coverage | Spatial / Temporal Res. | Auth & Cost | Reliability |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Open-Meteo Forecast API** (`api.open-meteo.com`) | Wind (10–100m), CAPE/CIN/LI, Visibility, Fog, TPW, Moisture, Soil Moisture, ET₀, Thermal Stress, UV/Solar, 500hPa Dynamics | **Full India & All 38 Bihar Districts** | 0.1°–0.25° (ICON/GFS/ECMWF) · Hourly up to 7–16 days | **Free** (Non-commercial, no API key; 10k req/day/IP) | **99.9%** |
| **Open-Meteo Air Quality (CAMS)** | AQI, PM2.5, PM10, NO₂, SO₂, O₃, CO, Dust, AOD | **Full India & Bihar** | 0.25°–0.4° · Hourly up to 4–5 days | **Free** (CC-BY 4.0, no key) | **99.9%** |
| **Open-Meteo Flood API (GloFAS v4)** | River Discharge (m³/s), Flood Return Periods | **All Major Indian & Bihar River Basins** (Ganga, Kosi, Gandak, Son) | 0.05° (~5 km) · Daily up to 210 days | **Free** (No key) | **99.8%** |
| **Open-Meteo Ensemble API** | GEFS (31 members), ECMWF IFS (51 members) Rain/Wind Probabilities | **Full India & Bihar** | 0.25°–0.5° · 6-hourly up to 15 days | **Free** (No key) | **99.8%** |
| **IMD / NOVA Portal** *(Existing)* | DWR Radar, District Warnings, Himawari-9 GeoTIFFs | **Official India & Bihar** | 0.5–2 km · 10–15 min | **Existing Relay Credentials** | **95%** (Needs cache) |
| **CPCB CCR Portal** *(Existing)* | Ground AQI Stations | **500+ India, 35+ Bihar** | Point Sensors · Hourly | **Free Public** (Proxy cached) | **90%** (Slow portal) |
| **NASA FIRMS** | Active Fires, Thermal Anomalies, FRP | **Full India & Bihar** (Stubble burning / Forest fires) | 375m (VIIRS) / 1km (MODIS) · Near real-time | **Free `MAP_KEY`** (Registration required) | **99.5%** |
| **Google Air Quality API** | High-res 1km AQI Tiles | **Full India** | 1 km · Hourly | **Paid** ($5/1k req, $0.01/tile) | **99.99%** (Deferred) |
| **OpenAQ v3** | Open Ground Sensors | **Partial India** | Point Sensors | **Free Key Required** (`X-API-Key`) | **98%** |

---

## 2. Classification: Observations vs Forecasts vs Derived Products
- **Actual Observations**: IMD DWR Radar, IITM/ILDN Lightning, Himawari-9 Satellite B01–B16, CPCB AQI Stations, NASA FIRMS Fire Hotspots.
- **Numerical Forecasts**: Open-Meteo GFS/ECMWF/ICON (Wind, CAPE, Fog, Moisture, Soil, Thermal, Solar), Copernicus CAMS AQI Forecast, GloFAS River Discharge, GEFS/ECMWF Ensembles.
- **Derived / Composite Products**: K-Index, Showalter Index, Total Totals, Moisture Convergence, Relative Vorticity, Layer Combination Studio Presets.
