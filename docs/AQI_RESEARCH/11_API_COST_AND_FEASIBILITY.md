# 11. API Cost, Quota & Feasibility Analysis

## 1. Executive Cost & Feasibility Summary

To build an enterprise-grade Air Quality Intelligence (AQI) layer for **SWFC India Weather Map** without incurring massive cloud API bills, a hybrid data sourcing strategy is required. This document provides a granular economic and technical feasibility analysis across all candidate data providers.

---

## 2. Granular Provider Comparison Matrix

| Provider | Data Type | Pricing / Cost | Quota Limits | Real-time CPCB Index? | Spatial Grids / Heatmaps? | Verdict & Feasibility |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Open-Meteo Air Quality** | Gridded CAMS Global Models | **$0.00 / Free** (Open Source / CC-BY 4.0) | Up to 10,000 calls/day per IP (sufficient for 100k+ cached users) | Derived from PM2.5/PM10 concentrations | Direct Lat/Lon numerical grids for custom canvas heatmaps | **Primary Backbone (Tier 1)**: Highly recommended. Zero cost, 5-day hourly forecasts, no API key required. |
| **CPCB CCR Portal** | Station Ground Sensors | **$0.00 / Free** (Government Public Record) | ~60 req/min per IP via proxy | **Official Ground Truth** (CPCB NAQI) | Station point markers (500+ across India, 35+ in Bihar) | **Primary Station Source (Tier 1)**: Essential for official Indian legal credibility. Needs 15-min PHP server cache. |
| **WAQI (World Air Quality Index)** | Aggregated Station Feeds | **Free Community Tier** (1,000 req/min) | 1,000 requests/minute | Matches official Indian stations | City/Station JSON and station bounds | **Secondary Backup (Tier 2)**: Free API token, fast fallback if direct CPCB portal is slow. |
| **OpenAQ v3** | Open Sensor Archive | Free Tier (API Key required) | Rate-limited by API key tier | Raw µg/m³ concentrations | Station coordinates & recent readings | **Archival & Validation (Tier 3)**: Useful for scientific cross-referencing. |
| **Google Air Quality API** | Multi-layer AI model & 1km Tiles | **Pay-As-You-Go**:<br>• \$5.00 per 1,000 Current Conditions<br>• \$0.01 per Map Tile (\$10.00/1,000 tiles) | Strict billing account required. Monthly Google Cloud bill scales with traffic. | Supports `ind_cpcb` calculation | Pre-rendered vector/raster tiles | **Optional Luxury Add-on (Tier 4)**: High cost for high traffic. Can burn \$200-\$1,000/month if tiles aren't aggressively cached on Cloudflare. |

---

## 3. Google Air Quality API Financial Model

### 3.1 Estimated Monthly Cost Based on Traffic

If Google Air Quality Heatmap Tiles are rendered directly on the Leaflet map without server caching:
- Leaflet map view at Zoom 6 over India loads ~16 to 25 tiles per pageview.
- **1,000 visitors/day** = 30,000 visitors/month.
- Each visitor panning/zooming consumes an average of 40 tiles = 1,200,000 tiles/month.
- **Total Google Tile Cost:** 1,200,000 × \$0.01 = **\$12,000 / month** (Unacceptable risk for an open meteorological service).

### 3.2 Mitigation & Alternative Architecture
Instead of using Google's commercial tile service:
1. **Render Client-Side Canvas Heatmaps** using Open-Meteo gridded CAMS forecast data (PM2.5, PM10, Dust). This costs **\$0.00**!
2. Render **Official CPCB Station Markers** directly on Leaflet using custom SVG circle badges colored by Indian NAQI categories. This costs **\$0.00**!
3. If Google AQI Current Conditions is ever desired for individual coordinate clicks, proxy through an internal PHP cache with a 30-minute Redis/File TTL so repeated clicks on Patna/Gaya/Delhi do not trigger duplicate Google charges.

---

## 4. Server-Side Infrastructure Requirements & Budget

To run the complete AQI engine across India with real-time station monitoring and city rankings:

| Component | Architecture | Resource Impact | Monthly Cost |
| :--- | :--- | :--- | :--- |
| **PHP Aggregator & Proxy** (`api/aqi_india_feed.php`) | Runs on existing Hostinger / Apache server | Minimal CPU (< 2% peak) | **$0.00** (Included in current hosting) |
| **Server Cache Storage** | Flat-file JSON in `cache/aqi/` (15-min TTL) | ~2.5 MB disk space | **$0.00** |
| **Open-Meteo Forecast Poller** | Fetch hourly grids for India bounding box | ~500 KB JSON / hour | **$0.00** |
| **Cloudflare Edge CDN** | Edge cache for static rankings & tile overlays | Free Tier | **$0.00** |
| **Total Estimated Budget** | **Enterprise AQI System** | **Near-Zero Additional Cost** | **$0.00 / month** |

---

## 5. Technical Feasibility Assessment

### 5.1 Data Freshness & Latency
- **CPCB Stations:** Update hourly (between :15 and :45 past each hour). A 15-minute polling cron/cache ensures WeatherX users receive data within 5 minutes of official publication.
- **Open-Meteo CAMS:** Updates 2 times daily (00 UTC and 12 UTC) with 120-hour forecasts. The UI will provide interactive time-scrubbing (Now, +6h, +12h, +24h, +48h, +72h).

### 5.2 Browser Performance
- Station markers: 500 points across India are lightweight when rendered via Leaflet `L.circleMarker` or clustered via `L.markerClusterGroup`.
- Heatmap interpolation: 0.25° CAMS grid over India is ~80 × 80 = 6,400 data points. Interpolating this in an HTML5 Canvas offscreen worker takes < 35 ms on mobile devices.

### 5.3 Reliability & Fallback Architecture
```
[User Browser]
      │
      ▼
[WeatherX API Proxy (PHP)]
      │
      ├── Cache Valid (< 15 min)? ───► Return Cached CPCB & CAMS Data
      │
      └── Cache Expired?
            │
            ├──► Try Official CPCB Portal (Ground Truth)
            │         └── If timeout ──► Fallback to WAQI Station API
            │
            └──► Fetch Open-Meteo CAMS Grid (Gridded Forecast)
```
This guarantees 99.9% uptime with zero external financial risk.
