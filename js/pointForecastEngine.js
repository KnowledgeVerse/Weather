/**
 * js/pointForecastEngine.js (V2 - Windy Deep Parity)
 * Bottom Point Forecast Dock, Adaptive Height, Multi-Model Wind & Compare,
 * About Location (Dusk + DEM vs Model Elevation) & Sounding Sidebar Launcher.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'wx_point_fcst_settings_v2';
  const MODELS = [
    { id: 'best_match',    label: 'Best Match (Seamless)', maxDays: 16, res: '9–11 km' },
    { id: 'ecmwf_ifs025',  label: 'ECMWF IFS',             maxDays: 10, res: '9 km' },
    { id: 'gfs_seamless',  label: 'NOAA GFS',              maxDays: 16, res: '22 km' },
    { id: 'icon_seamless', label: 'DWD ICON',              maxDays: 7,  res: '13 km' },
    { id: 'gem_seamless',  label: 'CMC GEM',               maxDays: 10, res: '15 km' },
    { id: 'jma_seamless',  label: 'JMA MSM/GSM',           maxDays: 7,  res: '20 km' }
  ];

  function toDMS(deg, isLat) {
    const abs = Math.abs(deg);
    const d = Math.floor(abs);
    const mFloat = (abs - d) * 60;
    const m = Math.floor(mFloat);
    const s = Math.round((mFloat - m) * 60);
    const hemi = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
    return `${hemi}${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}"`;
  }

  function formatIsoClock(isoStr) {
    if (!isoStr || !isoStr.includes('T')) return '--:--';
    const [hh, mm] = isoStr.split('T')[1].split(':').map(n => parseInt(n, 10));
    const ampm = hh >= 12 ? 'PM' : 'AM';
    const h12 = (hh % 12) || 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          defaultTab: parsed.defaultTab || 'basic',
          defaultModel: parsed.defaultModel || 'best_match',
          stepHours: parsed.stepHours === 1 ? 1 : 3,
          horizonDays: parsed.horizonDays || 16,
          units: {
            temp: parsed.units?.temp || 'C',
            wind: parsed.units?.wind || 'kt',
            rain: parsed.units?.rain || 'mm'
          },
          pinnedModels: Array.isArray(parsed.pinnedModels) ? parsed.pinnedModels : [],
          hiddenModels: Array.isArray(parsed.hiddenModels) ? parsed.hiddenModels : []
        };
      }
    } catch (e) {}
    return {
      defaultTab: 'basic',
      defaultModel: 'best_match',
      stepHours: 3,
      horizonDays: 16,
      units: { temp: 'C', wind: 'kt', rain: 'mm' },
      pinnedModels: [],
      hiddenModels: []
    };
  }

  const Engine = {
    initialized: false,
    isOpen: false,
    pickMode: true, // Default ON with green ring; 1st map click asks "Forecast for this location"
    confirmedSession: false,
    askPopup: null,
    customHeightPx: null,
    lat: 25.659,
    lon: 85.443,
    placeName: 'Selected Point',
    settings: loadSettings(),
    activeTab: 'basic',
    activeModel: 'best_match',
    stepHours: 3,
    horizonDays: 16,
    compareMode: 'basic',
    compareDays: 16,
    compareStep: 3,

    forecastData: null,
    airgramData: null,
    aqiData: null,
    marineData: null,
    compareData: null,
    locationMeta: null,
    lastRenderMeta: null,
    pinMarker: null,
    selectedStation: null,
    resolvedStation: null,

    saveSettings() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch (e) {}
    },

    ensureDOM() {
      if (this.initialized && document.getElementById('wxPointForecastDock')) return;
      this.initialized = true;

      const dock = document.createElement('div');
      dock.id = 'wxPointForecastDock';
      dock.className = 'tab-basic';
      dock.innerHTML = `
        <div class="wxpf-resize-handle" id="wxpfResizeHandle" title="Drag up/down to resize dock height"></div>
        <div class="wxpf-header">
          <div class="wxpf-loc-badge">
            <i class="fas fa-location-dot"></i>
            <span id="wxpfPlaceTitle">Loading location...</span>
            <span class="wxpf-coords-pill" id="wxpfCoordsPill">--</span>
          </div>
          <div class="wxpf-header-actions">
            <span id="wxpfHeaderStationBtns" style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;"></span>
            <div class="wxpf-player-bar" id="wxpfPlayerBar" title="Forecast Timeline Player — Plays dotted cursor across days & syncs map layers">
              <button type="button" class="wxpf-play-btn" id="wxpfPlayPrevBtn" title="Previous step"><i class="fas fa-backward-step"></i></button>
              <button type="button" class="wxpf-play-btn" id="wxpfPlayToggleBtn" title="Play / Pause day-by-day forecast"><i class="fas fa-play" id="wxpfPlayIcon"></i></button>
              <button type="button" class="wxpf-play-btn" id="wxpfPlayNextBtn" title="Next step"><i class="fas fa-forward-step"></i></button>
              <button type="button" class="wxpf-play-spd" id="wxpfPlaySpeedBtn" title="Cycle playback speed">1x</button>
              <span class="wxpf-play-time" id="wxpfPlayTimeBadge">--</span>
            </div>
            <button type="button" class="wxpf-btn-sounding-hdr" id="wxpfHdrSoundingBtn" title="Open Right-Side Skew-T / Sounding Forecast Sidebar">
              <i class="fas fa-chart-line"></i> Sounding / Skew-T
            </button>
            <button type="button" class="wxpf-btn-compare" id="wxpfOpenCompareBtn" title="Compare all weather models side-by-side">
              <i class="fas fa-columns"></i> Compare Forecasts
            </button>
            <button type="button" class="wxpf-close-btn" id="wxpfCloseDockBtn" title="Close Point Forecast">
              <i class="fas fa-times"></i>
            </button>
          </div>
        </div>

        <div class="wxpf-body" id="wxpfDockBody">
          <div class="wxpf-main-scroll-area">
            <div class="wxpf-row-labels" id="wxpfRowLabels"></div>
            <div class="wxpf-timeline-scroll" id="wxpfTimelineScroll">
              <div class="wxpf-canvas-wrap" id="wxpfCanvasWrap">
                <canvas id="wxpfMainCanvas"></canvas>
                <canvas id="wxpfCursorOverlay"></canvas>
              </div>
            </div>
            <button type="button" class="wxpf-horizon-pill" id="wxpfHorizonToggleBtn" title="Toggle 5 days / Max available days">
              <span id="wxpfHorizonLabel">16 days forecast</span>
              <i class="fas fa-chevron-right"></i>
            </button>
          </div>

          <div class="wxpf-about-panel" id="wxpfAboutPanel">
            <div>
              <div class="wxpf-about-title">
                <span>About location</span>
                <i class="fas fa-compass" style="color:#38bdf8;"></i>
              </div>
              <div id="wxpfAboutContent">
                <div class="wxpf-about-row"><span>Coordinates</span><b>--</b></div>
              </div>
            </div>

            <button type="button" class="wxpf-sounding-card-btn" id="wxpfSideSoundingBtn" title="Display upper-air Skew-T sounding forecast in right sidebar">
              <i class="fas fa-chart-bar"></i>
              <div>
                <div class="sc-title">Sounding / Skew-T forecast</div>
                <div class="sc-sub">Display upper-air profile &amp; radiosondes</div>
              </div>
            </button>
          </div>
        </div>

        <div class="wxpf-settings-drawer" id="wxpfSettingsDrawer">
          <div class="wxpf-setting-item">
            <span>Always open as:</span>
            <select id="wxpfSetDefaultTab">
              <option value="basic">Basic</option>
              <option value="meteogram">Meteogram</option>
              <option value="wind">Wind</option>
              <option value="aqi">Pollen &amp; Air Quality</option>
              <option value="airgram">Airgram</option>
            </select>
          </div>
          <div class="wxpf-setting-item">
            <span>Default model:</span>
            <select id="wxpfSetDefaultModel">
              ${MODELS.map(m => `<option value="${m.id}">${m.label}</option>`).join('')}
            </select>
          </div>
          <div class="wxpf-setting-item">
            <span>Step:</span>
            <select id="wxpfSetStep">
              <option value="3">3h</option>
              <option value="1">1h</option>
            </select>
          </div>
          <div class="wxpf-setting-item">
            <span>Temp:</span>
            <select id="wxpfSetUnitTemp">
              <option value="C">°C</option>
              <option value="F">°F</option>
            </select>
          </div>
          <div class="wxpf-setting-item">
            <span>Wind:</span>
            <select id="wxpfSetUnitWind">
              <option value="kt">kt</option>
              <option value="kmh">km/h</option>
              <option value="ms">m/s</option>
            </select>
          </div>
          <div class="wxpf-setting-item">
            <span>Rain:</span>
            <select id="wxpfSetUnitRain">
              <option value="mm">mm</option>
              <option value="in">in</option>
            </select>
          </div>
        </div>

        <div class="wxpf-footer-bar">
          <button type="button" class="wxpf-step-toggle" id="wxpfStepBtn" title="Switch between 3-hour and 1-hour forecast steps">
            <i class="fas fa-clock"></i> <span id="wxpfStepLabel">3h forecast</span>
          </button>

          <button type="button" class="wxpf-tab-btn active" data-tab="basic"><i class="fas fa-sun"></i> Basic</button>
          <button type="button" class="wxpf-tab-btn" data-tab="waves" id="wxpfTabWaves" style="display:none;"><i class="fas fa-water"></i> Waves &amp; Tides</button>
          <button type="button" class="wxpf-tab-btn" data-tab="meteogram"><i class="fas fa-chart-area"></i> Meteogram</button>
          <button type="button" class="wxpf-tab-btn" data-tab="wind"><i class="fas fa-wind"></i> Wind</button>
          <button type="button" class="wxpf-tab-btn" data-tab="aqi"><i class="fas fa-leaf"></i> Pollen &amp; Air Quality</button>
          <button type="button" class="wxpf-tab-btn" data-tab="airgram"><i class="fas fa-layer-group"></i> Airgram</button>

          <div class="wxpf-source-wrap">
            <select class="wxpf-source-select" id="wxpfSourceSelect" title="Select NWP Forecast Model">
              ${MODELS.map(m => `<option value="${m.id}">Source: ${m.label}</option>`).join('')}
            </select>
            <span id="wxpfCamsSourceTag" style="display:none; font-size:11px; font-weight:700; color:#fde68a; background:rgba(0,0,0,0.3); padding:4px 10px; border-radius:7px; border:1px solid rgba(255,255,255,0.2);">Source: CAMS</span>
          </div>

          <button type="button" class="wxpf-settings-btn" id="wxpfSettingsToggleBtn">
            <i class="fas fa-cog"></i> Settings for location fcst.
          </button>
        </div>
      `;
      document.body.appendChild(dock);

      const tip = document.createElement('div');
      tip.id = 'wxpfHoverTooltip';
      document.body.appendChild(tip);

      const cmp = document.createElement('div');
      cmp.id = 'wxCompareModal';
      cmp.innerHTML = `
        <div class="wxcmp-header">
          <div class="wxcmp-top">
            <div class="wxcmp-title">
              <i class="fas fa-columns" style="color:#f97316;"></i>
              <span>Compare forecasts: <span id="wxcmpPlaceName">--</span></span>
            </div>
            <button type="button" class="wxpf-close-btn" id="wxcmpCloseBtn" title="Close Compare">
              <i class="fas fa-times"></i>
            </button>
          </div>
          <div class="wxcmp-controls">
            <div class="wxcmp-pill-group">
              <button type="button" class="wxcmp-pill active" id="wxcmpTabBasic"><i class="fas fa-sun"></i> Basic</button>
              <button type="button" class="wxcmp-pill" id="wxcmpTabClouds"><i class="fas fa-cloud-rain"></i> Clouds, Rain</button>
            </div>
            <div class="wxcmp-pill-group">
              <button type="button" class="wxcmp-pill" id="wxcmpDays5">5 days</button>
              <button type="button" class="wxcmp-pill active" id="wxcmpDaysMax">Max (10–16 days)</button>
            </div>
            <div class="wxcmp-pill-group">
              <button type="button" class="wxcmp-pill active" id="wxcmpStep3">3h forecast</button>
              <button type="button" class="wxcmp-pill" id="wxcmpStep1">1h forecast</button>
            </div>
            <button type="button" class="wxcmp-pill" id="wxcmpResetHiddenBtn" style="background:rgba(56,189,248,0.14); color:#38bdf8; display:none;">
              Show hidden models
            </button>
          </div>
        </div>
        <div class="wxcmp-body" id="wxcmpBody"></div>
      `;
      document.body.appendChild(cmp);

      this.bindEvents();
    },

    bindEvents() {
      document.getElementById('wxpfCloseDockBtn').onclick = () => this.close();
      document.getElementById('wxpfOpenCompareBtn').onclick = () => this.openCompare();
      document.getElementById('wxcmpCloseBtn').onclick = () => this.closeCompare();

      const openSounding = () => {
        if (global.PointSoundingSidebar) {
          global.PointSoundingSidebar.open(this.lat, this.lon, {
            placeName: this.placeName,
            model: this.activeModel,
            demElev: this.forecastData?.elevation,
            modelElev: this.forecastData?.model_elevation
          });
        }
      };
      document.getElementById('wxpfSideSoundingBtn').onclick = openSounding;
      document.getElementById('wxpfHdrSoundingBtn').onclick = openSounding;

      // Vertical drag-resize handle
      const rHandle = document.getElementById('wxpfResizeHandle');
      const dockBody = document.getElementById('wxpfDockBody');
      let resizing = false, startY = 0, startH = 300;
      rHandle.addEventListener('mousedown', (e) => {
        resizing = true;
        startY = e.clientY;
        startH = dockBody.offsetHeight;
        document.body.style.cursor = 'ns-resize';
      });
      window.addEventListener('mousemove', (e) => {
        if (!resizing) return;
        const newH = Math.max(230, Math.min(window.innerHeight * 0.68, startH + (startY - e.clientY)));
        this.customHeightPx = Math.round(newH);
        dockBody.style.height = this.customHeightPx + 'px';
      });
      window.addEventListener('mouseup', () => {
        if (resizing) {
          resizing = false;
          document.body.style.cursor = '';
          if (global.NearestStationsEngine) global.NearestStationsEngine.updatePillPosition(this.isOpen);
        }
      });

      document.getElementById('wxpfStepBtn').onclick = () => {
        this.stepHours = this.stepHours === 3 ? 1 : 3;
        this.syncHeaderControls();
        this.renderActiveTab();
      };

      document.getElementById('wxpfHorizonToggleBtn').onclick = () => {
        const mMeta = MODELS.find(m => m.id === this.activeModel) || MODELS[0];
        this.horizonDays = this.horizonDays > 5 ? 5 : mMeta.maxDays;
        this.syncHeaderControls();
        this.renderActiveTab();
      };

      document.querySelectorAll('#wxPointForecastDock .wxpf-tab-btn').forEach(btn => {
        btn.onclick = () => {
          this.activeTab = btn.getAttribute('data-tab');
          this.customHeightPx = null; // reset to optimal adaptive height for tab
          document.getElementById('wxpfDockBody').style.height = '';
          this.syncTabButtons();
          this.renderActiveTab();
        };
      });

      document.getElementById('wxpfSourceSelect').onchange = (e) => {
        this.activeModel = e.target.value;
        const mMeta = MODELS.find(m => m.id === this.activeModel) || MODELS[0];
        this.horizonDays = Math.min(this.horizonDays, mMeta.maxDays);
        if (this.horizonDays <= 5 && mMeta.maxDays > 5) this.horizonDays = mMeta.maxDays;
        this.airgramData = null;
        this.fetchMainForecast();
      };

      document.getElementById('wxpfSettingsToggleBtn').onclick = () => {
        document.getElementById('wxpfSettingsDrawer').classList.toggle('open');
      };

      const bindSet = (id, fn) => {
        const el = document.getElementById(id);
        if (el) el.onchange = () => { fn(el.value); this.saveSettings(); this.renderActiveTab(); };
      };
      bindSet('wxpfSetDefaultTab', v => { this.settings.defaultTab = v; });
      bindSet('wxpfSetDefaultModel', v => {
        this.settings.defaultModel = v;
        this.activeModel = v;
        document.getElementById('wxpfSourceSelect').value = v;
        this.fetchMainForecast();
      });
      bindSet('wxpfSetStep', v => {
        this.settings.stepHours = parseInt(v, 10) || 3;
        this.stepHours = this.settings.stepHours;
        this.syncHeaderControls();
      });
      bindSet('wxpfSetUnitTemp', v => { this.settings.units.temp = v; });
      bindSet('wxpfSetUnitWind', v => { this.settings.units.wind = v; });
      bindSet('wxpfSetUnitRain', v => { this.settings.units.rain = v; });

      // Compare controls
      document.getElementById('wxcmpTabBasic').onclick = () => {
        this.compareMode = 'basic';
        document.getElementById('wxcmpTabBasic').classList.add('active');
        document.getElementById('wxcmpTabClouds').classList.remove('active');
        this.renderCompareModal();
      };
      document.getElementById('wxcmpTabClouds').onclick = () => {
        this.compareMode = 'clouds';
        document.getElementById('wxcmpTabClouds').classList.add('active');
        document.getElementById('wxcmpTabBasic').classList.remove('active');
        this.renderCompareModal();
      };
      document.getElementById('wxcmpDays5').onclick = () => {
        this.compareDays = 5;
        document.getElementById('wxcmpDays5').classList.add('active');
        document.getElementById('wxcmpDaysMax').classList.remove('active');
        this.renderCompareModal();
      };
      document.getElementById('wxcmpDaysMax').onclick = () => {
        this.compareDays = 16;
        document.getElementById('wxcmpDaysMax').classList.add('active');
        document.getElementById('wxcmpDays5').classList.remove('active');
        this.renderCompareModal();
      };
      document.getElementById('wxcmpStep3').onclick = () => {
        this.compareStep = 3;
        document.getElementById('wxcmpStep3').classList.add('active');
        document.getElementById('wxcmpStep1').classList.remove('active');
        this.renderCompareModal();
      };
      document.getElementById('wxcmpStep1').onclick = () => {
        this.compareStep = 1;
        document.getElementById('wxcmpStep1').classList.add('active');
        document.getElementById('wxcmpStep3').classList.remove('active');
        this.renderCompareModal();
      };
      document.getElementById('wxcmpResetHiddenBtn').onclick = () => {
        this.settings.hiddenModels = [];
        this.saveSettings();
        this.renderCompareModal();
      };

      document.getElementById('wxpfPlayToggleBtn').onclick = () => this.togglePlay();
      document.getElementById('wxpfPlayPrevBtn').onclick = () => { this.stopPlay(); this.stepCursor(-1); };
      document.getElementById('wxpfPlayNextBtn').onclick = () => { this.stopPlay(); this.stepCursor(1); };
      document.getElementById('wxpfPlaySpeedBtn').onclick = () => this.cyclePlaySpeed();

      const canvas = document.getElementById('wxpfMainCanvas');
      const tip = document.getElementById('wxpfHoverTooltip');
      canvas.addEventListener('mousemove', (e) => {
        if (!this.lastRenderMeta) {
          tip.style.display = 'none';
          if (global.WeatherXHoverCard) global.WeatherXHoverCard.hide();
          return;
        }
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const k = Math.floor(x / this.lastRenderMeta.colW);
        const idx = this.lastRenderMeta.indices[k];
        if (idx === undefined) {
          tip.style.display = 'none';
          if (global.WeatherXHoverCard) global.WeatherXHoverCard.hide();
          return;
        }
        if (this.isPlaying) this.stopPlay();
        this.setCursorColumn(k, { syncMap: true, scrollIntoView: false });

        const dockEl = document.getElementById('wxPointForecastDock');
        const dockH = (dockEl && dockEl.classList.contains('open')) ? (dockEl.offsetHeight + 10) : 340;
        const mLabel = (MODELS.find(m => m.id === this.activeModel) || MODELS[0]).label;

        if (global.WeatherXHoverCard) {
          tip.style.display = 'none';
          if (this.activeTab === 'aqi' && this.aqiData?.hourly) {
            const ah = this.aqiData.hourly;
            const tStr = (ah.time?.[idx] || '').replace('T', ' ');
            const aqi = ah.cpcb_aqi?.[idx];
            const pm25 = ah.pm2_5?.[idx];
            const pm10 = ah.pm10?.[idx];
            const no2 = ah.nitrogen_dioxide?.[idx];
            const o3 = ah.ozone?.[idx];
            const uv = ah.uv_index?.[idx];
            const dst = ah.dust?.[idx];
            const fhWind = this.forecastData?.hourly;
            const wDir = fhWind?.wind_direction_10m?.[idx];
            const wSpd = fhWind?.wind_speed_10m?.[idx];
            global.WeatherXHoverCard.show({
              timeStr: `${tStr} IST`,
              badgeText: `AQI ${aqi ?? '--'}`,
              badgeBg: aqi <= 100 ? '#4ade80' : (aqi <= 200 ? '#facc15' : '#ef4444'),
              badgeFg: '#020617',
              windDir: wDir,
              windKt: wSpd,
              tiles: [
                { label: 'CPCB AQI', value: String(aqi ?? '--'), bg: '#bbf7d0' },
                { label: 'PM2.5 / 10', value: `${pm25 !== undefined ? Math.round(pm25) : '-'} / ${pm10 !== undefined ? Math.round(pm10) : '-'}`, bg: '#fde68a' },
                { label: 'NO₂ / O₃', value: `${no2 !== undefined ? Math.round(no2) : '-'} / ${o3 !== undefined ? Math.round(o3) : '-'}`, bg: '#bae6fd' },
                { label: 'UV / Dust', value: `${uv !== undefined ? uv.toFixed(1) : '-'} / ${dst !== undefined ? Math.round(dst) : '-'}`, bg: '#ddd6fe' }
              ],
              line1: `Copernicus CAMS Air Quality & Pollen Profile · Wind Dispersion`,
              line2: `Loc: ${this.placeName} (${this.lat.toFixed(2)}, ${this.lon.toFixed(2)})`,
              clientX: e.clientX,
              bottomPx: dockH
            });
            return;
          }

          if (this.activeTab === 'waves' && this.marineData?.hourly) {
            const mh = this.marineData.hourly;
            const tStr = (mh.time?.[idx] || '').replace('T', ' ');
            const wh = mh.wave_height?.[idx];
            const wp = mh.wave_period?.[idx];
            const wdir = mh.wave_direction?.[idx];
            const sh = mh.swell_wave_height?.[idx];
            const wwh = mh.wind_wave_height?.[idx];
            const wSpd = this.forecastData?.hourly?.wind_speed_10m?.[idx];
            global.WeatherXHoverCard.show({
              timeStr: `${tStr} LT`,
              badgeText: `WAVE ${wh ?? '--'}m`,
              badgeBg: '#38bdf8',
              badgeFg: '#020617',
              windDir: wdir,
              centerTop: wh !== null && wh !== undefined ? `${wh}m` : '--',
              centerSub: wdir !== null && wdir !== undefined ? `${Math.round(wdir)}°` : 'DIR',
              tiles: [
                { label: 'Waves', value: `${wh ?? '--'} m`, bg: '#bae6fd' },
                { label: 'Period', value: `${wp ?? '--'} s`, bg: '#ddd6fe' },
                { label: 'Swell / WindW', value: `${sh ?? '-'} / ${wwh ?? '-'}m`, bg: '#bbf7d0' },
                { label: 'Surf Wind', value: `${wSpd !== undefined ? Math.round(wSpd) + 'kt' : '--'}`, bg: '#fde68a' }
              ],
              line1: `Marine Wave, Primary Swell & Surface Wind Forecast`,
              line2: `Loc: ${this.placeName}`,
              clientX: e.clientX,
              bottomPx: dockH
            });
            return;
          }

          const srcH = (this.activeTab === 'airgram' && this.airgramData?.hourly) ? this.airgramData.hourly : this.forecastData?.hourly;
          if (!srcH) return;
          const tStr = (srcH.time?.[idx] || '').replace('T', ' ');
          const temp = srcH.temperature_2m?.[idx];
          const feels = srcH.apparent_temperature?.[idx];
          const dew = srcH.dew_point_2m?.[idx];
          const rain = srcH.precipitation?.[idx] ?? 0;
          const wind = srcH.wind_speed_10m?.[idx] ?? this.forecastData?.hourly?.wind_speed_10m?.[idx];
          const gust = srcH.wind_gusts_10m?.[idx] ?? this.forecastData?.hourly?.wind_gusts_10m?.[idx];
          const wdir = srcH.wind_direction_10m?.[idx] ?? this.forecastData?.hourly?.wind_direction_10m?.[idx];
          const pres = srcH.pressure_msl?.[idx];
          const cb = srcH.cloud_base_m?.[idx];
          const fl = srcH.freezing_level_height?.[idx];
          const cape = srcH.cape?.[idx];
          const w850 = srcH.wind_speed_850hPa?.[idx];
          const w500 = srcH.wind_speed_500hPa?.[idx];

          const tLabel = this.activeTab.toUpperCase();
          const tiles = (this.activeTab === 'airgram')
            ? [
                { label: '2m T / Td', value: `${temp !== undefined ? Math.round(temp) : '--'}° / ${dew !== undefined ? Math.round(dew) : '--'}°`, bg: '#fde68a' },
                { label: '850 / 500hPa', value: `${w850 !== undefined ? Math.round(w850) : '-'} / ${w500 !== undefined ? Math.round(w500) : '-'}kt`, bg: '#bae6fd' },
                { label: 'Freezing Lvl', value: fl !== null && fl !== undefined ? `${Math.round(fl)}m` : '--', bg: '#ddd6fe' },
                { label: 'CAPE / QNH', value: `${cape ?? '--'} / ${pres ? Math.round(pres) : '--'}`, bg: '#bbf7d0' }
              ]
            : [
                { label: 'Temp / DP', value: `${temp !== undefined ? Math.round(temp) : '--'}° / ${dew !== undefined ? Math.round(dew) : '--'}°`, bg: '#fde68a' },
                { label: 'Wind / Gust', value: `${wdir !== undefined ? Math.round(wdir) + '° ' : ''}${wind !== undefined ? Math.round(wind) : '--'}${gust ? ' G' + Math.round(gust) : ''}kt`, bg: '#bae6fd' },
                { label: rain > 0 ? 'Rain / CB' : 'Cloud Base', value: `${rain > 0 ? rain.toFixed(1) + 'mm ' : ''}${cb !== null && cb !== undefined ? cb + 'm' : 'SKC/High'}`, bg: '#ddd6fe' },
                { label: 'MSLP hPa', value: pres ? `${Math.round(pres)} hPa` : '--', bg: '#bbf7d0' }
              ];

          global.WeatherXHoverCard.show({
            timeStr: `${tStr} LT`,
            badgeText: `${tLabel}`,
            badgeBg: this.activeTab === 'wind' ? '#22c55e' : '#0284c7',
            badgeFg: '#ffffff',
            windDir: wdir,
            windKt: wind,
            tiles,
            line1: `Model: ${mLabel} · Feels ${feels !== undefined ? Math.round(feels) + '°C' : '--'} · Rain ${rain} mm · Freezing Lvl ${fl ? Math.round(fl) + 'm' : '--'}`,
            line2: `${this.placeName} (${this.lat.toFixed(3)}, ${this.lon.toFixed(3)})${this.resolvedStation ? ' · Nearest Station: ' + this.resolvedStation.id : ''}`,
            clientX: e.clientX,
            bottomPx: dockH
          });
        }
      });
      canvas.addEventListener('mouseleave', () => {
        tip.style.display = 'none';
        if (global.WeatherXHoverCard) global.WeatherXHoverCard.hide();
      });
    },

    syncSettingsUI() {
      document.getElementById('wxpfSetDefaultTab').value = this.settings.defaultTab;
      document.getElementById('wxpfSetDefaultModel').value = this.settings.defaultModel;
      document.getElementById('wxpfSetStep').value = String(this.settings.stepHours);
      document.getElementById('wxpfSetUnitTemp').value = this.settings.units.temp;
      document.getElementById('wxpfSetUnitWind').value = this.settings.units.wind;
      document.getElementById('wxpfSetUnitRain').value = this.settings.units.rain;
      document.getElementById('wxpfSourceSelect').value = this.activeModel;
    },

    syncHeaderControls() {
      const stepBtn = document.getElementById('wxpfStepBtn');
      const stepLbl = document.getElementById('wxpfStepLabel');
      if (stepLbl) stepLbl.textContent = `${this.stepHours}h forecast`;
      if (stepBtn) stepBtn.classList.toggle('active-1h', this.stepHours === 1);

      const mMeta = MODELS.find(m => m.id === this.activeModel) || MODELS[0];
      const hLbl = document.getElementById('wxpfHorizonLabel');
      if (hLbl) hLbl.textContent = `${Math.min(this.horizonDays, mMeta.maxDays)} days forecast`;
    },

    syncTabButtons() {
      const dock = document.getElementById('wxPointForecastDock');
      if (dock) {
        dock.className = (this.isOpen ? 'open ' : '') + `tab-${this.activeTab}`;
      }
      document.querySelectorAll('#wxPointForecastDock .wxpf-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-tab') === this.activeTab);
      });
      const selSrc = document.getElementById('wxpfSourceSelect');
      const camsTag = document.getElementById('wxpfCamsSourceTag');
      if (selSrc && camsTag) {
        selSrc.style.display = this.activeTab === 'aqi' ? 'none' : 'inline-block';
        camsTag.style.display = this.activeTab === 'aqi' ? 'inline-block' : 'none';
      }
      setTimeout(() => {
        if (global.NearestStationsEngine) global.NearestStationsEngine.updatePillPosition(this.isOpen);
      }, 220);
    },

    dropPinOnMap(lat, lon) {
      if (!global.map || typeof global.L === 'undefined') return;
      try {
        if (this.pinMarker) {
          global.map.removeLayer(this.pinMarker);
        }
        const icon = global.L.divIcon({
          className: 'wxpf-map-pin-icon',
          html: '<div style="width:16px;height:16px;border-radius:50%;background:#38bdf8;border:3px solid #fff;box-shadow:0 0 14px #38bdf8;"></div>',
          iconSize: [16, 16],
          iconAnchor: [8, 8]
        });
        this.pinMarker = global.L.marker([lat, lon], { icon, interactive: false }).addTo(global.map);
      } catch (e) {}
    },

    closeAskPopup() {
      if (this.askPopup && global.map) {
        try { global.map.closePopup(this.askPopup); } catch (e) {}
      }
      this.askPopup = null;
    },

    showAskForecastPopup(lat, lon) {
      if (!global.map || typeof global.L === 'undefined') {
        this.open(lat, lon);
        return;
      }
      this.dropPinOnMap(lat, lon);
      this.closeAskPopup();

      const coordText = `${toDMS(lat, true)}, ${toDMS(lon, false)}`;
      const html = `
        <div id="wxpfAskPopup" class="wxpf-ask-card">
          <div class="wxpf-ask-head">
            <span class="wxpf-ask-coords"><i class="fas fa-location-dot" style="color:#fde047;"></i> ${coordText}</span>
            <button type="button" id="wxpfAskCloseBtn" class="wxpf-ask-close" title="Close">&times;</button>
          </div>
          <button type="button" id="wxpfAskConfirmBtn" class="wxpf-ask-btn">
            <span class="wxpf-ask-chev"><i class="fas fa-chevron-down"></i></span>
            <span>Forecast for this location</span>
          </button>
        </div>`;

      this.askPopup = global.L.popup({
        className: 'wxpf-ask-leaflet-popup',
        closeButton: false,
        autoPan: false,
        offset: [0, -10]
      })
        .setLatLng([lat, lon])
        .setContent(html)
        .openOn(global.map);

      setTimeout(() => {
        const confirmBtn = document.getElementById('wxpfAskConfirmBtn');
        const closeBtn = document.getElementById('wxpfAskCloseBtn');
        if (confirmBtn) {
          confirmBtn.onclick = (ev) => {
            ev.stopPropagation();
            this.confirmedSession = true;
            this.closeAskPopup();
            this.open(lat, lon);
          };
        }
        if (closeBtn) {
          closeBtn.onclick = (ev) => {
            ev.stopPropagation();
            this.closeAskPopup();
          };
        }
      }, 0);
    },

    togglePickMode(forceState) {
      this.pickMode = typeof forceState === 'boolean' ? forceState : !this.pickMode;
      if (!this.pickMode) {
        this.confirmedSession = false;
        this.closeAskPopup();
        if (this.isOpen) this.close();
      }
      const btn = document.getElementById('btnTopPointForecast');
      if (btn) {
        btn.classList.toggle('active', this.pickMode);
        btn.style.boxShadow = this.pickMode ? '0 0 14px rgba(56,189,248,0.65)' : '';
      }
      if (global.WindySearchToolsEngine && typeof global.WindySearchToolsEngine.syncPointForecastToggle === 'function') {
        global.WindySearchToolsEngine.syncPointForecastToggle(this.pickMode);
      }
      if (typeof global.showToast === 'function') {
        global.showToast(this.pickMode
          ? '📍 Point Forecast: ON — Click any point on map to open forecast'
          : '📍 Point Forecast: OFF — Map clicks free for Lightning / Radar inspection');
      }
    },

    attachToMap(leafletMap) {
      if (!leafletMap || leafletMap._wxpfAttached) return;
      leafletMap._wxpfAttached = true;

      leafletMap.on('click', (e) => {
        if (!this.pickMode || !e.latlng) return;
        if (global.WindyRoutePlanner && global.WindyRoutePlanner.active) return;
        if (global.WindySearchToolsEngine && (global.WindySearchToolsEngine.rulerActive || global.WindySearchToolsEngine.pickerActive)) return;
        // Skip only if user is actively drawing NWP TropicalTidbits sounding area box
        if (global.NumericalModelEngine && global.NumericalModelEngine.active && global.NumericalModelEngine.soundingActive) {
          return;
        }
        if (!this.confirmedSession && !this.isOpen) {
          this.showAskForecastPopup(e.latlng.lat, e.latlng.lng);
          return;
        }
        this.open(e.latlng.lat, e.latlng.lng);
      });

      leafletMap.on('contextmenu', (e) => {
        if (global.WindyRoutePlanner && global.WindyRoutePlanner.active) return;
        if (global.WindySearchToolsEngine && (global.WindySearchToolsEngine.rulerActive || global.WindySearchToolsEngine.pickerActive)) return;
        if (e.latlng) {
          this.dropPinOnMap(e.latlng.lat, e.latlng.lng);
          if (global.WindySearchToolsEngine) {
            global.WindySearchToolsEngine.selectPoint(e.latlng.lat, e.latlng.lng, null, { openCtx: true, skipForecastOpen: true });
          } else {
            this.open(e.latlng.lat, e.latlng.lng);
          }
        }
      });
    },

    updateStationQuickLinks(stations) {
      const box = document.getElementById('wxpfHeaderStationBtns');
      if (!box) return;
      let st = this.selectedStation;
      if (!st && Array.isArray(stations) && stations.length) {
        st = stations.find(s => s.station_kind === 'airport' || s.type === 'METAR')
          || stations.find(s => s.station_kind === 'wmo' || s.type === 'WMO')
          || stations.find(s => s.station_kind === 'buoy' || s.type === 'BUOY')
          || null;
      }
      this.resolvedStation = st;
      if (!st || !st.id || st.id === 'SYNOP') {
        box.innerHTML = '';
        return;
      }
      const sk = st.station_kind || (st.type === 'WMO' ? 'wmo' : (st.type === 'BUOY' ? 'buoy' : 'airport'));
      const rawKind = (sk === 'wmo') ? 'SYNOP' : (sk === 'buoy' ? 'Buoy Log' : 'METAR');
      box.innerHTML = `
        <button type="button" id="wxpfHdrTimelineBtn" class="wxpf-btn-sounding-hdr" style="border-color:rgba(245,158,11,0.6); background:rgba(245,158,11,0.18); color:#fde68a;" title="Open 10-Day Station Timeline Dock for ${st.id}">
          📈 10d Timeline (${st.id})
        </button>
        ${(sk === 'airport' || sk === 'wmo') ? `
          <button type="button" id="wxpfHdrRawBtn" class="wxpf-btn-sounding-hdr" style="border-color:rgba(34,197,94,0.6); background:rgba(22,163,74,0.18); color:#86efac;" title="Open Raw ${rawKind} Bulletins in SYNOP/METAR Analyzer">
            📜 Raw ${rawKind} (${st.id})
          </button>
        ` : ''}
      `;

      const tlBtn = document.getElementById('wxpfHdrTimelineBtn');
      if (tlBtn) {
        tlBtn.onclick = () => {
          if (global.OgimetStationEngine) {
            global.OgimetStationEngine.open(st.id, { name: st.name, lat: st.lat, lon: st.lon, wmo: st.wmo || '', kind: sk });
          }
        };
      }
      const rawBtn = document.getElementById('wxpfHdrRawBtn');
      if (rawBtn) {
        rawBtn.onclick = () => {
          if (global.IndiaSynopMetarAnalyzer) {
            if (sk === 'wmo') global.IndiaSynopMetarAnalyzer.open({ tab: 'synop', wmo: st.id, stationName: st.name });
            else global.IndiaSynopMetarAnalyzer.open({ tab: 'metar', icao: st.id, stationName: st.name });
          }
        };
      }
    },

    async open(lat, lon, customLabel, extraOpts) {
      this.ensureDOM();
      this.lat = +Number(lat).toFixed(4);
      this.lon = +Number(lon).toFixed(4);
      this.placeName = customLabel || `${this.lat.toFixed(3)}°, ${this.lon.toFixed(3)}°`;
      this.selectedStation = extraOpts?.station || null;
      this.resolvedStation = this.selectedStation;

      this.activeTab = this.settings.defaultTab || 'basic';
      this.activeModel = this.settings.defaultModel || 'best_match';
      this.stepHours = this.settings.stepHours || 3;
      const mMeta = MODELS.find(m => m.id === this.activeModel) || MODELS[0];
      this.horizonDays = Math.min(this.settings.horizonDays || 16, mMeta.maxDays);

      this.forecastData = null;
      this.airgramData = null;
      this.aqiData = null;
      this.marineData = null;
      this.compareData = null;

      // Cancel any superseded in-flight point requests immediately
      ['_bundleAbort', '_tabAbort', '_marineAbort'].forEach(k => {
        if (this[k]) { try { this[k].abort(); } catch (e) {} this[k] = null; }
      });

      this.closeAskPopup();
      this.confirmedSession = true;
      this.dropPinOnMap(this.lat, this.lon);
      if (global.WindySearchToolsEngine) {
        global.WindySearchToolsEngine.onPointSelected(this.lat, this.lon, this.placeName, {
          openCtx: window.innerHeight >= 680,
          elevM: extraOpts?.elevM ?? null
        });
      }
      this.syncSettingsUI();
      this.syncHeaderControls();
      this.updateStationQuickLinks(global.NearestStationsEngine?.stations || []);

      document.getElementById('wxpfPlaceTitle').textContent = this.placeName;
      document.getElementById('wxpfCoordsPill').textContent = `${toDMS(this.lat, true)}, ${toDMS(this.lon, false)}`;
      const aboutBox = document.getElementById('wxpfAboutContent');
      if (aboutBox) {
        aboutBox.innerHTML = '<div style="padding:10px 0;color:#94a3b8;font-size:11px;"><i class="fas fa-spinner fa-spin"></i> Loading forecast...</div>';
      }

      const dock = document.getElementById('wxPointForecastDock');
      dock.style.display = 'flex';
      this.isOpen = true;
      this.syncTabButtons();
      requestAnimationFrame(() => {
        dock.classList.add('open');
        if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
      });

      if (global.NearestStationsEngine) {
        global.NearestStationsEngine.updatePillPosition(true);
      }

      // Shared client LRU cache (0.05° quantized grid, 10 min TTL)
      global.WeatherXPointCache = global.WeatherXPointCache || (() => {
        const map = new Map();
        const locMap = new Map();
        const TTL = 600000;
        const q = (v) => (Math.round(Number(v) * 20) / 20).toFixed(2);
        return {
          key: (la, lo, mod, d) => `${q(la)}_${q(lo)}_${mod}_${d}`,
          get(k) {
            const e = map.get(k);
            if (!e) return null;
            if (Date.now() - e.ts > TTL) { map.delete(k); return null; }
            map.delete(k); map.set(k, e);
            return e.val;
          },
          set(k, val) {
            if (map.size >= 30) map.delete(map.keys().next().value);
            map.set(k, { ts: Date.now(), val });
            if (val?.location_meta) {
              if (locMap.size >= 50) locMap.delete(locMap.keys().next().value);
              locMap.set(`${q(val.lat)}_${q(val.lon)}`, { ts: Date.now(), val: val.location_meta });
            }
          },
          findLoc(la, lo) {
            const e = locMap.get(`${q(la)}_${q(lo)}`);
            return (e && Date.now() - e.ts <= TTL) ? e.val : null;
          }
        };
      })();

      const cacheKey = global.WeatherXPointCache.key(this.lat, this.lon, this.activeModel, mMeta.maxDays);
      const cachedBundle = global.WeatherXPointCache.get(cacheKey);
      if (cachedBundle) {
        this._applyBundle(cachedBundle);
        return;
      }

      await this.fetchPointBundle(cacheKey, mMeta.maxDays);
    },

    _applyBundle(bundle) {
      if (!bundle) return;
      if (bundle.location_meta?.status === 'success') {
        this.locationMeta = bundle.location_meta;
        this.placeName = bundle.location_meta.display_name || bundle.location_meta.name || this.placeName;
        const titleEl = document.getElementById('wxpfPlaceTitle');
        if (titleEl) titleEl.textContent = this.placeName;
        if (global.WindySearchToolsEngine) {
          global.WindySearchToolsEngine.setResolvedMeta(this.lat, this.lon, bundle.location_meta);
        }
      }
      if (bundle.nearest_stations && global.NearestStationsEngine) {
        global.NearestStationsEngine.applyStationsData(bundle.nearest_stations);
      }
      if (bundle.forecast?.status === 'success') {
        this.forecastData = bundle.forecast;
        this.updateAboutPanel();
        this.renderActiveTab();
      }
      if (bundle.is_coastal) {
        this.fetchMarineProbe();
      } else {
        this.marineData = null;
        const tabBtn = document.getElementById('wxpfTabWaves');
        if (tabBtn) tabBtn.style.display = 'none';
      }
    },

    async fetchPointBundle(cacheKey, maxDays) {
      this._bundleAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const stMode = global.NearestStationsEngine?.mode || 'professional';
      const url = `api/point_forecast_relay.php?action=point_bundle&lat=${this.lat}&lon=${this.lon}&model=${this.activeModel}&days=${maxDays}&mode=${stMode}`;
      try {
        const res = await fetch(url, this._bundleAbort ? { signal: this._bundleAbort.signal } : undefined);
        const data = await res.json();
        if (data && data.status === 'success') {
          data.lat = this.lat;
          data.lon = this.lon;
          global.WeatherXPointCache.set(cacheKey, data);
          this._applyBundle(data);
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.error('Point bundle error:', e);
      }
    },

    close() {
      this.stopPlay();
      const dock = document.getElementById('wxPointForecastDock');
      if (!dock) return;
      dock.classList.remove('open');
      this.isOpen = false;
      if (global.WeatherXHoverCard) global.WeatherXHoverCard.hide();
      if (global.NearestStationsEngine) {
        global.NearestStationsEngine.updatePillPosition(false);
      }
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
      setTimeout(() => {
        if (!this.isOpen) dock.style.display = 'none';
      }, 240);
    },

    async fetchLocationMeta() {
      try {
        const res = await fetch(`api/point_forecast_relay.php?action=location_meta&lat=${this.lat}&lon=${this.lon}`);
        const data = await res.json();
        if (data && data.status === 'success') {
          this.locationMeta = data;
          this.placeName = data.display_name || data.name || this.placeName;
          document.getElementById('wxpfPlaceTitle').textContent = this.placeName;
          this.updateAboutPanel();
          if (global.WindySearchToolsEngine) {
            global.WindySearchToolsEngine.setResolvedMeta(this.lat, this.lon, data);
          }
        }
      } catch (e) {}
    },

    async fetchMarineProbe() {
      if (this._marineAbort) { try { this._marineAbort.abort(); } catch (e) {} }
      this._marineAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      try {
        const res = await fetch(
          `api/point_forecast_relay.php?action=marine&lat=${this.lat}&lon=${this.lon}`,
          this._marineAbort ? { signal: this._marineAbort.signal } : undefined
        );
        const data = await res.json();
        const tabBtn = document.getElementById('wxpfTabWaves');
        if (data && data.status === 'success' && data.hourly?.wave_height?.some(v => v !== null)) {
          this.marineData = data;
          if (tabBtn) tabBtn.style.display = 'inline-flex';
        } else {
          this.marineData = null;
          if (tabBtn) tabBtn.style.display = 'none';
        }
      } catch (e) {}
    },

    async fetchMainForecast() {
      const mMeta = MODELS.find(m => m.id === this.activeModel) || MODELS[0];
      if (this._bundleAbort) { try { this._bundleAbort.abort(); } catch (e) {} }
      this._bundleAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const url = `api/point_forecast_relay.php?action=forecast&lat=${this.lat}&lon=${this.lon}&model=${this.activeModel}&days=${mMeta.maxDays}`;
      try {
        const res = await fetch(url, this._bundleAbort ? { signal: this._bundleAbort.signal } : undefined);
        const data = await res.json();
        if (data && data.status === 'success') {
          this.forecastData = data;
          this.updateAboutPanel();
          this.renderActiveTab();
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.error('Point forecast error:', e);
      }
    },

    updateAboutPanel() {
      const box = document.getElementById('wxpfAboutContent');
      if (!box) return;
      const d = this.forecastData;
      const demM = (d && d.elevation !== null && d.elevation !== undefined) ? Math.round(d.elevation) : '--';
      const demFt = demM !== '--' ? Math.round(demM * 3.28084).toLocaleString() : '--';
      const modM = (d && d.model_elevation !== null && d.model_elevation !== undefined) ? Math.round(d.model_elevation) : demM;
      const modFt = modM !== '--' ? Math.round(modM * 3.28084).toLocaleString() : '--';

      const tz = d?.timezone || 'Asia/Kolkata';
      const offsetHr = d?.utc_offset_s !== undefined ? (d.utc_offset_s / 3600) : 5.5;
      const sign = offsetHr >= 0 ? '+' : '-';
      const absH = Math.floor(Math.abs(offsetHr));
      const absM = Math.round((Math.abs(offsetHr) - absH) * 60);
      const offsetStr = `${sign}${String(absH).padStart(2, '0')}:${String(absM).padStart(2, '0')}`;

      const sunrise = d?.daily?.sunrise?.[0] ? formatIsoClock(d.daily.sunrise[0]) : '--:--';
      const sunset = d?.daily?.sunset?.[0] ? formatIsoClock(d.daily.sunset[0]) : '--:--';
      const dusk = d?.daily?.dusk?.[0] ? formatIsoClock(d.daily.dusk[0]) : '--:--';

      box.innerHTML = `
        <div class="wxpf-about-row"><span>Coordinates</span><b>${toDMS(this.lat, true)}, ${toDMS(this.lon, false)}</b></div>
        <div class="wxpf-about-row"><span>Timezone</span><b>${tz} (${offsetStr})</b></div>
        <div class="wxpf-about-row"><span>Sunrise / Sunset</span><b>${sunrise} / ${sunset}</b></div>
        <div class="wxpf-about-row"><span>Dusk</span><b>${dusk}</b></div>
        <div class="wxpf-about-row"><span>Elevation</span><b>${demM}m (${demFt}ft)</b></div>
        <div class="wxpf-about-row"><span>Model elevation</span><b>${modM}m (${modFt}ft)</b></div>
      `;
    },

    renderRowLabels(tab) {
      const box = document.getElementById('wxpfRowLabels');
      if (!box || !global.PointForecastCharts) return;
      const rows = global.PointForecastCharts.getRowLabels(tab, this.settings.units);
      box.innerHTML = rows.map(r => `
        <div class="wxpf-row-lbl" style="height:${r.h}px;">
          <span>${r.label}</span>
          ${r.unit ? `<span class="unit">${r.unit}</span>` : ''}
        </div>
      `).join('');
    },

    async _fetchTabJson(url) {
      if (this._tabAbort) { try { this._tabAbort.abort(); } catch (e) {} }
      this._tabAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      try {
        const res = await fetch(url, this._tabAbort ? { signal: this._tabAbort.signal } : undefined);
        return await res.json();
      } catch (e) {
        if (e && e.name === 'AbortError') return null;
        throw e;
      }
    },

    async renderActiveTab() {
      if (!global.PointForecastCharts) return;
      const canvas = document.getElementById('wxpfMainCanvas');
      if (!canvas) return;

      this.renderRowLabels(this.activeTab);
      const opts = {
        stepHours: this.stepHours,
        horizonDays: this.horizonDays,
        units: this.settings.units,
        daily: this.forecastData?.daily || null
      };

      if (this.activeTab === 'basic' && this.forecastData) {
        this.lastRenderMeta = global.PointForecastCharts.renderBasic(canvas, this.forecastData, opts);
      } else if (this.activeTab === 'meteogram' && this.forecastData) {
        this.lastRenderMeta = global.PointForecastCharts.renderMeteogram(canvas, this.forecastData, opts);
      } else if (this.activeTab === 'wind') {
        if (!this.compareData) {
          this.lastRenderMeta = global.PointForecastCharts.renderWindMatrix(canvas, null, this.forecastData, opts);
          try {
            const d = await this._fetchTabJson(`api/point_forecast_relay.php?action=compare&lat=${this.lat}&lon=${this.lon}&days=16`);
            if (d) this.compareData = d;
          } catch (e) {}
        }
        if (this.activeTab === 'wind' && this.compareData?.models) {
          this.lastRenderMeta = global.PointForecastCharts.renderWindMatrix(canvas, this.compareData.models, this.forecastData, opts);
        }
      } else if (this.activeTab === 'airgram') {
        if (!this.airgramData) {
          try {
            const d = await this._fetchTabJson(`api/point_forecast_relay.php?action=airgram&lat=${this.lat}&lon=${this.lon}&model=${this.activeModel}`);
            if (d) this.airgramData = d;
          } catch (e) {}
        }
        if (this.activeTab === 'airgram' && this.airgramData?.status === 'success') {
          this.lastRenderMeta = global.PointForecastCharts.renderAirgram(canvas, this.airgramData, opts);
        }
      } else if (this.activeTab === 'aqi') {
        if (!this.aqiData) {
          try {
            const d = await this._fetchTabJson(`api/point_forecast_relay.php?action=air_quality&lat=${this.lat}&lon=${this.lon}`);
            if (d) this.aqiData = d;
          } catch (e) {}
        }
        if (this.activeTab === 'aqi' && this.aqiData?.status === 'success') {
          this.lastRenderMeta = global.PointForecastCharts.renderAqi(canvas, this.aqiData, opts);
        }
      } else if (this.activeTab === 'waves' && this.marineData) {
        this.lastRenderMeta = global.PointForecastCharts.renderWaves(canvas, this.marineData, opts);
      }

      if (this.lastRenderMeta?.indices?.length) {
        const col = Math.min(this.lastRenderMeta.indices.length - 1, Math.max(0, this.activeCursorCol || 0));
        this.setCursorColumn(col, { syncMap: false, scrollIntoView: false });
      }
    },

    getTimelineArrayForActiveTab() {
      if (this.activeTab === 'aqi' && this.aqiData?.hourly?.time) return this.aqiData.hourly.time;
      if (this.activeTab === 'airgram' && this.airgramData?.hourly?.time) return this.airgramData.hourly.time;
      if (this.activeTab === 'waves' && this.marineData?.hourly?.time) return this.marineData.hourly.time;
      return this.forecastData?.hourly?.time || [];
    },

    setCursorColumn(colIdx, opts = {}) {
      if (!this.lastRenderMeta?.indices?.length) return;
      const maxCol = this.lastRenderMeta.indices.length - 1;
      const k = Math.min(maxCol, Math.max(0, colIdx));
      this.activeCursorCol = k;
      this.drawCursorOverlay(k);

      const times = this.getTimelineArrayForActiveTab();
      const dataIdx = this.lastRenderMeta.indices[k];
      const iso = times[dataIdx];
      const badge = document.getElementById('wxpfPlayTimeBadge');
      if (iso && badge) {
        const dt = new Date(iso);
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const hr = parseInt(iso.slice(11, 13), 10);
        const ampm = hr >= 12 ? 'PM' : 'AM';
        const h12 = (hr % 12) || 12;
        badge.textContent = `${days[dt.getDay()]} ${dt.getDate()} · ${h12}${ampm}`;
      }

      if (opts.scrollIntoView) {
        const scroller = document.getElementById('wxpfTimelineScroll');
        if (scroller) {
          const cx = k * this.lastRenderMeta.colW + this.lastRenderMeta.colW / 2;
          const vLeft = scroller.scrollLeft;
          const vRight = vLeft + scroller.clientWidth;
          if (cx > vRight - 70 || cx < vLeft + 40) {
            scroller.scrollLeft = Math.max(0, cx - scroller.clientWidth * 0.35);
          }
        }
      }

      if (opts.syncMap !== false && iso) {
        this.syncMapLayersToTimestamp(iso);
      }
    },

    drawCursorOverlay(k) {
      const mainCanvas = document.getElementById('wxpfMainCanvas');
      const overlay = document.getElementById('wxpfCursorOverlay');
      if (!mainCanvas || !overlay || !this.lastRenderMeta) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = mainCanvas.clientWidth || parseInt(mainCanvas.style.width || '600', 10);
      const cssH = mainCanvas.clientHeight || parseInt(mainCanvas.style.height || '300', 10);
      if (overlay.width !== Math.round(cssW * dpr) || overlay.height !== Math.round(cssH * dpr)) {
        overlay.width = Math.round(cssW * dpr);
        overlay.height = Math.round(cssH * dpr);
        overlay.style.width = `${cssW}px`;
        overlay.style.height = `${cssH}px`;
      }

      const ctx = overlay.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const cx = k * this.lastRenderMeta.colW + this.lastRenderMeta.colW / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.92)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, cssH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Top red indicator cap
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, 5, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    syncMapLayersToTimestamp(isoStr) {
      clearTimeout(this._mapSyncTimer);
      this._mapSyncTimer = setTimeout(() => {
        const targetMs = Date.parse(isoStr);
        if (Number.isNaN(targetMs)) return;
        const rawFh = Math.max(0, Math.round((targetMs - Date.now()) / 3600000));

        if (global.WeatherGridRenderer && global.WeatherLayerController?.state?.activeLayer) {
          const supported = [0, 6, 12, 24, 48, 72, 120, 168];
          let nearest = 0, bestDiff = Infinity;
          for (const f of supported) {
            const df = Math.abs(f - rawFh);
            if (df < bestDiff) { bestDiff = df; nearest = f; }
          }
          if (global.WeatherGridRenderer.activeForecastHour !== nearest && typeof global.WeatherGridRenderer.setForecastHour === 'function') {
            global.WeatherGridRenderer.setForecastHour(nearest);
          }
        }

        if (global.WeatherXAQIEngine?.isActive && typeof global.WeatherXAQIEngine.setForecastHour === 'function') {
          const aqiSteps = [0, 6, 12, 24, 48, 72];
          let nearestAqi = 0, bestAqi = Infinity;
          for (const f of aqiSteps) {
            const df = Math.abs(f - rawFh);
            if (df < bestAqi) { bestAqi = df; nearestAqi = f; }
          }
          if (global.WeatherXAQIEngine.activeForecastHour !== nearestAqi) {
            global.WeatherXAQIEngine.setForecastHour(nearestAqi);
          }
        }

        if (global.NumericalModelEngine?.active && typeof global.NumericalModelEngine.setForecastHour === 'function') {
          global.NumericalModelEngine.setForecastHour(Math.min(168, rawFh));
        }
      }, 90);
    },

    togglePlay() {
      if (this.isPlaying) {
        this.stopPlay();
        return;
      }
      if (!this.lastRenderMeta?.indices?.length) return;
      this.isPlaying = true;
      const btn = document.getElementById('wxpfPlayToggleBtn');
      const icon = document.getElementById('wxpfPlayIcon');
      if (btn) btn.classList.add('playing');
      if (icon) icon.className = 'fas fa-pause';

      const spdMs = this.playSpeed === 4 ? 150 : (this.playSpeed === 2 ? 280 : 520);
      clearInterval(this._playTimer);
      this._playTimer = setInterval(() => {
        if (!this.isOpen || !this.lastRenderMeta?.indices?.length) {
          this.stopPlay();
          return;
        }
        const next = ((this.activeCursorCol || 0) + 1) % this.lastRenderMeta.indices.length;
        this.setCursorColumn(next, { syncMap: true, scrollIntoView: true });
      }, spdMs);
    },

    stopPlay() {
      this.isPlaying = false;
      clearInterval(this._playTimer);
      this._playTimer = null;
      const btn = document.getElementById('wxpfPlayToggleBtn');
      const icon = document.getElementById('wxpfPlayIcon');
      if (btn) btn.classList.remove('playing');
      if (icon) icon.className = 'fas fa-play';
    },

    stepCursor(delta) {
      if (!this.lastRenderMeta?.indices?.length) return;
      const total = this.lastRenderMeta.indices.length;
      const next = ((this.activeCursorCol || 0) + delta + total) % total;
      this.setCursorColumn(next, { syncMap: true, scrollIntoView: true });
    },

    cyclePlaySpeed() {
      const order = [1, 2, 4];
      const cur = order.indexOf(this.playSpeed || 1);
      this.playSpeed = order[(cur + 1) % order.length];
      const el = document.getElementById('wxpfPlaySpeedBtn');
      if (el) el.textContent = `${this.playSpeed}x`;
      if (this.isPlaying) {
        this.stopPlay();
        this.togglePlay();
      }
    },

    async openCompare() {
      const modal = document.getElementById('wxCompareModal');
      const body = document.getElementById('wxcmpBody');
      document.getElementById('wxcmpPlaceName').textContent = this.placeName;
      modal.classList.add('open');

      if (!this.compareData) {
        body.innerHTML = '<div class="wxpf-loading"><i class="fas fa-spinner fa-spin"></i> Loading multi-model forecasts (Best Match, GFS, ECMWF, ICON, GEM)...</div>';
        try {
          const d = await this._fetchTabJson(`api/point_forecast_relay.php?action=compare&lat=${this.lat}&lon=${this.lon}&days=16`);
          if (!d) return;
          this.compareData = d;
        } catch (e) {
          body.innerHTML = '<div class="wxpf-loading" style="color:#ef4444;">Failed to load comparison data.</div>';
          return;
        }
      }
      this.renderCompareModal();
    },

    closeCompare() {
      const modal = document.getElementById('wxCompareModal');
      if (modal) modal.classList.remove('open');
    },

    renderCompareModal() {
      const body = document.getElementById('wxcmpBody');
      if (!this.compareData || !this.compareData.models) return;

      const modelsObj = this.compareData.models;
      let keys = Object.keys(modelsObj).filter(k => !this.settings.hiddenModels.includes(k));
      keys.sort((a, b) => {
        const pa = this.settings.pinnedModels.includes(a) ? 0 : 1;
        const pb = this.settings.pinnedModels.includes(b) ? 0 : 1;
        return pa - pb;
      });

      const resetBtn = document.getElementById('wxcmpResetHiddenBtn');
      if (resetBtn) {
        resetBtn.style.display = this.settings.hiddenModels.length > 0 ? 'inline-flex' : 'none';
      }

      body.innerHTML = '';
      const scrollContainers = [];

      keys.forEach(mKey => {
        const mData = modelsObj[mKey];
        const card = document.createElement('div');
        card.className = 'wxcmp-model-card';
        const isPinned = this.settings.pinnedModels.includes(mKey);
        card.innerHTML = `
          <div class="wxcmp-model-bar">
            <b>${mData.meta?.label || mKey}</b>
            <span style="color:#94a3b8;">${mData.meta?.res || ''}</span>
            <button type="button" class="wxcmp-model-action" data-hide="${mKey}"><i class="fas fa-eye-slash"></i> Hide this model</button>
            <button type="button" class="wxcmp-model-action" data-pin="${mKey}" style="${isPinned ? 'color:#f59e0b;font-weight:700;' : ''}">
              <i class="fas fa-thumbtack"></i> ${isPinned ? 'Pinned' : 'Pin to top'}
            </button>
          </div>
          <div class="wxcmp-model-row">
            <div class="wxcmp-row-scroll"><canvas></canvas></div>
            <div class="wxcmp-model-meta-box">
              <div class="provider">${mData.meta?.provider || mKey}</div>
              <div class="res">${mData.meta?.res || ''}</div>
              <div class="updated">Max ${mData.meta?.max_days || 10} days</div>
            </div>
          </div>
        `;
        body.appendChild(card);

        const canvas = card.querySelector('canvas');
        const scrollEl = card.querySelector('.wxcmp-row-scroll');
        scrollContainers.push(scrollEl);

        global.PointForecastCharts.renderCompareModelRow(canvas, mData, this.compareMode, {
          stepHours: this.compareStep,
          horizonDays: Math.min(this.compareDays, mData.meta?.max_days || 16),
          units: this.settings.units
        });

        card.querySelector('[data-hide]').onclick = () => {
          if (!this.settings.hiddenModels.includes(mKey)) {
            this.settings.hiddenModels.push(mKey);
            this.saveSettings();
            this.renderCompareModal();
          }
        };
        card.querySelector('[data-pin]').onclick = () => {
          const idx = this.settings.pinnedModels.indexOf(mKey);
          if (idx >= 0) this.settings.pinnedModels.splice(idx, 1);
          else this.settings.pinnedModels.unshift(mKey);
          this.saveSettings();
          this.renderCompareModal();
        };
      });

      let isSyncing = false;
      scrollContainers.forEach(sc => {
        sc.addEventListener('scroll', () => {
          if (isSyncing) return;
          isSyncing = true;
          const sl = sc.scrollLeft;
          scrollContainers.forEach(other => {
            if (other !== sc) other.scrollLeft = sl;
          });
          requestAnimationFrame(() => { isSyncing = false; });
        });
      });
    }
  };

  function waitForMap() {
    if (global.map && typeof global.map.on === 'function') {
      Engine.attachToMap(global.map);
    } else {
      setTimeout(waitForMap, 500);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForMap);
  } else {
    waitForMap();
  }

  global.PointForecastEngine = Engine;
})(window);
