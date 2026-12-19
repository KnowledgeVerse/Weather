/**
 * js/windySearchToolsEngine.js
 * Windy-Grade Top-Left Location Search Bar, Instant Context Menu (8 Actions),
 * Interactive Weather Picker Cursor Tooltip, Multi-Point Geodesic Distance Ruler,
 * Astronomical Sun/Moon Position Popover & 48h Wind Trajectory Plumes.
 */
(function (global) {
  'use strict';

  const DEFAULT_PT = { lat: 25.579, lon: 85.046, name: 'Khagaul, Bihar', elevM: 58 };

  function toDMS(deg, isLat) {
    const abs = Math.abs(Number(deg) || 0);
    const d = Math.floor(abs);
    const mF = (abs - d) * 60;
    const m = Math.floor(mF);
    const s = Math.round((mF - m) * 60);
    const dir = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
    return `${dir}${d}°${String(m).padStart(2, '0')}′${String(s).padStart(2, '0')}″`;
  }

  function escHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371.0;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  }

  function initialBearingDeg(lat1, lon1, lat2, lon2) {
    const f1 = lat1 * Math.PI / 180, f2 = lat2 * Math.PI / 180;
    const dl = (lon2 - lon1) * Math.PI / 180;
    const y = Math.sin(dl) * Math.cos(f2);
    const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  }

  function wmoLabel(code) {
    const c = Number(code);
    if (c === 0) return 'Clear sky';
    if (c <= 2) return 'Partly cloudy';
    if (c === 3) return 'Overcast';
    if (c === 45 || c === 48) return 'Fog / Mist';
    if (c >= 51 && c <= 57) return 'Drizzle';
    if (c >= 61 && c <= 67) return 'Rain';
    if (c >= 71 && c <= 77) return 'Snow';
    if (c >= 80 && c <= 82) return 'Rain showers';
    if (c >= 95) return 'Thunderstorm';
    return 'Fair';
  }

  // NOAA Solar + Synodic Moon Astronomy Calculator
  function computeSunMoon(lat, lon, dateObj) {
    const now = dateObj || new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
    const rad = Math.PI / 180;
    const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
    const gamma = (2 * Math.PI / 365) * (dayOfYear - 1 + (now.getHours() - 12) / 24);

    const eqTime = 229.18 * (
      0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma)
    );
    const decl = 0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);

    const tzMin = -now.getTimezoneOffset();
    const solarNoonMin = 720 - 4 * lon - eqTime + tzMin;

    function haForZenith(zenithDeg) {
      const latR = lat * rad;
      const cosH = (Math.cos(zenithDeg * rad) / (Math.cos(latR) * Math.cos(decl))) - Math.tan(latR) * Math.tan(decl);
      if (cosH > 1) return null;
      if (cosH < -1) return null;
      return Math.acos(cosH) / rad; // degrees
    }

    const haRise = haForZenith(90.833);
    const haCivil = haForZenith(96.0);

    function fmtMin(m) {
      if (m === null || isNaN(m)) return '--:--';
      let tot = ((Math.round(m) % 1440) + 1440) % 1440;
      const h24 = Math.floor(tot / 60);
      const mm = tot % 60;
      const ap = h24 >= 12 ? 'PM' : 'AM';
      const h12 = (h24 % 12) || 12;
      return `${h12}:${String(mm).padStart(2, '0')} ${ap}`;
    }

    const sunriseMin = haRise !== null ? solarNoonMin - 4 * haRise : null;
    const sunsetMin = haRise !== null ? solarNoonMin + 4 * haRise : null;
    const dawnMin = haCivil !== null ? solarNoonMin - 4 * haCivil : null;
    const duskMin = haCivil !== null ? solarNoonMin + 4 * haCivil : null;

    // Instantaneous solar elevation & azimuth
    const curMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const trueSolarTime = (curMin + eqTime + 4 * lon - tzMin + 1440) % 1440;
    const hourAngleDeg = trueSolarTime / 4 < 0 ? (trueSolarTime / 4 + 180) : (trueSolarTime / 4 - 180);
    const haR = hourAngleDeg * rad;
    const latR = lat * rad;
    const cosZen = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(haR);
    const zenR = Math.acos(Math.max(-1, Math.min(1, cosZen)));
    const solarElev = 90 - zenR / rad;
    let solarAz = 0;
    if (Math.sin(zenR) > 1e-4) {
      const cosAz = (Math.sin(latR) * cosZen - Math.sin(decl)) / (Math.cos(latR) * Math.sin(zenR));
      const azDeg = Math.acos(Math.max(-1, Math.min(1, cosAz))) / rad;
      solarAz = hourAngleDeg > 0 ? (azDeg + 180) % 360 : (540 - azDeg) % 360;
    }

    // Moon Phase (synodic month 29.530588853d from known New Moon JD 2451550.09766)
    const jd = now.getTime() / 86400000 + 2440587.5;
    const synodic = 29.530588853;
    const cycles = (jd - 2451550.09766) / synodic;
    const phase = cycles - Math.floor(cycles); // 0..1
    const ageDays = phase * synodic;
    const illumPct = Math.round(50 * (1 - Math.cos(2 * Math.PI * phase)));
    let moonName = 'New Moon';
    if (phase < 0.03 || phase >= 0.97) moonName = 'New Moon';
    else if (phase < 0.22) moonName = 'Waxing Crescent';
    else if (phase < 0.28) moonName = 'First Quarter';
    else if (phase < 0.47) moonName = 'Waxing Gibbous';
    else if (phase < 0.53) moonName = 'Full Moon';
    else if (phase < 0.72) moonName = 'Waning Gibbous';
    else if (phase < 0.78) moonName = 'Last Quarter';
    else moonName = 'Waning Crescent';

    const dayLenMin = haRise !== null ? Math.round(haRise * 8) : 720;
    return {
      dawn: fmtMin(dawnMin),
      sunrise: fmtMin(sunriseMin),
      noon: fmtMin(solarNoonMin),
      sunset: fmtMin(sunsetMin),
      dusk: fmtMin(duskMin),
      dayLen: `${Math.floor(dayLenMin / 60)}h ${String(dayLenMin % 60).padStart(2, '0')}m`,
      solarElev: solarElev.toFixed(1),
      solarAz: Math.round(solarAz),
      moonPhase: phase,
      moonAge: ageDays.toFixed(1),
      moonIllum: illumPct,
      moonName,
      tsLabel: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  }

  function renderMoonSvg(phase) {
    // 48x48 clean vector moon phase disc
    const r = 20, cx = 24, cy = 24;
    const waxing = phase <= 0.5;
    const rx = Math.abs(Math.cos(phase * 2 * Math.PI)) * r;
    const sweepTerm = phase <= 0.25 ? 0 : (phase <= 0.5 ? 1 : (phase <= 0.75 ? 0 : 1));
    const sweepOuter = waxing ? 1 : 0;
    const d = `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweepOuter} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepTerm} ${cx} ${cy - r} Z`;
    return `
      <svg width="48" height="48" viewBox="0 0 48 48">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#1e293b" stroke="#475569" stroke-width="1.2"/>
        <path d="${d}" fill="#fef08a"/>
        <circle cx="18" cy="17" r="2.2" fill="rgba(148,163,184,0.22)"/>
        <circle cx="29" cy="27" r="3" fill="rgba(148,163,184,0.18)"/>
      </svg>
    `;
  }

  const Engine = {
    initialized: false,
    filter: 'all', // 'all' | 'airports' | 'wmo' | 'cities'
    activeTool: null, // null | 'picker' | 'ruler' | 'trajectory'
    currentPoint: { ...DEFAULT_PT },
    airportsCatalog: [],
    searchTimer: null,
    contextOpen: false,

    // Picker state
    pickerActive: false,
    pickerTimer: null,
    pickerCache: {},

    // Ruler state
    rulerActive: false,
    rulerPts: [],
    rulerLayer: null,
    rulerBanner: null,

    // Trajectory state
    trajActive: false,
    trajLevel: '850hPa',
    trajLayer: null,
    trajBanner: null,

    ensureDOM() {
      if (this.initialized && document.getElementById('wxSearchBarWrap')) return;
      this.initialized = true;

      const wrap = document.createElement('div');
      wrap.id = 'wxSearchBarWrap';
      wrap.innerHTML = `
        <div class="wxsb-top-row">
          <div class="wxsb-input-pill" id="wxsbInputPill">
            <i class="fas fa-search" style="color:#64748b; font-size:13px;"></i>
            <input type="text" id="wxSearchInput" placeholder="Search city, airport (VEPT), WMO..." autocomplete="off" />
            <button type="button" class="wxsb-icon-btn" id="wxsbClearBtn" title="Clear search" style="display:none;"><i class="fas fa-times"></i></button>
            <button type="button" class="wxsb-icon-btn" id="wxsbLocateBtn" title="Use my current location"><i class="fas fa-crosshairs"></i></button>
            <button type="button" class="wxsb-icon-btn" id="wxsbMenuToggleBtn" title="Toggle Location Actions Menu"><i class="fas fa-sliders-h"></i></button>
          </div>
          <button type="button" class="wxsb-pf-toggle is-on" id="wxsbPointForecastToggleBtn" title="Point Forecast: ON (Click to disable map point forecast)" aria-pressed="true">
            <span class="wxsb-pf-dot"></span>
            <i class="fas fa-map-pin" style="font-size:11px;"></i>
            <span>Point Fcst</span>
          </button>
        </div>

        <div class="wxsb-dropdown" id="wxSearchDropdown">
          <div id="wxsbSearchPane">
            <div class="wxsb-filter-row" id="wxsbFilterRow">
              <button type="button" class="wxsb-flt-pill active" data-flt="all">All</button>
              <button type="button" class="wxsb-flt-pill" data-flt="airports">✈️ Airports</button>
              <button type="button" class="wxsb-flt-pill" data-flt="wmo">🌡️ WMO</button>
              <button type="button" class="wxsb-flt-pill" data-flt="cities">🏙️ Cities</button>
            </div>
            <div class="wxsb-results" id="wxsbResultsList"></div>
          </div>

          <div class="wxsb-ctx-card" id="wxsbCtxCard">
            <div class="wxsb-ctx-meta">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                <div style="display:flex; align-items:center; gap:7px; min-width:0;">
                  <i class="fas fa-location-dot" style="color:#fde047; font-size:13px;"></i>
                  <span id="wxsbCtxName" style="font-weight:800; font-size:13.5px; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Khagaul</span>
                </div>
                <button type="button" id="wxsbCtxCloseBtn" style="border:none;background:transparent;color:#94a3b8;font-size:15px;cursor:pointer;line-height:1;" title="Close menu">&times;</button>
              </div>
              <div id="wxsbCtxCoords" style="font-size:11px; color:#cbd5e1; cursor:pointer; display:flex; align-items:center; gap:6px;" title="Click to copy lat/lon">
                <i class="fas fa-compass" style="color:#38bdf8; width:14px;"></i>
                <span>N25°34′44″, E85°02′46″</span>
              </div>
              <div id="wxsbCtxElev" style="font-size:11px; color:#cbd5e1; display:flex; align-items:center; gap:6px;">
                <i class="fas fa-mountain" style="color:#94a3b8; width:14px;"></i>
                <span>Elevation: 58m (190ft) AMSL</span>
              </div>
            </div>

            <button type="button" class="wxsb-ctx-action" data-act="forecast">
              <i class="fas fa-cloud-sun"></i><span>Forecast for this location</span>
            </button>
            <button type="button" class="wxsb-ctx-action" data-act="nearest">
              <i class="fas fa-broadcast-tower"></i><span>Nearest weather stations</span>
            </button>
            <button type="button" class="wxsb-ctx-action" data-act="picker">
              <i class="fas fa-crosshairs"></i><span>Show weather picker</span>
            </button>
            <button type="button" class="wxsb-ctx-action" data-act="ruler">
              <i class="fas fa-ruler-combined"></i><span>Measure distance</span>
            </button>
            <button type="button" class="wxsb-ctx-action" data-act="route">
              <i class="fas fa-route"></i><span>Route planner</span>
            </button>
            <button type="button" class="wxsb-ctx-action" data-act="sounding">
              <i class="fas fa-chart-area"></i><span>Sounding</span>
            </button>
            <button type="button" class="wxsb-ctx-action" data-act="sunmoon">
              <i class="fas fa-sun"></i><span>Sun/Moon position</span>
            </button>
            <button type="button" class="wxsb-ctx-action" data-act="trajectory">
              <i class="fas fa-wind"></i><span>Wind trajectories</span>
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(wrap);

      // Sun / Moon Popover
      const sunMoon = document.createElement('div');
      sunMoon.id = 'wxSunMoonPopover';
      sunMoon.style.width = '295px';
      document.body.appendChild(sunMoon);

      // Weather Picker Cursor Tooltip
      const pickerTip = document.createElement('div');
      pickerTip.id = 'wxWindyPickerTooltip';
      pickerTip.style.pointerEvents = 'none';
      pickerTip.style.minWidth = '165px';
      document.body.appendChild(pickerTip);

      this.bindUIEvents();
      this.preloadAirports();
    },

    async preloadAirports() {
      if (global.AirportEngine?.airports?.length) {
        this.airportsCatalog = global.AirportEngine.airports;
        return;
      }
      try {
        const res = await fetch('api/ogimet_station_relay.php?action=airports_catalog');
        const d = await res.json();
        if (d && Array.isArray(d.airports)) this.airportsCatalog = d.airports;
      } catch (e) {}
    },

    bindUIEvents() {
      const inp = document.getElementById('wxSearchInput');
      const clr = document.getElementById('wxsbClearBtn');
      const locBtn = document.getElementById('wxsbLocateBtn');
      const menuBtn = document.getElementById('wxsbMenuToggleBtn');
      const pfToggleBtn = document.getElementById('wxsbPointForecastToggleBtn');
      const dd = document.getElementById('wxSearchDropdown');

      if (pfToggleBtn) {
        pfToggleBtn.onclick = () => {
          if (global.PointForecastEngine && typeof global.PointForecastEngine.togglePickMode === 'function') {
            global.PointForecastEngine.togglePickMode();
          }
        };
      }
      const searchPane = document.getElementById('wxsbSearchPane');
      const ctxCard = document.getElementById('wxsbCtxCard');

      inp.addEventListener('focus', () => {
        if (inp.value.trim() === this.currentPoint.name && !inp.dataset.typing) {
          inp.select();
        }
        if (inp.value.trim().length > 0 && !this.contextOpen) {
          this.showSearchPane();
        }
      });

      inp.addEventListener('input', () => {
        const q = inp.value.trim();
        inp.dataset.typing = '1';
        clr.style.display = q ? 'inline-block' : 'none';
        if (!q) {
          this.showSearchPane();
          this.runSearch('');
          return;
        }
        this.showSearchPane();
        clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => this.runSearch(q), 220);
      });

      clr.onclick = () => {
        inp.value = '';
        delete inp.dataset.typing;
        clr.style.display = 'none';
        this.closeDropdown();
      };

      locBtn.onclick = () => {
        if (!navigator.geolocation) {
          this.selectPoint(25.5941, 85.1376, 'Patna (GPS unavailable)', { openCtx: true, flyTo: true });
          return;
        }
        navigator.geolocation.getCurrentPosition(
          pos => this.selectPoint(pos.coords.latitude, pos.coords.longitude, 'My Location', { openCtx: true, flyTo: true }),
          () => this.selectPoint(25.5941, 85.1376, 'Patna', { openCtx: true, flyTo: true }),
          { timeout: 6000 }
        );
      };

      menuBtn.onclick = () => {
        if (dd.classList.contains('open') && ctxCard.classList.contains('open')) {
          this.closeDropdown();
        } else {
          this.showContextCard();
        }
      };

      document.getElementById('wxsbCtxCloseBtn').onclick = () => this.closeDropdown();

      document.getElementById('wxsbCtxCoords').onclick = () => {
        const txt = `${this.currentPoint.lat.toFixed(4)}, ${this.currentPoint.lon.toFixed(4)}`;
        if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
        if (typeof global.showToast === 'function') global.showToast(`📋 Copied coordinates: ${txt}`);
      };

      // Category filter pills
      document.querySelectorAll('#wxsbFilterRow .wxsb-flt-pill').forEach(btn => {
        btn.onclick = () => {
          document.querySelectorAll('#wxsbFilterRow .wxsb-flt-pill').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.filter = btn.getAttribute('data-flt');
          this.runSearch(inp.value.trim());
        };
      });

      // 8 Menu Actions
      ctxCard.querySelectorAll('.wxsb-ctx-action').forEach(btn => {
        btn.onclick = () => {
          const act = btn.getAttribute('data-act');
          this.executeAction(act);
        };
      });

      // Dismiss dropdown cleanly when clicking outside search wrap & popovers
      document.addEventListener('mousedown', (e) => {
        const wrap = document.getElementById('wxSearchBarWrap');
        const pop = document.getElementById('wxSunMoonPopover');
        if (wrap && !wrap.contains(e.target) && (!pop || !pop.contains(e.target))) {
          dd.classList.remove('open');
          this.contextOpen = false;
        }
      });
    },

    showSearchPane() {
      const dd = document.getElementById('wxSearchDropdown');
      const sp = document.getElementById('wxsbSearchPane');
      const cc = document.getElementById('wxsbCtxCard');
      if (!dd) return;
      dd.classList.add('open');
      if (sp) sp.style.display = 'block';
      if (cc) cc.classList.remove('open');
      this.contextOpen = false;
    },

    showContextCard() {
      const dd = document.getElementById('wxSearchDropdown');
      const sp = document.getElementById('wxsbSearchPane');
      const cc = document.getElementById('wxsbCtxCard');
      if (!dd || !cc) return;
      this.refreshContextMetaDOM();
      dd.classList.add('open');
      if (sp) sp.style.display = 'none';
      cc.classList.add('open');
      this.contextOpen = true;
    },

    closeDropdown() {
      const dd = document.getElementById('wxSearchDropdown');
      if (dd) dd.classList.remove('open');
      this.contextOpen = false;
    },

    refreshContextMetaDOM() {
      const p = this.currentPoint;
      const nameEl = document.getElementById('wxsbCtxName');
      const coordEl = document.querySelector('#wxsbCtxCoords span');
      const elevEl = document.querySelector('#wxsbCtxElev span');
      if (nameEl) nameEl.textContent = p.name || `${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`;
      if (coordEl) coordEl.textContent = `${toDMS(p.lat, true)}, ${toDMS(p.lon, false)}`;
      if (elevEl) {
        const em = (p.elevM !== null && p.elevM !== undefined && !isNaN(p.elevM)) ? Math.round(p.elevM) : null;
        elevEl.textContent = em !== null
          ? `Elevation: ${em}m (${Math.round(em * 3.28084).toLocaleString()}ft) AMSL`
          : 'Elevation: Loading DEM...';
      }
    },

    setResolvedMeta(lat, lon, meta) {
      if (!meta) return;
      if (Math.abs(lat - this.currentPoint.lat) > 0.02 || Math.abs(lon - this.currentPoint.lon) > 0.02) return;
      if (meta.display_name || meta.name) this.currentPoint.name = meta.display_name || meta.name;
      if (meta.elevation_m !== null && meta.elevation_m !== undefined) this.currentPoint.elevM = meta.elevation_m;
      const inp = document.getElementById('wxSearchInput');
      if (inp && document.activeElement !== inp) {
        inp.value = this.currentPoint.name;
        delete inp.dataset.typing;
        const clr = document.getElementById('wxsbClearBtn');
        if (clr) clr.style.display = 'inline-block';
      }
      this.refreshContextMetaDOM();
    },

    onPointSelected(lat, lon, name, opts) {
      this.selectPoint(lat, lon, name, {
        openCtx: opts?.openCtx !== false,
        flyTo: Boolean(opts?.flyTo),
        elevM: opts?.elevM,
        skipForecastOpen: true
      });
    },

    async selectPoint(lat, lon, customName, opts) {
      this.ensureDOM();
      this.currentPoint = {
        lat: +Number(lat).toFixed(4),
        lon: +Number(lon).toFixed(4),
        name: customName || `${Number(lat).toFixed(3)}°, ${Number(lon).toFixed(3)}°`,
        elevM: opts?.elevM ?? null
      };

      const inp = document.getElementById('wxSearchInput');
      if (inp) {
        inp.value = this.currentPoint.name;
        delete inp.dataset.typing;
        const clr = document.getElementById('wxsbClearBtn');
        if (clr) clr.style.display = 'inline-block';
      }

      if (opts?.flyTo && global.map) {
        global.map.flyTo([this.currentPoint.lat, this.currentPoint.lon], Math.max(global.map.getZoom(), 9), { duration: 0.65 });
      }
      if (!opts?.skipForecastOpen && global.PointForecastEngine) {
        global.PointForecastEngine.dropPinOnMap(this.currentPoint.lat, this.currentPoint.lon);
      }

      if (opts?.openCtx) {
        this.showContextCard();
      } else {
        this.refreshContextMetaDOM();
      }

      // Check shared point bundle cache first before hitting location_meta
      if (this.currentPoint.elevM === null || !customName || customName.includes('°')) {
        const cachedLoc = global.WeatherXPointCache?.findLoc?.(this.currentPoint.lat, this.currentPoint.lon);
        if (cachedLoc) {
          this.setResolvedMeta(this.currentPoint.lat, this.currentPoint.lon, cachedLoc);
          return;
        }
        if (this._locAbort) {
          try { this._locAbort.abort(); } catch (e) {}
        }
        this._locAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        try {
          const res = await fetch(
            `api/point_forecast_relay.php?action=location_meta&lat=${this.currentPoint.lat}&lon=${this.currentPoint.lon}`,
            this._locAbort ? { signal: this._locAbort.signal } : undefined
          );
          const d = await res.json();
          if (d && d.status === 'success') {
            this.setResolvedMeta(this.currentPoint.lat, this.currentPoint.lon, d);
          }
        } catch (e) {}
      }
    },

    async runSearch(query) {
      const box = document.getElementById('wxsbResultsList');
      if (!box) return;
      const q = (query || '').trim().toLowerCase();
      const items = [];

      // 1. Airports local match
      if (this.filter === 'all' || this.filter === 'airports') {
        const aps = (global.AirportEngine?.airports?.length ? global.AirportEngine.airports : this.airportsCatalog) || [];
        aps.forEach(a => {
          const hay = `${a.icao || ''} ${a.iata || ''} ${a.name || ''} ${a.city || ''}`.toLowerCase();
          if (!q || hay.includes(q)) {
            items.push({
              kind: 'airport',
              badge: a.icao || 'AP',
              title: `${a.icao}${a.iata ? '/' + a.iata : ''} · ${a.name || a.city}`,
              sub: a.city || 'Airport',
              lat: Number(a.lat),
              lon: Number(a.lon)
            });
          }
        });
      }

      // 2. WMO stations match (loaded caches)
      if (this.filter === 'all' || this.filter === 'wmo') {
        const wmos = [
          ...(global.WindyBottomDockEngine?.stationCache?.wmo || []),
          ...(global.NearestStationsEngine?.stations || []).filter(s => s.station_kind === 'wmo' || s.type === 'WMO')
        ];
        const seenWmo = new Set();
        wmos.forEach(w => {
          const wid = String(w.wmo || w.id || '');
          if (!wid || seenWmo.has(wid)) return;
          seenWmo.add(wid);
          const hay = `${wid} ${w.name || ''}`.toLowerCase();
          if (!q || hay.includes(q)) {
            items.push({
              kind: 'wmo',
              badge: 'WMO',
              title: `${wid} · ${w.name || 'Synoptic Station'}`,
              sub: `WMO Synoptic (${Number(w.lat).toFixed(2)}, ${Number(w.lon).toFixed(2)})`,
              lat: Number(w.lat),
              lon: Number(w.lon)
            });
          }
        });
      }

      // 3. Quick major Indian & Global favorites when empty query
      if (!q && (this.filter === 'all' || this.filter === 'cities')) {
        [
          { name: 'Patna (Khagaul), Bihar', lat: 25.579, lon: 85.046 },
          { name: 'New Delhi, India', lat: 28.6139, lon: 77.2090 },
          { name: 'Mumbai, Maharashtra', lat: 19.0760, lon: 72.8777 },
          { name: 'Kolkata, West Bengal', lat: 22.5726, lon: 88.3639 },
          { name: 'Gaya, Bihar', lat: 24.7914, lon: 85.0002 }
        ].forEach(c => items.push({ kind: 'city', badge: 'CITY', title: c.name, sub: `${c.lat.toFixed(2)}°, ${c.lon.toFixed(2)}°`, lat: c.lat, lon: c.lon }));
      }

      // 4. Open-Meteo Geocoding API for cities/towns/global search
      if (q.length >= 2 && (this.filter === 'all' || this.filter === 'cities')) {
        try {
          const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=en&format=json`);
          const g = await res.json();
          if (g && Array.isArray(g.results)) {
            g.results.forEach(r => {
              const parts = [r.admin1, r.country].filter(Boolean).join(', ');
              items.push({
                kind: 'city',
                badge: r.country_code || 'GEO',
                title: r.name,
                sub: parts || 'Location',
                lat: r.latitude,
                lon: r.longitude,
                elevM: r.elevation
              });
            });
          }
        } catch (e) {}
      }

      const sliced = items.slice(0, 14);
      if (!sliced.length) {
        box.innerHTML = `<div style="padding:12px; font-size:11.5px; color:#94a3b8; text-align:center;">No matching cities, airports or WMO stations</div>`;
        return;
      }

      box.innerHTML = sliced.map((it, idx) => `
        <div class="wxsb-res-item" data-idx="${idx}">
          <div style="min-width:0;">
            <div style="font-weight:700; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(it.title)}</div>
            <div style="font-size:10px; color:#94a3b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(it.sub)}</div>
          </div>
          <span style="font-size:9.5px; font-weight:800; padding:2px 6px; border-radius:4px; background:rgba(245,158,11,0.18); color:#fde047; flex-shrink:0;">${escHtml(it.badge)}</span>
        </div>
      `).join('');

      box.querySelectorAll('.wxsb-res-item').forEach(el => {
        el.onclick = () => {
          const it = sliced[Number(el.getAttribute('data-idx'))];
          if (!it) return;
          this.selectPoint(it.lat, it.lon, it.title.split(' · ').pop(), {
            elevM: it.elevM ?? null,
            openCtx: true,
            flyTo: true
          });
        };
      });
    },

    executeAction(act) {
      const p = this.currentPoint;
      if (!p) return;

      if (act === 'forecast') {
        this.closeDropdown();
        if (global.PointForecastEngine) {
          global.PointForecastEngine.open(p.lat, p.lon, p.name);
        }
      } else if (act === 'nearest') {
        this.closeDropdown();
        if (global.NearestStationsEngine) {
          global.NearestStationsEngine.fetchStations(p.lat, p.lon);
          if (typeof global.NearestStationsEngine.togglePanel === 'function') {
            global.NearestStationsEngine.togglePanel(true);
          }
        }
      } else if (act === 'picker') {
        this.closeDropdown();
        this.togglePicker(true);
      } else if (act === 'ruler') {
        this.closeDropdown();
        this.startRuler(p.lat, p.lon);
      } else if (act === 'route') {
        this.closeDropdown();
        if (global.WindyRoutePlanner) {
          global.WindyRoutePlanner.openWithStart(p.lat, p.lon, p.name);
        } else if (typeof global.showToast === 'function') {
          global.showToast('Route Planner is loading...');
        }
      } else if (act === 'sounding') {
        this.closeDropdown();
        if (global.PointSoundingSidebar) {
          global.PointSoundingSidebar.open(p.lat, p.lon, {
            placeName: p.name,
            model: global.PointForecastEngine?.activeModel || 'best_match',
            demElev: p.elevM
          });
        }
      } else if (act === 'sunmoon') {
        this.openSunMoon(p.lat, p.lon, p.name);
      } else if (act === 'trajectory') {
        this.closeDropdown();
        this.runTrajectory(p.lat, p.lon);
      }
    },

    // =========================================================================
    // 3. INTERACTIVE WEATHER PICKER TOOLTIP
    // =========================================================================
    togglePicker(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !this.pickerActive;
      this.pickerActive = next;
      this.activeTool = next ? 'picker' : null;
      const tip = document.getElementById('wxWindyPickerTooltip');
      if (global.map) {
        global.map.getContainer().style.cursor = next ? 'crosshair' : '';
      }
      if (!next) {
        if (tip) tip.style.display = 'none';
        if (typeof global.showToast === 'function') global.showToast('🎯 Weather Picker OFF');
        return;
      }
      if (typeof global.showToast === 'function') {
        global.showToast('🎯 Weather Picker ON — Move pointer across map for instant weather (Esc/Right-Click to stop)');
      }
      this.samplePickerAt(this.currentPoint.lat, this.currentPoint.lon, { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    },

    async samplePickerAt(lat, lon, pt) {
      const tip = document.getElementById('wxWindyPickerTooltip');
      if (!tip || !this.pickerActive) return;

      tip.style.display = 'block';
      tip.style.left = Math.min(window.innerWidth - 190, Math.max(12, pt.x + 16)) + 'px';
      tip.style.top = Math.min(window.innerHeight - 130, Math.max(12, pt.y + 14)) + 'px';

      const key = `${lat.toFixed(1)}_${lon.toFixed(1)}`;
      if (this.pickerCache[key]) {
        this.renderPickerHTML(tip, lat, lon, this.pickerCache[key]);
        return;
      }

      tip.innerHTML = `<div style="font-size:10.5px; color:#94a3b8;">${lat.toFixed(2)}°, ${lon.toFixed(2)}° · Sampling...</div>`;
      clearTimeout(this.pickerTimer);
      this.pickerTimer = setTimeout(async () => {
        if (!this.pickerActive) return;
        try {
          const url = `api/point_forecast_relay.php?action=forecast&lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&model=best_match&days=1`;
          const res = await fetch(url);
          const d = await res.json();
          if (d && d.status === 'success' && d.hourly) {
            // Find closest current hour index
            const times = d.hourly.time || [];
            const nowMs = Date.now();
            let bi = 0, bDiff = Infinity;
            times.forEach((t, i) => {
              const diff = Math.abs(Date.parse(t) - nowMs);
              if (diff < bDiff) { bDiff = diff; bi = i; }
            });
            const sample = {
              temp: d.hourly.temperature_2m?.[bi],
              dewp: d.hourly.dewpoint_2m?.[bi],
              wind: d.hourly.wind_speed_10m?.[bi],
              gust: d.hourly.wind_gusts_10m?.[bi],
              wdir: d.hourly.wind_direction_10m?.[bi],
              rain: d.hourly.precipitation?.[bi] ?? 0,
              pres: d.hourly.pressure_msl?.[bi],
              cld: d.hourly.cloud_cover?.[bi],
              wcode: d.hourly.weather_code?.[bi]
            };
            this.pickerCache[key] = sample;
            if (this.pickerActive) this.renderPickerHTML(tip, lat, lon, sample);
          }
        } catch (e) {}
      }, 180);
    },

    renderPickerHTML(tip, lat, lon, s) {
      tip.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
          <b style="font-size:13px; color:#fde047;">${s.temp !== null && s.temp !== undefined ? Math.round(s.temp) + '°C' : '--'}</b>
          <span style="font-size:10px; color:#94a3b8;">${lat.toFixed(2)}, ${lon.toFixed(2)}</span>
        </div>
        <div style="font-size:11px; color:#e2e8f0; display:grid; grid-template-columns:1fr 1fr; gap:3px 10px;">
          <span>Wind: <b>${s.wind !== null ? Math.round(s.wind) : '--'}kt</b></span>
          <span>Dir: <b>${s.wdir !== null ? Math.round(s.wdir) + '°' : '--'}</b></span>
          <span>Rain: <b>${Number(s.rain || 0).toFixed(1)}mm</b></span>
          <span>Cloud: <b>${s.cld ?? '--'}%</b></span>
        </div>
        <div style="font-size:10px; color:#38bdf8; margin-top:4px; border-top:1px solid rgba(255,255,255,0.1); padding-top:3px;">
          ${wmoLabel(s.wcode)} · ${s.pres ? Math.round(s.pres) + ' hPa' : '--'}
        </div>
      `;
    },

    // =========================================================================
    // 4. MULTI-POINT GEODESIC DISTANCE RULER
    // =========================================================================
    startRuler(startLat, startLon) {
      if (!global.map || typeof global.L === 'undefined') return;
      this.clearRuler(true);
      this.rulerActive = true;
      this.activeTool = 'ruler';
      this.rulerPts = [[startLat, startLon]];
      this.rulerLayer = global.L.layerGroup().addTo(global.map);
      global.map.getContainer().style.cursor = 'crosshair';
      this.renderRulerOverlay();
      this.showRulerBanner();
      if (typeof global.showToast === 'function') {
        global.showToast('📏 Distance Ruler ON — Click map points to measure km & NM');
      }
    },

    addRulerPoint(lat, lon) {
      if (!this.rulerActive) return;
      this.rulerPts.push([lat, lon]);
      this.renderRulerOverlay();
      this.showRulerBanner();
    },

    renderRulerOverlay() {
      if (!this.rulerLayer) return;
      this.rulerLayer.clearLayers();
      let totalKm = 0;

      if (this.rulerPts.length > 1) {
        global.L.polyline(this.rulerPts, {
          color: '#fde047', weight: 3, dashArray: '6, 6', opacity: 0.92
        }).addTo(this.rulerLayer);
      }

      this.rulerPts.forEach((pt, idx) => {
        let segHtml = `#${idx + 1} Start`;
        if (idx > 0) {
          const prev = this.rulerPts[idx - 1];
          const segKm = haversineKm(prev[0], prev[1], pt[0], pt[1]);
          const brg = Math.round(initialBearingDeg(prev[0], prev[1], pt[0], pt[1]));
          totalKm += segKm;
          const totalNm = totalKm * 0.539957;
          segHtml = `${totalKm.toFixed(1)} km (${totalNm.toFixed(1)} NM) · ${String(brg).padStart(3, '0')}°`;
        }
        const m = global.L.circleMarker(pt, {
          radius: 5.5, color: '#ffffff', weight: 2, fillColor: '#d97706', fillOpacity: 1
        }).addTo(this.rulerLayer);
        m.bindTooltip(segHtml, { permanent: true, direction: 'top', offset: [0, -6] }).openTooltip();
      });
    },

    showRulerBanner() {
      if (!this.rulerBanner) {
        const b = document.createElement('div');
        b.style.cssText = 'position:fixed; top:96px; left:332px; z-index:1200; background:rgba(15,23,42,0.95); border:1px solid rgba(253,224,71,0.5); border-radius:999px; padding:6px 14px; color:#f8fafc; font-size:12px; font-weight:700; display:flex; align-items:center; gap:10px; box-shadow:0 8px 24px rgba(0,0,0,0.55);';
        document.body.appendChild(b);
        this.rulerBanner = b;
      }
      let totalKm = 0;
      for (let i = 1; i < this.rulerPts.length; i++) {
        totalKm += haversineKm(this.rulerPts[i - 1][0], this.rulerPts[i - 1][1], this.rulerPts[i][0], this.rulerPts[i][1]);
      }
      const totalNm = totalKm * 0.539957;
      this.rulerBanner.style.display = 'flex';
      this.rulerBanner.innerHTML = `
        <i class="fas fa-ruler-combined" style="color:#fde047;"></i>
        <span>Distance (${this.rulerPts.length} pts): <b>${totalKm.toFixed(1)} km</b> · <b>${totalNm.toFixed(1)} NM</b></span>
        <button type="button" id="wxRulerCloseBtn" style="border:none;background:rgba(239,68,68,0.22);color:#fca5a5;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:800;cursor:pointer;">Exit</button>
      `;
      document.getElementById('wxRulerCloseBtn').onclick = () => this.clearRuler(false);
    },

    clearRuler(silent) {
      this.rulerActive = false;
      if (this.activeTool === 'ruler') this.activeTool = null;
      if (this.rulerLayer && global.map) {
        global.map.removeLayer(this.rulerLayer);
        this.rulerLayer = null;
      }
      if (global.map && !this.pickerActive) global.map.getContainer().style.cursor = '';
      if (this.rulerBanner) this.rulerBanner.style.display = 'none';
      if (!silent && typeof global.showToast === 'function') global.showToast('📏 Distance Ruler cleared');
    },

    // =========================================================================
    // 7. SUN / MOON POSITION POPOVER
    // =========================================================================
    openSunMoon(lat, lon, name) {
      const pop = document.getElementById('wxSunMoonPopover');
      if (!pop) return;
      const sm = computeSunMoon(lat, lon, new Date());
      pop.style.left = '332px';
      pop.style.top = '94px';
      pop.style.display = 'block';

      pop.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <div style="font-size:13px; font-weight:800; color:#fde047;">☀️ Sun & Moon · ${escHtml(name || 'Point')}</div>
          <button type="button" id="wxSunMoonClose" style="border:none;background:none;color:#94a3b8;font-size:16px;cursor:pointer;">&times;</button>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; font-size:11.5px; background:rgba(255,255,255,0.04); border-radius:8px; padding:8px;">
          <div>Dawn: <b style="color:#bae6fd;">${sm.dawn}</b></div>
          <div>Dusk: <b style="color:#c4b5fd;">${sm.dusk}</b></div>
          <div>Sunrise: <b style="color:#fde047;">${sm.sunrise}</b></div>
          <div>Sunset: <b style="color:#fb923c;">${sm.sunset}</b></div>
          <div>Solar Noon: <b>${sm.noon}</b></div>
          <div>Day Length: <b>${sm.dayLen}</b></div>
        </div>
        <div style="margin-top:8px; font-size:11.5px; color:#cbd5e1; display:flex; justify-content:space-between; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:6px;">
          <span>Sun Pos (${sm.tsLabel}):</span>
          <span>Elev <b style="color:#fde047;">${sm.solarElev}°</b> · Az <b>${sm.solarAz}°</b></span>
        </div>
        <div style="margin-top:8px; display:flex; align-items:center; gap:12px;">
          ${renderMoonSvg(sm.moonPhase)}
          <div>
            <div style="font-size:12.5px; font-weight:800; color:#fef08a;">${sm.moonName}</div>
            <div style="font-size:11px; color:#cbd5e1;">Illumination: <b>${sm.moonIllum}%</b></div>
            <div style="font-size:10.5px; color:#94a3b8;">Lunar Age: ${sm.moonAge} days</div>
          </div>
        </div>
      `;
      document.getElementById('wxSunMoonClose').onclick = () => { pop.style.display = 'none'; };
    },

    // =========================================================================
    // 8. 48-HOUR WIND TRAJECTORIES ENGINE
    // =========================================================================
    async runTrajectory(lat, lon, levelOverride) {
      if (!global.map || typeof global.L === 'undefined') return;
      const lvl = levelOverride || this.trajLevel || '850hPa';
      this.trajLevel = lvl;
      this.trajActive = true;
      this.activeTool = 'trajectory';

      // Ensure wind particles visual is turned on if available
      if (global.WeatherLayerController?.toggleLayer) {
        try { global.WeatherLayerController.toggleLayer('wind_field', true); } catch (e) {}
      }
      if (global.WeatherGridRenderer?.toggleParticles) {
        try { global.WeatherGridRenderer.toggleParticles(true); } catch (e) {}
      }

      if (typeof global.showToast === 'function') {
        global.showToast(`💨 Computing 48h ${lvl} air-parcel trajectory...`);
      }

      try {
        const res = await fetch(`api/point_forecast_relay.php?action=wind_trajectory&lat=${lat}&lon=${lon}&level=${lvl}`);
        const d = await res.json();
        if (!d || d.status !== 'success' || !Array.isArray(d.points)) return;

        if (this.trajLayer) global.map.removeLayer(this.trajLayer);
        this.trajLayer = global.L.layerGroup().addTo(global.map);

        const latLngs = d.points.map(pt => [pt.lat, pt.lon]);
        global.L.polyline(latLngs, { color: '#38bdf8', weight: 4, opacity: 0.9 }).addTo(this.trajLayer);
        global.L.polyline(latLngs, { color: '#ffffff', weight: 1.5, dashArray: '5, 7', opacity: 0.85 }).addTo(this.trajLayer);

        d.points.forEach(pt => {
          const isMajor = pt.hour === 0 || pt.hour % 12 === 0;
          if (!isMajor) return;
          const m = global.L.circleMarker([pt.lat, pt.lon], {
            radius: pt.hour === 0 ? 7 : 5,
            color: '#fff',
            weight: 2,
            fillColor: pt.hour === 0 ? '#22c55e' : '#0284c7',
            fillOpacity: 1
          }).addTo(this.trajLayer);
          m.bindTooltip(`+${pt.hour}h (${lvl}) · ${Math.round(pt.wind_kt)}kt`, {
            permanent: true, direction: 'right', offset: [6, 0]
          }).openTooltip();
        });

        this.showTrajBanner(lat, lon, lvl, d.points);
      } catch (e) {
        console.warn('Wind trajectory error:', e);
      }
    },

    showTrajBanner(lat, lon, lvl, pts) {
      if (!this.trajBanner) {
        const b = document.createElement('div');
        b.style.cssText = 'position:fixed; top:96px; left:332px; z-index:1200; background:rgba(15,23,42,0.95); border:1px solid rgba(56,189,248,0.55); border-radius:999px; padding:6px 14px; color:#f8fafc; font-size:12px; font-weight:700; display:flex; align-items:center; gap:8px; box-shadow:0 8px 24px rgba(0,0,0,0.55);';
        document.body.appendChild(b);
        this.trajBanner = b;
      }
      const end = pts[pts.length - 1];
      this.trajBanner.style.display = 'flex';
      this.trajBanner.innerHTML = `
        <i class="fas fa-wind" style="color:#38bdf8;"></i>
        <span>48h Plume (${lvl})</span>
        <button type="button" data-lvl="10m" style="border:none;border-radius:999px;padding:2px 7px;font-size:10.5px;font-weight:800;cursor:pointer;background:${lvl==='10m'?'#0284c7':'rgba(255,255,255,0.1)'};color:#fff;">10m</button>
        <button type="button" data-lvl="850hPa" style="border:none;border-radius:999px;padding:2px 7px;font-size:10.5px;font-weight:800;cursor:pointer;background:${lvl==='850hPa'?'#0284c7':'rgba(255,255,255,0.1)'};color:#fff;">850hPa</button>
        <button type="button" data-lvl="500hPa" style="border:none;border-radius:999px;padding:2px 7px;font-size:10.5px;font-weight:800;cursor:pointer;background:${lvl==='500hPa'?'#0284c7':'rgba(255,255,255,0.1)'};color:#fff;">500hPa</button>
        ${end ? `<span style="font-size:10.5px; color:#cbd5e1;">→ ${end.lat.toFixed(1)}°, ${end.lon.toFixed(1)}°</span>` : ''}
        <button type="button" id="wxTrajCloseBtn" style="border:none;background:rgba(239,68,68,0.22);color:#fca5a5;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:800;cursor:pointer;">Clear</button>
      `;
      this.trajBanner.querySelectorAll('[data-lvl]').forEach(btn => {
        btn.onclick = () => this.runTrajectory(lat, lon, btn.getAttribute('data-lvl'));
      });
      document.getElementById('wxTrajCloseBtn').onclick = () => this.clearTrajectory();
    },

    clearTrajectory() {
      this.trajActive = false;
      if (this.activeTool === 'trajectory') this.activeTool = null;
      if (this.trajLayer && global.map) {
        global.map.removeLayer(this.trajLayer);
        this.trajLayer = null;
      }
      if (this.trajBanner) this.trajBanner.style.display = 'none';
    },

    attachToMap(leafletMap) {
      if (!leafletMap || leafletMap._wxSearchAttached) return;
      leafletMap._wxSearchAttached = true;

      leafletMap.on('mousemove', (e) => {
        if (this.pickerActive && e.latlng && e.containerPoint) {
          this.samplePickerAt(e.latlng.lat, e.latlng.lng, e.containerPoint);
        }
      });

      leafletMap.on('click', (e) => {
        if (!e.latlng) return;
        if (this.rulerActive) {
          this.addRulerPoint(e.latlng.lat, e.latlng.lng);
        }
      });

      leafletMap.on('contextmenu', (e) => {
        if (this.pickerActive) {
          this.togglePicker(false);
          return;
        }
        if (e.latlng) {
          this.selectPoint(e.latlng.lat, e.latlng.lng, null, { openCtx: true, skipForecastOpen: true });
        }
      });

      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
          if (this.pickerActive) this.togglePicker(false);
          if (this.rulerActive) this.clearRuler(false);
          if (this.trajActive) this.clearTrajectory();
          this.closeDropdown();
        }
      });
    },

    init() {
      this.ensureDOM();
      if (global.map) this.attachToMap(global.map);
      if (global.PointForecastEngine) {
        this.syncPointForecastToggle(global.PointForecastEngine.pickMode !== false);
      }
    },

    syncPointForecastToggle(isOn) {
      const btn = document.getElementById('wxsbPointForecastToggleBtn');
      if (!btn) return;
      btn.classList.toggle('is-on', !!isOn);
      btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      btn.title = isOn
        ? 'Point Forecast: ON (Click to disable on map)'
        : 'Point Forecast: OFF (Click to enable on map)';
    }
  };

  function waitForMap() {
    if (global.map && typeof global.map.on === 'function') {
      Engine.init();
    } else {
      Engine.ensureDOM();
      setTimeout(waitForMap, 450);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForMap);
  } else {
    waitForMap();
  }

  global.WindySearchToolsEngine = Engine;
})(window);
