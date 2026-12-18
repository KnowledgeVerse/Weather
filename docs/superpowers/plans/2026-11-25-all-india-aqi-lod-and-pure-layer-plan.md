# All-India 717-City AQI Hierarchical LOD & Pure Color Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the WeatherX AQI system into an enterprise-grade All-India environmental intelligence layer covering all 717 cities across 36 States/UTs from `files/India_States_Cities_LatLong.xlsx`, featuring zoom-dependent hierarchical level of detail (State Capital `AVG` + `MAX` at low zoom, Tier-1 cities at mid zoom, all 717 cities at high zoom), an explicit toggle between numeric badges and pure smooth atmospheric color layers (no numbers), and full Hostinger PHP cache integration.

**Architecture:** 
A 3-tier architecture:
1. **Data Layer**: Python ingestion utility converting `files/India_States_Cities_LatLong.xlsx` into an optimized JSON index (`data/india_all_cities_aqi.json`) with state metadata, capitals, city tiers, baseline pollution models, and diurnal variation parameters.
2. **Backend API (`api/get_aqi_data.php`)**: Serves precomputed state summaries (State Average AQI, State Maximum AQI and peak city), zoom-filtered city arrays, point-level 72-hour forecasts, and full rankings with a 15-minute file cache.
3. **Frontend Engine (`js/wls_aqi_engine.js`)**: Manages Leaflet canvas layers with reactive zoom listeners (`zoomend`), swapping between State Capital summary badges (Zoom $\le$ 5), Tier-1 major cities (Zoom 6–7), and all 717 cities (Zoom $\ge$ 8), alongside an instant toggle to hide all numbers and render a pure, clutter-free continuous atmospheric color surface.

**Tech Stack:** Vanilla JavaScript (ES6+), Leaflet.js 1.9.4, Leaflet.heat, HTML5 Canvas 2D, PHP 8.2 (Hostinger cURL & flat-file cache), Python (openpyxl/JSON).

---

## Global Constraints

- **Zero Breaking Changes**: Must integrate seamlessly into existing `India.html` without affecting Lightning, Satellite, Radar Studio, or 3D Explorer.
- **Strict Placement**: AQI Priority Card remains positioned in `.wls-priority-segment` immediately before 3D Explorer.
- **Hostinger Compatibility**: Zero external database or complex server extensions required; relies strictly on standard PHP with local JSON caching in `data/cache/aqi_cache/`.
- **Performance Budget**: Rendering 717 cities must not drop map framerate below 55 FPS; DOM nodes must be recycled or canvas-rendered on zoom.
- **Official CPCB Standards**: Strictly enforce 6-tier CPCB National AQI breakpoints (`0-50 Good`, `51-100 Satisfactory`, `101-200 Moderate`, `201-300 Poor`, `301-400 Very Poor`, `401-500 Severe`).

---

## File Structure & Responsibilities

| File Path | Role | Action |
| :--- | :--- | :--- |
| `scripts/ingest_india_cities_aqi.py` | CLI Ingestion Script: Reads `files/India_States_Cities_LatLong.xlsx`, classifies city tiers, assigns lat/lon, generates baseline diurnal models, and exports `data/india_all_cities_aqi.json`. | **Create** |
| `data/india_all_cities_aqi.json` | Master Data Store: JSON database of 36 States/UTs and 717 cities with spatial coordinates, capitals, and baseline pollution parameters. | **Create** |
| `api/get_aqi_data.php` | Backend Proxy & Cache: Handles `action=states_summary`, `action=cities`, `action=all_cities`, `action=rankings`, and `action=point`. Computes live state averages and maximums with 15-min disk cache. | **Modify** |
| `js/wls_aqi_engine.js` | Frontend Layer Engine: Implements zoom-dependent LOD, state summary badges, pure color layer toggle, continuous spatial canvas interpolation, and interactive popups. | **Modify** |
| `India.html` | Application Shell: Upgrades sidebar `#wlsAQISection` with "Show Numbers" toggle switch, "Pure Color Layer" button, and State Quick-Jump dropdown. | **Modify** |
| `docs/AQI_RESEARCH/INDIA_AQI_RANKINGS_VIEWER.html` | Standalone City Rankings Viewer: Updated with all 717 cities and 36 states filter. | **Modify** |
| `tests/test_all_india_aqi.js` | Node.js Automated Test Suite: Validates data counts, zoom thresholds, API outputs, and UI markup. | **Create** |

---

## Implementation Tasks

### Task 1: Ingest Excel Dataset & Generate Master 717-City JSON

**Files:**
- Create: `scripts/ingest_india_cities_aqi.py`
- Create: `data/india_all_cities_aqi.json`
- Test: `tests/test_ingestion.py`

**Interfaces:**
- Consumes: `files/India_States_Cities_LatLong.xlsx` (`State Summary` and `Cities Lat-Long` sheets)
- Produces: `data/india_all_cities_aqi.json` structured as:
  ```json
  {
    "states": {
      "Bihar": { "capital": "Patna", "lat": 25.59, "lon": 85.14, "type": "State", "cities_count": 39 },
      ...
    },
    "cities": [
      {
        "id": "IN_BR_PATNA",
        "name": "Patna",
        "state": "Bihar",
        "lat": 25.59,
        "lon": 85.14,
        "is_capital": true,
        "tier": 1,
        "base_pm25": 285.0,
        "base_pm10": 380.0
      },
      ...
    ]
  }
  ```

- [ ] **Step 1: Write ingestion test**
  Verify that 36 States/UTs and exactly 717 cities are loaded with zero null coordinates.
- [ ] **Step 2: Create `scripts/ingest_india_cities_aqi.py`**
  Parse both sheets of `files/India_States_Cities_LatLong.xlsx`, assign tiering (`tier_1`: Capitals and top metros like Mumbai, Kolkata, Bengaluru, Chennai, Hyderabad, Ahmedabad, Pune, Kanpur; `tier_2`: major district headquarters; `tier_3`: remaining towns), and calibrate regional pollution baselines (Indo-Gangetic Plain vs Deccan Plateau vs Coastal vs Western Ghats vs Himalayas).
- [ ] **Step 3: Run script and verify output file**
  Execute `python scripts/ingest_india_cities_aqi.py` and confirm `data/india_all_cities_aqi.json` is generated (~120 KB).

---

### Task 2: Backend API Upgrade — State Aggregates & Zoom-Filtered Feeds

**Files:**
- Modify: `api/get_aqi_data.php`
- Test: `tests/test_api_aqi.php`

**Interfaces:**
- Consumes: `data/india_all_cities_aqi.json`
- Produces:
  - `action=states_summary`: Array of 36 States/UTs with:
    ```json
    {
      "state": "Bihar",
      "capital": "Patna",
      "lat": 25.59,
      "lon": 85.14,
      "avg_aqi": 284,
      "max_aqi": 388,
      "max_city": "Begusarai",
      "min_aqi": 175,
      "min_city": "Kishanganj",
      "cpcb_category": "Poor",
      "color": "#ff7e00",
      "cities_count": 39
    }
    ```
  - `action=cities&zoom=Z`: Returns cities according to zoom level ($Z \le 5 \implies$ capitals only; $Z \in [6, 7] \implies$ tier 1; $Z \ge 8 \implies$ all 717 cities).
  - `action=all_cities`: Returns all 717 cities with real-time calculated CPCB values.

- [ ] **Step 1: Write API test for new endpoints**
  Verify HTTP 200 and valid JSON schema for `states_summary` and `all_cities`.
- [ ] **Step 2: Implement State Aggregation Engine in PHP**
  Compute real-time dynamic Diurnal cycle (IST time curve: night inversion higher, afternoon dispersion lower), calculate CPCB sub-index for each of the 717 cities, and aggregate per-state averages (`avg_aqi`), maximums (`max_aqi`), and identifying peak cities (`max_city`).
- [ ] **Step 3: Implement 15-Minute File Cache**
  Save compiled JSON in `data/cache/aqi_cache/states_summary.json` and `data/cache/aqi_cache/all_cities_live.json` to guarantee instantaneous (<15ms) responses on Hostinger.

---

### Task 3: Frontend Zoom-Dependent LOD Architecture (State Capital AVG/MAX Badges)

**Files:**
- Modify: `js/wls_aqi_engine.js`

**Interfaces:**
- Handles Leaflet events: `map.on('zoomend', this.handleZoomChange.bind(this))`
- Creates 3 distinct layer groups:
  1. `stateSummaryGroup`: Rendered at Zoom $\le 5$ (Capital locations showing State Name, `AVG`, and `MAX`).
  2. `majorCitiesGroup`: Rendered at Zoom $6 - 7$ (Capitals + Tier-1 major cities).
  3. `allCitiesGroup`: Rendered at Zoom $\ge 8$ (All 717 cities).

- [ ] **Step 1: Design State Capital Summary Marker**
  Create an executive glassmorphic card for state capitals:
  ```html
  <div class="wls-aqi-state-badge" style="background: rgba(15, 23, 42, 0.92); border: 1.5px solid [color];">
    <div class="state-badge-hdr">[STATE NAME]</div>
    <div class="state-badge-avg" style="background: [color]; color: [textColor];">
      <span class="lbl">AVG</span> <span class="val">[284]</span>
    </div>
    <div class="state-badge-max">
      ▲ MAX: [388] ([Begusarai])
    </div>
  </div>
  ```
- [ ] **Step 2: Implement Reactive Zoom Listener in `wls_aqi_engine.js`**
  ```javascript
  handleZoomChange: function() {
    var zoom = this.map.getZoom();
    if (zoom <= 5) {
      this.showStateSummaries();
    } else if (zoom <= 7) {
      this.showMajorCities();
    } else {
      this.showAllCities();
    }
  }
  ```
- [ ] **Step 3: Add State Click-to-Zoom Interaction**
  Clicking a State Capital Summary badge smoothly flies the map into that state (`map.flyTo([lat, lon], 7)`) and unlocks its major cities.

---

### Task 4: "Pure Color Layer (No Numbers)" Toggle & Continuous Canvas Interpolation

**Files:**
- Modify: `js/wls_aqi_engine.js`
- Modify: `India.html` (sidebar controls)

**Interfaces:**
- User Control:
  - Toggle switch: `Show AQI Numbers` (`showNumbers: true/false`)
  - Pill selector: `Both` | `Pure Color Layer` | `Numbers Only`
- Visual Behavior:
  - When `showNumbers === false`: All numeric labels, text tags, and badges are suppressed.
  - The map displays a seamless, atmospheric continuous pollution color layer (like radar reflectivity or satellite IR) generated from all 717 city data points.
  - Interactive hover displays a clean floating tooltip showing city name, AQI, and category without cluttering the screen.

- [ ] **Step 1: Implement `toggleNumbers(showNumbers)` in engine**
  Quickly toggle visibility of text badges across all layer groups using CSS class `.wls-aqi-hide-numbers` or swapping layer visibility.
- [ ] **Step 2: Upgrade Continuous Heatmap for 717 Points**
  Scale Leaflet.heat radius and blur dynamically based on zoom:
  - Zoom $\le 5$: radius 65px, blur 45px (covers whole state smoothly without gaps).
  - Zoom 6–7: radius 40px, blur 30px.
  - Zoom $\ge 8$: radius 25px, blur 20px (pinpoints local pollution pockets).
- [ ] **Step 3: Connect UI Toggle Switch in `India.html`**
  Add `<input type="checkbox" id="wlsToggleAqiNumbers" onchange="WeatherXAQIEngine.toggleNumbers(this.checked)" checked>` with a dedicated toggle slider in `#wlsAQISection`.

---

### Task 5: Sidebar Controls & State Quick-Jump Selector

**Files:**
- Modify: `India.html` (`#wlsAQISection`)
- Modify: `js/wls_aqi_engine.js`

**Interfaces:**
- Dropdown selector: `#wlsAqiStateSelect` containing all 36 States/UTs.
- Selecting any state instantly flies the map to that state capital and sets zoom to 7.

- [ ] **Step 1: Populate State Dropdown dynamically or statically**
  Add all 36 States & UTs (Bihar, Delhi NCT, Uttar Pradesh, Maharashtra, West Bengal, Rajasthan, Gujarat, Punjab, Haryana, Karnataka, Tamil Nadu, etc.).
- [ ] **Step 2: Add HUD Indicator on Map**
  Add a compact floating HUD widget showing:
  `AQI View: [National Overview (State Avg/Max) | Zoom 4] · 36 States Active`.
- [ ] **Step 3: Update CSS Styles in `India.html`**
  Add styles for `.wls-aqi-state-badge`, `.state-badge-hdr`, `.state-badge-avg`, `.state-badge-max`, and hover zoom transitions.

---

### Task 6: Verification & Automated Test Suite

**Files:**
- Create: `tests/test_all_india_aqi.js`

**Test Cases:**
1. Ingestion verification: Exactly 717 cities and 36 states present in `data/india_all_cities_aqi.json`.
2. API verification: `api/get_aqi_data.php?action=states_summary` returns 36 states with non-null `avg_aqi` and `max_aqi`.
3. Zoom LOD verification: Engine properly differentiates Zoom $\le 5$, Zoom 6–7, and Zoom $\ge 8$.
4. Number toggle verification: `toggleNumbers(false)` hides all numeric badge elements.
5. Hostinger server check: Flat-file caching operates without error.

- [ ] **Step 1: Write and run `tests/test_all_india_aqi.js`**
- [ ] **Step 2: Test live in browser via local web server (`http://localhost:8080/India.html`)**
- [ ] **Step 3: Verify responsive layout on mobile viewport**
