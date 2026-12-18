/**
 * js/deepmindWeatherLabEngine.js
 * Google DeepMind WeatherLab v2 AI Forecasting & Live Bilinear Weather Engine
 *
 * - Never overrides user's selected Leaflet Base Layer (preserves active map tiles)
 * - 120-node Multi-Hour Open-Meteo spatial cube + Bilinear Offscreen Pixel Shader
 * - Marching-Squares MSLP Isobars + real vector Wind Streamlines
 * - Independent Weather & Cyclone timelines so Weather works cleanly when Cyclones OFF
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

  function normalizeProduct(prod) {
    if (prod === 'precip') return 'precipitation_rate';
    if (prod === 'precip_6h' || prod === 'precipitation_6h') return 'precipitation_6h';
    if (prod === 'temp') return 'temperature_2m';
    if (prod === 'wind') return 'wind_speed_10m';
    return prod || 'precipitation_rate';
  }

  function lerpColor(c1, c2, t) {
    const f = Math.max(0, Math.min(1, t));
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * f),
      Math.round(c1[1] + (c2[1] - c1[1]) * f),
      Math.round(c1[2] + (c2[2] - c1[2]) * f),
      Math.round(c1[3] + (c2[3] - c1[3]) * f)
    ];
  }

  function colorForPrecip(mm, is6h) {
    if (is6h) {
      // Google Earth 15-day 6hr Precipitation Accumulation ramp (0.15 mm veil -> 1.2 mm green -> 180 mm deep crimson)
      if (mm < 0.15) return [0, 0, 0, 0];
      if (mm < 1.2)  return lerpColor([5, 46, 22, 70], [16, 185, 129, 175], (mm - 0.15) / 1.05);
      if (mm < 6.0)  return lerpColor([16, 185, 129, 185], [34, 197, 94, 222], (mm - 1.2) / 4.8);
      if (mm < 18.0) return lerpColor([34, 197, 94, 222], [163, 230, 53, 235], (mm - 6.0) / 12.0);
      if (mm < 45.0) return lerpColor([163, 230, 53, 235], [250, 204, 21, 242], (mm - 18.0) / 27.0);
      if (mm < 95.0) return lerpColor([249, 115, 22, 245], [220, 38, 38, 250], (mm - 45.0) / 50.0);
      return [153, 27, 27, 252];
    }
    // Google WeatherLab 1h Total Precipitation ramp (mm/h)
    if (mm < 0.02) return [0, 0, 0, 0];
    if (mm < 0.12) return lerpColor([5, 46, 22, 75], [16, 185, 129, 188], (mm - 0.02) / 0.10);
    if (mm < 0.8)  return lerpColor([16, 185, 129, 195], [34, 197, 94, 224], (mm - 0.12) / 0.68);
    if (mm < 3.0)  return lerpColor([34, 197, 94, 224], [132, 204, 22, 236], (mm - 0.8) / 2.2);
    if (mm < 8.0)  return lerpColor([132, 204, 22, 236], [234, 179, 8, 242], (mm - 3.0) / 5.0);
    if (mm < 18.0) return lerpColor([249, 115, 22, 246], [220, 38, 38, 250], (mm - 8.0) / 10.0);
    return [153, 27, 27, 252];
  }

  function colorForTemp(c, alpha) {
    if (c <= -5)  return [30, 58, 138, alpha];
    if (c <= 5)   return lerpColor([30, 58, 138, alpha], [6, 182, 212, alpha], (c + 5) / 10);
    if (c <= 15)  return lerpColor([6, 182, 212, alpha], [16, 185, 129, alpha], (c - 5) / 10);
    if (c <= 24)  return lerpColor([16, 185, 129, alpha], [163, 230, 53, alpha], (c - 15) / 9);
    if (c <= 31)  return lerpColor([163, 230, 53, alpha], [250, 204, 21, alpha], (c - 24) / 7);
    if (c <= 38)  return lerpColor([250, 204, 21, alpha], [249, 115, 22, alpha], (c - 31) / 7);
    return lerpColor([249, 115, 22, alpha], [220, 38, 38, alpha], Math.min(1, (c - 38) / 8));
  }

  function colorForWind(kt, alpha) {
    if (kt < 4)   return [15, 23, 42, Math.round(alpha * 0.25)];
    if (kt < 12)  return lerpColor([14, 165, 233, Math.round(alpha * 0.65)], [16, 185, 129, alpha], (kt - 4) / 8);
    if (kt < 24)  return lerpColor([16, 185, 129, alpha], [234, 179, 8, alpha], (kt - 12) / 12);
    if (kt < 40)  return lerpColor([234, 179, 8, alpha], [249, 115, 22, alpha], (kt - 24) / 16);
    if (kt < 60)  return lerpColor([249, 115, 22, alpha], [220, 38, 38, alpha], (kt - 40) / 20);
    return [162, 28, 175, alpha];
  }

  function colorForMslp(hPa, alpha) {
    const t = Math.max(0, Math.min(1, (hPa - 990) / 36));
    if (t < 0.4) return lerpColor([124, 58, 237, Math.round(alpha * 0.72)], [59, 130, 246, Math.round(alpha * 0.45)], t / 0.4);
    if (t < 0.65) return lerpColor([59, 130, 246, Math.round(alpha * 0.45)], [20, 184, 166, Math.round(alpha * 0.35)], (t - 0.4) / 0.25);
    return lerpColor([20, 184, 166, Math.round(alpha * 0.35)], [245, 158, 11, Math.round(alpha * 0.55)], (t - 0.65) / 0.35);
  }

  const DeepMindWeatherLabEngine = {
    map: null,
    initialized: false,
    active: false,
    isBihar: false,

    model: 'weathernext3',
    product: 'precipitation_rate',
    currentStorm: '',
    currentFh: 0,
    runtime: '',
    runtimeFormatted: '',

    weatherVisible: true,
    cyclonesVisible: true,
    showStreamlines: true,
    opacity: 0.85,

    showSpaghetti: true,
    showCone: true,
    showBaselines: true,

    isPlaying: false,
    playInterval: null,
    playbackSpeed: 1,
    timeZone: 'IST',

    metaData: null,
    stormData: null,
    weatherGridData: null,
    _gridTimer: null,
    _fetchingGridKey: '',
    _offCanvas: null,
    _offCtx: null,

    cycloneLayerGroup: null,
    precipCanvas: null,
    precipCtx: null,
    streamlineCanvas: null,
    streamlineCtx: null,
    animFrameId: null,
    particles: [],
    numParticles: 650,

    init: function (leafletMap, options) {
      if (this.initialized) return;
      this.map = leafletMap || window.map;
      options = options || {};
      this.isBihar = !!options.isBihar || window.location.pathname.toLowerCase().includes('bihar');
      this.numParticles = this.isBihar ? 420 : 650;

      this.initMapLayers();
      if (window.DeepMindWeatherLabUI) window.DeepMindWeatherLabUI.init(this);

      this.fetchMetaAndStorms();
      this.toggle(false);

      this.initialized = true;
    },

    initMapLayers: function () {
      if (!this.map) return;
      this.cycloneLayerGroup = L.layerGroup();

      // Create dedicated Leaflet panes INSIDE .leaflet-map-pane (above tilePane 200 & maskPane 310, below indiaBorderPane 480 & markers 600)
      if (!this.map.getPane('dmWeatherPane')) {
        const wp = this.map.createPane('dmWeatherPane');
        wp.style.zIndex = 355;
        wp.style.pointerEvents = 'none';
      }
      if (!this.map.getPane('dmStreamlinePane')) {
        const sp = this.map.createPane('dmStreamlinePane');
        sp.style.zIndex = 365;
        sp.style.pointerEvents = 'none';
      }

      const wPane = this.map.getPane('dmWeatherPane') || this.map.getContainer();
      const sPane = this.map.getPane('dmStreamlinePane') || this.map.getContainer();

      if (!this.precipCanvas) {
        this.precipCanvas = document.createElement('canvas');
        this.precipCanvas.className = 'dm-weather-canvas';
        this.precipCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:2;display:none;';
        wPane.appendChild(this.precipCanvas);
        this.precipCtx = this.precipCanvas.getContext('2d');
      }
      if (!this.streamlineCanvas) {
        this.streamlineCanvas = document.createElement('canvas');
        this.streamlineCanvas.className = 'dm-streamlines-canvas';
        this.streamlineCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:3;display:none;';
        sPane.appendChild(this.streamlineCanvas);
        this.streamlineCtx = this.streamlineCanvas.getContext('2d');
      }
      if (!this._offCanvas) {
        this._offCanvas = document.createElement('canvas');
        this._offCtx = this._offCanvas.getContext('2d');
      }

      const syncHandler = () => {
        if (this.active) {
          this.resizeCanvas();
          this.renderAll();
        }
      };
      this.map.on('move zoom zoomend viewreset resize', syncHandler);
      this.map.on('moveend', () => {
        if (this.active && this.weatherVisible) {
          this.ensureGridCoversViewport();
        }
      });

      this.resizeCanvas();
      this.initParticles();
    },

    resizeCanvas: function () {
      if (!this.map) return;
      const size = this.map.getSize();
      const topLeft = this.map.containerPointToLayerPoint([0, 0]);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      [
        [this.precipCanvas, this.precipCtx],
        [this.streamlineCanvas, this.streamlineCtx]
      ].forEach(([canvas, ctx]) => {
        if (!canvas) return;
        if (window.L && L.DomUtil && L.DomUtil.setPosition) {
          L.DomUtil.setPosition(canvas, topLeft);
        }
        canvas.width = Math.max(1, size.x) * dpr;
        canvas.height = Math.max(1, size.y) * dpr;
        canvas.style.width = size.x + 'px';
        canvas.style.height = size.y + 'px';
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.scale(dpr, dpr);
        }
      });
    },

    setOpacity: function (val) {
      this.opacity = Math.max(0.15, Math.min(1.0, parseFloat(val) || 0.85));
      this.drawWeatherField();
    },

    toggle: function (forceState) {
      this.active = (typeof forceState === 'boolean') ? forceState : !this.active;

      const toggleInput = document.getElementById('wlsToggleDeepMind');
      const switchCard = document.getElementById('wlsCardDeepMind');
      if (toggleInput) toggleInput.checked = this.active;
      if (switchCard) switchCard.classList.toggle('dm-active', this.active);

      const ctrls = document.getElementById('gwlControlsDrawer');
      const player = document.getElementById('gwlBottomPlayer');
      const legCard = document.getElementById('gwlLegendCard');
      const crd = document.getElementById('gwlCoordsCapsule');
      const topPills = document.getElementById('gwlTopActions');

      if (this.active) {
        if (this.cycloneLayerGroup && !this.map.hasLayer(this.cycloneLayerGroup)) {
          this.map.addLayer(this.cycloneLayerGroup);
        }
        [ctrls, player, legCard, crd, topPills].forEach(el => {
          if (el) {
            el.classList.add('active');
            el.classList.remove('collapsed');
            el.style.display = 'flex';
          }
        });

        if (this.precipCanvas) this.precipCanvas.style.display = this.weatherVisible ? 'block' : 'none';
        if (this.streamlineCanvas) this.streamlineCanvas.style.display = (this.showStreamlines && this.weatherVisible) ? 'block' : 'none';

        if (!this.stormData) this.fetchMetaAndStorms();
        else this.syncPrioritySidebarSelect();

        if (this.weatherVisible) this.fetchWeatherGrid();

        this.startStreamlineAnimation();
        this.resizeCanvas();
        this.renderAll();

        if (window.DeepMindWeatherLabUI) {
          window.DeepMindWeatherLabUI.syncDockPositions();
          window.DeepMindWeatherLabUI.updatePlayerProgress();
        }
        if (typeof showToast === 'function') {
          showToast('Google Weather Lab Live Parity ON (Basemap Preserved)');
        }
      } else {
        if (this.cycloneLayerGroup && this.map.hasLayer(this.cycloneLayerGroup)) {
          this.map.removeLayer(this.cycloneLayerGroup);
        }
        [ctrls, player, legCard, crd, topPills].forEach(el => {
          if (el) {
            el.classList.remove('active');
            el.classList.add('collapsed');
            el.style.display = 'none';
          }
        });
        const hud = document.getElementById('gwlInspectorHud');
        if (hud) {
          hud.classList.remove('active');
          hud.classList.add('collapsed');
          hud.style.display = 'none';
        }
        if (this.precipCanvas) {
          this.precipCanvas.style.display = 'none';
          if (this.precipCtx) this.precipCtx.clearRect(0, 0, this.precipCanvas.width, this.precipCanvas.height);
        }
        if (this.streamlineCanvas) this.streamlineCanvas.style.display = 'none';
        this.stopStreamlineAnimation();
        this.stopPlay();
      }

      if (window.ActiveLayersMetrics && typeof window.ActiveLayersMetrics.updateAllLayers === 'function') {
        window.ActiveLayersMetrics.updateAllLayers();
      }
    },

    toggleHud: function (force) {
      if (!this.active) this.toggle(true);
      if (window.DeepMindWeatherLabUI) {
        window.DeepMindWeatherLabUI.toggleInspector(force, this.stormData);
      }
    },

    setProduct: function (productId) {
      this.product = normalizeProduct(productId);
      const sel = document.getElementById('dmProductSelect');
      if (sel) sel.value = this.product;
      this.updateSidebarAdvisory();
      if (this.weatherVisible && !this.weatherGridData) this.fetchWeatherGrid();
      this.renderAll();
    },

    setWeatherVisible: function (visible) {
      this.weatherVisible = !!visible;
      if (this.precipCanvas) this.precipCanvas.style.display = this.weatherVisible ? 'block' : 'none';
      if (this.streamlineCanvas) this.streamlineCanvas.style.display = (this.showStreamlines && this.weatherVisible) ? 'block' : 'none';
      if (this.weatherVisible) {
        this.fetchWeatherGrid();
      }
      this.updateSidebarAdvisory();
      this.renderAll();
      if (window.DeepMindWeatherLabUI) window.DeepMindWeatherLabUI.updatePlayerProgress();
    },

    formatTimeStr: function (tsMs, fallbackStr) {
      if (!tsMs) return fallbackStr || 'Live';
      const d = new Date(tsMs);
      if (isNaN(d.getTime())) return fallbackStr || 'Live';
      if (this.timeZone === 'IST') {
        return d.toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
          hour: '2-digit', minute: '2-digit', hour12: false
        }) + ' IST';
      }
      return d.toLocaleString('en-GB', {
        timeZone: 'UTC',
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false
      }) + ' UTC';
    },

    setCyclonesVisible: function (visible) {
      this.cyclonesVisible = !!visible;
      // Snap lead hour cleanly into Weather grid timeline when Cyclones disabled
      if (!this.cyclonesVisible && this.weatherGridData?.timeline_fh?.length) {
        const fhs = this.weatherGridData.timeline_fh;
        if (this.currentFh < fhs[0] || this.currentFh > fhs[fhs.length - 1]) {
          this.currentFh = fhs[0];
        }
      }
      this.updateSidebarTimeBox();
      this.updateSidebarAdvisory();
      this.renderAll();
      if (window.DeepMindWeatherLabUI) window.DeepMindWeatherLabUI.updatePlayerProgress();
    },

    getActiveTimeline: function () {
      // When Cyclones ON & track loaded -> use cyclone track steps
      if (this.cyclonesVisible && this.stormData?.consensus_track?.length) {
        return this.stormData.consensus_track.map(p => ({
          fh: p.fh,
          date: p.date,
          ts_ms: p.ts_ms
        }));
      }
      // Otherwise use multi-hour Weather Grid timeline!
      const wg = this.weatherGridData;
      if (wg?.timeline_fh?.length) {
        return wg.timeline_fh.map((fh, i) => ({
          fh,
          date: wg.valid_dates?.[i] || `+${fh}h`,
          ts_ms: wg.valid_ts_ms?.[i] || (Date.now() + fh * 3600000)
        }));
      }
      // Instant synthetic 120h timeline before network returns
      const baseTs = this.stormData?.runtime_ts_ms || (Math.floor(Date.now() / 3600000) * 3600000);
      const out = [];
      for (let h = 0; h <= 96; h += (h < 24 ? 1 : 3)) {
        const ts = baseTs + h * 3600000;
        const dStr = new Date(ts).toUTCString().replace(':00 GMT', ' UTC');
        out.push({ fh: h, date: dStr, ts_ms: ts });
      }
      return out;
    },

    fetchMetaAndStorms: function () {
      fetch('api/deepmind_weather_relay.php?action=meta')
        .then(r => r.json())
        .then(meta => {
          this.metaData = meta;
          this.runtime = meta.runtime || '';
          this.runtimeFormatted = meta.runtime_formatted || '';
          const initLbl = document.getElementById('gwlInitLabel');
          if (initLbl && meta.runtime_formatted) initLbl.innerText = `Init. ${meta.runtime_formatted}`;
          this.loadStormData(this.currentStorm);
        })
        .catch(() => this.loadStormData(this.currentStorm));
    },

    loadStormData: function (stormId, customInit, flyToStorm) {
      if (stormId) this.currentStorm = stormId;
      const initParam = customInit ? `&init=${customInit}` : '';
      const stormParam = this.currentStorm ? `&storm=${encodeURIComponent(this.currentStorm)}` : '';

      fetch(`api/deepmind_weather_relay.php?action=cyclones${stormParam}${initParam}&region=${this.isBihar ? 'bihar' : 'india'}`)
        .then(r => r.json())
        .then(data => {
          if (!data || data.status !== 'success') return;
          this.stormData = data;
          this.currentStorm = data.storm_id || '';
          const track = data.consensus_track || [];
          if (track.length && this.cyclonesVisible && !track.some(p => p.fh === this.currentFh)) {
            this.currentFh = track[0].fh || 0;
          }

          this.syncPrioritySidebarSelect();
          this.renderAll();

          if (flyToStorm && data.storm_meta?.init_lat && data.storm_meta?.init_lon && this.map) {
            this.map.flyTo([data.storm_meta.init_lat, data.storm_meta.init_lon], 5, { duration: 1.0 });
          }

          if (window.DeepMindWeatherLabUI) {
            window.DeepMindWeatherLabUI.syncActiveStormsList(data.available_storms || []);
            window.DeepMindWeatherLabUI.populateInspector(data);
            window.DeepMindWeatherLabUI.updatePlayerProgress();
            window.DeepMindWeatherLabUI.drawAllCharts();
          }
        })
        .catch(() => {});
    },

    syncPrioritySidebarSelect: function () {
      const data = this.stormData;
      if (!data) return;
      const sel = document.getElementById('dmStormSelect');
      if (sel && Array.isArray(data.available_storms) && data.available_storms.length) {
        sel.innerHTML = data.available_storms.map(st =>
          `<option value="${st.id}" ${st.id === data.storm_id ? 'selected' : ''}>${st.name} (${st.basin} · ${st.cat} · ${st.wind_kt}kt)</option>`
        ).join('');
      }
      const badge = document.getElementById('dmStormBasinBadge');
      if (badge && data.storm_meta) {
        badge.textContent = `${data.storm_meta.category || 'LIVE'} · ${data.storm_meta.current_max_wind_kt || '--'} KT`;
      }
      this.updateSidebarTimeBox();
      this.updateSidebarAdvisory();
    },

    updateSidebarAdvisory: function () {
      const titleEl = document.getElementById('dmAdvisoryTitle');
      const txtEl = document.getElementById('dmAdvisoryText');
      const scaleEl = document.getElementById('dmSidebarDynamicScale');
      const prod = normalizeProduct(this.product);

      if (scaleEl) {
        if (prod === 'temperature_2m') {
          scaleEl.style.background = 'linear-gradient(90deg, #1e3a8a, #06b6d4, #10b981, #facc15, #ef4444)';
        } else if (prod === 'wind_speed_10m') {
          scaleEl.style.background = 'linear-gradient(90deg, #38bdf8, #10b981, #eab308, #f97316, #ef4444)';
        } else if (prod === 'mslp') {
          scaleEl.style.background = 'linear-gradient(90deg, #7c3aed, #3b82f6, #14b8a6, #f59e0b)';
        } else {
          scaleEl.style.background = 'linear-gradient(90deg, #065f46, #10b981, #84cc16, #eab308, #f97316, #ef4444)';
        }
      }

      if (!titleEl || !txtEl) return;
      const m = this.stormData?.storm_meta;
      if (this.cyclonesVisible && m) {
        titleEl.textContent = `${m.name} (${m.status || 'Live'})`;
        txtEl.textContent = `${m.full_name} · Max sustained winds ${m.current_max_wind_kt} kt · Central MSLP ${m.current_central_pressure} hPa.`;
      } else {
        const uiMod = window.DeepMindWeatherLabUI?.activeModel || this.model || 'weathernext3';
        titleEl.textContent = `WEATHER FIELD (${uiMod.toUpperCase()})`;
        txtEl.textContent = `Live bilinear ${prod.replace(/_/g, ' ')} cube loaded (${this.weatherGridData?.points?.length || 396} synoptic nodes). Scrub 15-day timeline.`;
      }
    },

    updateSidebarTimeBox: function () {
      const box = document.getElementById('dmTimeInfoBox');
      if (!box) return;
      const tl = this.getActiveTimeline();
      const cur = tl.find(p => p.fh === this.currentFh) || tl[0] || { fh: this.currentFh, date: 'Live UTC' };
      const m = this.stormData?.storm_meta;

      const uiMod = window.DeepMindWeatherLabUI?.activeModel || this.model || 'weathernext3';
      const tzDate = this.formatTimeStr(cur.ts_ms, cur.date);
      if (this.cyclonesVisible && m) {
        const trPt = this.stormData?.consensus_track?.find(p => p.fh === this.currentFh) || {};
        const windKt = trPt.wind_kt ?? m.current_max_wind_kt ?? '--';
        const windKmh = typeof windKt === 'number' ? Math.round(windKt * 1.852) : '--';
        const cat = trPt.cat ?? m.category ?? 'TC';
        const mslp = trPt.mslp ?? m.current_central_pressure ?? '--';
        box.innerHTML = `
          <div style="font-size:11.5px; font-weight:800; color:#c084fc;">(+${String(this.currentFh).padStart(3, '0')} hr) ${tzDate}</div>
          <div style="font-size:9.5px; color:#94a3b8; margin-top:2px;"><b>Storm:</b> ${m.name} · <b>Cat:</b> ${cat} · <b>Wind:</b> ${windKt}kt (~${windKmh}km/h) · ${mslp}hPa</div>
        `;
      } else {
        box.innerHTML = `
          <div style="font-size:11.5px; font-weight:800; color:#38bdf8;">(+${String(this.currentFh).padStart(3, '0')} hr) ${tzDate}</div>
          <div style="font-size:9.5px; color:#94a3b8; margin-top:2px;"><b>Model:</b> ${uiMod} · <b>Layer:</b> ${normalizeProduct(this.product)} · <b>Nodes:</b> ${this.weatherGridData?.points?.length || 396}</div>
        `;
      }

      const fhBadge = document.getElementById('dmSidebarFhBadge');
      if (fhBadge) fhBadge.textContent = `+${String(this.currentFh).padStart(3, '0')}h`;
      const slider = document.getElementById('dmSidebarSlider');
      if (slider && tl.length) {
        slider.max = String(tl.length - 1);
        const idx = tl.findIndex(p => p.fh === this.currentFh);
        if (idx >= 0) slider.value = String(idx);
      }
    },

    ensureGridCoversViewport: function () {
      if (!this.map || !this.weatherGridData?.bounds) {
        this.scheduleWeatherGridFetch(120);
        return;
      }
      const b = this.map.getBounds();
      const [gS, gN, gW, gE] = this.weatherGridData.bounds;
      // Only refetch if user pans/zooms meaningfully beyond cached cube bounds
      if (b.getSouth() < gS - 3 || b.getNorth() > gN + 3 || b.getWest() < gW - 5 || b.getEast() > gE + 5) {
        this.scheduleWeatherGridFetch(250);
      } else {
        this.drawWeatherField();
      }
    },

    scheduleWeatherGridFetch: function (delayMs) {
      clearTimeout(this._gridTimer);
      this._gridTimer = setTimeout(() => this.fetchWeatherGrid(), delayMs ?? 250);
    },

    fetchWeatherGrid: function (customInit) {
      if (!this.active || !this.weatherVisible || !this.map) return;
      const b = this.map.getBounds();
      // Add comfortable buffer margin so small pans never leave black frame
      const latMin = Math.max(-72, Math.floor((b.getSouth() - 5) * 2) / 2);
      const latMax = Math.min(72, Math.ceil((b.getNorth() + 5) * 2) / 2);
      const lonMin = Math.max(-180, Math.floor((b.getWest() - 8) * 2) / 2);
      const lonMax = Math.min(180, Math.ceil((b.getEast() + 8) * 2) / 2);
      const uiModel = window.DeepMindWeatherLabUI?.activeModel || this.model || 'weathernext3';
      const initParam = customInit || this.runtime ? `&init=${encodeURIComponent(customInit || this.runtime)}` : '';

      const reqKey = `${latMin}_${latMax}_${lonMin}_${lonMax}_${uiModel}_${customInit || this.runtime}`;
      if (this._fetchingGridKey === reqKey) return;
      this._fetchingGridKey = reqKey;

      const url = `api/deepmind_weather_relay.php?action=weather_grid`
        + `&lat_min=${latMin}&lat_max=${latMax}&lon_min=${lonMin}&lon_max=${lonMax}`
        + `&model=${encodeURIComponent(uiModel)}${initParam}`;

      fetch(url)
        .then(r => r.json())
        .then(d => {
          this._fetchingGridKey = '';
          if (d && d.status === 'success' && Array.isArray(d.points) && d.points.length) {
            this.weatherGridData = d;
            if (Array.isArray(d.timeline_fh) && d.timeline_fh.length && !this.cyclonesVisible) {
              const firstFh = d.timeline_fh[0];
              const lastFh = d.timeline_fh[d.timeline_fh.length - 1];
              if (this.currentFh < firstFh || this.currentFh > lastFh) {
                this.currentFh = firstFh;
              }
            }
            this.resizeCanvas();
            this.updateSidebarTimeBox();
            this.updateSidebarAdvisory();
            this.drawWeatherField();
            if (window.DeepMindWeatherLabUI) window.DeepMindWeatherLabUI.updatePlayerProgress();
          }
        })
        .catch(() => { this._fetchingGridKey = ''; });
    },

    _findGridTimeIdx: function (wg) {
      const fhs = wg?.timeline_fh;
      if (!Array.isArray(fhs) || !fhs.length) return 0;
      let best = 0, bestDiff = Infinity;
      for (let i = 0; i < fhs.length; i++) {
        const diff = Math.abs(fhs[i] - this.currentFh);
        if (diff < bestDiff) { bestDiff = diff; best = i; }
      }
      return best;
    },

    _sampleGridAt: function (lat, lon, wg, tIdx, field) {
      const [latMin, latMax, lonMin, lonMax] = wg.bounds;
      const rows = wg.rows || 10, cols = wg.cols || 12;
      if (lat < latMin || lat > latMax || lon < lonMin || lon > lonMax) return null;

      const fy = ((lat - latMin) / Math.max(0.01, latMax - latMin)) * (rows - 1);
      const fx = ((lon - lonMin) / Math.max(0.01, lonMax - lonMin)) * (cols - 1);
      const r0 = Math.max(0, Math.min(rows - 2, Math.floor(fy)));
      const c0 = Math.max(0, Math.min(cols - 2, Math.floor(fx)));
      const ty = Math.max(0, Math.min(1, fy - r0));
      const tx = Math.max(0, Math.min(1, fx - c0));

      const pts = wg.points;
      const v00 = pts[r0 * cols + c0]?.[field]?.[tIdx];
      const v01 = pts[r0 * cols + (c0 + 1)]?.[field]?.[tIdx];
      const v10 = pts[(r0 + 1) * cols + c0]?.[field]?.[tIdx];
      const v11 = pts[(r0 + 1) * cols + (c0 + 1)]?.[field]?.[tIdx];
      if (v00 === undefined || v01 === undefined || v10 === undefined || v11 === undefined) return null;

      const a = v00 + (v01 - v00) * tx;
      const b = v10 + (v11 - v10) * tx;
      return a + (b - a) * ty;
    },

    drawWeatherField: function () {
      const ctx = this.precipCtx;
      const canvas = this.precipCanvas;
      if (!ctx || !canvas || !this.map) return;
      const size = this.map.getSize();
      ctx.clearRect(0, 0, size.x, size.y);
      if (!this.active || !this.weatherVisible) return;

      const wg = this.weatherGridData;
      if (!wg || !wg.points || !wg.points.length) return;

      const prod = normalizeProduct(this.product);
      const uiModel = window.DeepMindWeatherLabUI?.activeModel || this.model;
      const is6hAccum = (prod === 'precipitation_6h') || (prod === 'precipitation_rate' && uiModel === 'weathernext2');
      const precipField = is6hAccum ? 'p6' : 'p1';
      const dataField = (prod === 'precipitation_rate' || prod === 'precipitation_6h') ? precipField
        : (prod === 'temperature_2m') ? 't'
        : (prod === 'wind_speed_10m') ? 'w' : 'm';

      const tIdx = this._findGridTimeIdx(wg);
      const offW = 320, offH = 220;
      this._offCanvas.width = offW;
      this._offCanvas.height = offH;
      const img = this._offCtx.createImageData(offW, offH);
      const data = img.data;
      const alphaMax = Math.round(this.opacity * 220);

      // Precompute Mercator row/col lat/lon look-ups for geometric exactness
      const lats = new Float32Array(offH);
      const lons = new Float32Array(offW);
      for (let gy = 0; gy < offH; gy++) {
        lats[gy] = this.map.containerPointToLatLng([0, (gy / (offH - 1)) * size.y]).lat;
      }
      for (let gx = 0; gx < offW; gx++) {
        lons[gx] = this.map.containerPointToLatLng([(gx / (offW - 1)) * size.x, 0]).lng;
      }

      const [latMin, latMax, lonMin, lonMax] = wg.bounds;
      const rows = wg.rows || 10, cols = wg.cols || 12;
      const pts = wg.points;

      for (let gy = 0; gy < offH; gy++) {
        const lat = lats[gy];
        if (lat < latMin || lat > latMax) continue;
        const fy = ((lat - latMin) / (latMax - latMin)) * (rows - 1);
        const r0 = Math.max(0, Math.min(rows - 2, Math.floor(fy)));
        const ty = Math.max(0, Math.min(1, fy - r0));

        for (let gx = 0; gx < offW; gx++) {
          let lon = lons[gx];
          // Handle wrapped Leaflet world longitudes gracefully
          while (lon > 180) lon -= 360;
          while (lon < -180) lon += 360;
          if (lon < lonMin || lon > lonMax) continue;

          const fx = ((lon - lonMin) / (lonMax - lonMin)) * (cols - 1);
          const c0 = Math.max(0, Math.min(cols - 2, Math.floor(fx)));
          const tx = Math.max(0, Math.min(1, fx - c0));

          const v00 = pts[r0 * cols + c0]?.[dataField]?.[tIdx] ?? 0;
          const v01 = pts[r0 * cols + c0 + 1]?.[dataField]?.[tIdx] ?? 0;
          const v10 = pts[(r0 + 1) * cols + c0]?.[dataField]?.[tIdx] ?? 0;
          const v11 = pts[(r0 + 1) * cols + c0 + 1]?.[dataField]?.[tIdx] ?? 0;
          const val = (v00 + (v01 - v00) * tx) * (1 - ty) + (v10 + (v11 - v10) * tx) * ty;

          let rgba;
          if (prod === 'precipitation_rate' || prod === 'precipitation_6h') {
            rgba = colorForPrecip(val, is6hAccum);
            rgba[3] = Math.round(rgba[3] * this.opacity);
          } else if (prod === 'temperature_2m') {
            rgba = colorForTemp(val, Math.round(alphaMax * 0.72));
          } else if (prod === 'wind_speed_10m') {
            rgba = colorForWind(val, Math.round(alphaMax * 0.72));
          } else {
            rgba = colorForMslp(val, Math.round(alphaMax * 0.52));
          }

          const pIdx = (gy * offW + gx) * 4;
          data[pIdx]     = rgba[0];
          data[pIdx + 1] = rgba[1];
          data[pIdx + 2] = rgba[2];
          data[pIdx + 3] = rgba[3];
        }
      }

      this._offCtx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this._offCanvas, 0, 0, size.x, size.y);
      ctx.restore();

      // Overlay crisp MSLP Isobars when MSLP layer active
      if (prod === 'mslp') {
        this.drawMslpIsobars(ctx, wg, tIdx, size);
      }
    },

    drawMslpIsobars: function (ctx, wg, tIdx, size) {
      const [latMin, latMax, lonMin, lonMax] = wg.bounds;
      const cols = 42, rows = 30;
      const cellW = size.x / (cols - 1), cellH = size.y / (rows - 1);
      const grid = [];
      for (let r = 0; r < rows; r++) {
        grid[r] = [];
        for (let c = 0; c < cols; c++) {
          const ll = this.map.containerPointToLatLng([c * cellW, r * cellH]);
          let lon = ll.lng;
          while (lon > 180) lon -= 360; while (lon < -180) lon += 360;
          grid[r][c] = this._sampleGridAt(ll.lat, lon, wg, tIdx, 'm') ?? 1012;
        }
      }

      ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
      ctx.lineWidth = 1.2;
      for (let iso = 988; iso <= 1032; iso += 4) {
        ctx.beginPath();
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const v0 = grid[r][c], v1 = grid[r][c + 1], v2 = grid[r + 1][c + 1], v3 = grid[r + 1][c];
            const pts = [];
            const checkEdge = (va, vb, x1, y1, x2, y2) => {
              if ((va < iso && vb >= iso) || (vb < iso && va >= iso)) {
                const f = (iso - va) / ((vb - va) || 1);
                pts.push([x1 + f * (x2 - x1), y1 + f * (y2 - y1)]);
              }
            };
            const x0 = c * cellW, y0 = r * cellH;
            checkEdge(v0, v1, x0, y0, x0 + cellW, y0);
            checkEdge(v1, v2, x0 + cellW, y0, x0 + cellW, y0 + cellH);
            checkEdge(v2, v3, x0 + cellW, y0 + cellH, x0, y0 + cellH);
            checkEdge(v3, v0, x0, y0 + cellH, x0, y0);
            if (pts.length >= 2) {
              ctx.moveTo(pts[0][0], pts[0][1]);
              ctx.lineTo(pts[1][0], pts[1][1]);
            }
          }
        }
        ctx.stroke();
      }
    },

    renderAll: function () {
      if (!this.active || !this.map) return;

      this.drawWeatherField();

      if (!this.cycloneLayerGroup) return;
      this.cycloneLayerGroup.clearLayers();
      if (!this.cyclonesVisible || !this.stormData) return;

      const ui = window.DeepMindWeatherLabUI;
      const checkedModels = ui ? ui.checkedCycloneModels : new Set(['observed', 'weathernext_cyclones', 'wn3_r0', 'wn2_r2', 'ecmwf_ens', 'ecmwf_hres']);
      const checkedLayers = ui ? ui.checkedCycloneLayers : new Set(['ensemble_markers', 'tracks', 'ensemble_tracks', 'cones']);
      const useWindColor = checkedLayers.has('wind_speed');

      if (checkedLayers.has('cones') && this.showCone && this.stormData.cone_of_uncertainty?.length > 2) {
        L.polygon(this.stormData.cone_of_uncertainty, {
          color: '#3b82f6', weight: 1.2, dashArray: '4, 4', fillColor: '#1d4ed8', fillOpacity: 0.14
        }).addTo(this.cycloneLayerGroup);
      }

      const obs = this.stormData.observed_track || [];
      if (checkedModels.has('observed') && checkedLayers.has('tracks') && obs.length >= 2) {
        L.polyline(obs.map(p => [p.lat, p.lon]), { color: MODEL_COLORS.observed, weight: 3, opacity: 0.9 }).addTo(this.cycloneLayerGroup);
      }

      const modelsMap = this.stormData.models || {};
      Object.keys(modelsMap).forEach(mKey => {
        if (!checkedModels.has(mKey)) return;
        const mObj = modelsMap[mKey];
        const col = MODEL_COLORS[mKey] || '#38bdf8';

        if (checkedLayers.has('ensemble_tracks') && this.showSpaghetti && Array.isArray(mObj.ensembles)) {
          mObj.ensembles.forEach(mem => {
            if (mem.length < 2) return;
            L.polyline(mem.map(p => [p.lat, p.lon]), { color: col, weight: 1.1, opacity: 0.34, smoothFactor: 1.2 }).addTo(this.cycloneLayerGroup);
          });
        }

        if (checkedLayers.has('ensemble_markers') && Array.isArray(mObj.ensembles)) {
          mObj.ensembles.forEach(mem => {
            const pt = mem.find(p => p.fh === this.currentFh) || mem[0];
            if (!pt) return;
            L.circleMarker([pt.lat, pt.lon], { radius: 2.5, color: col, fillColor: col, fillOpacity: 0.72, weight: 0.5 }).addTo(this.cycloneLayerGroup);
          });
        }

        const det = mObj.deterministic || [];
        if (checkedLayers.has('tracks') && det.length >= 2) {
          if (useWindColor) {
            for (let i = 0; i < det.length - 1; i++) {
              L.polyline([[det[i].lat, det[i].lon], [det[i + 1].lat, det[i + 1].lon]], {
                color: this.getIntensityColor(det[i].wind_kt), weight: 3.4, opacity: 0.95
              }).addTo(this.cycloneLayerGroup);
            }
          } else {
            L.polyline(det.map(p => [p.lat, p.lon]), {
              color: col, weight: mKey === 'weathernext_cyclones' ? 3 : 2, dashArray: mKey === 'ecmwf_hres' ? '5,4' : null, opacity: 0.92
            }).addTo(this.cycloneLayerGroup);
          }
        }
      });

      const consTrack = this.stormData.consensus_track || [];
      const curPt = consTrack.find(p => p.fh === this.currentFh) || consTrack[0];
      const meta = this.stormData.storm_meta || {};
      if (curPt) {
        const rankTxt = curPt.rank >= 1 ? String(curPt.rank) : (curPt.wind_kt >= 34 ? 'TS' : 'L');
        const colBg = this.getIntensityColor(curPt.wind_kt);
        const glyph = L.divIcon({
          className: 'gwl-cyclone-glyph',
          html: `<div style="width:26px;height:26px;border-radius:50%;background:${colBg};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:900;box-shadow:0 0 14px rgba(0,0,0,0.65);cursor:pointer;">${rankTxt}</div>`,
          iconSize: [26, 26], iconAnchor: [13, 13]
        });
        const eyeMarker = L.marker([curPt.lat, curPt.lon], { icon: glyph, zIndexOffset: 1000 });
        eyeMarker.bindTooltip(`${meta.name || 'Storm'} · ${curPt.cat} (${curPt.wind_kt} kt · ${curPt.mslp} hPa) · ${curPt.date}`);
        eyeMarker.on('click', () => {
          if (window.DeepMindWeatherLabUI) window.DeepMindWeatherLabUI.toggleInspector(true, this.stormData);
        });
        eyeMarker.addTo(this.cycloneLayerGroup);
      }

      (this.stormData.available_storms || []).forEach(st => {
        if (st.id === this.stormData.storm_id || !st.lat || !st.lon) return;
        const rTxt = st.rank >= 1 ? String(st.rank) : (st.wind_kt >= 34 ? 'TS' : 'L');
        const gIcon = L.divIcon({
          className: 'gwl-cyclone-glyph',
          html: `<div style="width:22px;height:22px;border-radius:50%;background:#1d4ed8;border:2px solid #93c5fd;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:900;box-shadow:0 0 10px rgba(0,0,0,0.55);cursor:pointer;">${rTxt}</div>`,
          iconSize: [22, 22], iconAnchor: [11, 11]
        });
        const m = L.marker([st.lat, st.lon], { icon: gIcon, zIndexOffset: 750 });
        m.bindTooltip(`<b>${st.name}</b> (${st.basin}) · ${st.cat} · ${st.wind_kt} kt — Click to inspect`);
        m.on('click', () => {
          this.loadStormData(st.id, null, false);
          if (window.DeepMindWeatherLabUI) window.DeepMindWeatherLabUI.toggleInspector(true);
        });
        m.addTo(this.cycloneLayerGroup);
      });
    },

    getIntensityColor: function (windKt) {
      if (windKt >= 137) return '#a21caf';
      if (windKt >= 113) return '#b91c1c';
      if (windKt >= 96)  return '#dc2626';
      if (windKt >= 83)  return '#ea580c';
      if (windKt >= 64)  return '#ca8a04';
      if (windKt >= 34)  return '#16a34a';
      return '#2563eb';
    },

    initParticles: function () {
      this.particles = [];
      const w = this.streamlineCanvas ? this.streamlineCanvas.width : 800;
      const h = this.streamlineCanvas ? this.streamlineCanvas.height : 600;
      for (let i = 0; i < this.numParticles; i++) {
        this.particles.push({
          x: Math.random() * w, y: Math.random() * h,
          age: Math.floor(Math.random() * 70), maxAge: 55 + Math.floor(Math.random() * 55),
          speed: 0.7 + Math.random() * 1.1
        });
      }
    },

    startStreamlineAnimation: function () {
      if (this.animFrameId) return;
      const loop = () => {
        if (!this.active) { this.animFrameId = null; return; }
        this.drawStreamlines();
        this.animFrameId = requestAnimationFrame(loop);
      };
      this.animFrameId = requestAnimationFrame(loop);
    },

    stopStreamlineAnimation: function () {
      if (this.animFrameId) { cancelAnimationFrame(this.animFrameId); this.animFrameId = null; }
      if (this.streamlineCtx && this.streamlineCanvas) {
        this.streamlineCtx.clearRect(0, 0, this.streamlineCanvas.width, this.streamlineCanvas.height);
      }
    },

    drawStreamlines: function () {
      const ctx = this.streamlineCtx;
      const canvas = this.streamlineCanvas;
      if (!ctx || !canvas || !this.map) return;
      const size = this.map.getSize();
      ctx.clearRect(0, 0, size.x, size.y);
      if (!this.showStreamlines || !this.weatherVisible) return;

      const wg = this.weatherGridData;
      const tIdx = wg ? this._findGridTimeIdx(wg) : 0;

      let stormPx = null;
      if (this.cyclonesVisible && this.stormData?.consensus_track?.length) {
        const cur = this.stormData.consensus_track.find(p => p.fh === this.currentFh) || this.stormData.consensus_track[0];
        if (cur) stormPx = this.map.latLngToContainerPoint([cur.lat, cur.lon]);
      }

      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        let vx = 1.1, vy = 0.15;

        // Sample true live wind vector from 120-node Open-Meteo cube!
        if (wg && wg.points?.length) {
          const ll = this.map.containerPointToLatLng([p.x, p.y]);
          let lon = ll.lng;
          while (lon > 180) lon -= 360; while (lon < -180) lon += 360;
          const ws = this._sampleGridAt(ll.lat, lon, wg, tIdx, 'w');
          const wd = this._sampleGridAt(ll.lat, lon, wg, tIdx, 'wd');
          if (ws !== null && wd !== null) {
            const rad = (wd * Math.PI) / 180;
            const scale = Math.min(3.5, Math.max(0.45, ws / 10));
            // Meteorological FROM dir -> flow vector
            vx = -Math.sin(rad) * scale;
            vy =  Math.cos(rad) * scale;
          }
        }

        if (stormPx) {
          const dx = p.x - stormPx.x, dy = p.y - stormPx.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 260) {
            const factor = Math.min(1.0, 120 / Math.max(25, dist));
            const lat = this.stormData?.storm_meta?.init_lat ?? 15;
            const sign = lat >= 0 ? -1 : 1;
            const angle = Math.atan2(dy, dx) + sign * (Math.PI / 2 - 0.16);
            vx = Math.cos(angle) * 2.9 * factor;
            vy = Math.sin(angle) * 2.9 * factor;
          }
        }

        const nx = p.x + vx * p.speed, ny = p.y + vy * p.speed;
        ctx.strokeStyle = Math.hypot(vx, vy) > 2.2 ? 'rgba(251, 146, 60, 0.78)' : 'rgba(186, 230, 253, 0.45)';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny); ctx.stroke();

        p.x = nx; p.y = ny; p.age++;
        if (p.age > p.maxAge || p.x < 0 || p.x > size.x || p.y < 0 || p.y > size.y) {
          p.x = Math.random() * size.x; p.y = Math.random() * size.y; p.age = 0;
        }
      }
    },

    stepFrame: function (delta) {
      const tl = this.getActiveTimeline();
      if (!tl.length) return;
      let curIdx = tl.findIndex(p => p.fh >= this.currentFh);
      if (curIdx === -1) curIdx = 0;
      const nextIdx = Math.max(0, Math.min(tl.length - 1, curIdx + delta));
      this.jumpToFh(tl[nextIdx].fh);
    },

    jumpToFh: function (fh) {
      this.currentFh = parseInt(fh, 10) || 0;
      this.renderAll();
      this.updateSidebarTimeBox();
      if (window.DeepMindWeatherLabUI) {
        window.DeepMindWeatherLabUI.updatePlayerProgress();
        window.DeepMindWeatherLabUI.drawAllCharts();
      }
    },

    setSpeed: function (spd, btn) {
      this.playbackSpeed = spd || 1;
      document.querySelectorAll('.dm-speed-pill').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      if (this.isPlaying) { this.stopPlay(); this.startPlay(); }
    },

    togglePlay: function () {
      if (this.isPlaying) this.stopPlay();
      else this.startPlay();
    },

    startPlay: function () {
      this.isPlaying = true;
      const ms = Math.max(220, Math.round(800 / (this.playbackSpeed || 1)));
      this.playInterval = setInterval(() => {
        const tl = this.getActiveTimeline();
        if (!tl.length) return;
        let curIdx = tl.findIndex(p => p.fh >= this.currentFh);
        if (curIdx === -1 || curIdx >= tl.length - 1) curIdx = 0;
        else curIdx++;
        this.jumpToFh(tl[curIdx].fh);
      }, ms);
    },

    stopPlay: function () {
      this.isPlaying = false;
      if (this.playInterval) { clearInterval(this.playInterval); this.playInterval = null; }
    }
  };

  window.DeepMindWeatherLabEngine = DeepMindWeatherLabEngine;
})(window, document);
