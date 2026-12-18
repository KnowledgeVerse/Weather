# Universal IMD Raw Radar Studio, District Warnings & Radar Control System

## 1. Executive Summary & Root Cause Analysis

Based on deep architectural inspection of the codebase, project GeoJSON assets, and live network scraping of IMD Mausam (`https://mausam.imd.gov.in/imd_latest/contents/index_radar.php?`), this plan addresses three critical requirements:

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                 THREE CORE ENHANCEMENTS                                         │
├───────────────────────────────┬─────────────────────────────────┬───────────────────────────────┤
│ 1. FIX DISTRICT WARNINGS      │ 2. STREAMLINED PRIORITY LAYERS  │ 3. UNIVERSAL RAW RADAR STUDIO │
│ • Missing `map` instance fixed│ • Single "Radar" card in PL     │ • All 30+ IMD DWR stations    │
│ • Exact GeoJSON paths mapped  │ • 50 km rings & 450 km outer    │ • Live data from IMD Mausam   │
│ • Green/Yellow/Orange/Red live│   ring toggle inside section    │ • Bihar defaults to Patna     │
└───────────────────────────────┴─────────────────────────────────┴───────────────────────────────┘
```

---

## 2. Root Cause Analysis

### 2.1 Issue 1: District Warnings Not Displaying
- **Root Cause 1 (`null` Map Reference)**: In `js/districtWarningsEngine.js`, `DistrictWarningsEngine.init(map)` was never called during dashboard map initialization, leaving `this.map = null`. Line 83 `if (!this.map) return;` silently aborted rendering.
- **Root Cause 2 (GeoJSON File Mismatch)**: The engine attempted to load `window.biharDistrictsGeoJSON` and `data/districts.geojson`, neither of which exist. In reality:
  - In `Bihar_Lightning.html`: Loaded into `window.biharDistrictsData` (from `Geojson/Bihar/bihar_districts.geojson`).
  - In `India_Lightning.html`: Loaded into `window.indiaDistrictsData` (from `Geojson/India/INDIA_DISTRICTS.geojson`) and `window.indiaStatesData`.
- **Solution**: Auto-bind `this.map = this.map || window.map;`, connect to `window.biharDistrictsData` / `window.indiaDistrictsData`, with robust fallbacks to `Geojson/India/INDIA_DISTRICTS.geojson` and `Geojson/Bihar/bihar_districts.geojson`.

### 2.2 Issue 2: Priority Layers Streamlining
- **Current State**: Priority Layers contain duplicate cards (`Radar Mosaic` and `Radar Coverage`).
- **User Requirement**: Keep ONLY a single **"Radar"** option in Priority Layers. The 50 km coverage rings and 450 km outer ring controls should be located in the collapsible Radar Section (`#wlsRadarSection`) below.
- **Solution**:
  - Replace `wlsCardRadar` and `wlsCardRadarCoverage` in Priority Layers with a single, elegant card:
    - **Title**: `Radar`
    - **Subtitle**: `DWR Stations & Coverage`
    - **Switch**: `wlsToggleRadar`
  - In `#wlsRadarSection`:
    - Add a dedicated control card: `Radar Coverage (50 km Rings & 450 km Outer Ring)` with toggle `wlsToggleRadarCoverage`.
    - Retain outer boundary red dashed ring (`dashArray: '8, 8'`) and badge `RANGE 450 KM`.

### 2.3 Issue 3: Raw Radar Products for ALL IMD Radar Stations
- **Current State**: Station clicks on the Leaflet map only draw basic SVG circles without opening or updating raw radar products. In `_reference/Nowcast_Warning_SWFC`, radar scripts were hardcoded only for Patna and missing from the active dashboard.
- **Live IMD Verification**: Scraping `https://mausam.imd.gov.in/imd_latest/contents/index_radar.php?` confirms 30+ operational DWR stations with standard 7 GIF products:
  - `caz_<code >.gif` : **MAX (Z)** — Maximum Reflectivity
  - `ppi_<code >.gif` : **PPI (Z)** — Plan Position Indicator (150 km)
  - `sri_<code >.gif` : **SRI** — Surface Rainfall Intensity (mm/h)
  - `ppz_<code >.gif` : **PPZ** — Standard Range Surveillance (250 km)
  - `pac_<code >.gif` : **PAC** — Precipitation Accumulation (mm)
  - `ppv_<code >.gif` : **PPV** — Radial Velocity (Doppler Wind)
  - `vp2_<code >.gif` : **VVP-2** — Volume Velocity Processing (Vertical Wind Profile)
  - Dynamic 3-Hour Loops: `<CODE>_MAXZ.gif` & `<CODE>_SRI.gif`
- **Verified Station Codes**:
  - **Patna**: `ptn` *(Default for Bihar)*
  - **Delhi**: `delhi`
  - **Kolkata**: `kol`
  - **Mumbai (Colaba/Veravali)**: `vrv`
  - **Lucknow**: `lkn`
  - **Bhopal**: `bhp`
  - **Hyderabad**: `hyd`
  - **Chennai**: `cni`
  - **Visakhapatnam**: `vsk`
  - **Paradip**: `pdp`
  - **Jaipur**: `jpr`
  - **Kochi**: `koc`
  - **Patiala**: `ptl`
  - **Agartala**: `agt`
  - **Mohanbari**: `mbr`
  - **Sriharikota**: `shr`
  - **Karaikal**: `kkl`
  - **Machilipatnam**: `mpt`
  - **Gopalpur**: `gop`
  - **Goa**: `goa`
  - **Srinagar**: `srn`
  - **Mukteshwar**: `mks`
  - **Bhuj**: `bhj`
  - **Nagpur**: `ngp`
  - **Sohra (Cherrapunji)**: `cpj`
  - **Thiruvananthapuram**: `tvm`

---

## 3. Architecture & Data Flow

```mermaid
flowchart TD
    subgraph UI_Priority_Layers["Priority Layers (Clean)"]
        RadarCard["📡 Radar (DWR Stations & Coverage)"]
        DistCard["⚠️ District Warnings (IMD Alerts)"]
    end

    subgraph Radar_Section["Sidebar Radar Section (#wlsRadarSection)"]
        StationSelector["Station Selector (Default: Patna in Bihar)"]
        CovToggle["Coverage Toggle (50 km Rings & 450 km Outer Ring)"]
        RawProdGrid["Raw Radar Products Grid (MAXZ, PPI, SRI, PPZ, PAC, PPV, Loops)"]
        OpenStudioBtn["[ ⛶ Open Radar Studio Window ]"]
    end

    subgraph Backend_Proxy["api/get_imd_radar.php (Universal Proxy)"]
        CacheMgr["Disk Cache (data/cache/radar/<station>/, 300s TTL)"]
        IMDFetcher["cURL Fetcher from mausam.imd.gov.in"]
    end

    subgraph Studio_Modal["imdRadarStudioModal (Full DWR Studio)"]
        StudioLeft["Sidebar: Static Products & 3-Hr Loops"]
        StudioView["Main Viewport: High-Res Radar GIF + Zoom + Download"]
        StudioLegend["Color Scale Legend (dBZ / mm/h)"]
    end

    UI_Priority_Layers -->|Toggle ON| Radar_Section
    Radar_Section -->|Select Product| Backend_Proxy
    Radar_Section -->|Click Studio| Studio_Modal
    Backend_Proxy -->|Cached GIF| Studio_Modal
    Backend_Proxy -->|Georeferenced Overlay| LeafletMap["Leaflet 2D Map & 3D Viewer"]
```

---

## 4. Detailed Implementation Phases

### Phase 1: Fix District Warnings Engine (`js/districtWarningsEngine.js`)
1. **Robust Map Binding**:
   ```javascript
   getMap() {
     return this.map || window.map || (typeof map !== 'undefined' ? map : null);
   }
   ```
2. **GeoJSON Resolver**:
   - Check `window.biharDistrictsData` (Bihar).
   - Check `window.indiaDistrictsData` (India).
   - Fallback fetch chain:
     - `Geojson/Bihar/bihar_districts.geojson`
     - `Geojson/India/INDIA_DISTRICTS.geojson`
     - `Geojson/India/INDIA-states.geojso.geojson`
3. **Styling & Tooltips**:
   - Color code each district:
     - **Green**: No Warning (`#22c55e`, opacity 0.30)
     - **Yellow**: Watch (`#eab308`, opacity 0.55)
     - **Orange**: Alert (`#f97316`, opacity 0.65)
     - **Red**: Warning (`#ef4444`, opacity 0.75)
   - Interactive popups with district alert parameters (thunderstorm, gusty winds, heavy rain, valid period).

### Phase 2: Priority Layers Streamlining (`India_Lightning.html` & `Bihar_Lightning.html`)
1. **Modify Priority Layers Grid**:
   - Consolidate radar into a single card:
     ```html
     <div class="wls-switch-card" id="wlsCardRadar" onclick="toggleSidebarRadar(event)">
       <div class="wls-sc-icon" style="background:rgba(14, 165, 233, 0.18); color:#38bdf8;">
         <i class="fas fa-satellite-dish"></i>
       </div>
       <div class="wls-sc-body">
         <span class="wls-sc-title">Radar</span>
         <span class="wls-sc-sub">DWR Stations & Coverage</span>
       </div>
       <label class="wls-switch" onclick="event.stopPropagation()">
         <input type="checkbox" id="wlsToggleRadar" onchange="toggleSidebarRadar(this.checked)">
         <span class="wls-slider"></span>
       </label>
     </div>
     ```
   - Remove the separate `wlsCardRadarCoverage` from the Priority Layers grid.
2. **Add Coverage & Outer Ring to `#wlsRadarSection`**:
   - Inside `#wlsRadarSection`, add:
     - **Radar Coverage (50 km rings & 450 km Outer Ring)** switch (`wlsToggleRadarCoverage`).
     - Display concentric rings at 50, 100, 150, 200, 250, 300, 350, 400, and 450 km.
     - Outer 450 km boundary in red dashed stroke (`#ef4444`, `dashArray: '8, 8'`) with permanent badge `RANGE 450 KM`.

### Phase 3: Universal Multi-Station Backend Proxy (`api/get_imd_radar.php`)
1. Create `api/get_imd_radar.php` supporting query parameters:
   - `?station=patna` (or `delhi`, `kolkata`, etc.)
   - `?product=MAXZ` (or `PPI`, `SRI`, `PPZ`, `PAC`, `PPV`, `VVP2`, `ANIM_MAXZ`, `ANIM_SRI`)
   - `?action=stations` (returns all 30+ stations with lat/lon, frequency band, range, and available products)
2. Caching logic:
   - Directory: `data/cache/radar/<station>/`
   - TTL: 300 seconds (5 minutes)
   - Eliminates CORS issues and provides fallback if IMD server is temporarily sluggish.

### Phase 4: Universal Radar Studio & Doppler Radar Hub (`js/imd-radar.js` & `css/imd-radar.css`)
1. **Deploy `css/imd-radar.css`**:
   - Dark glassmorphism modal (`#imdRadarStudioModal`) matching `media_1795165688595_ea1adf5a.jpg`.
   - Sidebars for Static Products and 3-Hour Dynamic Animation Loops.
   - Meteorological legends (dBZ Reflectivity, mm/hr Rain Rate, m/s Velocity).
2. **Deploy `js/imd-radar.js`**:
   - `IMDRadar.setStation(stationCode)`:
     - In Bihar dashboard: defaults to `patna`.
     - In India dashboard: defaults to `delhi` or user-selected station.
   - `IMDRadar.selectProduct(productCode)`:
     - Updates map overlay & active studio product.
   - `IMDRadar.openStudio(stationCode, productCode)`:
     - Launches full DWR Studio Window.
3. **Map Station Clicks**:
   - When any DWR marker is clicked on the 2D map:
     - Sets active station in `IMDRadar`.
     - Draws 50km–450km range rings.
     - Renders station card popup with `[ ⚡ Open Raw Radar Products Studio ]` and `[ 🧊 Explore in 3D ]`.
     - Updates the sidebar Raw Products grid to reflect the clicked station.

### Phase 5: Verification & Quality Assurance
1. **Syntax & DOM Validation**:
   - Run `node -c js/districtWarningsEngine.js`, `node -c js/imd-radar.js`, `node -c js/radarLayerEngine.js`.
   - Validate HTML DIV depth in `India_Lightning.html` and `Bihar_Lightning.html`.
2. **Live Functional Testing**:
   - Verify District Warnings render with colors (Green, Yellow, Orange, Red) and popups.
   - Verify clicking "Radar" in Priority Layers toggles the DWR system and reveals `#wlsRadarSection`.
   - Verify toggling 50km/450km coverage rings.
   - Verify selecting different IMD stations (Patna, Delhi, Kolkata, Mumbai, Chennai, etc.) fetches raw radar GIF products from `https://mausam.imd.gov.in`.
   - Verify Bihar defaults to Patna Airport (VEPT).

---

## 5. Verification Checklist

| Step | Component | Verification Criteria |
| :--- | :--- | :--- |
| 1 | District Warnings | Polygons render across Bihar/India; tooltip shows district name & severity |
| 2 | Priority Layers | Single "Radar" card present; no duplicate "Radar Coverage" card |
| 3 | Radar Section | Dedicated 50km & 450km outer ring toggle present and operational |
| 4 | Backend Proxy | `api/get_imd_radar.php?station=patna&product=MAXZ` returns valid GIF (200 OK) |
| 5 | Multi-Station Studio | Studio modal opens with live images for Patna, Delhi, Kolkata, etc. |
| 6 | Bihar Default | Bihar dashboard automatically initializes with Patna DWR |
