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

- [ ] **Step 1: Write failing verification test script**

Create `scratch/test_model_relay.php`:
```php
<?php
// Test meta action
$metaUrl = 'http://localhost:8080/api/model_forecast_relay.php?action=meta&model=gfs';
$metaRes = @file_get_contents($metaUrl);
if (!$metaRes) {
    echo "FAIL: Cannot connect to relay\n";
    exit(1);
}
$metaJson = json_decode($metaRes, true);
assert($metaJson['success'] === true, 'Meta action must return success');
assert(!empty($metaJson['latest_runtime']), 'Meta action must have latest_runtime');
echo "PASS: Meta endpoint verified with runtime " . $metaJson['latest_runtime'] . "\n";

// Test image action
$imgUrl = 'http://localhost:8080/api/model_forecast_relay.php?action=image&model=gfs&runtime=' . $metaJson['latest_runtime'] . '&pkg=mslp_pcpn&region=india&fh=6';
$imgHeaders = get_headers($imgUrl, 1);
assert(strpos($imgHeaders[0], '200') !== false, 'Image fetch must return 200 OK');
echo "PASS: Image endpoint verified with 200 OK\n";
```

- [ ] **Step 2: Run test to verify it fails before implementation**

Run: `php scratch/test_model_relay.php`
Expected: `FAIL: Cannot connect to relay`

- [ ] **Step 3: Implement `api/model_forecast_relay.php`**

Create `api/model_forecast_relay.php`:
```php
<?php
/**
 * api/model_forecast_relay.php
 * Numerical Weather Prediction (NWP) Model Relay & Disk Cacher
 * Safely fetches GFS, ECMWF, and ICON forecast packages with anti-403 headers.
 */

error_reporting(0);
ini_set('display_errors', '0');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$baseDir   = dirname(__DIR__);
$cacheDir  = $baseDir . '/data/model_cache';

if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}

$action  = $_GET['action'] ?? 'image';
$model   = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['model'] ?? 'gfs');
$region  = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['region'] ?? 'india');
$pkg     = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['pkg'] ?? 'mslp_pcpn');
$fh      = intval($_GET['fh'] ?? 6);
$runtime = preg_replace('/[^0-9]/', '', $_GET['runtime'] ?? '');

// Helper to determine latest GFS/model runtime (00, 06, 12, 18 UTC)
function getLatestModelRuntime() {
    $utcNow = time();
    // NWP models lag by ~3.5 to 4.5 hours from synoptic cycle
    $adjTime = $utcNow - (4.5 * 3600);
    $year  = gmdate('Y', $adjTime);
    $month = gmdate('m', $adjTime);
    $day   = gmdate('d', $adjTime);
    $hour  = intval(gmdate('H', $adjTime));

    if ($hour >= 18) {
        $synopticHour = '18';
    } elseif ($hour >= 12) {
        $synopticHour = '12';
    } elseif ($hour >= 6) {
        $synopticHour = '06';
    } else {
        $synopticHour = '00';
    }

    return $year . $month . $day . $synopticHour;
}

if (empty($runtime)) {
    $runtime = getLatestModelRuntime();
}

// 1. ACTION: META
if ($action === 'meta') {
    header('Content-Type: application/json; charset=utf-8');
    
    // Generate list of recent 4 runtimes
    $runtimes = [];
    $curr = time() - (4.5 * 3600);
    for ($i = 0; $i < 6; $i++) {
        $t = $curr - ($i * 6 * 3600);
        $h = intval(gmdate('H', $t));
        $synHour = ($h >= 18) ? '18' : (($h >= 12) ? '12' : (($h >= 6) ? '06' : '00'));
        $rt = gmdate('Ymd', $t) . $synHour;
        if (!in_array($rt, $runtimes)) {
            $runtimes[] = $rt;
        }
    }

    $packages = [
        ['id' => 'mslp_pcpn',  'name' => 'MSLP & Precipitation', 'unit' => 'hPa / mm/6h', 'desc' => 'Rain & Pressure Isobars'],
        ['id' => 'apcpn',      'name' => 'Total Accumulated Rain', 'unit' => 'mm', 'desc' => 'Total Projected Rainfall'],
        ['id' => 'mslp_wind',  'name' => 'MSLP & 10m Surface Wind', 'unit' => 'knots / hPa', 'desc' => 'Wind Circulation & Gusts'],
        ['id' => 'cape',       'name' => 'SBCAPE (Convective Instability)', 'unit' => 'J/kg', 'desc' => 'Thunderstorm & Lightning Potential'],
        ['id' => 'T2m',        'name' => '2m Surface Temperature', 'unit' => '°C', 'desc' => 'Surface Heat / Cold Waves'],
        ['id' => 'midRH',      'name' => '700-300mb Relative Humidity', 'unit' => '%', 'desc' => 'Mid-Level Moisture & Cloudiness'],
        ['id' => 'ir',         'name' => 'Simulated IR Satellite', 'unit' => 'Brightness Temp', 'desc' => 'Synthetic Cloud Top Imagery']
    ];

    echo json_encode([
        'success'        => true,
        'model'          => $model,
        'latest_runtime' => $runtimes[0] ?? $runtime,
        'runtimes'       => $runtimes,
        'packages'       => $packages,
        'timesteps'      => [6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120, 132, 144, 156, 168]
    ], JSON_PRETTY_PRINT);
    exit();
}

// 2. ACTION: IMAGE
if ($action === 'image') {
    // Tropical Tidbits frame index: fh=6 is 1, fh=12 is 2, ..., fh=114 is 19 (fh / 6)
    $frameIndex = max(1, intval(round($fh / 6)));
    $cacheSubdir = $cacheDir . '/' . $model . '/' . $runtime;
    if (!is_dir($cacheSubdir)) {
        @mkdir($cacheSubdir, 0755, true);
    }

    $fileName = "{$model}_{$pkg}_{$region}_{$frameIndex}.png";
    $cacheFile = "{$cacheSubdir}/{$fileName}";

    // If cached and newer than 24 hours, serve directly
    if (file_exists($cacheFile) && (time() - filemtime($cacheFile) < 86400) && filesize($cacheFile) > 1000) {
        header('Content-Type: image/png');
        header('Cache-Control: public, max-age=86400');
        header('X-Model-Source: Local-Disk-Cache');
        readfile($cacheFile);
        exit();
    }

    // Fetch from Tropical Tidbits with required Referer & User-Agent
    $remoteUrl = "https://www.tropicaltidbits.com/analysis/models/{$model}/{$runtime}/{$fileName}";
    $referer   = "https://www.tropicaltidbits.com/analysis/models/?model={$model}&region={$region}&pkg={$pkg}&runtime={$runtime}&fh={$fh}";

    $ch = curl_init($remoteUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        CURLOPT_REFERER        => $referer
    ]);
    $imageData = curl_exec($ch);
    $httpCode  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($httpCode === 200 && !empty($imageData) && strlen($imageData) > 1000) {
        @file_put_contents($cacheFile, $imageData);
        header('Content-Type: image/png');
        header('Cache-Control: public, max-age=86400');
        header('X-Model-Source: TropicalTidbits-Live-Relay');
        echo $imageData;
        exit();
    } else {
        http_response_code($httpCode ?: 502);
        header('Content-Type: application/json');
        echo json_encode([
            'error'     => 'Failed to fetch model image from upstream',
            'http_code' => $httpCode,
            'url'       => $remoteUrl
        ]);
        exit();
    }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `php scratch/test_model_relay.php`
Expected: Output shows `PASS: Meta endpoint verified` and `PASS: Image endpoint verified with 200 OK`.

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

- [ ] **Step 1: Write `js/numericalModelForecastEngine.js`**

Implement the modular IIFE engine:
```javascript
/**
 * js/numericalModelForecastEngine.js
 * Advanced NWP Numerical Forecast Layer & Synoptic Visualizer
 * Provides GFS / ECMWF precipitation, pressure, wind, and CAPE projections.
 */

(function (window, document) {
  'use strict';

  // Subcontinent bounding box for map overlay mode
  const INDIA_MODEL_BOUNDS = [
    [0.0, 60.0],   // Southwest corner (Equator, Arabian Sea)
    [40.0, 102.0]  // Northeast corner (Tibet, Bay of Bengal)
  ];

  const NumericalModelEngine = {
    map: null,
    active: false,
    viewMode: 'hud', // 'hud' (Floating Synoptic HUD) or 'overlay' (Leaflet ImageOverlay)
    
    // State
    model: 'gfs',
    pkg: 'mslp_pcpn',
    runtime: '',
    currentFh: 6,
    timesteps: [6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120],
    
    // Animation
    isPlaying: false,
    playInterval: null,
    fps: 2,
    opacity: 0.90,

    // Leaflet Layer
    overlayLayer: null,
    
    // DOM Elements Cache
    hudContainer: null,
    hudImage: null,

    init: function (leafletMap) {
      this.map = leafletMap;
      this.fetchMeta();
      this.buildFloatingHud();
      console.log('✅ NumericalModelEngine initialized successfully.');
    },

    fetchMeta: function () {
      const self = this;
      fetch('api/model_forecast_relay.php?action=meta&model=' + this.model)
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (data && data.success) {
            self.runtime = data.latest_runtime;
            if (data.timesteps) self.timesteps = data.timesteps;
            self.populateControls(data);
          }
        })
        .catch(function (err) {
          console.warn('Could not fetch model metadata:', err);
        });
    },

    buildFloatingHud: function () {
      if (document.getElementById('nwpModelFloatingHud')) return;

      const hud = document.createElement('div');
      hud.id = 'nwpModelFloatingHud';
      hud.className = 'nwp-hud-container';
      hud.style.cssText = `
        display: none;
        position: fixed;
        bottom: 24px;
        right: 24px;
        width: 560px;
        max-width: 90vw;
        background: rgba(15, 23, 42, 0.95);
        border: 1px solid rgba(56, 189, 248, 0.35);
        border-radius: 14px;
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65);
        backdrop-filter: blur(12px);
        z-index: 1500;
        overflow: hidden;
        flex-direction: column;
        transition: transform 0.25s ease, opacity 0.25s ease;
      `;

      hud.innerHTML = `
        <div class="nwp-hud-header" style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:rgba(30,41,59,0.85); border-bottom:1px solid rgba(255,255,255,0.1);">
          <div style="display:flex; align-items:center; gap:8px;">
            <i class="fas fa-wind" style="color:#38bdf8;"></i>
            <span style="font-weight:700; font-size:13px; color:#f8fafc;" id="nwpTitle">GFS Forecast (MSLP & Rain)</span>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <span id="nwpValidBadge" style="font-size:11px; font-weight:600; color:#38bdf8; background:rgba(56,189,248,0.15); padding:2px 8px; border-radius:6px;">+006h</span>
            <button type="button" onclick="NumericalModelEngine.toggle(false)" style="background:none; border:none; color:#94a3b8; cursor:pointer; font-size:16px;">&times;</button>
          </div>
        </div>
        <div class="nwp-hud-body" style="position:relative; width:100%; height:340px; background:#000; display:flex; align-items:center; justify-content:center;">
          <img id="nwpModelImage" src="" alt="Model Forecast Chart" style="width:100%; height:100%; object-fit:contain;" />
          <div id="nwpLoadingSpinner" style="display:none; position:absolute; color:#38bdf8;"><i class="fas fa-spinner fa-spin fa-2x"></i></div>
        </div>
        <div class="nwp-hud-controls" style="padding:10px 14px; display:flex; flex-direction:column; gap:8px; background:rgba(15,23,42,0.95);">
          <div style="display:flex; align-items:center; gap:10px;">
            <button type="button" class="nwp-btn" id="nwpPlayBtn" onclick="NumericalModelEngine.togglePlay()" style="background:#0284c7; border:none; color:#fff; border-radius:6px; padding:6px 12px; cursor:pointer; font-weight:600; font-size:12px;">
              <i class="fas fa-play"></i> Play
            </button>
            <input type="range" id="nwpSlider" min="0" max="${this.timesteps.length - 1}" value="0" style="flex:1; cursor:pointer;" oninput="NumericalModelEngine.onSliderChange(this.value)" />
            <span id="nwpFhLabel" style="font-size:12px; font-weight:700; color:#e2e8f0; min-width:48px; text-align:right;">+006h</span>
          </div>
        </div>
      `;

      document.body.appendChild(hud);
      this.hudContainer = hud;
      this.hudImage = document.getElementById('nwpModelImage');
    },

    toggle: function (enable) {
      this.active = (enable !== undefined) ? enable : !this.active;
      
      const hud = document.getElementById('nwpModelFloatingHud');
      if (hud) hud.style.display = this.active ? 'flex' : 'none';

      const sidebarCard = document.getElementById('wlsCardModelForecast');
      const sidebarToggle = document.getElementById('wlsToggleModelForecast');
      if (sidebarCard) sidebarCard.classList.toggle('active', this.active);
      if (sidebarToggle) sidebarToggle.checked = this.active;

      if (this.active) {
        this.updateFrame();
      } else {
        this.pause();
        if (this.overlayLayer && this.map) {
          this.map.removeLayer(this.overlayLayer);
          this.overlayLayer = null;
        }
      }
    },

    getImageUrl: function (fh) {
      return `api/model_forecast_relay.php?action=image&model=${this.model}&runtime=${this.runtime}&pkg=${this.pkg}&region=india&fh=${fh}`;
    },

    updateFrame: function () {
      if (!this.active) return;
      const url = this.getImageUrl(this.currentFh);

      if (this.hudImage) {
        this.hudImage.src = url;
      }

      const badge = document.getElementById('nwpValidBadge');
      const label = document.getElementById('nwpFhLabel');
      const text = '+' + String(this.currentFh).padStart(3, '0') + 'h';
      if (badge) badge.innerText = text;
      if (label) label.innerText = text;

      // If overlay mode is active, update Leaflet ImageOverlay
      if (this.viewMode === 'overlay' && this.map) {
        if (!this.overlayLayer) {
          this.overlayLayer = L.imageOverlay(url, INDIA_MODEL_BOUNDS, { opacity: this.opacity }).addTo(this.map);
        } else {
          this.overlayLayer.setUrl(url);
          this.overlayLayer.setOpacity(this.opacity);
        }
      }
    },

    onSliderChange: function (index) {
      const idx = parseInt(index, 10);
      if (this.timesteps[idx] !== undefined) {
        this.currentFh = this.timesteps[idx];
        this.updateFrame();
      }
    },

    togglePlay: function () {
      if (this.isPlaying) {
        this.pause();
      } else {
        this.play();
      }
    },

    play: function () {
      this.isPlaying = true;
      const btn = document.getElementById('nwpPlayBtn');
      if (btn) btn.innerHTML = '<i class="fas fa-pause"></i> Pause';

      const self = this;
      this.playInterval = setInterval(function () {
        let idx = self.timesteps.indexOf(self.currentFh);
        idx = (idx + 1) % self.timesteps.length;
        self.currentFh = self.timesteps[idx];
        
        const slider = document.getElementById('nwpSlider');
        if (slider) slider.value = idx;
        
        self.updateFrame();
      }, 1000 / this.fps);
    },

    pause: function () {
      this.isPlaying = false;
      const btn = document.getElementById('nwpPlayBtn');
      if (btn) btn.innerHTML = '<i class="fas fa-play"></i> Play';
      if (this.playInterval) {
        clearInterval(this.playInterval);
        this.playInterval = null;
      }
    },

    setPackage: function (pkgId) {
      this.pkg = pkgId;
      this.updateFrame();
    },

    setModel: function (modelId) {
      this.model = modelId;
      this.fetchMeta();
      this.updateFrame();
    },

    populateControls: function (meta) {
      const select = document.getElementById('nwpSelectPackage');
      if (select && meta.packages) {
        select.innerHTML = meta.packages.map(function (p) {
          return `<option value="${p.id}">${p.name}</option>`;
        }).join('');
      }
    }
  };

  window.NumericalModelEngine = NumericalModelEngine;
})(window, document);
```

- [ ] **Step 2: Verify syntax & error-free compilation**

Run: `node -c js/numericalModelForecastEngine.js`
Expected: Exits cleanly with no syntax errors.

---

### Task 3: Sidebar & UI Controls Integration (`sidebar.html` & `India_Lightning.html`)

**Files:**
- Modify: `sidebar.html`
- Modify: `js/sidebar_component.js`
- Modify: `India_Lightning.html`

**Interfaces:**
- Consumes: `NumericalModelEngine`
- Produces: Integrated sidebar switch card, dropdown menus, and quick-bar button.

- [ ] **Step 1: Add "Model Forecast" Card to Sidebar Top Priority Row**

In `sidebar.html`, locate the Weather Switch Cards row (`#sidebarWeatherPriorityRow` around line 245) and add:
```html
<!-- Card 3: 🌀 Numerical Model Forecast -->
<div class="wls-switch-card" id="wlsCardModelForecast" onclick="selectSidebarWeatherMode('model_forecast')" title="🌀 Model Forecast (GFS/ECMWF)">
  <div class="wls-card-left">
    <div class="wls-card-icon" style="background: rgba(14, 165, 233, 0.2); color: #38bdf8;">
      <i class="fas fa-wind"></i>
    </div>
    <div class="wls-card-info">
      <div class="wls-card-title">Model Forecast</div>
      <div class="wls-card-sub">GFS / ECMWF Rain & Wind</div>
    </div>
  </div>
  <label class="wls-toggle-switch" title="Toggle Model Forecast" onclick="event.stopPropagation()">
    <input type="checkbox" id="wlsToggleModelForecast" onchange="if(window.NumericalModelEngine) NumericalModelEngine.toggle(this.checked)">
    <span class="wls-slider"></span>
  </label>
</div>
```

- [ ] **Step 2: Add Model Forecast Panel in Sidebar**

In `sidebar.html`, add dedicated options panel (`#wlsModelForecastSection`):
```html
<div id="wlsModelForecastSection" style="display:none; flex-direction:column; gap:10px;">
  <div style="background:rgba(15,23,42,0.92); border:1px solid rgba(56,189,248,0.25); border-radius:10px; padding:12px;">
    <div style="font-size:12px; font-weight:700; color:#94a3b8; text-transform:uppercase; margin-bottom:6px;">Forecast Model</div>
    <select class="sat-select" id="nwpSelectModel" onchange="if(window.NumericalModelEngine) NumericalModelEngine.setModel(this.value)" style="width:100%; margin-bottom:10px;">
      <option value="gfs" selected>NOAA GFS (0.25° Global)</option>
      <option value="ecmwf">ECMWF (European High-Res)</option>
      <option value="icon">DWD ICON (German Weather)</option>
    </select>

    <div style="font-size:12px; font-weight:700; color:#94a3b8; text-transform:uppercase; margin-bottom:6px;">Weather Product</div>
    <select class="sat-select" id="nwpSelectPackage" onchange="if(window.NumericalModelEngine) NumericalModelEngine.setPackage(this.value)" style="width:100%;">
      <option value="mslp_pcpn" selected>MSLP & Precipitation</option>
      <option value="apcpn">Total Accumulated Rain</option>
      <option value="mslp_wind">MSLP & Surface Wind</option>
      <option value="cape">SBCAPE (Thunderstorm Instability)</option>
      <option value="T2m">2m Surface Temperature</option>
      <option value="ir">Simulated IR Satellite</option>
    </select>
  </div>
</div>
```

- [ ] **Step 3: Register script in `India_Lightning.html`**

Add script tag before the closing `</body>`:
```html
<script src="js/numericalModelForecastEngine.js"></script>
<script>
  document.addEventListener('DOMContentLoaded', function() {
    if (window.map && window.NumericalModelEngine) {
      NumericalModelEngine.init(window.map);
    }
  });
</script>
```

---

### Task 4: End-to-End Verification & Validation

**Files:**
- Test: Open `http://localhost:8080/India_Lightning.html` in browser.

- [ ] **Step 1: Verify Toggle Activation**
  - Click on "Model Forecast" toggle in the sidebar.
  - Verify that the floating Synoptic HUD modal opens at the bottom-right.
  - Verify that the initial GFS +006h MSLP & Precipitation image loads with HTTP 200 (not 403).

- [ ] **Step 2: Verify Playback & Slider**
  - Click "Play" button; verify that the forecast hour steps smoothly through +006h, +012h, +018h...
  - Move the slider manually; verify instantaneous frame updates.

- [ ] **Step 3: Verify Product Switching**
  - Select "SBCAPE" and "Total Accumulated Rain" from dropdown; verify correct image updates.

---

## Plan Status
- [x] Architecture & Anti-403 Proxy Designed
- [x] Plan documented with full code templates
- [ ] Ready for execution when requested by user
