# Numerical Model Forecast Layer (Tropical Tidbits GFS/ECMWF) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement an interactive **Numerical Model Forecast (GFS / ECMWF / ICON)** layer and timeline animation engine in the SWFC Lightning & Weather portal (`India_Lightning.html` & `Bihar_Lightning.html`), allowing users to view synoptic forecast charts (Precipitation, MSLP, Wind, CAPE, Temperature) matching Tropical Tidbits with anti-403 caching and smooth animation controls.

**Architecture:** A lightweight PHP relay and auto-caching backend (`api/model_forecast_relay.php`) that bypasses Tropical Tidbits hotlink protection by providing required referer headers, paired with a modular frontend engine (`js/numericalModelForecastEngine.js` matching `himawariSatelliteEngine.js` design) that handles frame caching, slider scrubbing, timeline looping, and floating HUD / map overlay display.

**Tech Stack:** PHP 7.4/8.x (cURL, disk cache), Vanilla JavaScript (ES6+ IIFE), Leaflet.js, CSS3 (Glassmorphism & dark theme matching existing SWFC portal).

---

## Global Constraints

- **Backend Cache:** All images fetched from Tropical Tidbits must be cached locally under `data/model_cache/` with a 24-hour TTL to prevent redundant external requests and avoid IP rate limiting.
- **Hotlink Headers:** Requests to Tropical Tidbits must supply `User-Agent: Mozilla/5.0...` and `Referer: https://www.tropicaltidbits.com/...` to prevent `HTTP 403 Forbidden` responses.
- **Design Consistency:** All UI elements (sidebar cards, dropdowns, sliders, floating HUD) must match the dark glassmorphic styling (`rgba(15,23,42,0.92)`, border `rgba(56,189,248,0.25)`, cyan `#38bdf8`, purple `#a855f7`) established in `India_Lightning.html`.
- **Zero Breaking Changes:** Existing layers (Lightning feeds, IMD NOVA Himawari/INSAT satellite, Radar/CTT) must remain completely unaffected.

---

## File Structure

```
d:/Lal Kamal Project/SWFC/Lightning/
├── api/
│   └── model_forecast_relay.php        [Create] Anti-403 proxy, runtime calculation, and local disk cache
├── data/
│   └── model_cache/                    [Auto-created directory for cached model PNGs]
├── js/
│   └── numericalModelForecastEngine.js  [Create] Main engine for state, preloading, playback, and HUD
├── sidebar.html                        [Modify] Add Model Forecast toggle card & full controls panel
├── js/sidebar_component.js             [Modify] Add model mode handler to sidebar switch logic
└── India_Lightning.html                [Modify] Include script tag & top quick-access toolbar buttons
```

---

## Tasks

### Task 1: Backend Proxy & Auto-Caching Relay (`api/model_forecast_relay.php`)

**Files:**
- Create: `api/model_forecast_relay.php`
- Test: `scratch/test_model_relay.php`

**Interfaces:**
- Consumes: Query params `action` (`meta` | `image`), `model`, `runtime`, `pkg`, `region`, `fh`.
- Produces: 
  - `action=meta`: JSON object `{ success: true, latest_runtime: "YYYYMMDDHH", runtimes: [...], packages: [...] }`
  - `action=image`: Binary image output (`Content-Type: image/png`) directly served or cached.

- [x] **Step 1: Write failing verification test script**
- [x] **Step 2: Run test to verify it fails before implementation**
- [x] **Step 3: Implement `api/model_forecast_relay.php`**
- [x] **Step 4: Run test to verify it passes**

---

### Task 2: Frontend Forecast Engine (`js/numericalModelForecastEngine.js`)

**Files:**
- Create: `js/numericalModelForecastEngine.js`
- Test: Open browser console or load in `India_Lightning.html` to verify global `window.NumericalModelEngine`.

**Interfaces:**
- Consumes: `api/model_forecast_relay.php`
- Produces: `window.NumericalModelEngine` object exposing:
  - `init(map)`
  - `toggle(enable)`
  - `setModel(modelName)`
  - `setPackage(pkgName)`
  - `setRuntime(runtime)`
  - `setForecastHour(fh)`
  - `togglePlay()`
  - `setOpacity(val)`
  - `setViewMode('hud' | 'overlay')`

- [x] **Step 1: Write `js/numericalModelForecastEngine.js`**
- [x] **Step 2: Verify syntax & error-free compilation**

---

### Task 3: Sidebar & UI Controls Integration (`sidebar.html` & `India_Lightning.html`)

**Files:**
- Modify: `sidebar.html`
- Modify: `js/sidebar_component.js`
- Modify: `India_Lightning.html`

- [x] **Step 1: Add "Model Forecast" Card to Sidebar Top Priority Row**
- [x] **Step 2: Add Model Forecast Panel in Sidebar**
- [x] **Step 3: Register script in `India_Lightning.html` and `Bihar_Lightning.html`**

---

### Task 4: End-to-End Verification & Validation

**Files:**
- Test: Open `http://localhost:8085/India_Lightning.html` in browser.

- [x] **Step 1: Verify Toggle Activation**
  - Click on "Model Forecast" toggle in the sidebar or top bar button.
  - Verify that the floating Synoptic HUD modal opens at the bottom-right.
  - Verify that the initial GFS +006h MSLP & Precipitation image loads with HTTP 200 (not 403).

- [x] **Step 2: Verify Playback & Slider**
  - Click "Play" button; verify that the forecast hour steps smoothly through +006h, +012h, +018h...
  - Move the slider manually; verify instantaneous frame updates.

- [x] **Step 3: Verify Product Switching**
  - Select "SBCAPE" and "Total Accumulated Rain" from dropdown; verify correct image updates.

---

## Plan Status
- [x] Architecture & Anti-403 Proxy Designed
- [x] Plan documented with full code templates
- [x] Backend Relay (`api/model_forecast_relay.php`) Implemented & Verified
- [x] Frontend Engine (`js/numericalModelForecastEngine.js`) Implemented & Verified
- [x] Sidebar, Navigation & Map Integration Completed
- [x] End-to-End Verification Passed via Browser Subagent & HTTP Verification
