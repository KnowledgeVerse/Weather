# IMD NOVA Parity: Hail Guidance, District Warnings & Interactive Radar Coverage Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Attain 100% feature parity with **IMD NOVA** (`https://nova.imd.gov.in/nova/tracking/`) by integrating:
1. **Full IMD NOVA Priority Layers Suite:** Adding **Hail Guidance** (Detection guidance), **District Warnings** (IMD alerts & messages), **Radar Coverage** (50 km range rings), **TITAN** (Storm objects), and **Rainfall** (Radar estimate) into `#wlsLayerSwitcher`.
2. **Interactive Radar Station Selection & Dynamic Range Rings:** Clicking any radar station on the map dynamically draws its full concentric range rings (50, 100, 150, ..., 450 km), highlights the outer red dashed `RANGE 450 KM` boundary, displays rainfall rate pills (`mm/h`), and opens a rich station popup with one-click `[ 🧊 Explore in 3D ]` and product sweep inspection.
3. **District Warnings Layer Engine:** Rendering color-coded meteorological alert polygons (Green = No Warning, Yellow = Watch, Orange = Alert, Red = Warning) across India & Bihar districts with clickable alert messages.
4. **3D Area Explorer Full Parity:** Synchronizing Radar Station 3D towers, ground-projected concentric range rings, 3D Hail detection guidance cores, and color-coded district warning basemaps inside the Three.js 3D volume.

**Tech Stack:** Leaflet.js, Three.js (`atmospheric_3d_viewer.js`), `radarLayerEngine.js`, PHP backend proxy (`radar_relay.php`), CSS3 Glassmorphism.

---

## 1. Visual Context & Analysis of User Reference Imagery

### Key Capabilities Required
1. **Priority Layers Expansion:**
   - In `#wlsLayerSwitcher`, integrate all IMD NOVA cards matching the exact layout of `https://nova.imd.gov.in/nova/tracking/`:
     - ❄️ **Hail** (Detection guidance · MESH / POH)
     - ⚠️ **District Warnings** (IMD alerts & messages · Green/Yellow/Orange/Red)
     - 🌐 **Radar Coverage** (50 km range rings toggle)
     - 🎯 **TITAN** (Storm objects & vectors)
     - 🌧️ **Rainfall** (Radar precipitation estimate)
2. **Radar Station Click Handling (Station Focused Mode):**
   - In `radarLayerEngine.js`, add interactive click listeners to all 32 radar station markers.
   - When a station (e.g., `Sriharikota`, `Patna`, `Kolkata`, `Nagpur`, `Chennai`, `Delhi`, etc.) is clicked:
     - Clear any previous station ring focus.
     - Draw dedicated concentric range rings at 50, 100, 150, 200, 250, 300, 350, 400, and 450 km centered at that exact station.
     - Render the outer range ring in red dashed outline (`dashArray: '8, 8'`, color `#ef4444`) with tooltip/badge `RANGE 450 KM`.
     - Display convective cell rainfall rate badges (`0.8 mm/h`, `1.2 mm/h`) adjacent to the coverage area.
     - Show rich glassmorphic Station Card Popup:
       - Station Name, State, Frequency Band (S-Band, C-Band, X-Band), Latitude/Longitude.
       - Operating status & latest sweep count.
       - `[ 🧊 Explore in 3D ]` button (sets 3D BBox to station coverage and opens 3D Area Explorer).
       - `[ 📡 Load Scans ]` button (loads B-Scan / C-Scan reflectivity).
3. **District Warnings Layer Engine:**
   - Add `districtWarningsEngine.js` or integrate into `lightningAnalysisEngine.js`:
     - Styles district polygons with official IMD warning colors:
       - 🟢 **Green (No Warning)**: `#22c55e`
       - 🟡 **Yellow (Watch - Be Updated)**: `#eab308`
       - 🟠 **Orange (Alert - Be Prepared)**: `#f97316`
       - 🔴 **Red (Warning - Take Action)**: `#ef4444`
     - On hover/click: Displays popup with district name, warning category (Thunderstorm with Lightning / Heavy Rain / Gusty Winds), and valid time window.
4. **3D Area Explorer Parity:**
   - In `atmospheric_3d_viewer.js`:
     - If a radar station is located inside or near the selected 3D bounding box:
       - Render the 3D Radar Station tower/dome pin.
       - Project concentric circular range rings (50, 100, 150, ..., 250/450 km) on the 3D ground canvas / mesh.
     - If **Hail Guidance** is enabled:
       - Fetch hail cells via `api/radar_relay.php?action=hail` and render 3D severe hail cores (floating volumetric icy-cyan markers at 6–12 km altitude).
     - If **District Warnings** is enabled:
       - Project warning color-coded district polygons onto the 3D ground basemap.

---

## 2. Proposed Architecture & Solution Options

Following our Excellence Rules (`AGENTS.md`), we provide structured choices, ranking the highest-quality approach as **Option 1 (Recommended)**:

### Option 1 (Recommended): Comprehensive IMD NOVA Parity Suite (2D Map + Priority Layers + 3D Explorer)
- **Priority Layers Expansion:**
  - Expand `#wlsLayerSwitcher` with a clean, scrollable 2-column grid incorporating:
    - Row 1: ⚡ Lightning | 🎯 TITAN
    - Row 2: 🌧️ Rainfall | 📡 Radar Mosaic
    - Row 3: 🌐 Radar Coverage (50 km rings) | 🛰️ Satellite
    - Row 4: ❄️ Hail (Detection guidance) | ⚠️ District Warnings
    - Row 5: 🌀 Forecast | 🧠 DeepMind AI
    - Row 6: 🧊 3D Explorer (completes grid with drawer)
- **Interactive Radar Engine Upgrade:**
  - Click on any DWR station marker highlights that station with focused concentric rings up to 450 km, red dashed outer ring `RANGE 450 KM`, and station popup with 3D Explorer trigger.
- **District Warnings Engine:**
  - Connects to IMD district alerts and shades districts in Green, Yellow, Orange, and Red.
- **3D Area Explorer Synchronization:**
  - Seamlessly renders radar towers, concentric range rings, and 3D hail cores in the 3D scene.

### Option 2: Separate Sub-Menu for Additional Layers
- Keep Priority Layers to 6 cards and put Hail / Warnings in a secondary accordion.
- *Drawback:* Does not match IMD NOVA layout where all core monitoring layers are accessible together.

> **Decision:** We proceed with **Option 1 (Recommended)**.

---

## 3. Implementation Tasks & Plan Breakdown

### Task 1: Priority Layers UI Upgrade in `India_Lightning.html` & `Bihar_Lightning.html`
- [ ] Add cards for:
  - `wlsCardTitan` (🎯 TITAN · Storm objects)
  - `wlsCardRainfall` (🌧️ Rainfall · Radar estimate)
  - `wlsCardRadarCoverage` (🌐 Radar Coverage · 50 km rings)
  - `wlsCardHail` (❄️ Hail · Detection guidance)
  - `wlsCardDistrictWarnings` (⚠️ District Warnings · IMD alerts & messages)
- [ ] Ensure perfect tag balance (DIV depth = 1) and smooth flex flow inside `#weatherLayersSidebar`.
- [ ] Wire toggle switches to corresponding engine methods.

### Task 2: Interactive Radar Station Clicking & Range Rings in `js/radarLayerEngine.js`
- [ ] Upgrade `stationData` with full 450 km range capabilities.
- [ ] Attach `click` handler to station markers:
  - Draws focused rings at `[50, 100, 150, 200, 250, 300, 350, 400, 450] km`.
  - Outer ring at 450 km in red dashed line with badge `RANGE 450 KM`.
  - Convective cell precipitation pills (`0.8 mm/h`, `1.2 mm/h`).
  - Opens station popup with `[ 🧊 Explore in 3D ]` button.
- [ ] Implement `exploreStationIn3D(stationId)`:
  - Centers bounding box on clicked radar station (e.g. 300 × 300 km).
  - Automatically triggers `Atmospheric3D.openWithBBox()`.

### Task 3: District Warnings Layer Engine
- [ ] Build `js/districtWarningsEngine.js`:
  - Loads district GeoJSON features.
  - Colors districts based on IMD warning level:
    - Green (No warning)
    - Yellow (Watch)
    - Orange (Alert)
    - Red (Warning)
  - Provides interactive tooltip and popup with warning text and validity window.
  - Links to toggle switch `#wlsToggleDistrictWarnings`.

### Task 4: 3D Area Explorer Parity Upgrades in `js/atmospheric_3d_viewer.js`
- [ ] Render 3D Radar Station tower / cone when a radar station is inside the selected 3D bounding box.
- [ ] Draw concentric range rings (50, 100, 150, ..., 250/450 km) on the 3D ground canvas / mesh.
- [ ] In `rebuildActiveLayers()`:
  - If `hail` product is active $\rightarrow$ Fetch hail data from `api/radar_relay.php?action=hail` and render 3D volumetric hail cores (6–12 km altitude, cyan/white core).
  - If `district warnings` is active $\rightarrow$ Color district polygons on ground canvas.

### Task 5: Testing & Verification
- [ ] Validate JavaScript syntax with `node -c`.
- [ ] Test radar station click on map: verify concentric rings up to 450 km and red dashed outer ring.
- [ ] Test station popup `[ 🧊 Explore in 3D ]`: verify 3D Area Explorer opens centered on radar station with 3D rings.
- [ ] Test District Warnings toggle: verify color-coded districts.
- [ ] Bump cache busters to `?v=3.8` across both dashboards.
- [ ] Verify HTTP 200 responses on local server `127.0.0.1:8080`.

---

## 4. Global Constraints & Commitments
- 100% adherence to `AGENTS.md` (no shortcuts, premium UI/UX, responsive dark glassmorphism).
- Keep `India_Lightning.html` and `Bihar_Lightning.html` 100% synchronized.
- Clickable markdown file links throughout all documentation.
