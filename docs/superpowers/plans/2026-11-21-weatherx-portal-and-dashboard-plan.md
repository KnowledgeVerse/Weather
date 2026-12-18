# 🌐 Weather X — Master Portal & Live Intelligence Dashboard Plan

> **Target Page:** `index.html` (Weather X Master Portal)  
> **Date:** 2026-11-21  
> **Status:** Proposed Architecture & Interactive Plan  

---

## 📌 1. Deep Technical Analysis & Answers to User's Questions

### Question 1: "Does tracking daily strike counts by state and district require a big database?"
- **Detailed Finding:**
  - **Raw Lightning Strikes (Why old DB was 809 MB):**
    Each individual strike contains microsecond timestamps, latitude/longitude float coordinates, polarity, amplitude, sensor network IDs, and unique stroke hashes. With 10,000+ strikes per active convective day, storing millions of raw coordinates over months inflated `lightning.sqlite` to **809 MB**.
  - **Daily Aggregated Counts by District & State (The Light Alternative):**
    A daily aggregate record contains only 4-5 fields:
    `{ "date": "2026-11-21", "district": "Patna", "state": "Bihar", "count": 142 }`
    For Bihar's 38 districts $\times$ 365 days = **13,870 records per year**. In JSON or a simple flat summary, 13,870 records is **less than 400 KB per entire year**!
  - **The Recommended Zero-Database Approach (Option 1):**
    To keep Hostinger disk usage completely decoupled from database bloat:
    1. We utilize the **Live Rolling JSON Stream** (`data/live_lightning.json`, `< 200 KB`).
    2. The frontend dynamically computes real-time strike totals, district rankings, and alert tiers on the fly in JavaScript in $< 5\text{ ms}$.
    3. The index dashboard visualizes live strikes and active convective storms without requiring any database queries or disk accumulation.
    4. Clicking on any district or stat card immediately redirects to `Bihar.html` or `India.html` focused on that exact district with live radar and lightning overlays.

---

## 🏛️ 2. Architectural Vision: Weather X Master Portal (`index.html`)

```mermaid
flowchart TD
    Index["index.html (Weather X Master Portal)"]
    
    subgraph PortalHeader ["1. Header & Live Telemetry"]
        H1["Weather X Brand & IMD 150 Badge"]
        H2["Live Convective Pulse & IST Clock"]
        H3["Primary Dual Switch: Bihar Hub / India Hub"]
    end
    
    subgraph LiveMetrics ["2. Real-Time Telemetry Cards (Zero-DB)"]
        M1["Total Active Strikes (Last 90m)"]
        M2["🔴 High Alert (< 30m)"]
        M3["🟡 Developing (30-60m)"]
        M4["📡 Active Radar Stations"]
        M5["🌀 NWP Models: GFS/ECMWF"]
    end
    
    subgraph ProductGrid ["3. Visual Product Tiles Showcase (Interactive)"]
        T1["🌾 Bihar High-Res Weather & Radar Hub<br/>(Bihar.html)"]
        T2["🇮🇳 All-India Meteorological Hub<br/>(India.html)"]
        T3["📡 Doppler Weather Radar & CTT<br/>(Bihar.html?radar=1)"]
        T4["🛰️ INSAT-3D/3DR Satellite Studio<br/>(India.html?sat=1)"]
        T5["🌀 NWP Numerical Model Forecasts<br/>(India.html?model=1)"]
        T6["🧊 3D Atmospheric Radar Visualizer<br/>(Bihar.html?viewer3d=1)"]
        T7["⚡ Lightning Intelligence & Analytics<br/>(Bihar.html?lightning=1)"]
        T8["🌩️ TITAN/SCIT Storm Cell Tracking<br/>(Bihar.html?storm=1)"]
        T9["📊 District & Block Risk Matrix<br/>(Bihar.html?analysis=1)"]
    end
    
    subgraph LiveDataViz ["4. Real-Time Lightning Intelligence Dashboard"]
        V1["Live Mini Heatmap: Bihar & India Districts"]
        V2["Top 10 Active Convective Districts Chart"]
        V3["Warning Level Distribution (Pie / Donut)"]
        V4["Interactive District Risk Table (Click to Jump to Map)"]
    end

    Index --> PortalHeader
    PortalHeader --> LiveMetrics
    LiveMetrics --> ProductGrid
    ProductGrid --> LiveDataViz
    ProductGrid -.->|1-Click Direct Redirect| Bihar["Bihar.html (Bihar Weather Hub)"]
    ProductGrid -.->|1-Click Direct Redirect| India["India.html (India Weather Hub)"]
```

---

## 🎨 3. The 9 Visual Product Tiles for `index.html`

Each tile is designed with modern glassmorphism, micro-animations, feature bullet points, live indicators, and direct launch buttons:

| # | Product Name | Target URL | Key Capabilities / Description | Visual Representation |
|---|---|---|---|---|
| **1** | **🌾 Bihar High-Res Weather & Radar Hub** | `Bihar.html` | High-resolution Bihar meteorological hub with 38 districts & 534 block boundaries, Doppler Radar, and real-time alerts. | Interactive Green/Gold State GIS badge, pulsing radar beacon |
| **2** | **🇮🇳 All-India Meteorological Hub** | `India.html` | Nationwide weather tracking across 28 states & 8 UTs, composite Doppler radar, and pan-India thunderstorm tracking. | Tri-color India silhouette with nationwide convective overlay |
| **3** | **📡 IMD Doppler Weather Radar Studio** | `Bihar.html?radar=1` | Met Centre Patna DWR (100km & 250km rings), Reflectivity (Z), Doppler Velocity (V), Rainfall rate (mm/h), pySTEPS nowcast. | Rotating radar sweep visualizer with dBZ reflectivity colorbar |
| **4** | **🛰️ INSAT-3D/3DR Satellite & Cloud Top Temp** | `India.html?sat=1` | High-frequency geostationary satellite imagery: Thermal IR1, Water Vapor, and Cloud Top Temperature (CTT down to -80°C). | Deep-convective cloud thermal infrared gradient badge |
| **5** | **🌀 NWP Numerical Weather Models** | `India.html?model=1` | Global numerical prediction models (GFS & ECMWF 0.25°), animated wind particle streamlines, precipitation accumulation, and CAPE index. | Animated wind vectors & isobaric pressure stream |
| **6** | **🧊 3D Atmospheric Radar Visualizer** | `Bihar.html?viewer3d=1` | Three.js WebGL 3D volumetric cloud scanner with vertical altitude scale (0 to 18 km) and orbit camera controls. | Isometric 3D wireframe cloud volume with altitude axes |
| **7** | **⚡ Real-Time Lightning Intelligence** | `Bihar.html?lightning=1` | IITM / ILDN network monitoring, stroke polarity (+/-), peak intensity (kA), and Cloud-to-Ground (CG) vs Intra-Cloud (IC) detection. | Golden lightning bolt with expanding ripple pulse |
| **8** | **🌩️ TITAN/SCIT Storm Cell Tracking** | `Bihar.html?storm=1` | Storm-Cell Identification and Tracking (TITAN/SCIT model) with centroid motion, speed/heading, and 60-min extrapolated swath trail. | Storm cell polygon with projected forward vector arrows |
| **9** | **📊 District & Block Risk Matrix** | `Bihar.html?analysis=1` | Automated district-by-district vulnerability ranking, block-level breakdown, statistical charts, and instant meteorological report export. | Dynamic risk ranking bar with Red/Orange/Yellow alert badges |

---

## ⚡ 4. Live Lightning Dashboard Redesign (Zero-DB Architecture)

Instead of relying on an 800 MB database, the redesigned dashboard section in `index.html` operates entirely on **Live Streaming Data**:

1. **Source:** Fetches `fetch_nova_lightning.php?source=IITM&window_min=90` (with fallback to `data/live_lightning.json`).
2. **Real-time Stat Cards:**
   - **Total Active Strikes:** Live count in the active observation window.
   - **High Alert (< 30 min):** Red tier convective strikes occurring right now.
   - **Developing (30–60 min):** Moderate convective activity.
   - **Clearing (60–90 min):** Dissipating thunderstorm cells.
   - **Top Impacted District:** Dynamically calculated based on the highest strike concentration.
3. **Interactive District Ranking Table:**
   - Displays districts sorted by current lightning activity.
   - **Click-to-Map Navigation:** Clicking any district row automatically navigates to `Bihar.html?dist=DistrictName` or `India.html?dist=DistrictName`, centering the map directly on that district!
4. **Interactive Leaflet Mini Heatmap:**
   - Renders live strikes on an embedded Leaflet map with district outlines.
   - Includes a **"Open in Full Interactive Map"** floating CTA pointing to `Bihar.html` or `India.html`.

---

## 📋 5. Implementation Task Breakdown

### Phase 1: Weather X Portal Header & Hero Showcase
- [ ] **1.1:** Modernize `<title>` and `<meta>` tags in `index.html` to establish **Weather X — Indian Meteorological & Doppler Radar Portal**.
- [ ] **1.2:** Redesign the top header with Weather X brand typography, live telemetry status pill, and dual primary CTA buttons:
  - 🌾 *Open Bihar Weather Hub* (`Bihar.html`)
  - 🇮🇳 *Open India Weather Hub* (`India.html`)
- [ ] **1.3:** Add an introductory interactive platform overview banner explaining the capabilities available for Bihar and India.

### Phase 2: Interactive Visual Product Tiles Grid
- [ ] **2.1:** Create a responsive CSS grid of **9 Visual Product Tiles** with glassmorphism styling, hover micro-interactions, and visual representations.
- [ ] **2.2:** Each tile contains:
  - Category badge (e.g., `RADAR`, `SATELLITE`, `NWP MODEL`, `3D ATMOSPHERE`, `LIGHTNING`, `STORM TRACK`).
  - Regional indicator (`🌾 Bihar Level` or `🇮🇳 India Level` or `🌐 Pan-India`).
  - High-impact graphic preview (CSS-rendered animated radar sweep, satellite gradient, 3D volume, or lightning spark).
  - Feature bullet points highlighting key tools.
  - Direct Action Button linked to `Bihar.html` or `India.html` with relevant query parameters.

### Phase 3: Live Real-Time Dashboard Modernization (Zero-DB)
- [ ] **3.1:** Connect `index.html` dashboard JavaScript (`lightningRecords.js`) directly to `fetch_nova_lightning.php` and `data/live_lightning.json` instead of expecting database history.
- [ ] **3.2:** Update stat cards, live district distribution chart, and warning tier breakdown to calculate dynamically from live JSON.
- [ ] **3.3:** Enable click-through navigation on table rows and chart bars: clicking any district immediately opens `Bihar.html?lat=...&lng=...&dist=...`.

### Phase 4: Cross-Page Parameter Handling in `Bihar.html` and `India.html`
- [ ] **4.1:** Verify and ensure that `Bihar.html` and `India.html` check URL parameters upon loading:
  - `?radar=1` $\rightarrow$ automatically opens Doppler Radar Studio.
  - `?model=1` $\rightarrow$ automatically enables NWP Model Forecasts.
  - `?viewer3d=1` $\rightarrow$ automatically launches the 3D Atmospheric Visualizer.
  - `?dist=Patna` $\rightarrow$ automatically zooms to that district.

### Phase 5: Verification & End-to-End Testing
- [ ] **5.1:** Test local PHP server (`php -S localhost:8080`).
- [ ] **5.2:** Verify that all 9 product tiles correctly redirect to their intended destination in `Bihar.html` or `India.html`.
- [ ] **5.3:** Verify live lightning statistics and charts load in `< 500 ms` without creating any SQLite database files.
- [ ] **5.4:** Verify full responsiveness across desktop, tablet, and mobile displays.
