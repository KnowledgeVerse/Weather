# Windy-Style Multi-Parameter AQI, Continuous Atmospheric Field & Persistent Bottom Legend Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the WeatherX AQI module to eliminate map occlusion at low zoom (`zoom < 5` shows compact numeric circles only, zero overlapping cards), render a Windy.com-grade smooth continuous atmospheric color field with optional wind particle streamlines across **all 10 Copernicus CAMS parameters** (AQI, PM2.5, PM10, NO₂, SO₂, Surface O₃, CO, Dust, Aerosol/AOD, Ozone Layer), and add a **persistent floating bottom legend & forecast timeline bar** that remains visible even when the side panel is hidden.

**Architecture:**
1. **Zoom-Adaptive Anti-Occlusion Renderer**:
   - `Zoom < 5` (e.g. 3–4.5): Compact **Numbers-Only Circles** (`22×22px`) or clean **Micro-Dots** (zero cards, zero overlap, full map visibility). State AVG & MAX shown cleanly in hover tooltip.
   - `Zoom = 5`: Compact collision-free State Pills (`BIH 352`) with optional `AVG / MAX` toggle, automatically hiding colliding neighbors.
   - `Zoom 6–7`: State Capitals + Tier-1 Major Cities.
   - `Zoom >= 8`: All 717 Indian cities (viewport-culled).
2. **Smooth Continuous Atmospheric Field (`L.GridLayer` / Offscreen Bilinear-IDW Canvas)**:
   - Replaces discrete `L.heatLayer` blobs with a high-speed continuous spatial interpolation canvas engine covering India/South Asia (`6°N–38°N, 66°E–99°E`) with parameter-specific scientific color ramps.
   - Optional subtle animated wind particle streamlines overlay (Windy-style dispersion flow).
3. **Full 10-Parameter CAMS Suite**:
   - Backend (`api/get_aqi_data.php`) fetches/caches gridded Copernicus CAMS fields via Open-Meteo Air Quality API for all parameters (`pm2_5`, `pm10`, `nitrogen_dioxide`, `sulphur_dioxide`, `ozone`, `carbon_monoxide`, `dust`, `aerosol_optical_depth`) + 72-hour forecast steps.
4. **Persistent Floating Bottom Legend & Timeline HUD (`#wlsAqiBottomHud`)**:
   - Appended directly to `#map` / `body` container (outside `#weatherLayersSidebar`), so hiding/collapsing the sidebar **keeps the interactive color legend, units, active parameter badge, and forecast timeline visible at the bottom**.

**Tech Stack:** HTML5 Canvas 2D (Bilinear/IDW interpolation + Particle Streamlines), Leaflet.js 1.9.4, Open-Meteo Copernicus CAMS API, PHP 8.2 flat-file cache.

---

## Global Constraints

- **Zero Map Occlusion at Low Zoom**: For `zoom < 5`, HTML cards MUST NOT be rendered; only compact numeric markers (`<= 24px`) or pure color surface may appear.
- **Sidebar-Independent Legend**: The bottom AQI legend and parameter indicator MUST remain visible when `#weatherLayersSidebar` has class `.sidebar-collapsed`.
- **Non-Colliding Bottom Layout**: Bottom HUD must position cleanly without overlapping `"Developed by: Lal Kamal : IMD"` at bottom-left or Leaflet attribution at bottom-right.
- **Zero-Cost APIs**: Powered 100% by free Copernicus CAMS (Open-Meteo Air Quality API) + local 717-city CPCB baselines with 30-min PHP disk caching.

---

## Parameter Catalog (Windy.com Parity)

| # | Parameter ID | Display Name | Units | Color Scale Range | Scientific Source |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `aqi` | **Air Quality Index** | NAQI (0–500) | `#00e400` → `#eab308` → `#ff7e00` → `#ff0000` → `#7e0023` | CPCB Sub-Index |
| 2 | `pm25` | **PM2.5** | µg/m³ | `0` → `30` → `60` → `120` → `250+` | CAMS / CPCB |
| 3 | `pm10` | **PM10** | µg/m³ | `0` → `50` → `100` → `250` → `430+` | CAMS / CPCB |
| 4 | `no2` | **NO₂** | µg/m³ | `0` → `40` → `80` → `180` → `400+` | CAMS Global |
| 5 | `so2` | **SO₂** | µg/m³ | `0` → `40` → `80` → `380` → `800+` | CAMS Global |
| 6 | `o3` | **Surface Ozone** | µg/m³ | `0` → `50` → `100` → `168` → `208+` | CAMS Global |
| 7 | `co` | **CO Concentration** | mg/m³ (or ppbv) | `0` → `1.0` → `2.0` → `10` → `17+` | CAMS Global |
| 8 | `dust` | **Dust Mass** | µg/m³ | `0` → `50` → `150` → `350` → `600+` | CAMS Dust |
| 9 | `aod` | **Aerosol (AOD)** | Index (550nm) | `0.0` → `0.2` → `0.5` → `1.0` → `2.0+` | CAMS AOD |
| 10 | `o3_col` | **Ozone Layer** | DU (Dobson) | `220` → `260` → `300` → `340` → `400+` | CAMS Total Column |

---

## Implementation Tasks

### Task 1: Backend Multi-Parameter CAMS Grid & Forecast Relay (`api/get_aqi_data.php`)

**Files:**
- Modify: `api/get_aqi_data.php`

- [ ] **Step 1: Add `action=cams_grid` endpoint**
  - Queries Open-Meteo Air Quality API across a representative India spatial grid (e.g., 5°×5° or 4°×4° nodes covering `6°N–36°N, 68°E–98°E`) or batch-coordinates call in a single HTTP request!
  - Note: Open-Meteo supports comma-separated `latitude=lat1,lat2,...&longitude=lon1,lon2,...` in a **single batch API call** returning hourly forecasts for all grid points at once!
  - Cache the compiled multi-parameter 72-hour grid in `data/cache/aqi_cache/cams_india_grid.json` (TTL: 30 minutes).
- [ ] **Step 2: Enrich 717-city payload with multi-parameter estimates**
  - Include `no2`, `so2`, `o3`, `co`, `dust`, `aod` fields alongside `aqi`, `pm25`, `pm10`.

---

### Task 2: Fix Zoom < 5 Occlusion & Add Anti-Collision LOD (`js/wls_aqi_engine.js`)

**Files:**
- Modify: `js/wls_aqi_engine.js`

- [ ] **Step 1: Implement `Zoom < 5` Compact Number-Only Mode**
  - When `zoom < 5`: Render **only small circular numeric badges (`22×22px`)** at State Capital coordinates (no text cards, no state names, no MAX box). Hovering shows full `State Name + AVG + MAX` tooltip.
- [ ] **Step 2: Implement `Zoom === 5` Smart Collision Culling**
  - When `zoom === 5`: If State Cards are enabled, run a fast screen-space bounding-box check (`map.latLngToContainerPoint`). If two state cards overlap within `95×48px`, automatically demote the lower-priority neighbor to a compact number circle so **the underlying map geography is never hidden**.
- [ ] **Step 3: Keep `Zoom 6-7` (Major Cities) & `Zoom >= 8` (All 717 Cities)**
  - Same clean progressive disclosure with viewport culling.

---

### Task 3: Windy-Style Smooth Continuous Atmospheric Field & Wind Particles (`js/wls_aqi_engine.js`)

**Files:**
- Modify: `js/wls_aqi_engine.js`

- [ ] **Step 1: Build Custom Smooth Canvas Color Field (`L.ImageOverlay` / Offscreen Canvas)**
  - Instead of blotchy radial `L.heatLayer` dots, compute a smooth bilinear/IDW interpolated RGBA canvas (`240×240` pixels stretched smoothly with hardware-accelerated CSS/canvas smoothing over India bounds `5.5°N–37.5°N, 66.5°E–98.5°E`).
  - Uses smooth continuous alpha feathering near coastal/border edges and parameter-specific color ramps (e.g., Green → Yellow → Red → Purple for AQI; Blue → Cyan → Orange → Crimson for SO₂/NO₂; Golden-Brown scale for Dust).
- [ ] **Step 2: Add Subtle Animated Wind/Aerosol Particle Streamlines**
  - Add a toggle `"Particles Animation"` (Windy-style flowing streaks over the pollution layer) rendered on a lightweight `requestAnimationFrame` canvas overlay.

---

### Task 4: Persistent Floating Bottom Legend & Timeline HUD (`India.html` + `js/wls_aqi_engine.js`)

**Files:**
- Modify: `India.html`
- Modify: `js/wls_aqi_engine.js`

- [ ] **Step 1: Create `#wlsAqiBottomHud` outside `#weatherLayersSidebar`**
  - Positioned fixed at bottom-center/bottom-right (`bottom: 18px; left: 50%; transform: translateX(-50%); z-index: 950;`) with responsive mobile layout.
  - Automatically displays when `WeatherXAQIEngine.isActive === true`, **regardless of whether the side panel is open or hidden!**
- [ ] **Step 2: Bottom HUD Components**:
  1. **Active Parameter Pill** (e.g., `💨 AQI (CPCB)` or `🧪 NO₂ (µg/m³)`) — clicking opens quick parameter switcher if sidebar is hidden!
  2. **Continuous Gradient Legend Bar** with dynamic numeric ticks & category labels (`Good | Moderate | Poor | V.Poor | Severe` or exact µg/m³ / DU scale for active pollutant).
  3. **Forecast Timeline Strip**: Play/Pause button + `+0h | +6h | +12h | +24h | +48h | +72h` scrubber.
  4. **Quick Toggles**: `Numbers` & `Particles` mini-buttons right on the bottom bar.

---

### Task 5: Upgrade Sidebar Parameter Grid (`India.html`)

**Files:**
- Modify: `India.html` (`#wlsAQISection`)

- [ ] **Step 1: Replace 3-button parameter row with Windy-style 10-Parameter Visual Grid**
  - Clean 2-row × 5-column (or 3-column) compact glassmorphic icon grid for:
    `AQI`, `PM2.5`, `PM10`, `NO₂`, `SO₂`, `Surface O₃`, `CO`, `Dust`, `Aerosol`, `Ozone Layer`.
- [ ] **Step 2: Add `Particles Animation` toggle switch** alongside `Show AQI Numbers` and `Show State MAX`.

---

### Task 6: Verification & Automated Tests

**Files:**
- Update: `tests/test_all_india_aqi.js`

- [ ] **Step 1: Verify `cams_grid` API endpoint returns all 10 parameters**
- [ ] **Step 2: Verify `#wlsAqiBottomHud` sits outside `#weatherLayersSidebar` in DOM**
- [ ] **Step 3: Verify `zoom < 5` renders compact numeric markers without `.wls-aqi-state-badge` cards**
- [ ] **Step 4: Live browser visual check at Zoom 4, Zoom 5, Zoom 7, and with sidebar collapsed**
