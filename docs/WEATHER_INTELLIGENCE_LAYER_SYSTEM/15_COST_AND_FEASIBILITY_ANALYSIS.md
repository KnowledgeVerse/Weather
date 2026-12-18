# 15. Cost & Feasibility Analysis

## 1. Operational Cost Summary (Hostinger Shared/Cloud Hosting)

| Subsystem | Data Provider | Monthly API Cost | Server Storage / CPU Impact |
| :--- | :--- | :---: | :--- |
| **Core Meteorological Grids** (Wind, CAPE, Moisture, Fog, Thermal, Soil, UV) | Open-Meteo Batch Grid API | **$0.00 / mo** | ~1.2 MB disk cache, < 1% CPU |
| **Flood Intelligence** (Ganga, Kosi, Gandak, Son Basins) | Open-Meteo Flood API (GloFAS v4) | **$0.00 / mo** | ~200 KB disk cache |
| **Ensemble Probabilities** (GEFS + ECMWF) | Open-Meteo Ensemble API | **$0.00 / mo** | ~500 KB disk cache |
| **Air Quality Intelligence** (717 Cities + 10 CAMS Params) | CPCB + Open-Meteo CAMS *(Already Live)* | **$0.00 / mo** | ~2 MB disk cache |
| **Fire & Hotspots** | NASA FIRMS API | **$0.00 / mo** (Free `MAP_KEY`) | ~150 KB disk cache |
| **Total Platform Expansion Cost** | **Full 20+ Layer Intelligence Platform** | **$0.00 / month** | **100% Compatible with Hostinger** |

---

## 2. Why Commercial APIs Are Avoided
- Commercial tile/weather APIs (Google AQI Tiles at `$0.01/tile`, Meteomatics, Tomorrow.io) can cost `$200–$2,000+/month` at public traffic scales.
- By generalizing the **client-side IDW Canvas + Particle Streamline renderer** already proven in `js/wls_aqi_engine.js` paired with PHP batch-cached Open-Meteo grids, SWFC achieves **Windy-grade visual quality at $0.00 marginal cost**.
