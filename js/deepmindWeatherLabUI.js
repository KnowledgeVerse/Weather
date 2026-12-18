/**
 * js/deepmindWeatherLabUI.js
 * Google DeepMind WeatherLab v2 Workspace UI, Interactive Charts & 3-Row Player
 *
 * - Dynamic Weather Model Precipitation labels (1h for WN3/MetNet, 6h for WN2)
 * - Mouse Click & Drag Time Scrubbing across ALL 3 Cyclone Graphs + Hover Tooltip
 * - Flex Auto-Fill Layout (`#gwlChartsStack`) when graphs are unchecked
 * - Google Weather Lab 3-Tier Capsule Player + Calendar/Clock Init Picker Parity
 */
(function (window, document) {
  'use strict';

  const MODEL_COLORS = {
    observed:             '#9ca3af',
    weathernext_cyclones: '#2563eb',
    wn3_r0:               '#06b6d4',
    wn2_r2:               '#22c55e',
    wn2_r1:               '#a855f7',
    ecmwf_ens:            '#ea580c',
    ecmwf_hres:           '#eab308'
  };

  const CAT_COLORS = {
    td:   '#1d4ed8',
    ts:   '#15803d',
    cat1: '#65a30d',
    cat2: '#ca8a04',
    cat3: '#ea580c',
    cat4: '#b91c1c',
    cat5: '#86198f'
  };

  function setupHiDPI(canvas) {
    const wrap = canvas.parentElement;
    const w = Math.max(240, wrap?.clientWidth || 300);
    const h = Math.max(75, wrap?.clientHeight || 110);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  const DeepMindWeatherLabUI = {
    initialized: false,
    engine: null,

    weatherActive: true,
    cyclonesActive: true,
    activeModel: 'weathernext3',
    activeLayer: 'precipitation_rate',
    distModel: 'weathernext_cyclones',
    wideHud: false,
    hoverIdx: -1,

    checkedCycloneModels: new Set(['observed', 'weathernext_cyclones', 'wn3_r0', 'wn2_r2', 'ecmwf_ens', 'ecmwf_hres']),
    checkedCycloneLayers: new Set(['ensemble_markers', 'tracks', 'ensemble_tracks', 'cones']),
    visibleCharts: { wind: true, intensity: true, pressure: true },

    controlsDrawer: null,
    inspectorHud: null,
    bottomPlayer: null,
    initModal: null,
    hoverTipEl: null,

    init: function (engine) {
      if (this.initialized) return;
      this.engine = engine || window.DeepMindWeatherLabEngine;

      this.renderControlsDrawer();
      this.renderInspectorHud();
      this.renderBottomPlayer();
      this.renderInitModal();
      this.renderFloatingAccessories();
      this.renderTopActions();
      this.bindEvents();

      this.initialized = true;
    },

    renderControlsDrawer: function () {
      if (document.getElementById('gwlControlsDrawer')) return;

      const el = document.createElement('div');
      el.id = 'gwlControlsDrawer';
      el.className = 'gwl-controls-drawer collapsed';
      el.style.display = 'none';
      el.innerHTML = `
        <div class="gwl-drawer-header">
          <span class="gwl-drawer-title">Controls</span>
          <button type="button" class="gwl-close-btn" onclick="DeepMindWeatherLabUI.toggleControls(false)" title="Close Controls">✕</button>
        </div>
        <div class="gwl-drawer-body">
          <div class="gwl-master-section">
            <div class="gwl-master-header" onclick="DeepMindWeatherLabUI.toggleMaster('weather')">
              <div class="gwl-master-title-wrap"><i class="fas fa-cloud-showers-heavy" style="color:#e3e3e3;"></i><span>Weather</span></div>
              <label class="gwl-switch" onclick="event.stopPropagation()">
                <input type="checkbox" id="gwlMasterWeather" checked onchange="DeepMindWeatherLabUI.onMasterChange('weather', this.checked)">
                <span class="gwl-switch-slider"></span>
              </label>
            </div>

            <div class="gwl-sub-group" id="gwlWeatherSubGroup">
              <div class="gwl-sub-label"><i class="fas fa-caret-down" style="font-size:9px;"></i> Model</div>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><span>WeatherNext 3</span></div>
                <input type="radio" name="gwl_weather_model" value="weathernext3" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.setWeatherModel(this.value)">
              </label>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><span>MetNet Global</span></div>
                <input type="radio" name="gwl_weather_model" value="metnet_global" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.setWeatherModel(this.value)">
              </label>
              <div>
                <button type="button" class="gwl-accordion-btn" onclick="DeepMindWeatherLabUI.toggleAccordion('gwlOtherModelsContent', this)">
                  <span><i class="fas fa-caret-right gwl-accordion-icon"></i> Other models</span>
                </button>
                <div class="gwl-accordion-content" id="gwlOtherModelsContent">
                  <label class="gwl-choice-row">
                    <div class="gwl-choice-left"><span>WeatherNext 2</span></div>
                    <input type="radio" name="gwl_weather_model" value="weathernext2" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.setWeatherModel(this.value)">
                  </label>
                </div>
              </div>

              <div class="gwl-sub-label" style="margin-top:4px;"><i class="fas fa-caret-down" style="font-size:9px;"></i> Layers</div>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><i class="fas fa-temperature-half" style="font-size:10px; color:#f87171;"></i><span>2m Temperature</span></div>
                <input type="radio" name="gwl_weather_layer" value="temperature_2m" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.setWeatherLayer(this.value)">
              </label>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><i class="fas fa-tint" style="font-size:10px; color:#34d399;"></i><span id="gwlPrecipLayerLabel">1h Total Precipitation</span></div>
                <input type="radio" name="gwl_weather_layer" value="precipitation_rate" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.setWeatherLayer(this.value)">
              </label>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><i class="fas fa-cloud-rain" style="font-size:10px; color:#22c55e;"></i><span>6h Precip Accum (Earth 15d)</span></div>
                <input type="radio" name="gwl_weather_layer" value="precipitation_6h" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.setWeatherLayer(this.value)">
              </label>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><i class="fas fa-wind" style="font-size:10px; color:#38bdf8;"></i><span>10m Wind Speed</span></div>
                <input type="radio" name="gwl_weather_layer" value="wind_speed_10m" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.setWeatherLayer(this.value)">
              </label>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><i class="fas fa-gauge-high" style="font-size:10px; color:#cbd5e1;"></i><span>Mean Sea Level Pressure</span></div>
                <input type="radio" name="gwl_weather_layer" value="mslp" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.setWeatherLayer(this.value)">
              </label>
            </div>
          </div>

          <div class="gwl-master-section">
            <div class="gwl-master-header" onclick="DeepMindWeatherLabUI.toggleMaster('cyclones')">
              <div class="gwl-master-title-wrap"><i class="fas fa-hurricane" style="color:#e3e3e3;"></i><span>Cyclones</span></div>
              <label class="gwl-switch" onclick="event.stopPropagation()">
                <input type="checkbox" id="gwlMasterCyclones" checked onchange="DeepMindWeatherLabUI.onMasterChange('cyclones', this.checked)">
                <span class="gwl-switch-slider"></span>
              </label>
            </div>

            <div class="gwl-sub-group" id="gwlCyclonesSubGroup">
              <div class="gwl-sub-label"><i class="fas fa-caret-down" style="font-size:9px;"></i> Models</div>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><span class="gwl-swatch" style="background:${MODEL_COLORS.observed};"></span><span>Observed</span><i class="fas fa-exclamation-triangle gwl-warn-icon"></i></div>
                <input type="checkbox" value="observed" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneModelToggle('observed', this.checked)">
              </label>
              <label class="gwl-choice-row">
                <div class="gwl-choice-left"><span class="gwl-swatch" style="background:${MODEL_COLORS.weathernext_cyclones};"></span><span>WeatherNext Cyclones</span><span class="gwl-badge-pill operational">Operational</span></div>
                <input type="checkbox" value="weathernext_cyclones" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneModelToggle('weathernext_cyclones', this.checked)">
              </label>

              <div>
                <button type="button" class="gwl-accordion-btn expanded" onclick="DeepMindWeatherLabUI.toggleAccordion('gwlWnAllModelsContent', this)">
                  <span><i class="fas fa-caret-down gwl-accordion-icon"></i> WeatherNext Cyclones: All models</span>
                </button>
                <div class="gwl-accordion-content open" id="gwlWnAllModelsContent">
                  <label class="gwl-choice-row">
                    <div class="gwl-choice-left"><span class="gwl-swatch" style="background:${MODEL_COLORS.wn3_r0};"></span><span>WN3 r0</span><span class="gwl-badge-pill experimental">Experimental</span></div>
                    <input type="checkbox" value="wn3_r0" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneModelToggle('wn3_r0', this.checked)">
                  </label>
                  <label class="gwl-choice-row">
                    <div class="gwl-choice-left"><span class="gwl-swatch" style="background:${MODEL_COLORS.wn2_r2};"></span><span>WN2 r2</span><span class="gwl-badge-pill operational">Operational</span></div>
                    <input type="checkbox" value="wn2_r2" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneModelToggle('wn2_r2', this.checked)">
                  </label>
                  <label class="gwl-choice-row">
                    <div class="gwl-choice-left"><span class="gwl-swatch" style="background:${MODEL_COLORS.wn2_r1};"></span><span>WN2 r1</span><span class="gwl-badge-pill operational">Operational</span></div>
                    <input type="checkbox" value="wn2_r1" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.onCycloneModelToggle('wn2_r1', this.checked)">
                  </label>
                </div>
              </div>

              <div>
                <button type="button" class="gwl-accordion-btn expanded" onclick="DeepMindWeatherLabUI.toggleAccordion('gwlOtherCycloneModelsContent', this)">
                  <span><i class="fas fa-caret-down gwl-accordion-icon"></i> Other models</span>
                </button>
                <div class="gwl-accordion-content open" id="gwlOtherCycloneModelsContent">
                  <label class="gwl-choice-row">
                    <div class="gwl-choice-left"><span class="gwl-swatch" style="background:${MODEL_COLORS.ecmwf_ens};"></span><span>ECMWF ENS</span><span class="gwl-badge-pill operational">Operational</span></div>
                    <input type="checkbox" value="ecmwf_ens" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneModelToggle('ecmwf_ens', this.checked)">
                  </label>
                  <label class="gwl-choice-row">
                    <div class="gwl-choice-left"><span class="gwl-swatch" style="background:${MODEL_COLORS.ecmwf_hres};"></span><span>ECMWF HRES</span><span class="gwl-badge-pill operational">Operational</span></div>
                    <input type="checkbox" value="ecmwf_hres" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneModelToggle('ecmwf_hres', this.checked)">
                  </label>
                </div>
              </div>

              <div class="gwl-sub-label" style="margin-top:6px;"><i class="fas fa-caret-down" style="font-size:9px;"></i> Layers</div>
              <label class="gwl-choice-row"><div class="gwl-choice-left"><i class="fas fa-circle" style="font-size:7px; color:#38bdf8;"></i><span>Ensemble markers</span></div><input type="checkbox" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneLayerToggle('ensemble_markers', this.checked)"></label>
              <label class="gwl-choice-row"><div class="gwl-choice-left"><i class="fas fa-wave-square" style="font-size:10px; color:#60a5fa;"></i><span>Tracks</span></div><input type="checkbox" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneLayerToggle('tracks', this.checked)"></label>
              <label class="gwl-choice-row"><div class="gwl-choice-left"><i class="fas fa-project-diagram" style="font-size:10px; color:#38bdf8;"></i><span>Ensemble tracks</span></div><input type="checkbox" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneLayerToggle('ensemble_tracks', this.checked)"></label>
              <label class="gwl-choice-row"><div class="gwl-choice-left"><i class="fas fa-draw-polygon" style="font-size:10px; color:#818cf8;"></i><span>Cones</span></div><input type="checkbox" class="gwl-choice-input" checked onchange="DeepMindWeatherLabUI.onCycloneLayerToggle('cones', this.checked)"></label>
              <label class="gwl-choice-row"><div class="gwl-choice-left"><i class="fas fa-tachometer-alt" style="font-size:10px; color:#f97316;"></i><span>Wind speed</span></div><input type="checkbox" class="gwl-choice-input" onchange="DeepMindWeatherLabUI.onCycloneLayerToggle('wind_speed', this.checked)"></label>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(el);
      this.controlsDrawer = el;
    },

    renderInspectorHud: function () {
      if (document.getElementById('gwlInspectorHud')) return;

      const el = document.createElement('div');
      el.id = 'gwlInspectorHud';
      el.className = 'gwl-inspector-hud collapsed';
      el.style.display = 'none';
      el.innerHTML = `
        <div class="gwl-hud-header">
          <div class="gwl-hud-left">
            <button type="button" class="gwl-back-btn" onclick="DeepMindWeatherLabUI.toggleInspector(false)" title="Back">←</button>
            <span class="gwl-storm-name" id="gwlHudStormName">CYCLONE</span>
            <span class="gwl-live-pill" id="gwlHudStatusPill"><i class="fas fa-broadcast-tower"></i> Live</span>
          </div>
          <div class="gwl-hud-right">
            <button type="button" class="gwl-close-btn" id="gwlHudResizeBtn" onclick="DeepMindWeatherLabUI.toggleHudSize()" title="Expand / Compact Charts Panel">
              <i class="fas fa-expand-alt"></i>
            </button>
            <button type="button" class="gwl-close-btn" onclick="DeepMindWeatherLabUI.toggleInspector(false)" title="Close">✕</button>
          </div>
        </div>

        <div class="gwl-hud-body">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; flex-shrink:0;">
            <div class="gwl-date-range" id="gwlHudDateRange">Dates: Live Operational Run</div>
            <div class="gwl-chart-toggles">
              <span style="color:#8e918f; font-size:10px; font-weight:700;">Charts:</span>
              <label class="gwl-chart-toggle-item"><input type="checkbox" checked onchange="DeepMindWeatherLabUI.onChartVis('wind', this.checked)" class="gwl-choice-input"><span>Wind</span></label>
              <label class="gwl-chart-toggle-item"><input type="checkbox" checked onchange="DeepMindWeatherLabUI.onChartVis('intensity', this.checked)" class="gwl-choice-input"><span>Intensity</span></label>
              <label class="gwl-chart-toggle-item"><input type="checkbox" checked onchange="DeepMindWeatherLabUI.onChartVis('pressure', this.checked)" class="gwl-choice-input"><span>Pressure</span></label>
            </div>
          </div>

          <div class="gwl-charts-stack" id="gwlChartsStack">
            <div class="gwl-chart-card" id="gwlCardWind">
              <div class="gwl-chart-header">
                <span class="gwl-chart-title">Max Wind Speed <small style="color:#8e918f;">knots</small></span>
                <span style="font-size:9.5px; color:#64748b;">Click/drag to scrub timeline</span>
              </div>
              <div class="gwl-chart-canvas-wrap"><canvas id="gwlChartWindCanvas"></canvas></div>
            </div>

            <div class="gwl-chart-card" id="gwlCardIntensity">
              <div class="gwl-chart-header">
                <span class="gwl-chart-title">Intensity Distribution <small style="color:#8e918f;">members</small></span>
                <select id="gwlHudModelSelect" onchange="DeepMindWeatherLabUI.distModel=this.value; DeepMindWeatherLabUI.drawIntensityDistChart();"
                  style="background:#1e1f20; border:1px solid #444746; color:#e2e8f0; font-size:10px; border-radius:5px; padding:2px 6px;">
                  <option value="weathernext_cyclones">WeatherNext Cyclones Operational</option>
                  <option value="wn3_r0">WN3 r0 (Experimental)</option>
                  <option value="wn2_r2">WeatherNext 2 Cyclones (r2)</option>
                  <option value="wn2_r1">WN2 r1</option>
                  <option value="ecmwf_ens">ECMWF ENS</option>
                </select>
              </div>
              <div class="gwl-chart-canvas-wrap"><canvas id="gwlChartDistCanvas"></canvas></div>
            </div>

            <div class="gwl-chart-card" id="gwlCardPressure">
              <div class="gwl-chart-header">
                <span class="gwl-chart-title">Sea Level Pressure <small style="color:#8e918f;">hPa</small></span>
              </div>
              <div class="gwl-chart-canvas-wrap"><canvas id="gwlChartMslpCanvas"></canvas></div>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(el);
      this.inspectorHud = el;

      const tip = document.createElement('div');
      tip.className = 'gwl-chart-hover-tip';
      tip.id = 'gwlChartHoverTip';
      document.body.appendChild(tip);
      this.hoverTipEl = tip;

      ['gwlChartWindCanvas', 'gwlChartDistCanvas', 'gwlChartMslpCanvas'].forEach(cid => {
        const c = document.getElementById(cid);
        if (c) this.bindChartScrubbing(c);
      });

      const stack = document.getElementById('gwlChartsStack');
      if (stack && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => {
          if (!this.inspectorHud.classList.contains('collapsed')) this.drawAllCharts();
        }).observe(stack);
      }
    },

    bindChartScrubbing: function (canvas) {
      let dragging = false;
      const idxFromEvent = (e, seriesLen, padL, padR, cssW) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const plotW = Math.max(10, cssW - padL - padR);
        const frac = Math.max(0, Math.min(1, (x - padL) / plotW));
        return Math.round(frac * Math.max(0, seriesLen - 1));
      };

      const handleMove = (e, commitJump) => {
        const ref = this.engine?.stormData?.models?.weathernext_cyclones?.wind_series;
        if (!ref || !ref.length) return;
        const cssW = canvas.parentElement?.clientWidth || 300;
        const padL = (canvas.id === 'gwlChartMslpCanvas') ? 32 : 26;
        const padR = (canvas.id === 'gwlChartWindCanvas') ? 32 : 14;
        const idx = idxFromEvent(e, ref.length, padL, padR, cssW);
        this.hoverIdx = idx;

        const pt = ref[idx];
        const mslpPt = this.engine.stormData.models.weathernext_cyclones.mslp_series?.[idx];
        const trPt = this.engine.stormData.consensus_track?.[idx];

        if (pt && this.hoverTipEl) {
          this.hoverTipEl.style.display = 'block';
          this.hoverTipEl.style.left = Math.min(window.innerWidth - 220, Math.max(12, e.clientX + 12)) + 'px';
          this.hoverTipEl.style.top = Math.max(12, e.clientY - 58) + 'px';
          this.hoverTipEl.innerHTML = `
            <div style="font-weight:800; color:#38bdf8;">${trPt?.date || `+${pt.fh}h`}</div>
            <div>Wind Mean: <b>${pt.mean} kt</b> (${pt.min}–${pt.max}) · ${trPt?.cat || ''}</div>
            <div>MSLP Mean: <b>${mslpPt?.mean ?? '--'} hPa</b></div>
          `;
        }

        if (commitJump && pt && this.engine) {
          this.engine.jumpToFh(pt.fh);
        } else {
          this.drawAllCharts();
        }
      };

      canvas.addEventListener('mousedown', (e) => { dragging = true; handleMove(e, true); });
      canvas.addEventListener('mousemove', (e) => handleMove(e, dragging));
      window.addEventListener('mouseup', () => { dragging = false; });
      canvas.addEventListener('mouseleave', () => {
        dragging = false;
        this.hoverIdx = -1;
        if (this.hoverTipEl) this.hoverTipEl.style.display = 'none';
        this.drawAllCharts();
      });
    },

    renderBottomPlayer: function () {
      if (document.getElementById('gwlBottomPlayer')) return;
      const el = document.createElement('div');
      el.id = 'gwlBottomPlayer';
      el.className = 'gwl-bottom-player';
      el.style.display = 'none';
      el.innerHTML = `
        <div class="gwl-player-time-hdr">
          <button type="button" class="gwl-step-pill-btn" id="gwlStepBackBtn" onclick="DeepMindWeatherLabUI.stepTime(-1)">◀ 1h</button>
          <span class="gwl-current-timestamp" id="gwlCurrentTimestamp">--</span>
          <button type="button" class="gwl-step-pill-btn" id="gwlStepFwdBtn" onclick="DeepMindWeatherLabUI.stepTime(1)">1h ▶</button>
          <button type="button" class="gwl-step-pill-btn" id="gwlTzToggleBtn" onclick="DeepMindWeatherLabUI.toggleTimeZone()" title="Toggle IST / UTC display" style="background:rgba(56,189,248,0.16); color:#7dd3fc; border-color:rgba(56,189,248,0.35);">IST</button>
        </div>

        <div class="gwl-player-top">
          <button type="button" class="gwl-play-btn" id="gwlPlayBtn" onclick="DeepMindWeatherLabUI.togglePlay()" title="Play / Pause">
            <i class="fas fa-play" id="gwlPlayIcon"></i>
          </button>
          <div class="gwl-scrubber-wrap" id="gwlScrubberWrap" onclick="DeepMindWeatherLabUI.onScrubberClick(event)" style="min-width:260px;">
            <div class="gwl-scrubber-track">
              <div class="gwl-scrubber-progress" id="gwlScrubberProgress"></div>
              <div class="gwl-scrubber-thumb" id="gwlScrubberThumb"></div>
            </div>
          </div>
          <button type="button" class="gwl-loop-btn active" id="gwlLoopBtn" onclick="DeepMindWeatherLabUI.toggleLoop()" title="Loop Animation">
            <i class="fas fa-repeat"></i>
          </button>
        </div>

        <div class="gwl-player-sub">
          <button type="button" class="gwl-init-trigger" onclick="DeepMindWeatherLabUI.openInitModal()" title="Open Historical Date & Clock Init Picker">
            <i class="far fa-calendar-alt"></i>
          </button>
          <button type="button" class="gwl-nav-arrow" onclick="DeepMindWeatherLabUI.stepCycle(-1)" title="Previous 6h Cycle">◀</button>
          <button type="button" class="gwl-init-trigger" onclick="DeepMindWeatherLabUI.openInitModal()" id="gwlInitLabel">
            Init. Live UTC
          </button>
          <button type="button" class="gwl-nav-arrow" onclick="DeepMindWeatherLabUI.stepCycle(1)" title="Next 6h Cycle">▶</button>
          <button type="button" class="gwl-nav-arrow" onclick="DeepMindWeatherLabUI.jumpToLatestCycle()" title="Jump to Latest Live Cycle">
            <i class="fas fa-forward-step"></i>
          </button>
        </div>
      `;
      document.body.appendChild(el);
      this.bottomPlayer = el;

      // Support smooth drag along scrubber bar
      const wrap = document.getElementById('gwlScrubberWrap');
      let scrubbing = false;
      if (wrap) {
        wrap.addEventListener('mousedown', (e) => { scrubbing = true; this.onScrubberClick(e); });
        window.addEventListener('mousemove', (e) => { if (scrubbing) this.onScrubberClick(e); });
        window.addEventListener('mouseup', () => { scrubbing = false; });
      }
    },

    renderInitModal: function () {
      if (document.getElementById('gwlModalOverlay')) return;
      const todayIso = new Date().toISOString().slice(0, 10);
      const el = document.createElement('div');
      el.id = 'gwlModalOverlay';
      el.className = 'gwl-modal-overlay';
      el.innerHTML = `
        <div class="gwl-init-modal" onclick="event.stopPropagation()">
          <div class="gwl-modal-title">Init time (UTC)</div>
          <div class="gwl-inputs-row">
            <div class="gwl-input-field"><span class="gwl-field-label">Date</span><div class="gwl-field-inner"><input type="date" id="gwlInputDate" value="${todayIso}"></div></div>
            <div class="gwl-input-field"><span class="gwl-field-label">Time (UTC)</span><div class="gwl-field-inner"><input type="text" id="gwlInputTime" value="00:00"></div></div>
          </div>
          <div class="gwl-modal-actions">
            <button type="button" class="gwl-cancel-btn" onclick="DeepMindWeatherLabUI.closeInitModal()">Cancel</button>
            <button type="button" class="gwl-confirm-btn" onclick="DeepMindWeatherLabUI.confirmInitModal()">Confirm</button>
          </div>
        </div>
      `;
      el.addEventListener('click', () => this.closeInitModal());
      document.body.appendChild(el);
      this.initModal = el;
    },

    renderFloatingAccessories: function () {
      if (!document.getElementById('gwlLegendCard')) {
        const leg = document.createElement('div');
        leg.id = 'gwlLegendCard';
        leg.className = 'gwl-legend-card collapsed';
        leg.style.display = 'none';
        leg.innerHTML = `
          <div class="gwl-legend-compact-row" onclick="DeepMindWeatherLabUI.toggleLegend()" title="Expand / Collapse Legend">
            <div class="gwl-cyc-badges">
              <span class="gwl-cyc-ico" title="Hurricane Cat 1-5">1</span>
              <span class="gwl-cyc-ico ts" title="Tropical Storm">S</span>
              <span class="gwl-cyc-ico low" title="Low / Depression">L</span>
            </div>
            <span style="width:1px;height:16px;background:rgba(255,255,255,0.2);"></span>
            <i class="fas fa-tachometer-alt" style="color:#e2e8f0;font-size:12px;"></i>
            <div class="gwl-wind-ramp-pill" title="Wind Speed Scale"></div>
            <i class="fas fa-sort gwl-legend-toggle-icon" style="color:#94a3b8;font-size:11px;"></i>
          </div>

          <div class="gwl-legend-body" id="gwlLegendBody">
            <div style="font-size:9.5px; color:#cbd5e1; display:flex; justify-content:space-between; margin-top:2px;">
              <span>Cat 5 ≥137kt</span><span>Cat 3 ≥96</span><span>Cat 1 ≥64</span><span>TS ≥34</span><span>TD &lt;34kt</span>
            </div>
            <div style="border-top:1px solid rgba(255,255,255,0.1); padding-top:6px;">
              <div class="gwl-legend-layer-title" id="gwlLegendLayerTitle">
                <i class="fas fa-tint" style="color:#34d399; font-size:10px;"></i> 1h Total Precipitation (mm)
              </div>
              <div class="gwl-legend-color-bar" id="gwlLegendColorBar" style="margin-top:4px;"></div>
              <div class="gwl-legend-ticks-row" id="gwlLegendTicksRow" style="margin-top:2px;">
                <span class="gwl-legend-tick">0.2</span><span class="gwl-legend-tick">1</span><span class="gwl-legend-tick">4</span>
                <span class="gwl-legend-tick">10</span><span class="gwl-legend-tick">25</span><span class="gwl-legend-tick">50+</span>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(leg);
      }

      if (!document.getElementById('gwlCoordsCapsule')) {
        const crd = document.createElement('div');
        crd.id = 'gwlCoordsCapsule';
        crd.className = 'gwl-coords-capsule';
        crd.style.display = 'none';
        crd.innerText = 'Lat 25.5900°N · Lon 85.1300°E';
        document.body.appendChild(crd);
        if (window.map) {
          window.map.on('mousemove', (e) => {
            const lat = e.latlng.lat >= 0 ? `${e.latlng.lat.toFixed(4)}°N` : `${Math.abs(e.latlng.lat).toFixed(4)}°S`;
            const lon = e.latlng.lng >= 0 ? `${e.latlng.lng.toFixed(4)}°E` : `${Math.abs(e.latlng.lng).toFixed(4)}°W`;
            crd.innerText = `Lat ${lat} · Lon ${lon}`;
          });
        }
      }
    },

    renderTopActions: function () {
      if (document.getElementById('gwlTopActions')) return;
      const el = document.createElement('div');
      el.id = 'gwlTopActions';
      el.className = 'gwl-top-actions';
      el.style.display = 'none';
      el.innerHTML = `
        <button type="button" class="gwl-top-pill" onclick="DeepMindWeatherLabUI.openLocationSearch()">
          <i class="fas fa-search" style="font-size:11px;"></i><span>Find locations</span>
        </button>
        <button type="button" class="gwl-top-pill" onclick="DeepMindWeatherLabUI.toggleCycloneSearch()">
          <i class="fas fa-hurricane" style="font-size:11px; color:#60a5fa;"></i>
          <span>Search cyclones</span>
          <span class="gwl-pill-badge" id="gwlStormCountBadge">0</span>
        </button>
      `;
      document.body.appendChild(el);

      const drop = document.createElement('div');
      drop.id = 'gwlSearchDropdown';
      drop.className = 'gwl-search-dropdown';
      drop.style.zIndex = '1125';
      drop.innerHTML = `
        <input type="text" class="gwl-search-input" id="gwlSearchInput" placeholder="City or lat,lon..." oninput="DeepMindWeatherLabUI.filterLocations(this.value)">
        <div style="font-size:10px; color:#38bdf8; text-transform:uppercase; font-weight:800;">Live Active Cyclones</div>
        <div id="gwlLiveStormsDropdownList" style="display:flex; flex-direction:column; gap:5px;"></div>
        <div style="font-size:10px; color:#8e918f; text-transform:uppercase; font-weight:700; margin-top:4px;">Quick Hubs</div>
        <div class="gwl-quick-cities">
          <span class="gwl-city-chip" onclick="DeepMindWeatherLabUI.flyToCity(25.61, 85.14, 9)">Patna</span>
          <span class="gwl-city-chip" onclick="DeepMindWeatherLabUI.flyToCity(22.57, 88.36, 7)">Kolkata</span>
          <span class="gwl-city-chip" onclick="DeepMindWeatherLabUI.flyToCity(19.07, 72.87, 7)">Mumbai</span>
          <span class="gwl-city-chip" onclick="DeepMindWeatherLabUI.flyToCity(13.08, 80.27, 7)">Chennai</span>
        </div>
      `;
      document.body.appendChild(drop);
    },

    syncActiveStormsList: function (storms) {
      const badge = document.getElementById('gwlStormCountBadge');
      if (badge) badge.textContent = String(storms.length || 0);
      const list = document.getElementById('gwlLiveStormsDropdownList');
      if (!list) return;
      list.innerHTML = storms.length ? storms.map(s => `
        <button type="button" onclick="DeepMindWeatherLabUI.selectStormFromDropdown('${s.id}')"
          style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-radius:7px;border:1px solid rgba(56,189,248,0.3);background:rgba(30,41,59,0.85);color:#f8fafc;cursor:pointer;font-size:11px;text-align:left;">
          <span><b>${s.name}</b> <small style="color:#94a3b8;">(${s.basin})</small></span>
          <span style="color:#fde047;font-weight:800;">${s.cat} · ${s.wind_kt}kt</span>
        </button>
      `).join('') : '<div style="font-size:11px; color:#94a3b8;">No active systems detected</div>';
    },

    selectStormFromDropdown: function (sid) {
      const drop = document.getElementById('gwlSearchDropdown');
      if (drop) drop.style.display = 'none';
      if (this.engine) this.engine.loadStormData(sid, null, true);
      this.toggleInspector(true);
    },

    openLocationSearch: function () {
      const drop = document.getElementById('gwlSearchDropdown');
      if (!drop) return;
      drop.style.display = drop.style.display === 'flex' ? 'none' : 'flex';
    },

    toggleCycloneSearch: function () { this.openLocationSearch(); },
    flyToCity: function (lat, lon, zoom) {
      if (window.map) window.map.flyTo([lat, lon], zoom || 8, { duration: 1.0 });
      const drop = document.getElementById('gwlSearchDropdown');
      if (drop) drop.style.display = 'none';
    },
    filterLocations: function (q) {
      if (!q || !q.includes(',')) return;
      const [a, b] = q.split(',').map(Number);
      if (!isNaN(a) && !isNaN(b)) this.flyToCity(a, b, 8);
    },

    toggleLegend: function (force) {
      const card = document.getElementById('gwlLegendCard');
      if (!card) return;
      const next = (typeof force === 'boolean') ? !force : !card.classList.contains('collapsed');
      card.classList.toggle('collapsed', next);
    },

    syncDockPositions: function () {
      const wls = document.getElementById('weatherLayersSidebar');
      const wlsOpen = wls && !wls.classList.contains('sidebar-collapsed') && wls.offsetWidth > 40;
      const rightPx = wlsOpen ? (wls.offsetWidth + 24) + 'px' : '16px';
      const leg = document.getElementById('gwlLegendCard');
      const hud = document.getElementById('gwlInspectorHud');
      if (leg) leg.style.right = rightPx;
      if (hud) hud.style.right = rightPx;
    },

    bindEvents: function () {
      window.addEventListener('resize', () => {
        this.drawAllCharts();
        this.syncDockPositions();
      });
      const wls = document.getElementById('weatherLayersSidebar');
      if (wls && typeof MutationObserver !== 'undefined') {
        new MutationObserver(() => this.syncDockPositions()).observe(wls, { attributes: true, attributeFilter: ['class'] });
      }
    },

    toggleControls: function (show) {
      if (!this.controlsDrawer) return;
      const willShow = (typeof show === 'boolean') ? show : this.controlsDrawer.classList.contains('collapsed');
      this.controlsDrawer.classList.toggle('collapsed', !willShow);
      this.controlsDrawer.style.display = willShow ? 'flex' : 'none';
    },

    toggleMaster: function (sec) {
      const el = document.getElementById(sec === 'weather' ? 'gwlWeatherSubGroup' : 'gwlCyclonesSubGroup');
      if (el) el.style.display = el.style.display === 'none' ? 'flex' : 'none';
    },

    onMasterChange: function (sec, checked) {
      if (sec === 'weather') {
        this.weatherActive = checked;
        const sub = document.getElementById('gwlWeatherSubGroup');
        if (sub) sub.style.opacity = checked ? '1' : '0.45';
        if (this.engine) this.engine.setWeatherVisible(checked);
      } else if (sec === 'cyclones') {
        this.cyclonesActive = checked;
        const sub = document.getElementById('gwlCyclonesSubGroup');
        if (sub) sub.style.opacity = checked ? '1' : '0.45';
        if (this.engine) this.engine.setCyclonesVisible(checked);
      }
    },

    setWeatherModel: function (mId) {
      this.activeModel = mId || 'weathernext3';
      const radio = document.querySelector(`input[name="gwl_weather_model"][value="${this.activeModel}"]`);
      if (radio) radio.checked = true;
      const lbl = document.getElementById('gwlPrecipLayerLabel');
      if (lbl) lbl.textContent = (this.activeModel === 'weathernext2') ? '6h Total Precipitation' : '1h Total Precipitation';
      const dmSel = document.getElementById('dmModelSelect');
      if (dmSel && [...dmSel.options].some(o => o.value === this.activeModel)) dmSel.value = this.activeModel;
      if (this.engine) {
        this.engine.model = this.activeModel;
        this.engine.updateSidebarAdvisory();
        if (this.engine.weatherVisible) this.engine.fetchWeatherGrid();
      }
      if (this.activeLayer === 'precipitation_rate' || this.activeLayer === 'precipitation_6h') {
        this.setWeatherLayer(this.activeLayer);
      }
    },

    setWeatherLayer: function (layerId) {
      this.activeLayer = layerId;
      // Sync Left radio & Priority Sidebar dropdown
      const radio = document.querySelector(`input[name="gwl_weather_layer"][value="${layerId}"]`);
      if (radio) radio.checked = true;
      const pSel = document.getElementById('dmProductSelect');
      if (pSel && [...pSel.options].some(o => o.value === layerId)) pSel.value = layerId;

      const tEl = document.getElementById('gwlLegendLayerTitle');
      const rEl = document.getElementById('gwlLegendColorBar');
      const tickEl = document.getElementById('gwlLegendTicksRow');
      const is6h = (layerId === 'precipitation_6h') || (layerId === 'precipitation_rate' && this.activeModel === 'weathernext2');
      const pLbl = is6h ? '6hr Precipitation Accumulation (mm)' : '1h Total Precipitation (mm)';

      if (layerId === 'temperature_2m') {
        if (tEl) tEl.innerHTML = '<i class="fas fa-temperature-half" style="color:#f87171;"></i> 2m Temperature (°C)';
        if (rEl) rEl.style.background = 'linear-gradient(90deg, #1e3a8a 0%, #3b82f6 25%, #10b981 50%, #facc15 75%, #ef4444 100%)';
        if (tickEl) tickEl.innerHTML = '<span>-10</span><span>0</span><span>10</span><span>20</span><span>30</span><span>40</span>';
      } else if (layerId === 'wind_speed_10m') {
        if (tEl) tEl.innerHTML = '<i class="fas fa-wind" style="color:#38bdf8;"></i> 10m Wind Speed (kt)';
        if (rEl) rEl.style.background = 'linear-gradient(90deg, #38bdf8 0%, #3b82f6 30%, #facc15 60%, #f97316 80%, #ef4444 100%)';
        if (tickEl) tickEl.innerHTML = '<span>5</span><span>15</span><span>25</span><span>35</span><span>50</span><span>65+</span>';
      } else if (layerId === 'mslp') {
        if (tEl) tEl.innerHTML = '<i class="fas fa-gauge-high" style="color:#cbd5e1;"></i> MSLP (hPa)';
        if (rEl) rEl.style.background = 'linear-gradient(90deg, #ef4444 0%, #f97316 25%, #3b82f6 75%, #6366f1 100%)';
        if (tickEl) tickEl.innerHTML = '<span>988</span><span>1000</span><span>1008</span><span>1016</span><span>1028</span>';
      } else if (is6h) {
        if (tEl) tEl.innerHTML = `<i class="fas fa-cloud-rain" style="color:#22c55e;"></i> ${pLbl}`;
        if (rEl) rEl.style.background = 'linear-gradient(90deg, #065f46 0%, #16a34a 25%, #a3e635 48%, #facc15 66%, #f97316 82%, #dc2626 100%)';
        if (tickEl) tickEl.innerHTML = '<span>1.2</span><span>6</span><span>18</span><span>45</span><span>95</span><span>180mm</span>';
      } else {
        if (tEl) tEl.innerHTML = `<i class="fas fa-tint" style="color:#34d399;"></i> ${pLbl}`;
        if (rEl) rEl.style.background = 'linear-gradient(90deg, #052e16 0%, #10b981 25%, #84cc16 45%, #eab308 65%, #ef4444 90%)';
        if (tickEl) tickEl.innerHTML = '<span>0.1</span><span>1</span><span>3</span><span>8</span><span>18</span><span>40+</span>';
      }
      if (this.engine) this.engine.setProduct(layerId);
    },

    onCycloneModelToggle: function (mKey, checked) {
      if (checked) this.checkedCycloneModels.add(mKey);
      else this.checkedCycloneModels.delete(mKey);
      if (this.engine) this.engine.renderAll();
      this.drawWindSpeedChart();
      this.drawMslpChart();
    },

    onCycloneLayerToggle: function (lKey, checked) {
      if (checked) this.checkedCycloneLayers.add(lKey);
      else this.checkedCycloneLayers.delete(lKey);
      if (this.engine) this.engine.renderAll();
    },

    toggleAccordion: function (id, btn) {
      const c = document.getElementById(id);
      if (!c) return;
      const open = !c.classList.contains('open');
      c.classList.toggle('open', open);
      if (btn) btn.classList.toggle('expanded', open);
    },

    toggleInspector: function (show, stormData) {
      if (!this.inspectorHud) return;
      const willShow = (typeof show === 'boolean') ? show : this.inspectorHud.classList.contains('collapsed');
      this.inspectorHud.classList.toggle('collapsed', !willShow);
      this.inspectorHud.classList.toggle('active', willShow);
      this.inspectorHud.style.display = willShow ? 'flex' : 'none';
      if (willShow) {
        this.syncDockPositions();
        if (stormData) this.populateInspector(stormData);
        setTimeout(() => this.drawAllCharts(), 60);
      }
    },

    toggleHudSize: function () {
      this.wideHud = !this.wideHud;
      if (this.inspectorHud) this.inspectorHud.classList.toggle('wide', this.wideHud);
      const btn = document.getElementById('gwlHudResizeBtn');
      if (btn) btn.innerHTML = this.wideHud ? '<i class="fas fa-compress-alt"></i>' : '<i class="fas fa-expand-alt"></i>';
      setTimeout(() => this.drawAllCharts(), 260);
    },

    onChartVis: function (key, show) {
      this.visibleCharts[key] = show;
      const idMap = { wind: 'gwlCardWind', intensity: 'gwlCardIntensity', pressure: 'gwlCardPressure' };
      const el = document.getElementById(idMap[key]);
      if (el) el.style.display = show ? 'flex' : 'none';
      requestAnimationFrame(() => this.drawAllCharts());
    },

    populateInspector: function (data) {
      const meta = data?.storm_meta;
      if (!meta) return;
      const nEl = document.getElementById('gwlHudStormName');
      const dEl = document.getElementById('gwlHudDateRange');
      const pEl = document.getElementById('gwlHudStatusPill');
      if (nEl) nEl.textContent = meta.name || 'CYCLONE';
      if (dEl) dEl.textContent = `Dates: ${meta.date_range || 'Live Cycle'}`;
      if (pEl) pEl.innerHTML = `<i class="fas fa-broadcast-tower"></i> ${meta.status || 'Live'}`;
    },

    drawAllCharts: function () {
      this.drawWindSpeedChart();
      this.drawIntensityDistChart();
      this.drawMslpChart();
    },

    drawWindSpeedChart: function () {
      const canvas = document.getElementById('gwlChartWindCanvas');
      const modelsData = this.engine?.stormData?.models;
      if (!canvas || !modelsData || !this.visibleCharts.wind) return;
      const { ctx, w, h } = setupHiDPI(canvas);
      ctx.clearRect(0, 0, w, h);

      const padL = 26, padR = 32, padT = 8, padB = 18;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      const maxY = 200;
      const toY = (v) => padT + plotH - (Math.min(maxY, Math.max(0, v)) / maxY) * plotH;

      ctx.font = '600 9px Inter, monospace';
      [{ lbl: '200', y: 200 }, { lbl: '150', y: 150 }, { lbl: '100', y: 100 }, { lbl: '50', y: 50 }, { lbl: '0', y: 0 }].forEach(g => {
        if (h < 130 && (g.y === 150 || g.y === 50)) return;
        const y = toY(g.y);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
        ctx.fillStyle = '#8e918f'; ctx.textAlign = 'right';
        ctx.fillText(g.lbl, padL - 4, y + 3);
      });

      [
        { lbl: 'Cat 5', val: 137 }, { lbl: 'Cat 4', val: 113 }, { lbl: 'Cat 3', val: 96 },
        { lbl: 'Cat 2', val: 83 },  { lbl: 'Cat 1', val: 64 },  { lbl: 'TS', val: 34 }
      ].forEach(c => {
        const y = toY(c.val);
        ctx.strokeStyle = 'rgba(255,255,255,0.09)';
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
        ctx.fillStyle = '#9ca3af'; ctx.textAlign = 'left';
        ctx.fillText(c.lbl, padL + plotW + 3, y + 3);
      });

      const refSeries = modelsData.weathernext_cyclones?.wind_series || [];
      if (!refSeries.length) return;
      const n = refSeries.length;
      const xOf = (i) => padL + (i / Math.max(1, n - 1)) * plotW;

      Object.keys(modelsData).forEach(mKey => {
        if (!this.checkedCycloneModels.has(mKey)) return;
        const ser = modelsData[mKey]?.wind_series || [];
        const col = MODEL_COLORS[mKey] || '#38bdf8';
        const memCount = ser[0]?.members?.length || 0;
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1;
        for (let m = 0; m < memCount; m++) {
          ctx.beginPath();
          ser.forEach((pt, idx) => {
            const x = xOf(idx), y = toY(pt.members[m] ?? pt.mean);
            if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
        ctx.globalAlpha = 0.96;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ser.forEach((pt, idx) => {
          const x = xOf(idx), y = toY(pt.mean);
          if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.globalAlpha = 1.0;
      });

      this.drawTimeCursorAndDates(ctx, refSeries, xOf, padT, plotH, w, h);
    },

    drawIntensityDistChart: function () {
      const canvas = document.getElementById('gwlChartDistCanvas');
      const modelsData = this.engine?.stormData?.models;
      if (!canvas || !modelsData || !this.visibleCharts.intensity) return;
      const { ctx, w, h } = setupHiDPI(canvas);
      ctx.clearRect(0, 0, w, h);

      const padL = 26, padR = 14, padT = 8, padB = 18;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      const mObj = modelsData[this.distModel] || modelsData.weathernext_cyclones;
      const ser = mObj?.intensity_dist || [];
      if (!ser.length) return;

      const maxMems = Math.max(40, ...ser.map(s => Object.values(s.bins || {}).reduce((a, b) => a + b, 0)));
      const n = ser.length;
      const xOf = (i) => padL + (i / Math.max(1, n - 1)) * plotW;
      const yOf = (v) => padT + plotH - (v / maxMems) * plotH;

      const stackKeys = ['cat5', 'cat4', 'cat3', 'cat2', 'cat1', 'ts', 'td'];
      const cum = new Array(n).fill(0);
      stackKeys.forEach(k => {
        const nextCum = ser.map((pt, i) => cum[i] + (pt.bins?.[k] || 0));
        ctx.fillStyle = CAT_COLORS[k];
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (i === 0) ctx.moveTo(xOf(i), yOf(nextCum[i]));
          else ctx.lineTo(xOf(i), yOf(nextCum[i]));
        }
        for (let i = n - 1; i >= 0; i--) ctx.lineTo(xOf(i), yOf(cum[i]));
        ctx.closePath();
        ctx.fill();
        for (let i = 0; i < n; i++) cum[i] = nextCum[i];
      });
      ctx.globalAlpha = 1.0;

      ctx.fillStyle = '#8e918f';
      ctx.font = '600 9px Inter, monospace';
      ctx.textAlign = 'right';
      [0, 20, 40].forEach(v => {
        if (v <= maxMems) {
          const y = yOf(v);
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
          ctx.fillText(String(v), padL - 4, y + 3);
        }
      });

      this.drawTimeCursorAndDates(ctx, ser, xOf, padT, plotH, w, h);
    },

    drawMslpChart: function () {
      const canvas = document.getElementById('gwlChartMslpCanvas');
      const modelsData = this.engine?.stormData?.models;
      if (!canvas || !modelsData || !this.visibleCharts.pressure) return;
      const { ctx, w, h } = setupHiDPI(canvas);
      ctx.clearRect(0, 0, w, h);

      const padL = 32, padR = 14, padT = 8, padB = 18;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      const minY = 920, maxY = 1030;
      const toY = (v) => padT + plotH - ((Math.min(maxY, Math.max(minY, v)) - minY) / (maxY - minY)) * plotH;

      ctx.font = '600 9px Inter, monospace';
      [940, 960, 980, 1000, 1020].forEach(p => {
        if (h < 130 && (p === 960 || p === 980)) return;
        const y = toY(p);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
        ctx.fillStyle = '#8e918f'; ctx.textAlign = 'right';
        ctx.fillText(String(p), padL - 4, y + 3);
      });

      const refSeries = modelsData.weathernext_cyclones?.mslp_series || [];
      if (!refSeries.length) return;
      const n = refSeries.length;
      const xOf = (i) => padL + (i / Math.max(1, n - 1)) * plotW;

      Object.keys(modelsData).forEach(mKey => {
        if (!this.checkedCycloneModels.has(mKey)) return;
        const ser = modelsData[mKey]?.mslp_series || [];
        const col = MODEL_COLORS[mKey] || '#38bdf8';
        const memCount = ser[0]?.members?.length || 0;
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1;
        for (let m = 0; m < memCount; m++) {
          ctx.beginPath();
          ser.forEach((pt, idx) => {
            const x = xOf(idx), y = toY(pt.members[m] ?? pt.mean);
            if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
        ctx.globalAlpha = 0.96;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ser.forEach((pt, idx) => {
          const x = xOf(idx), y = toY(pt.mean);
          if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.globalAlpha = 1.0;
      });

      this.drawTimeCursorAndDates(ctx, refSeries, xOf, padT, plotH, w, h);
    },

    drawTimeCursorAndDates: function (ctx, series, xOf, padT, plotH, w, h) {
      const curFh = this.engine?.currentFh ?? 0;
      let curIdx = series.findIndex(s => s.fh >= curFh);
      if (curIdx < 0) curIdx = 0;
      const cx = xOf(curIdx);

      if (this.hoverIdx >= 0 && this.hoverIdx < series.length) {
        const hx = xOf(this.hoverIdx);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + plotH); ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + plotH);
      ctx.stroke();

      ctx.fillStyle = '#9ca3af';
      ctx.font = '600 8.5px Inter, monospace';
      ctx.textAlign = 'center';
      const stride = Math.max(1, Math.floor(series.length / 5));
      series.forEach((pt, i) => {
        if (i % stride !== 0 && i !== series.length - 1) return;
        const dStr = pt.ts_ms ? new Date(pt.ts_ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : `+${pt.fh}h`;
        ctx.fillText(dStr, xOf(i), h - 4);
      });
    },

    togglePlay: function () {
      if (!this.engine) return;
      this.engine.togglePlay();
      const icon = document.getElementById('gwlPlayIcon');
      if (icon) icon.className = this.engine.isPlaying ? 'fas fa-pause' : 'fas fa-play';
    },

    stepTime: function (delta) {
      if (this.engine) {
        this.engine.stepFrame(delta);
        this.updatePlayerProgress();
      }
    },

    onScrubberClick: function (e) {
      const wrap = document.getElementById('gwlScrubberWrap');
      const tl = this.engine?.getActiveTimeline?.() || [];
      if (!wrap || !tl.length) return;
      const rect = wrap.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const idx = Math.round(ratio * (tl.length - 1));
      this.engine.jumpToFh(tl[idx].fh);
    },

    toggleTimeZone: function () {
      if (!this.engine) return;
      this.engine.timeZone = (this.engine.timeZone === 'IST') ? 'UTC' : 'IST';
      const btn = document.getElementById('gwlTzToggleBtn');
      if (btn) btn.textContent = this.engine.timeZone;
      this.engine.updateSidebarTimeBox();
      this.updatePlayerProgress();
    },

    updatePlayerProgress: function () {
      const tl = this.engine?.getActiveTimeline?.() || [];
      if (!tl.length) return;
      const idx = Math.max(0, tl.findIndex(p => p.fh >= this.engine.currentFh));
      const ratio = (idx / Math.max(1, tl.length - 1)) * 100;
      const prog = document.getElementById('gwlScrubberProgress');
      const thumb = document.getElementById('gwlScrubberThumb');
      if (prog) prog.style.width = `${ratio}%`;
      if (thumb) thumb.style.left = `${ratio}%`;
      const tsEl = document.getElementById('gwlCurrentTimestamp');
      if (tsEl && tl[idx]) {
        tsEl.textContent = this.engine.formatTimeStr(tl[idx].ts_ms, tl[idx].date);
      }

      const fhNow = tl[idx]?.fh ?? this.engine.currentFh ?? 0;
      const stepTxt = this.engine.cyclonesVisible ? '6h' : (fhNow >= 120 ? '6h' : (fhNow >= 24 ? '3h' : '1h'));
      const bBack = document.getElementById('gwlStepBackBtn');
      const bFwd = document.getElementById('gwlStepFwdBtn');
      if (bBack) bBack.textContent = `◀ ${stepTxt}`;
      if (bFwd) bFwd.textContent = `${stepTxt} ▶`;
      const tzBtn = document.getElementById('gwlTzToggleBtn');
      if (tzBtn && this.engine) tzBtn.textContent = this.engine.timeZone;
    },

    toggleLoop: function () {
      const btn = document.getElementById('gwlLoopBtn');
      if (btn) btn.classList.toggle('active');
    },

    openInitModal: function () {
      if (window.InteractiveDateTimePicker && typeof window.InteractiveDateTimePicker.openForInitCycle === 'function') {
        const curRt = this.engine?.runtime || '';
        const dateStr = curRt.length >= 8
          ? `${curRt.slice(0,4)}-${curRt.slice(4,6)}-${curRt.slice(6,8)}`
          : new Date().toISOString().slice(0, 10);
        const hourUtc = curRt.length >= 10 ? parseInt(curRt.slice(8, 10), 10) : 0;
        window.InteractiveDateTimePicker.openForInitCycle({
          dateStr,
          hourUtc,
          onApply: ({ dateStr: d, hour }) => {
            const hh = String(hour).padStart(2, '0');
            const newInit = `${d.replace(/-/g, '')}${hh}`;
            const lbl = document.getElementById('gwlInitLabel');
            if (lbl) lbl.textContent = `Init. ${d} ${hh}:00 UTC`;
            if (this.engine) {
              this.engine.runtime = newInit;
              this.engine.loadStormData(this.engine.currentStorm, newInit);
              if (this.engine.weatherVisible) this.engine.fetchWeatherGrid(newInit);
            }
          }
        });
        return;
      }
      if (this.initModal) this.initModal.classList.add('open');
    },

    closeInitModal: function () { if (this.initModal) this.initModal.classList.remove('open'); },
    confirmInitModal: function () {
      const d = document.getElementById('gwlInputDate').value;
      const t = document.getElementById('gwlInputTime').value.replace(':', '');
      const newInit = `${d.replace(/-/g, '')}${t.substring(0, 2)}`;
      const lbl = document.getElementById('gwlInitLabel');
      if (lbl) lbl.textContent = `Init. ${d} ${t.substring(0, 2)}:00 UTC`;
      this.closeInitModal();
      if (this.engine) {
        this.engine.runtime = newInit;
        this.engine.loadStormData(this.engine.currentStorm, newInit);
        if (this.engine.weatherVisible) this.engine.fetchWeatherGrid(newInit);
      }
    },

    stepCycle: function (delta) {
      const curTs = this.engine?.stormData?.runtime_ts_ms || Date.now();
      const nxt = new Date(curTs + delta * 6 * 3600 * 1000);
      const initStr = `${nxt.getUTCFullYear()}${String(nxt.getUTCMonth()+1).padStart(2,'0')}${String(nxt.getUTCDate()).padStart(2,'0')}${String(nxt.getUTCHours()).padStart(2,'0')}`;
      const lbl = document.getElementById('gwlInitLabel');
      if (lbl) lbl.textContent = `Init. ${nxt.toUTCString().replace(':00 GMT', ' UTC')}`;
      if (this.engine) {
        this.engine.runtime = initStr;
        this.engine.loadStormData(this.engine.currentStorm, initStr);
        if (this.engine.weatherVisible) this.engine.fetchWeatherGrid(initStr);
      }
    },

    jumpToLatestCycle: function () {
      if (this.engine) {
        this.engine.runtime = '';
        this.engine.loadStormData(this.engine.currentStorm, '', false);
        if (this.engine.weatherVisible) this.engine.fetchWeatherGrid('');
      }
    }
  };

  window.DeepMindWeatherLabUI = DeepMindWeatherLabUI;
})(window, document);
