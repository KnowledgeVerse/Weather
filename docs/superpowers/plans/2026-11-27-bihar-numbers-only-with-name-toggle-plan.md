# Bihar Map Numbers-Only Mode with "With Name" Toggle Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In `Bihar.html`, configure all map numeric markers (Wind, Temperature, AQI, Rain & Snow, Clouds, Waves, Drought, Lightning kA) to render cleanly as numeric badges without city/district names by default, adding an interactive "With Name (नाम सहित)" toggle switch in the UI, while keeping `India.html` showing names with numbers by default.

**Architecture:** Add a centralized `showCityNames` property across `WeatherGridRenderer`, `AqiEngine`, and `WeatherLayerController`. Detect environment context (Bihar vs India) to set default `showCityNames: false` in Bihar and `true` in India. Add a dedicated toggle switch `#wlsDynamicToggleNames` in the weather layer drawer. When `showCityNames` is toggled, update markers dynamically with zero full-page reload. Tooltips on hover retain full details (City Name, State, Metric, and Value).

**Tech Stack:** JavaScript (ES6+), Leaflet.js, CSS3 (Glassmorphism & Micro-animations), HTML5 Canvas/SVG.

**Spec:** User request:
> *"mere bihar wale me jab aap ksi me bhi numbers ko show karte hai to usme aap name mat diya kijiye kyunki bihar ke map me default me usme aap option rakh dijiye with name ka agar jisko need hogi wo rakhega, but india wale me jaisa hai wo sahi hai usme name ke saath aaye"*

---

## Global Constraints
- **Preserve India Behavior:** `India.html` must continue to display city/district names alongside numbers by default.
- **Non-Destructive Tooltips:** City and District names must remain fully accessible via hover tooltips and click popups, even when "With Name" is off.
- **Fluid Animation & Zero Refetch:** Toggling names must update existing layer markers instantly without re-fetching meteorological API data.
- **Strict Syntax Verification:** Run `tests/validate_bihar_syntax.js` and headless CDP tests after all edits.

---

### Task 1: Update `js/weather_grid_renderer.js` to Support `showCityNames` Toggle

**Files:**
- Modify: `js/weather_grid_renderer.js:50-450`
- Test: `tests/test_weather_grid_names.js`

**Interfaces:**
- Consumes: `WeatherGridRenderer.showCityNames` (boolean)
- Produces: `WeatherGridRenderer.toggleCityNames(show: boolean)`

- [ ] **Step 1: Write verification test for `WeatherGridRenderer.toggleCityNames`**
  Create `tests/test_weather_grid_names.js` to test that `showCityNames: false` renders numeric badge nodes without `.wls-city-lbl` HTML, and that calling `toggleCityNames(true)` attaches `.wls-city-lbl`.

- [ ] **Step 2: Add `showCityNames` property and `toggleCityNames()` method in `WeatherGridRenderer`**
  In `js/weather_grid_renderer.js`:
  - Set default `showCityNames: true` (which will be configured to `false` when running in Bihar mode).
  - In `renderNumberMarkers(entry)`:
    - Replace `var lbl = (zoom >= 8 || c.is_capital) ? '<div class="wls-city-lbl">' + c.name + '</div>' : '';` with:
      ```javascript
      var showLbl = (self.showCityNames !== false) && (zoom >= 8 || c.is_capital);
      var lbl = showLbl ? '<div class="wls-city-lbl">' + c.name + '</div>' : '';
      ```
    - For Zoom 5 pills, if `self.showCityNames === false`, render the compact round numeric circle instead of the elongated state name pill.
  - Add method:
    ```javascript
    toggleCityNames: function (show) {
      this.showCityNames = !!show;
      for (var layerId in this.activeOverlays) {
        if (this.activeOverlays.hasOwnProperty(layerId)) {
          var entry = this.activeOverlays[layerId];
          if (entry && entry.pts && this.map) {
            this.renderNumberMarkers(entry);
          }
        }
      }
    }
    ```

- [ ] **Step 3: Run test to verify `WeatherGridRenderer` logic**
  Run `node tests/test_weather_grid_names.js`.

---

### Task 2: Update `js/wls_aqi_engine.js` to Support `showCityNames` Toggle

**Files:**
- Modify: `js/wls_aqi_engine.js:30-450`
- Test: `tests/test_aqi_names_toggle.js`

**Interfaces:**
- Consumes: `AqiEngine.showCityNames` (boolean)
- Produces: `AqiEngine.toggleCityNames(show: boolean)`

- [ ] **Step 1: Write test for `AqiEngine.toggleCityNames`**
  Create `tests/test_aqi_names_toggle.js` validating that `AqiEngine` omits the city name tag when `showCityNames` is `false`.

- [ ] **Step 2: Add `showCityNames` property and `toggleCityNames()` in `AqiEngine`**
  In `js/wls_aqi_engine.js`:
  - Add property `showCityNames: true` in `AqiEngine`.
  - In `renderStations(zoom)`:
    - Replace:
      ```javascript
      var labelTag = (zoom >= 8 || isCap) ? '<div class="wls-city-lbl">' + st.name + '</div>' : '';
      ```
      with:
      ```javascript
      var showLbl = (this.showCityNames !== false) && (zoom >= 8 || isCap);
      var labelTag = showLbl ? '<div class="wls-city-lbl">' + st.name + '</div>' : '';
      ```
  - Add method:
    ```javascript
    toggleCityNames: function (show) {
      this.showCityNames = !!show;
      if (this.isActive && this.map) {
        this.renderStations(this.map.getZoom());
      }
    }
    ```

- [ ] **Step 3: Run test to verify `AqiEngine` logic**
  Run `node tests/test_aqi_names_toggle.js`.

---

### Task 3: Bridge in `js/weather_layer_controller.js` and Auto-Configure Bihar vs India

**Files:**
- Modify: `js/weather_layer_controller.js:14-400`
- Test: `tests/test_controller_page_mode.js`

**Interfaces:**
- Consumes: `WeatherLayerController.init()`
- Produces: `WeatherLayerController.toggleCityNames(show: boolean)`

- [ ] **Step 1: Add page context detection & `toggleCityNames` in `WeatherLayerController`**
  In `js/weather_layer_controller.js`:
  - In `init()`:
    - Detect page context:
      ```javascript
      var isBihar = window.location.pathname.toLowerCase().includes('bihar') ||
                    (document.title && document.title.toLowerCase().includes('bihar')) ||
                    !!window._isBiharPage;
      this.isBiharMode = isBihar;
      var initialShowNames = !isBihar; // FALSE in Bihar, TRUE in India!
      if (window.WeatherGridRenderer) window.WeatherGridRenderer.showCityNames = initialShowNames;
      if (window.AqiEngine) window.AqiEngine.showCityNames = initialShowNames;
      ```
  - Add method:
    ```javascript
    toggleCityNames: function (checked) {
      if (window.WeatherGridRenderer) window.WeatherGridRenderer.toggleCityNames(checked);
      if (window.AqiEngine) window.AqiEngine.toggleCityNames(checked);
      var el = document.getElementById('wlsDynamicToggleNames');
      if (el) el.checked = !!checked;
    }
    ```
  - Sync checkbox state in `syncControlsUI()`:
    ```javascript
    var toggleNames = document.getElementById('wlsDynamicToggleNames');
    if (toggleNames) {
      toggleNames.checked = (window.WeatherGridRenderer && window.WeatherGridRenderer.showCityNames !== undefined)
        ? window.WeatherGridRenderer.showCityNames
        : !this.isBiharMode;
    }
    ```

- [ ] **Step 2: Run verification test**
  Run `node tests/test_controller_page_mode.js`.

---

### Task 4: UI Integration in `Bihar.html` & `India.html`

**Files:**
- Modify: `Bihar.html:5490-5510`
- Modify: `India.html:5850-5870`
- Test: `tests/cdp_debug.js`

- [ ] **Step 1: Add "With Names (नाम सहित)" toggle switch in `Bihar.html`**
  In `Bihar.html` inside `#weatherLayersSidebar` (directly below "Show City Numbers"):
  ```html
  <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 8px; background:rgba(255,255,255,0.03); border-radius:6px; border:1px solid rgba(255,255,255,0.06);">
    <div style="display:flex; align-items:center; gap:6px; font-size:11px; color:#e2e8f0; font-weight:600;">
      <i class="fas fa-tag" style="color:#f59e0b; font-size:10px;"></i>
      <span>With Names (नाम सहित)</span>
    </div>
    <label class="wls-toggle-switch" style="transform:scale(0.8);" title="Toggle City / District Names next to numbers">
      <input type="checkbox" id="wlsDynamicToggleNames" onchange="if(window.WeatherLayerController) WeatherLayerController.toggleCityNames(this.checked)">
      <span class="wls-toggle-slider" style="--slider-accent: #f59e0b;"></span>
    </label>
  </div>
  ```
  *(Starts **unchecked** by default in `Bihar.html`)*.

- [ ] **Step 2: Add "With Names" toggle switch in `India.html` (starts checked)**
  In `India.html`, insert the matching toggle switch with `checked` attribute so India retains names by default while giving users the option to turn it off.

- [ ] **Step 3: Define `window._isBiharPage = true;` in `Bihar.html` `<head>`**
  Explicitly define flag to guarantee foolproof context detection across localhost, Hostinger, and file protocols.

---

### Task 5: End-to-End Live CDP Verification & Regression Test

**Files:**
- Test: `tests/test_bihar_names_cdp.js`

- [ ] **Step 1: Run syntax validation**
  Run `node tests/validate_bihar_syntax.js` to ensure 100% valid script compilation.

- [ ] **Step 2: Run live CDP test on `Bihar.html`**
  - Verify on page load:
    - Layer numbers are visible (e.g. `27°`, `185 AQI`).
    - City name elements (`.wls-city-lbl`) count is `0` by default.
    - Hovering a marker displays tooltip with city name and metrics.
  - Trigger `WeatherLayerController.toggleCityNames(true)` via CDP:
    - Verify `.wls-city-lbl` count increases to active cities.
  - Trigger `WeatherLayerController.toggleCityNames(false)` via CDP:
    - Verify `.wls-city-lbl` count returns to `0`.

- [ ] **Step 3: Run live CDP test on `India.html`**
  - Verify on page load:
    - City name elements (`.wls-city-lbl`) are present by default (`> 0`).
