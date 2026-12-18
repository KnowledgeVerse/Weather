/**
 * js/windyBottomDockEngine.js
 * Windy-Style Bottom-Right Control Suite, Station Network Plotter (Airp, WMO, PWS, ShipBuoy),
 * Interactive Hover-Expanding Icons, NWP Model Selector, Color Legend & Overflow ("...") Menu
 */
(function (global) {
  'use strict';

  const FAV_STORAGE_KEY = 'wx_user_favorites_v1';

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  function tempToBadgeColor(t) {
    if (t === null || t === undefined || isNaN(t)) return { bg: '#334155', fg: '#f8fafc' };
    if (t <= 5)  return { bg: '#38bdf8', fg: '#020617' };
    if (t <= 15) return { bg: '#22c55e', fg: '#020617' };
    if (t <= 22) return { bg: '#a3e635', fg: '#020617' };
    if (t <= 29) return { bg: '#eab308', fg: '#020617' };
    if (t <= 36) return { bg: '#f97316', fg: '#ffffff' };
    return { bg: '#dc2626', fg: '#ffffff' };
  }

  function windToBadgeColor(kt) {
    if (kt === null || kt === undefined || isNaN(kt)) return { bg: '#475569', fg: '#f8fafc' };
    if (kt < 6)  return { bg: '#0ea5e9', fg: '#ffffff' };
    if (kt < 14) return { bg: '#22c55e', fg: '#020617' };
    if (kt < 22) return { bg: '#eab308', fg: '#020617' };
    if (kt < 32) return { bg: '#f97316', fg: '#ffffff' };
    return { bg: '#ef4444', fg: '#ffffff' };
  }

  function tempF(c, unit) {
    if (c === null || c === undefined || isNaN(c)) return '--';
    return unit === 'F' ? Math.round((c * 9 / 5) + 32) + '°' : Math.round(c) + '°';
  }

  const WindyDock = {
    initialized: false,
    wrapEl: null,
    orbEl: null,
    moreOpen: false,
    labelsExpanded: false,
    userVisible: true,       // Default ON — controlled from Priority Layers HUD toggle
    minimized: false,        // Interactive minimize orb point mode
    customPos: null,         // { left, top } when dragged by user
    primaryMode: 'forecast', // 'forecast' | 'stations' | 'airports' | 'clouds' | 'point' | 'empty'
    stationMetric: 'temp',   // 'wind' | 'temp' | 'precip'
    networks: { airp: true, wmo: true, pws: false, buoy: false },
    activeModel: 'ecmwf_ifs025', // 'ecmwf_ifs025' | 'gfs_seamless' | 'icon_seamless' | 'best_match'
    legendUnit: 'C',         // 'C' | 'F'
    isolinesMode: 'none',    // 'none' | 'freeze' | 'mslp'
    particlesOn: true,
    activeFires: false,
    activeAqiStations: false,
    activeRadiosondes: false,
    favorites: [],

    stationLayerGroup: null,
    extraLayerGroup: null,
    stationCache: { wmo: [], buoy: [], pws: [], airp: [], fires: [], radiosondes: [] },
    _fetchTimer: null,

    ensureDOM() {
      if (this.initialized && document.getElementById('wxWindyBottomDockWrap')) return;
      this.initialized = true;

      try {
        this.favorites = JSON.parse(localStorage.getItem(FAV_STORAGE_KEY) || '[]');
        const savedPos = localStorage.getItem('wx_bottom_dock_pos_v1');
        if (savedPos) this.customPos = JSON.parse(savedPos);
        const savedMin = localStorage.getItem('wx_bottom_dock_min_v1');
        if (savedMin === '1') this.minimized = true;
      } catch (e) { this.favorites = []; }

      const wrap = document.createElement('div');
      wrap.id = 'wxWindyBottomDockWrap';
      wrap.innerHTML = `
        <!-- Overflow Drawer (...) -->
        <div id="wxWindyMoreMenu">
          <div style="padding:4px 14px 8px; border-bottom:1px solid rgba(255,255,255,0.12); display:flex; flex-direction:column; gap:6px;">
            <label class="wxwb-switch ${this.particlesOn ? 'on' : ''}" id="wxwmmParticlesSw" style="background:transparent; border:none; padding:2px 0;">
              <span class="wxwb-switch-dot"></span>
              <span>Particles animation</span>
            </label>
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:11.5px;">
              <span>Isolines of</span>
              <select id="wxwmmIsolineSelect" style="background:#1e293b; color:#fbbf24; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:2px 6px; font-size:11px; font-weight:700;">
                <option value="none">Off</option>
                <option value="freeze">freezing altitude</option>
                <option value="mslp">pressure (MSLP)</option>
              </select>
            </div>
          </div>

          <div class="wxwmm-item" data-act="empty"><span><span class="wxwmm-ico">✕</span>Empty map</span></div>
          <div class="wxwmm-item active" data-act="forecast"><span><span class="wxwmm-ico">⛅</span>Forecasted weather</span></div>
          <div class="wxwmm-item" data-act="stations"><span><span class="wxwmm-ico">🚩</span>Weather stations</span></div>
          <div class="wxwmm-sub" data-metric="wind">🌬️ Reported wind</div>
          <div class="wxwmm-sub active" data-metric="temp">🌡️ Reported temp.</div>
          <div class="wxwmm-sub" data-metric="precip">☂️ Recent precip.</div>

          <div class="wxwmm-item" data-act="airports"><span><span class="wxwmm-ico">✈️</span>Airports</span></div>
          <div class="wxwmm-item" data-act="clouds"><span><span class="wxwmm-ico">🌦️</span>Clouds &amp; Rain Deck</span></div>
          <div class="wxwmm-item" data-act="satellite"><span><span class="wxwmm-ico">🛰️</span>Satellite / Webcams</span></div>
          <div class="wxwmm-item" data-act="favorite_add"><span><span class="wxwmm-ico">❤️</span>Pin My Favorite Spot</span><span style="font-size:10px;color:#38bdf8;" id="wxwmmFavCnt">(${this.favorites.length})</span></div>
          <div class="wxwmm-item" data-act="paragliding"><span><span class="wxwmm-ico">🪂</span>Thermals &amp; Paragliding</span></div>
          <div class="wxwmm-item" data-act="waves"><span><span class="wxwmm-ico">🌊</span>Tide &amp; Waves forecast</span></div>
          <div class="wxwmm-item" data-act="fires"><span><span class="wxwmm-ico">🔥</span>Active fires (NASA)</span></div>
          <div class="wxwmm-item" data-act="aqi"><span><span class="wxwmm-ico">🏭</span>Air quality stations</span></div>
          <div class="wxwmm-item" data-act="radiosondes"><span><span class="wxwmm-ico">🎈</span>Radiosondes (Soundings)</span></div>
        </div>

        <!-- Micro Toggles -->
        <div class="wxwb-micro-row">
          <span class="wxwb-switch" id="wxwbFreezeSw" title="Toggle Freezing Level / Pressure Isolines">
            <span class="wxwb-switch-dot"></span> freezing altitude
          </span>
          <span class="wxwb-switch ${this.particlesOn ? 'on' : ''}" id="wxwbPartSw" title="Toggle Wind Streamline Particles">
            <span class="wxwb-switch-dot"></span> particles animation
          </span>
        </div>

        <!-- Map Utility Pill -->
        <div class="wxwb-util-pill">
          <button type="button" class="wxwb-util-btn" id="wxwbZoomIn" title="Zoom In">+</button>
          <button type="button" class="wxwb-util-btn" id="wxwbZoomOut" title="Zoom Out">−</button>
          <button type="button" class="wxwb-util-btn" id="wxwb3DBtn" title="Open 3D Atmospheric Explorer">3D</button>
          <button type="button" class="wxwb-util-btn" id="wxwbInfoBtn" title="Point Forecast Pick Mode">ⓘ</button>
          <button type="button" class="wxwb-util-btn" id="wxwbCycloneBtn" title="Hurricane &amp; Cyclone Tracker">🌀</button>
          <button type="button" class="wxwb-util-btn" id="wxwbFsBtn" title="Toggle Fullscreen">⛶</button>
        </div>

        <!-- Main Dark Rounded Card -->
        <div class="wxwb-main-card" id="wxwbMainCard">
          <!-- Top Drag & Minimize Strip -->
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-bottom:2px; border-bottom:1px solid rgba(255,255,255,0.08);">
            <div id="wxwbDragHandle" title="Drag to move anywhere · Double-click to reset position" style="display:inline-flex; align-items:center; gap:5px; font-size:10px; font-weight:700; color:#94a3b8; cursor:grab; user-select:none; padding:1px 4px; border-radius:5px;">
              <i class="fas fa-grip-vertical"></i> <span>Move</span>
            </div>
            <div style="display:flex; align-items:center; gap:4px;">
              <button type="button" id="wxwbResetPosBtn" title="Reset dock position" style="display:${this.customPos ? 'inline-flex' : 'none'}; background:none; border:none; color:#38bdf8; font-size:10px; font-weight:700; cursor:pointer; padding:1px 4px;">↺</button>
              <button type="button" id="wxwbMinBtn" title="Minimize to interactive floating point" style="background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.16); color:#f8fafc; width:20px; height:20px; border-radius:50%; font-size:11px; font-weight:800; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">—</button>
            </div>
          </div>

          <!-- Row 1: Hover-expanding interactive icons -->
          <div class="wxwb-row1">
            <button type="button" class="wxwb-icon-btn active" data-mode="forecast" title="Forecasted weather">⛅<span class="wxwb-lbl">Forecast</span></button>
            <button type="button" class="wxwb-icon-btn" data-mode="stations" title="Weather stations telemetry (Temp / Wind / Precip)">🚩<span class="wxwb-lbl">Stations</span></button>
            <button type="button" class="wxwb-icon-btn" data-mode="airports" title="Indian &amp; Global Airports (METAR/TAF)">✈️<span class="wxwb-lbl">Airports</span></button>
            <button type="button" class="wxwb-icon-btn" data-mode="clouds" title="Windy / MeteoBlue Clouds + Rain Overlay">🌦️<span class="wxwb-lbl">Clouds</span></button>
            <button type="button" class="wxwb-icon-btn" data-mode="point" title="Point Forecast (Meteogram / Airgram / Skew-T)">📍<span class="wxwb-lbl">Point Fcst</span></button>
            <button type="button" class="wxwb-icon-btn" data-mode="empty" title="Clear map overlays (Empty map)">✕<span class="wxwb-lbl">Clear</span></button>
            <button type="button" class="wxwb-icon-btn" id="wxwbMoreBtn" title="More options &amp; show full labels">•••<span class="wxwb-lbl">More</span></button>
          </div>

          <!-- Row 2: Station Parameter Pills (Wind / Temperature / Precipitation) -->
          <div class="wxwb-row2" id="wxwbStationMetricsRow">
            <button type="button" class="wxwb-metric-btn" data-metric="wind">🌬️ Wind</button>
            <button type="button" class="wxwb-metric-btn active" data-metric="temp">🌡️ Temperature</button>
            <button type="button" class="wxwb-metric-btn" data-metric="precip">☂️ Precipitation</button>
          </div>

          <!-- Row 3: Station Networks & Aviation (Airp. / WMO / PWS / ShipBuoy + FIR/Heliports) -->
          <div class="wxwb-row3" id="wxwbStationNetworksRow">
            <span class="wxwb-switch ${this.networks.airp ? 'on' : ''}" data-net="airp"><span class="wxwb-switch-dot"></span> Airp.</span>
            <span class="wxwb-switch ${this.networks.wmo ? 'on' : ''}" data-net="wmo"><span class="wxwb-switch-dot"></span> WMO</span>
            <span class="wxwb-switch ${this.networks.pws ? 'on' : ''}" data-net="pws"><span class="wxwb-switch-dot"></span> PWS</span>
            <span class="wxwb-switch ${this.networks.buoy ? 'on' : ''}" data-net="buoy"><span class="wxwb-switch-dot"></span> ShipBuoy</span>
          </div>
          <div class="wxwb-row3" id="wxwbAviationQuickRow" style="margin-top:2px;">
            <span class="wxwb-switch" id="wxwbFirSw" title="Toggle VFR / ICAO FIR Airspaces &amp; TMA Rings"><span class="wxwb-switch-dot"></span> VFR airspaces</span>
            <span class="wxwb-switch" id="wxwbHeliportSw" title="Toggle Airports &amp; Heliports METAR Layer"><span class="wxwb-switch-dot"></span> Display heliports</span>
          </div>

          <!-- Row 4: Model Switcher -->
          <div class="wxwb-model-row">
            <button type="button" class="wxwb-model-btn active" data-model="ecmwf_ifs025">ECMWF <span style="font-size:8px;opacity:0.8;">9km</span></button>
            <button type="button" class="wxwb-model-btn" data-model="gfs_seamless">GFS <span style="font-size:8px;opacity:0.8;">22km</span></button>
            <button type="button" class="wxwb-model-btn" data-model="icon_seamless">ICON <span style="font-size:8px;opacity:0.8;">13km</span></button>
            <button type="button" class="wxwb-model-btn" data-model="best_match">MeteoBlue</button>
          </div>

          <!-- Row 5: Color Legend Scale -->
          <div class="wxwb-legend-row" id="wxwbLegendRow">
            <button type="button" class="wxwb-legend-unit" id="wxwbUnitBtn" title="Click to switch unit °C / °F">°C</button>
            <div class="wxwb-legend-bar" id="wxwbLegendBar">
              <span style="background:#38bdf8;">0</span>
              <span style="background:#22c55e;">10</span>
              <span style="background:#eab308;">20</span>
              <span style="background:#f97316;color:#fff;">30</span>
              <span style="background:#dc2626;color:#fff;">40</span>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(wrap);
      this.wrapEl = wrap;

      // Floating interactive minimized point orb
      const orb = document.createElement('button');
      orb.type = 'button';
      orb.id = 'wxwbMinimizedOrb';
      orb.title = 'Expand Bottom Weather HUD (Drag to move · Click to restore)';
      orb.innerHTML = `<span class="wxwb-orb-dot"></span><span id="wxwbOrbIco">🎛️</span><span class="wxwb-orb-lbl">Controls</span>`;
      document.body.appendChild(orb);
      this.orbEl = orb;

      this.bindEvents();
      this.applyVisibilityAndPos();
    },

    bindEvents() {
      const wrap = this.wrapEl;
      const moreBtn = wrap.querySelector('#wxwbMoreBtn');
      const moreMenu = wrap.querySelector('#wxWindyMoreMenu');

      // Minimize / Restore to interactive floating point
      wrap.querySelector('#wxwbMinBtn').onclick = (e) => {
        e.stopPropagation();
        this.setMinimized(true);
      };
      this.orbEl.onclick = () => {
        if (this.orbEl._wasDragged) { this.orbEl._wasDragged = false; return; }
        this.setMinimized(false);
      };

      // Drag-to-move for both main HUD card and minimized orb
      const enableDrag = (handleEl, targetEl, isOrb) => {
        if (!handleEl) return;
        let dragging = false, moved = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;
        const onStart = (ev) => {
          const pt = ev.touches ? ev.touches[0] : ev;
          dragging = true;
          moved = false;
          startX = pt.clientX;
          startY = pt.clientY;
          const r = targetEl.getBoundingClientRect();
          origLeft = r.left;
          origTop = r.top;
          if (!isOrb) handleEl.style.cursor = 'grabbing';
        };
        const onMove = (ev) => {
          if (!dragging) return;
          const pt = ev.touches ? ev.touches[0] : ev;
          const dx = pt.clientX - startX;
          const dy = pt.clientY - startY;
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
          if (!moved) return;
          const maxL = Math.max(10, window.innerWidth - targetEl.offsetWidth - 10);
          const maxT = Math.max(52, window.innerHeight - targetEl.offsetHeight - 10);
          const nl = Math.max(10, Math.min(maxL, origLeft + dx));
          const nt = Math.max(52, Math.min(maxT, origTop + dy));
          this.customPos = { left: Math.round(nl), top: Math.round(nt) };
          this.applyVisibilityAndPos();
        };
        const onEnd = () => {
          if (!dragging) return;
          dragging = false;
          if (!isOrb) handleEl.style.cursor = 'grab';
          if (moved && this.customPos) {
            if (isOrb) targetEl._wasDragged = true;
            try { localStorage.setItem('wx_bottom_dock_pos_v1', JSON.stringify(this.customPos)); } catch (e) {}
            const rb = wrap.querySelector('#wxwbResetPosBtn');
            if (rb) rb.style.display = 'inline-flex';
          }
        };
        handleEl.addEventListener('mousedown', onStart);
        handleEl.addEventListener('touchstart', onStart, { passive: true });
        window.addEventListener('mousemove', onMove);
        window.addEventListener('touchmove', onMove, { passive: true });
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchend', onEnd);
      };

      enableDrag(wrap.querySelector('#wxwbDragHandle'), wrap, false);
      enableDrag(this.orbEl, this.orbEl, true);

      const resetPos = () => {
        this.customPos = null;
        try { localStorage.removeItem('wx_bottom_dock_pos_v1'); } catch (e) {}
        const rb = wrap.querySelector('#wxwbResetPosBtn');
        if (rb) rb.style.display = 'none';
        this.applyVisibilityAndPos();
      };
      wrap.querySelector('#wxwbDragHandle').ondblclick = resetPos;
      wrap.querySelector('#wxwbResetPosBtn').onclick = resetPos;

      moreBtn.onclick = (e) => {
        e.stopPropagation();
        this.moreOpen = !this.moreOpen;
        this.labelsExpanded = this.moreOpen;
        moreMenu.classList.toggle('open', this.moreOpen);
        wrap.querySelector('#wxwbMainCard').classList.toggle('labels-expanded', this.labelsExpanded);
      };

      document.addEventListener('click', (e) => {
        if (this.moreOpen && !wrap.contains(e.target)) {
          this.moreOpen = false;
          moreMenu.classList.remove('open');
        }
      });

      // Row 1 buttons
      wrap.querySelectorAll('.wxwb-row1 .wxwb-icon-btn[data-mode]').forEach(btn => {
        btn.onclick = () => this.selectPrimaryMode(btn.getAttribute('data-mode'));
      });

      // Row 2 metric buttons & overflow sub-metrics
      wrap.querySelectorAll('[data-metric]').forEach(btn => {
        btn.onclick = () => {
          this.stationMetric = btn.getAttribute('data-metric');
          wrap.querySelectorAll('[data-metric]').forEach(b => b.classList.toggle('active', b.getAttribute('data-metric') === this.stationMetric));
          this.updateLegendUI();
          if (this.primaryMode !== 'stations') this.selectPrimaryMode('stations');
          else this.renderStationMarkers();
        };
      });

      // Row 3 network toggles (Airp, WMO, PWS, ShipBuoy)
      wrap.querySelectorAll('.wxwb-row3 [data-net]').forEach(sw => {
        sw.onclick = () => {
          const n = sw.getAttribute('data-net');
          this.networks[n] = !this.networks[n];
          sw.classList.toggle('on', this.networks[n]);
          this.selectPrimaryMode('stations', true);
          this.loadViewportNetworks();
        };
      });

      // Row 4 model pills
      wrap.querySelectorAll('.wxwb-model-btn').forEach(btn => {
        btn.onclick = () => {
          this.activeModel = btn.getAttribute('data-model');
          wrap.querySelectorAll('.wxwb-model-btn').forEach(b => b.classList.toggle('active', b === btn));
          if (global.CloudForecastOverlay && global.CloudForecastOverlay.active) {
            global.CloudForecastOverlay.model = this.activeModel;
            global.CloudForecastOverlay.fetchCloudField();
          }
          if (global.WeatherGridRenderer && typeof global.WeatherGridRenderer.setModel === 'function') {
            global.WeatherGridRenderer.setModel(this.activeModel);
          }
          if (global.PointForecastEngine && global.PointForecastEngine.isOpen) {
            const sel = document.getElementById('wxpfSourceSelect');
            if (sel) {
              sel.value = this.activeModel;
              sel.dispatchEvent(new Event('change'));
            }
          }
          if (typeof global.showToast === 'function') {
            global.showToast(`🛰️ Model switched to ${btn.textContent.trim()}`);
          }
        };
      });

      // Legend unit toggle
      wrap.querySelector('#wxwbUnitBtn').onclick = () => {
        if (this.stationMetric === 'temp') {
          this.legendUnit = this.legendUnit === 'C' ? 'F' : 'C';
          this.updateLegendUI();
          if (this.primaryMode === 'stations') this.renderStationMarkers();
        }
      };

      // Micro switches & utility bar
      wrap.querySelector('#wxwbFreezeSw').onclick = () => {
        this.isolinesMode = this.isolinesMode === 'none' ? 'freeze' : 'none';
        wrap.querySelector('#wxwbFreezeSw').classList.toggle('on', this.isolinesMode !== 'none');
        const sel = wrap.querySelector('#wxwmmIsolineSelect');
        if (sel) sel.value = this.isolinesMode;
        if (global.WeatherGridRenderer) global.WeatherGridRenderer.togglePressureIsobars();
      };
      wrap.querySelector('#wxwmmIsolineSelect').onchange = (e) => {
        this.isolinesMode = e.target.value;
        wrap.querySelector('#wxwbFreezeSw').classList.toggle('on', this.isolinesMode !== 'none');
        if (global.WeatherGridRenderer) global.WeatherGridRenderer.togglePressureIsobars();
      };

      const toggleParticles = () => {
        this.particlesOn = !this.particlesOn;
        wrap.querySelector('#wxwbPartSw').classList.toggle('on', this.particlesOn);
        wrap.querySelector('#wxwmmParticlesSw').classList.toggle('on', this.particlesOn);
        if (global.WeatherGridRenderer && typeof global.WeatherGridRenderer.toggleParticles === 'function') {
          global.WeatherGridRenderer.toggleParticles();
        }
      };
      wrap.querySelector('#wxwbPartSw').onclick = toggleParticles;
      wrap.querySelector('#wxwmmParticlesSw').onclick = toggleParticles;

      const firSw = wrap.querySelector('#wxwbFirSw');
      if (firSw) {
        firSw.onclick = () => {
          const on = global.WeatherGridRenderer && typeof global.WeatherGridRenderer.toggleFirAirspaces === 'function'
            ? global.WeatherGridRenderer.toggleFirAirspaces()
            : false;
          firSw.classList.toggle('on', !!on);
        };
      }
      const heliSw = wrap.querySelector('#wxwbHeliportSw');
      if (heliSw) {
        heliSw.onclick = () => {
          if (global.AirportPanelEngine && typeof global.AirportPanelEngine.toggleLayer === 'function') {
            global.AirportPanelEngine.toggleLayer();
            heliSw.classList.toggle('on', !!global.AirportPanelEngine.layerVisible);
          } else {
            this.selectPrimaryMode('airports');
            heliSw.classList.toggle('on');
          }
        };
      }

      wrap.querySelector('#wxwbZoomIn').onclick = () => { if (global.map) global.map.zoomIn(); };
      wrap.querySelector('#wxwbZoomOut').onclick = () => { if (global.map) global.map.zoomOut(); };
      wrap.querySelector('#wxwb3DBtn').onclick = () => { if (typeof global.toggle3DExploreDrawer === 'function') global.toggle3DExploreDrawer(); };
      wrap.querySelector('#wxwbInfoBtn').onclick = () => { if (global.PointForecastEngine) global.PointForecastEngine.togglePickMode(); };
      wrap.querySelector('#wxwbCycloneBtn').onclick = () => {
        if (global.WeatherLayerController) global.WeatherLayerController.selectLayer('deepmind');
        else if (typeof global.selectSidebarWeatherMode === 'function') global.selectSidebarWeatherMode('deepmind');
      };
      wrap.querySelector('#wxwbFsBtn').onclick = () => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
        else document.exitFullscreen?.();
      };

      // Overflow menu items
      moreMenu.querySelectorAll('.wxwmm-item[data-act]').forEach(it => {
        it.onclick = () => {
          const act = it.getAttribute('data-act');
          if (['empty', 'forecast', 'stations', 'airports', 'clouds'].includes(act)) {
            this.selectPrimaryMode(act);
          } else if (act === 'satellite') {
            if (global.WeatherLayerController) global.WeatherLayerController.selectLayer('satellite');
          } else if (act === 'waves') {
            if (global.WeatherLayerController) global.WeatherLayerController.selectLayer('waves');
          } else if (act === 'aqi') {
            this.activeAqiStations = !this.activeAqiStations;
            it.classList.toggle('active', this.activeAqiStations);
            if (global.WeatherXAQIEngine) global.WeatherXAQIEngine.toggle(this.activeAqiStations);
          } else if (act === 'fires') {
            this.activeFires = !this.activeFires;
            it.classList.toggle('active', this.activeFires);
            this.toggleExtraLayer('fires', this.activeFires);
          } else if (act === 'radiosondes') {
            this.activeRadiosondes = !this.activeRadiosondes;
            it.classList.toggle('active', this.activeRadiosondes);
            this.toggleExtraLayer('radiosondes', this.activeRadiosondes);
          } else if (act === 'favorite_add') {
            this.pinCurrentFavorite();
          } else if (act === 'paragliding') {
            if (global.WeatherLayerController) global.WeatherLayerController.selectLayer('temperature', 'cape');
          }
          this.moreOpen = false;
          moreMenu.classList.remove('open');
        };
      });
    },

    syncActiveLayerLegend(scale, paramKey) {
      if (!this.wrapEl || !scale) return;
      const btn = this.wrapEl.querySelector('#wxwbUnitBtn');
      const bar = this.wrapEl.querySelector('#wxwbLegendBar');
      if (!btn || !bar) return;
      if (scale.discreteSegments) {
        const segs = scale.discreteSegments.filter(s => s.color !== 'transparent');
        btn.textContent = (scale.unit || 'cat').toUpperCase();
        bar.innerHTML = segs.map(s => `<span style="background:${s.color};color:${s.fg || '#0f172a'};">${esc(s.label || '')}</span>`).join('');
        return;
      }
      if (scale.stops && scale.ticks) {
        btn.textContent = scale.unit || '';
        const t = scale.ticks;
        const stops = scale.stops;
        const sampleColors = t.map((_, idx) => {
          const sIdx = Math.min(stops.length - 1, Math.round((idx / Math.max(1, t.length - 1)) * (stops.length - 1)));
          const rgb = stops[sIdx][1];
          const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
          return { bg: `rgb(${rgb.join(',')})`, fg: lum > 0.56 ? '#0f172a' : '#ffffff' };
        });
        bar.innerHTML = t.map((lbl, idx) => `<span style="background:${sampleColors[idx].bg};color:${sampleColors[idx].fg};">${esc(String(lbl).replace(/ /g, ''))}</span>`).join('');
      }
    },

    updateLegendUI() {
      const btn = this.wrapEl.querySelector('#wxwbUnitBtn');
      const bar = this.wrapEl.querySelector('#wxwbLegendBar');
      if (!btn || !bar) return;
      if (this.stationMetric === 'wind') {
        btn.textContent = 'kt';
        bar.innerHTML = `<span style="background:#0ea5e9;color:#fff;">0</span><span style="background:#22c55e;">10</span><span style="background:#eab308;">20</span><span style="background:#f97316;color:#fff;">30</span><span style="background:#ef4444;color:#fff;">40+</span>`;
      } else if (this.stationMetric === 'precip') {
        btn.textContent = 'mm';
        bar.innerHTML = `<span style="background:#0f172a;color:#94a3b8;">0</span><span style="background:#0284c7;color:#fff;">2</span><span style="background:#10b981;">5</span><span style="background:#eab308;">15</span><span style="background:#dc2626;color:#fff;">30+</span>`;
      } else {
        btn.textContent = `°${this.legendUnit}`;
        const t = this.legendUnit === 'F' ? ['32', '50', '68', '86', '104'] : ['0', '10', '20', '30', '40'];
        bar.innerHTML = `<span style="background:#38bdf8;">${t[0]}</span><span style="background:#22c55e;">${t[1]}</span><span style="background:#eab308;">${t[2]}</span><span style="background:#f97316;color:#fff;">${t[3]}</span><span style="background:#dc2626;color:#fff;">${t[4]}</span>`;
      }
    },

    selectPrimaryMode(mode, keepSubOpen) {
      this.primaryMode = mode;
      const wrap = this.wrapEl;
      wrap.querySelectorAll('.wxwb-row1 .wxwb-icon-btn[data-mode]').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-mode') === mode);
      });
      wrap.querySelectorAll('#wxWindyMoreMenu .wxwmm-item[data-act]').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-act') === mode);
      });

      if (mode === 'empty') {
        if (global.CloudForecastOverlay && global.CloudForecastOverlay.active) global.CloudForecastOverlay.hide();
        if (global.AirportPanelEngine && global.AirportPanelEngine.layerVisible) global.AirportPanelEngine.toggleLayer(false);
        if (this.stationLayerGroup && global.map) global.map.removeLayer(this.stationLayerGroup);
        if (global.WeatherGridRenderer && typeof global.WeatherGridRenderer.clearAll === 'function') global.WeatherGridRenderer.clearAll();
        return;
      }

      if (mode === 'forecast') {
        if (this.stationLayerGroup && global.map) global.map.removeLayer(this.stationLayerGroup);
        if (global.WeatherLayerController) {
          global.WeatherLayerController.selectLayer('temperature', 'temp_2m', true);
        }
      } else if (mode === 'stations') {
        this.loadViewportNetworks();
      } else if (mode === 'airports') {
        if (global.AirportPanelEngine) global.AirportPanelEngine.toggleLayer();
      } else if (mode === 'clouds') {
        if (global.CloudForecastOverlay) global.CloudForecastOverlay.toggle();
      } else if (mode === 'point') {
        if (global.PointForecastEngine) global.PointForecastEngine.togglePickMode();
      }
    },

    async loadViewportNetworks() {
      if (!global.map) return;
      const b = global.map.getBounds();
      const bbox = `${b.getSouth().toFixed(2)},${b.getWest().toFixed(2)},${b.getNorth().toFixed(2)},${b.getEast().toFixed(2)}`;
      const wanted = [];
      if (this.networks.wmo) wanted.push('wmo');
      if (this.networks.buoy) wanted.push('buoy');
      if (this.networks.pws) wanted.push('pws');

      try {
        const reqs = [];
        if (wanted.length) {
          reqs.push(fetch(`api/ogimet_station_relay.php?action=global_synop_networks&types=${wanted.join(',')}&bbox=${bbox}`).then(r => r.json()));
        } else {
          reqs.push(Promise.resolve({}));
        }
        if (this.networks.airp) {
          reqs.push(fetch(`api/ogimet_station_relay.php?action=airports_catalog`).then(r => r.json()));
        } else {
          reqs.push(Promise.resolve({}));
        }
        const [netRes, apRes] = await Promise.all(reqs);
        if (netRes.wmo) this.stationCache.wmo = netRes.wmo;
        if (netRes.buoy) this.stationCache.buoy = netRes.buoy;
        if (netRes.pws) this.stationCache.pws = netRes.pws;
        if (apRes.airports) this.stationCache.airp = apRes.airports;
        this.renderStationMarkers();
      } catch (e) {}
    },

    renderStationMarkers() {
      if (!global.map || typeof L === 'undefined') return;
      if (!this.stationLayerGroup) this.stationLayerGroup = L.layerGroup();
      this.stationLayerGroup.clearLayers();
      if (this.primaryMode !== 'stations') return;
      this.stationLayerGroup.addTo(global.map);

      const zoom = global.map.getZoom();
      const bounds = global.map.getBounds();
      const allPts = [];

      if (this.networks.airp) {
        (this.stationCache.airp || []).forEach(a => {
          const lm = a.live_metar || {};
          allPts.push({
            kind: 'airport', id: a.icao, wmo: a.wmo || '', name: a.name || a.icao,
            lat: a.lat, lon: a.lon,
            temp_c: lm.temp_c ?? a.temp_c, dewp_c: lm.dewp_c,
            wind_kt: lm.wind_kt ?? a.wind_kt, wind_dir: lm.wind_dir,
            pres_hpa: lm.qnh_hpa, precip_mm: 0, cat: lm.flight_cat || a.flight_cat || 'VFR'
          });
        });
      }
      if (this.networks.wmo) {
        (this.stationCache.wmo || []).forEach(w => {
          allPts.push({
            kind: 'wmo', id: w.wmo, wmo: w.wmo, name: w.name || ('WMO ' + w.wmo),
            lat: w.lat, lon: w.lon,
            temp_c: w.temp_avg !== undefined && !isNaN(parseFloat(w.temp_avg)) ? parseFloat(w.temp_avg) : null,
            dewp_c: !isNaN(parseFloat(w.dewp)) ? parseFloat(w.dewp) : null,
            wind_kt: !isNaN(parseFloat(w.wind_kmh)) ? Math.round(parseFloat(w.wind_kmh) * 0.5399) : null,
            wind_dir: null,
            pres_hpa: !isNaN(parseFloat(w.mslp_hpa)) ? Math.round(parseFloat(w.mslp_hpa)) : null,
            precip_mm: !isNaN(parseFloat(w.rain_mm)) ? parseFloat(w.rain_mm) : 0
          });
        });
      }
      if (this.networks.buoy) {
        (this.stationCache.buoy || []).forEach(b => {
          allPts.push({
            kind: 'buoy', id: b.id, name: b.name, lat: b.lat, lon: b.lon,
            temp_c: b.temp_c ?? b.sst_c, sst_c: b.sst_c, wvht_m: b.wvht_m,
            wind_kt: b.wind_kt, wind_dir: b.wind_dir, pres_hpa: b.pres_hpa, precip_mm: 0
          });
        });
      }
      if (this.networks.pws) {
        (this.stationCache.pws || []).forEach(p => {
          allPts.push({ kind: 'pws', id: p.id, name: p.name + (p.state ? ', ' + p.state : ''), lat: p.lat, lon: p.lon, pm25: p.pm25, temp_c: null, wind_kt: null, precip_mm: 0 });
        });
        (this.favorites || []).forEach(f => {
          allPts.push({ kind: 'pws', id: f.id, name: '❤️ ' + f.name, lat: f.lat, lon: f.lon, temp_c: null, wind_kt: null, precip_mm: 0 });
        });
      }

      // Viewport cull & grid-cell thinning at low zoom
      const gridStepDeg = zoom >= 8 ? 0.15 : (zoom >= 6 ? 0.8 : 2.1);
      const occupied = new Set();

      allPts.forEach(st => {
        if (!st.lat || !st.lon || !bounds.contains([st.lat, st.lon])) return;
        const cell = `${Math.round(st.lat / gridStepDeg)}_${Math.round(st.lon / gridStepDeg)}`;
        if (occupied.has(cell)) return;
        occupied.add(cell);

        let txt = st.id;
        let col = { bg: '#334155', fg: '#f8fafc' };
        if (this.stationMetric === 'temp' && st.temp_c !== null && st.temp_c !== undefined) {
          txt = tempF(st.temp_c, this.legendUnit);
          col = tempToBadgeColor(st.temp_c);
        } else if (this.stationMetric === 'wind' && st.wind_kt !== null && st.wind_kt !== undefined) {
          txt = `${st.wind_kt}kt`;
          col = windToBadgeColor(st.wind_kt);
        } else if (this.stationMetric === 'precip') {
          txt = `${st.precip_mm ?? 0}mm`;
          col = (st.precip_mm > 0) ? { bg: '#0284c7', fg: '#fff' } : { bg: '#1e293b', fg: '#94a3b8' };
        } else if (st.kind === 'pws' && st.pm25) {
          txt = `PM ${Math.round(st.pm25)}`;
          col = { bg: '#10b981', fg: '#020617' };
        }

        const icon = L.divIcon({
          className: 'wx-st-divicon',
          html: `<div class="wx-st-map-badge" style="background:${col.bg};color:${col.fg};">${esc(txt)}</div>`,
          iconSize: null
        });
        const marker = L.marker([st.lat, st.lon], { icon });
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.openRichStationPopup(st, marker);
        });
        this.stationLayerGroup.addLayer(marker);
      });
    },

    openRichStationPopup(st, marker) {
      global._wxMapClickRegistry = global._wxMapClickRegistry || {};
      global._wxMapClickRegistry[st.id] = st;
      const canId = `wxPopCompass_${String(st.id).replace(/[^a-zA-Z0-9]/g, '')}`;
      const isHist = (st.kind === 'airport' || st.kind === 'wmo' || st.kind === 'buoy');
      const rawType = st.kind === 'wmo' ? 'SYNOP' : (st.kind === 'airport' ? 'METAR' : 'RAW');

      const html = `
        <div style="min-width:290px; background:#0f172a; color:#f8fafc; padding:10px 12px; border-radius:10px; font-family:Inter,sans-serif;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
            <div>
              <div style="font-size:13px; font-weight:800; color:#fbbf24;">${esc(st.id)} · ${esc(st.name)}</div>
              <div style="font-size:10px; color:#94a3b8;">Network: <b>${st.kind.toUpperCase()}</b> · ${Number(st.lat).toFixed(3)}°, ${Number(st.lon).toFixed(3)}°</div>
            </div>
          </div>
          <div style="display:flex; gap:10px; align-items:center; margin-bottom:10px;">
            <canvas id="${canId}" width="84" height="84" style="flex-shrink:0;"></canvas>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:5px; flex:1; font-size:11px;">
              <div style="background:#fde68a; color:#0f172a; padding:4px 6px; border-radius:6px; font-weight:800;"><div style="font-size:8.5px;opacity:0.75;">Temp / SST</div>${st.temp_c !== null && st.temp_c !== undefined ? st.temp_c + '°C' : '--'}</div>
              <div style="background:#bae6fd; color:#0f172a; padding:4px 6px; border-radius:6px; font-weight:800;"><div style="font-size:8.5px;opacity:0.75;">Wind</div>${st.wind_kt !== null && st.wind_kt !== undefined ? st.wind_kt + 'kt' : '--'}</div>
              <div style="background:#ddd6fe; color:#0f172a; padding:4px 6px; border-radius:6px; font-weight:800;"><div style="font-size:8.5px;opacity:0.75;">${st.wvht_m ? 'Wave' : 'Dew Pt'}</div>${st.wvht_m ? st.wvht_m + 'm' : (st.dewp_c !== null && st.dewp_c !== undefined ? st.dewp_c + '°C' : '--')}</div>
              <div style="background:#bbf7d0; color:#0f172a; padding:4px 6px; border-radius:6px; font-weight:800;"><div style="font-size:8.5px;opacity:0.75;">Pressure</div>${st.pres_hpa ? st.pres_hpa + 'hPa' : '--'}</div>
            </div>
          </div>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button type="button" onclick="WindyBottomDockEngine.execPopupAction('${esc(st.id)}','forecast')" style="flex:1; padding:5px 8px; border-radius:6px; border:1px solid #38bdf8; background:#0284c7; color:#fff; font-size:10.5px; font-weight:700; cursor:pointer;">🔮 Forecast</button>
            ${isHist ? `<button type="button" onclick="WindyBottomDockEngine.execPopupAction('${esc(st.id)}','timeline')" style="flex:1; padding:5px 8px; border-radius:6px; border:1px solid #f59e0b; background:rgba(245,158,11,0.22); color:#fde68a; font-size:10.5px; font-weight:700; cursor:pointer;">📈 10d Timeline</button>` : ''}
            ${(st.kind === 'airport' || st.kind === 'wmo') ? `<button type="button" onclick="WindyBottomDockEngine.execPopupAction('${esc(st.id)}','raw')" style="padding:5px 8px; border-radius:6px; border:1px solid #22c55e; background:rgba(34,197,94,0.2); color:#86efac; font-size:10.5px; font-weight:700; cursor:pointer;">📜 ${rawType}</button>` : ''}
          </div>
        </div>
      `;
      marker.bindPopup(html, { className: 'wx-dark-leaflet-popup', maxWidth: 340 }).openPopup();
      setTimeout(() => {
        const cv = document.getElementById(canId);
        if (cv && global.WeatherXHoverCard) {
          global.WeatherXHoverCard.drawCompassOnCanvas(cv, st.wind_dir, st.wind_kt !== null && st.wind_kt !== undefined ? `${st.wind_kt}kt` : 'OBS', st.wind_dir !== null && st.wind_dir !== undefined ? `${st.wind_dir}°` : st.kind.toUpperCase());
        }
      }, 45);
    },

    execPopupAction(id, mode) {
      const st = (global._wxMapClickRegistry || {})[id];
      if (!st) return;
      if (global.map) global.map.closePopup();
      if (mode === 'forecast' && global.PointForecastEngine) {
        global.PointForecastEngine.open(st.lat, st.lon, st.name, { station: Object.assign({ station_kind: st.kind }, st) });
      } else if (mode === 'timeline' && global.OgimetStationEngine) {
        global.OgimetStationEngine.open(st.id, { name: st.name, lat: st.lat, lon: st.lon, wmo: st.wmo || '', kind: st.kind });
      } else if (mode === 'raw' && global.IndiaSynopMetarAnalyzer) {
        if (st.kind === 'wmo') global.IndiaSynopMetarAnalyzer.open({ tab: 'synop', wmo: st.id, stationName: st.name });
        else global.IndiaSynopMetarAnalyzer.open({ tab: 'metar', icao: st.id, stationName: st.name });
      }
    },

    async toggleExtraLayer(type, show) {
      if (!global.map) return;
      if (!this.extraLayerGroup) this.extraLayerGroup = L.layerGroup();
      this.extraLayerGroup.addTo(global.map);
      if (!show) {
        this.extraLayerGroup.clearLayers();
        if (this.activeFires) this.toggleExtraLayer('fires', true);
        if (this.activeRadiosondes) this.toggleExtraLayer('radiosondes', true);
        return;
      }
      if (type === 'fires') {
        const res = await fetch('api/ogimet_station_relay.php?action=global_synop_networks&types=fires').then(r => r.json());
        (res.fires || []).forEach(f => {
          L.circleMarker([f.lat, f.lon], { radius: 6, color: '#f97316', fillColor: '#ef4444', fillOpacity: 0.85 })
            .bindPopup(`<b>🔥 Active Wildfire</b><br>${esc(f.title)}`)
            .addTo(this.extraLayerGroup);
        });
      } else if (type === 'radiosondes') {
        const res = await fetch('api/point_forecast_relay.php?action=airgram&lat=25.6&lon=85.1').then(r => r.json()).catch(() => null);
        // Also fetch static/known radiosondes from India/Global list
        const rsList = [
          { id: '42492', name: 'Patna UA', lat: 25.60, lon: 85.10 }, { id: '42182', name: 'Delhi UA', lat: 28.58, lon: 77.20 },
          { id: '42809', name: 'Kolkata UA', lat: 22.65, lon: 88.45 }, { id: '42410', name: 'Guwahati UA', lat: 26.10, lon: 91.58 },
          { id: '43003', name: 'Mumbai UA', lat: 19.12, lon: 72.85 }, { id: '43279', name: 'Chennai UA', lat: 13.00, lon: 80.18 },
          { id: '43128', name: 'Hyderabad UA', lat: 17.45, lon: 78.47 }, { id: '43295', name: 'Bengaluru UA', lat: 12.97, lon: 77.58 }
        ];
        rsList.forEach(rs => {
          const m = L.circleMarker([rs.lat, rs.lon], { radius: 6, color: '#a855f7', fillColor: '#c084fc', fillOpacity: 0.9 });
          m.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            if (global.PointSoundingSidebar) global.PointSoundingSidebar.open(rs.lat, rs.lon, { placeName: `${rs.name} (WMO ${rs.id})` });
          });
          m.bindTooltip(`🎈 ${rs.name} (Skew-T Radiosonde)`, { direction: 'top' });
          this.extraLayerGroup.addLayer(m);
        });
      }
    },

    pinCurrentFavorite() {
      if (!global.map) return;
      const c = global.map.getCenter();
      const label = prompt('Favorite location label:', `${c.lat.toFixed(2)}°, ${c.lng.toFixed(2)}°`);
      if (!label) return;
      this.favorites.push({ id: 'FAV_' + Date.now(), name: label, lat: c.lat, lon: c.lng });
      try { localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(this.favorites)); } catch (e) {}
      const el = this.wrapEl.querySelector('#wxwmmFavCnt');
      if (el) el.textContent = `(${this.favorites.length})`;
      if (typeof global.showToast === 'function') global.showToast(`❤️ Saved "${label}" to Favorites`);
    },

    setUserVisible(vis) {
      this.userVisible = !!vis;
      const chk = document.getElementById('wlsToggleBottomHud');
      if (chk) chk.checked = this.userVisible;
      this.applyVisibilityAndPos();
    },

    setMinimized(min) {
      this.minimized = !!min;
      try { localStorage.setItem('wx_bottom_dock_min_v1', this.minimized ? '1' : '0'); } catch (e) {}
      this.applyVisibilityAndPos();
    },

    applyVisibilityAndPos() {
      if (!this.wrapEl || !this.orbEl) return;
      const pOpen = document.getElementById('wxPointForecastDock')?.classList.contains('open');
      const sOpen = document.getElementById('wxStationHistoryDock')?.classList.contains('open');
      const rOpen = document.getElementById('wxRoutePlannerDock')?.classList.contains('open');
      const cOpen = document.getElementById('wxCloudTimelineBar')?.classList.contains('open');
      const apOpen = document.getElementById('wxAirportSidebar')?.classList.contains('open');
      const wls = document.getElementById('weatherLayersSidebar');
      const wlsOpen = wls && !wls.classList.contains('sidebar-collapsed') && wls.offsetWidth > 40;

      if (!this.userVisible || pOpen || sOpen || rOpen) {
        this.wrapEl.classList.add('dock-hidden');
        this.orbEl.style.display = 'none';
        return;
      }

      if (this.minimized) {
        this.wrapEl.classList.add('dock-hidden');
        this.orbEl.style.display = 'inline-flex';
        if (this.customPos) {
          this.orbEl.style.left = this.customPos.left + 'px';
          this.orbEl.style.top = this.customPos.top + 'px';
          this.orbEl.style.right = 'auto';
          this.orbEl.style.bottom = 'auto';
        } else {
          this.orbEl.style.left = 'auto';
          this.orbEl.style.top = 'auto';
          this.orbEl.style.bottom = cOpen ? '106px' : '16px';
          this.orbEl.style.right = apOpen ? '430px' : (wlsOpen ? (wls.offsetWidth + 24) + 'px' : '14px');
        }
        return;
      }

      this.orbEl.style.display = 'none';
      this.wrapEl.classList.remove('dock-hidden');

      if (this.customPos) {
        this.wrapEl.style.left = Math.min(window.innerWidth - 330, this.customPos.left) + 'px';
        this.wrapEl.style.top = Math.min(window.innerHeight - 160, Math.max(52, this.customPos.top)) + 'px';
        this.wrapEl.style.right = 'auto';
        this.wrapEl.style.bottom = 'auto';
      } else {
        this.wrapEl.style.left = 'auto';
        this.wrapEl.style.top = 'auto';
        this.wrapEl.style.bottom = cOpen ? '106px' : '14px';
        this.wrapEl.style.right = apOpen ? '430px' : (wlsOpen ? (wls.offsetWidth + 24) + 'px' : '14px');
      }
    },

    syncDockAvoidance() {
      this.applyVisibilityAndPos();
    },

    init(leafletMap) {
      this.ensureDOM();
      this.syncDockAvoidance();
      // Observe Priority Layers sidebar expand/collapse automatically
      const wls = document.getElementById('weatherLayersSidebar');
      if (wls && typeof MutationObserver !== 'undefined') {
        const obs = new MutationObserver(() => this.syncDockAvoidance());
        obs.observe(wls, { attributes: true, attributeFilter: ['class'] });
      }
      window.addEventListener('resize', () => this.syncDockAvoidance());
      if (leafletMap && !leafletMap._wxWindyDockBound) {
        leafletMap._wxWindyDockBound = true;
        leafletMap.on('moveend zoomend', () => {
          if (this.primaryMode === 'stations') {
            clearTimeout(this._fetchTimer);
            this._fetchTimer = setTimeout(() => this.loadViewportNetworks(), 320);
          }
        });
      }
    }
  };

  function bootDock() {
    if (global.map && typeof global.map.on === 'function') {
      WindyDock.init(global.map);
    } else {
      setTimeout(bootDock, 600);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootDock);
  else bootDock();

  global.WindyBottomDockEngine = WindyDock;
})(window);
