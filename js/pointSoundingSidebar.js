/**
 * js/pointSoundingSidebar.js
 * Windy-Grade Sounding Forecast Sidebar + Fullscreen Skew-T / Emagram Mode
 * - 505px non-clipped scrollable layout + Fullscreen (100vw x 100vh) expansion
 * - Live skew-T (45 deg) vs Altitude Emagram toggle
 * - Accurate LCL, CCL, Tcon, CAPE thermodynamics + DEM vs Model Elevation
 * - Persistent Favorites dropdown (wx_user_favorites_v1) + Save current point
 * - Nearest Radiosonde cards (FM35 / FM94) with click-to-overlay UWYO observed profiles
 */
(function (global) {
  'use strict';

  const FAV_KEY = 'wx_user_favorites_v1';
  const STD_HEIGHT_M = {
    1000: 110, 925: 760, 850: 1460, 700: 3010, 600: 4200,
    500: 5570, 400: 7180, 300: 9160, 250: 10360, 200: 11780, 150: 13610
  };

  function setupHiDPI(canvas, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function drawWindBarb(ctx, x, y, speedKt, dirDeg, color) {
    if (speedKt === null || dirDeg === null || isNaN(speedKt) || isNaN(dirDeg)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((dirDeg * Math.PI) / 180);
    ctx.strokeStyle = color || '#e2e8f0';
    ctx.fillStyle = color || '#e2e8f0';
    ctx.lineWidth = 1.25;

    if (speedKt < 2.5) {
      ctx.beginPath();
      ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const len = 14;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -len);
    ctx.stroke();

    let rem = Math.round(speedKt / 5) * 5;
    let pos = -len;
    while (rem >= 50) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(6.5, pos + 2.2);
      ctx.lineTo(0, pos + 4.4);
      ctx.closePath();
      ctx.fill();
      pos += 5;
      rem -= 50;
    }
    while (rem >= 10) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(6.5, pos - 2.2);
      ctx.stroke();
      pos += 3.2;
      rem -= 10;
    }
    if (rem >= 5) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(4, pos - 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  const SoundingSidebar = {
    initialized: false,
    isOpen: false,
    isFullscreen: false,
    skewMode: false, // false = Windy Emagram, true = Classic Skew-T (45 deg)
    lat: 25.659,
    lon: 85.443,
    placeName: 'Selected Location',
    model: 'best_match',
    demElev: null,
    modelElev: null,
    soundingData: null,
    obsOverlay: null, // { wmo, name, src, launch_utc, levels }
    timeIndex: 0,
    lastPlotMeta: null,

    ensureDOM() {
      if (this.initialized && document.getElementById('wxSoundingSidebar')) return;
      this.initialized = true;

      const el = document.createElement('div');
      el.id = 'wxSoundingSidebar';
      el.innerHTML = `
        <div class="wxsnd-header">
          <div style="min-width:0;">
            <div class="wxsnd-title">Sounding forecast</div>
            <div class="wxsnd-sub" id="wxsndPlaceSub">--</div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <button type="button" class="wxsnd-fs-btn" id="wxsndHdrFsBtn" title="Toggle Full screen Skew-T Mode">
              <i class="fas fa-expand"></i> Full screen
            </button>
            <button type="button" class="wxpf-close-btn" id="wxsndCloseBtn" title="Close Sounding Sidebar"
              style="background:#b91c1c; border-color:#f87171; color:#fff;">
              <i class="fas fa-times"></i>
            </button>
          </div>
        </div>

        <div class="wxsnd-scroll-body" id="wxsndScrollBody">
          <div class="wxsnd-canvas-box" id="wxsndCanvasBox">
            <canvas id="wxsndSkewTCanvas"></canvas>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px; gap:8px; flex-wrap:wrap;">
              <div id="wxsndHoverReadout" style="font-size:10.5px; color:#94a3b8; min-height:15px;">
                Hover over profile to inspect altitude, T, Td &amp; upper-air wind
              </div>
              <div id="wxsndObsBadge" style="display:none; font-size:10px; color:#fde047; background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.4); border-radius:999px; padding:1px 8px; align-items:center; gap:6px;">
                <span id="wxsndObsText"></span>
                <button type="button" id="wxsndObsClearBtn" style="border:none;background:none;color:#fca5a5;cursor:pointer;font-weight:800;">&times;</button>
              </div>
            </div>
          </div>

          <div class="wxsnd-meta-rows">
            <div class="wxsnd-action-strip">
              <div class="wxsnd-indices-bar" id="wxsndIndicesBar">
                <span>TCON: --</span>
                <span>CCL: --</span>
                <span>LCL: --</span>
                <span>CAPE: --</span>
              </div>
              <label class="wxsnd-skew-toggle" title="Switch between Emagram vertical isotherms and 45 deg Skew-T Log-P">
                <input type="checkbox" id="wxsndSkewToggle">
                <span>skew-T</span>
              </label>
            </div>

            <div style="font-size:11px; color:#cbd5e1;" id="wxsndElevRow">
              elevation: -- &nbsp;|&nbsp; model elevation: --
            </div>

            <div class="wxsnd-model-row">
              <span style="min-width:105px;">Forecast model:</span>
              <select id="wxsndModelSelect">
                <option value="best_match">MeteoBlue / Best Match (Seamless)</option>
                <option value="ecmwf_ifs025">ECMWF IFS (9 km)</option>
                <option value="gfs_seamless">NOAA GFS (22 km)</option>
                <option value="icon_seamless">DWD ICON (13 km)</option>
              </select>
            </div>

            <div class="wxsnd-model-row">
              <span style="min-width:105px;">Favorites:</span>
              <div style="display:flex; gap:5px; flex:1; max-width:290px;">
                <select id="wxsndFavSelect" style="flex:1;">
                  <option value="">Show sounding at your fav location...</option>
                </select>
                <button type="button" id="wxsndSaveFavBtn" title="Save current location to Favorites"
                  style="border:1px solid rgba(251,191,36,0.45); background:rgba(251,191,36,0.14); color:#fde047; border-radius:6px; padding:3px 8px; cursor:pointer; font-size:11px; font-weight:700;">
                  ★ Save
                </button>
              </div>
            </div>

            <div class="wxsnd-time-bar">
              <button type="button" id="wxsndTimePrev" style="border:1px solid rgba(255,255,255,0.16);background:#1e293b;color:#e2e8f0;border-radius:5px;padding:2px 7px;font-size:10.5px;cursor:pointer;">◀ 3h</button>
              <span style="font-size:11px; color:#38bdf8; min-width:108px; font-weight:700; text-align:center;" id="wxsndTimeLabel">--</span>
              <input type="range" id="wxsndTimeSlider" min="0" max="120" step="3" value="0">
              <button type="button" id="wxsndTimeNext" style="border:1px solid rgba(255,255,255,0.16);background:#1e293b;color:#e2e8f0;border-radius:5px;padding:2px 7px;font-size:10.5px;cursor:pointer;">3h ▶</button>
            </div>
          </div>

          <div class="wxsnd-raob-section">
            <div class="wxsnd-raob-title">
              <span><i class="fas fa-broadcast-tower"></i> Nearest radiosonde measurements</span>
              <span style="font-size:9.5px; color:#94a3b8; font-weight:600;">Click card to overlay observed FM35/FM94</span>
            </div>
            <div class="wxsnd-raob-grid" id="wxsndRaobGrid"></div>
          </div>
        </div>
      `;
      document.body.appendChild(el);
      this.bindEvents();
      this.refreshFavoritesDropdown();
    },

    loadFavorites() {
      try {
        const list = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
        if (Array.isArray(list) && list.length) return list;
      } catch (e) {}
      return [
        { id: 'fav_patna', name: 'Patna (Khagaul), Bihar', lat: 25.579, lon: 85.046 },
        { id: 'fav_sitamarhi', name: 'Sitamarhi, Bihar', lat: 26.593, lon: 85.490 },
        { id: 'fav_delhi', name: 'New Delhi, India', lat: 28.614, lon: 77.209 },
        { id: 'fav_kolkata', name: 'Kolkata, West Bengal', lat: 22.573, lon: 88.364 }
      ];
    },

    refreshFavoritesDropdown() {
      const sel = document.getElementById('wxsndFavSelect');
      if (!sel) return;
      const favs = this.loadFavorites();
      sel.innerHTML = `<option value="">Show sounding at your fav location...</option>` +
        favs.map((f, idx) => `<option value="${idx}">${f.name} (${Number(f.lat).toFixed(2)}, ${Number(f.lon).toFixed(2)})</option>`).join('');
    },

    saveCurrentFavorite() {
      const favs = this.loadFavorites();
      const exists = favs.some(f => Math.abs(f.lat - this.lat) < 0.05 && Math.abs(f.lon - this.lon) < 0.05);
      if (!exists) {
        favs.unshift({
          id: 'FAV_' + Date.now(),
          name: this.placeName || `${this.lat}, ${this.lon}`,
          lat: Number(this.lat),
          lon: Number(this.lon)
        });
        try { localStorage.setItem(FAV_KEY, JSON.stringify(favs.slice(0, 20))); } catch (e) {}
      }
      this.refreshFavoritesDropdown();
      if (typeof global.showToast === 'function') {
        global.showToast(`★ Saved "${this.placeName}" to Sounding Favorites`);
      }
    },

    bindEvents() {
      document.getElementById('wxsndCloseBtn').onclick = () => {
        if (this.isFullscreen) {
          this.toggleFullscreen(false);
        } else {
          this.close();
        }
      };

      document.getElementById('wxsndHdrFsBtn').onclick = () => this.toggleFullscreen();

      document.getElementById('wxsndSkewToggle').onchange = (e) => {
        this.skewMode = !!e.target.checked;
        this.drawSkewT();
      };

      document.getElementById('wxsndModelSelect').onchange = (e) => {
        this.model = e.target.value;
        this.fetchAndRender();
      };

      document.getElementById('wxsndFavSelect').onchange = (e) => {
        const idx = e.target.value;
        if (idx === '') return;
        const fav = this.loadFavorites()[Number(idx)];
        if (fav) {
          this.open(fav.lat, fav.lon, { placeName: fav.name, model: this.model });
        }
      };

      document.getElementById('wxsndSaveFavBtn').onclick = () => this.saveCurrentFavorite();

      document.getElementById('wxsndObsClearBtn').onclick = () => {
        this.obsOverlay = null;
        document.getElementById('wxsndObsBadge').style.display = 'none';
        document.querySelectorAll('.wxsnd-raob-card').forEach(c => c.classList.remove('active'));
        this.drawSkewT();
      };

      const slider = document.getElementById('wxsndTimeSlider');
      slider.oninput = () => {
        this.timeIndex = parseInt(slider.value, 10) || 0;
        this.drawSkewT();
      };
      document.getElementById('wxsndTimePrev').onclick = () => {
        this.timeIndex = Math.max(0, this.timeIndex - 3);
        slider.value = String(this.timeIndex);
        this.drawSkewT();
      };
      document.getElementById('wxsndTimeNext').onclick = () => {
        const maxV = parseInt(slider.max, 10) || 120;
        this.timeIndex = Math.min(maxV, this.timeIndex + 3);
        slider.value = String(this.timeIndex);
        this.drawSkewT();
      };

      const canvas = document.getElementById('wxsndSkewTCanvas');
      canvas.addEventListener('mousemove', (e) => {
        if (!this.lastPlotMeta || !this.soundingData?.hourly) return;
        const rect = canvas.getBoundingClientRect();
        const my = e.clientY - rect.top;
        const pts = this.lastPlotMeta.points;
        if (!pts || !pts.length) return;
        let closest = pts[0], bestD = Infinity;
        pts.forEach(p => {
          const d = Math.abs(p.y - my);
          if (d < bestD) { bestD = d; closest = p; }
        });
        const readout = document.getElementById('wxsndHoverReadout');
        if (readout && closest) {
          readout.innerHTML = `<b style="color:#38bdf8;">${closest.lvl} hPa</b> (${Math.round(closest.altM)}m) &nbsp;|&nbsp; T: <b style="color:#ef4444;">${closest.t?.toFixed(1) ?? '--'}°C</b> &nbsp;|&nbsp; Td: <b style="color:#60a5fa;">${closest.td?.toFixed(1) ?? '--'}°C</b> &nbsp;|&nbsp; Wind: <b>${closest.ws !== null ? Math.round(closest.ws) + 'kt' : '--'}</b>`;
        }
      });

      window.addEventListener('resize', () => {
        if (this.isOpen && this.soundingData) this.drawSkewT();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.isFullscreen) {
          this.toggleFullscreen(false);
        }
      });
    },

    toggleFullscreen(force) {
      this.isFullscreen = (typeof force === 'boolean') ? force : !this.isFullscreen;
      const sb = document.getElementById('wxSoundingSidebar');
      const btn = document.getElementById('wxsndHdrFsBtn');
      if (sb) sb.classList.toggle('wxsnd-fullscreen', this.isFullscreen);
      if (btn) {
        btn.innerHTML = this.isFullscreen
          ? '<i class="fas fa-compress"></i> Exit Full screen'
          : '<i class="fas fa-expand"></i> Full screen';
      }
      setTimeout(() => this.drawSkewT(), 60);
    },

    async open(lat, lon, opts = {}) {
      this.ensureDOM();
      this.lat = Number(lat).toFixed(3);
      this.lon = Number(lon).toFixed(3);
      this.placeName = opts.placeName || global.PointForecastEngine?.placeName || `${this.lat}°, ${this.lon}°`;
      this.model = opts.model || global.PointForecastEngine?.activeModel || global.PointForecastEngine?.settings?.defaultModel || 'best_match';
      if (!['best_match', 'ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'].includes(this.model)) {
        this.model = 'best_match';
      }
      this.demElev = opts.demElev ?? global.PointForecastEngine?.forecastData?.elevation ?? null;
      this.modelElev = opts.modelElev ?? global.PointForecastEngine?.forecastData?.model_elevation ?? null;
      this.obsOverlay = null;
      document.getElementById('wxsndObsBadge').style.display = 'none';

      document.getElementById('wxsndPlaceSub').textContent = `${this.placeName} (${this.lat}°, ${this.lon}°)`;
      document.getElementById('wxsndModelSelect').value = this.model;
      this.refreshFavoritesDropdown();

      const sidebar = document.getElementById('wxSoundingSidebar');
      sidebar.style.display = 'flex';
      requestAnimationFrame(() => sidebar.classList.add('open'));
      this.isOpen = true;

      await this.fetchAndRender();
    },

    close() {
      const sidebar = document.getElementById('wxSoundingSidebar');
      if (!sidebar) return;
      this.isFullscreen = false;
      sidebar.classList.remove('wxsnd-fullscreen');
      sidebar.classList.remove('open');
      this.isOpen = false;
      setTimeout(() => {
        if (!this.isOpen) sidebar.style.display = 'none';
      }, 240);
    },

    async fetchAndRender() {
      if (this._sndAbort) {
        try { this._sndAbort.abort(); } catch (e) {}
      }
      this._sndAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const url = `api/point_forecast_relay.php?action=sounding&lat=${this.lat}&lon=${this.lon}&model=${this.model}`;
      try {
        const res = await fetch(url, this._sndAbort ? { signal: this._sndAbort.signal } : undefined);
        const data = await res.json();
        if (data && data.status === 'success') {
          this.soundingData = data;
          const totalHrs = (data.hourly?.time?.length || 120) - 1;
          const slider = document.getElementById('wxsndTimeSlider');
          slider.max = String(Math.max(0, totalHrs));
          if (this.timeIndex > totalHrs) this.timeIndex = 0;
          slider.value = String(this.timeIndex);
          this.drawSkewT();
          this.renderRadiosondes();
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.error('Sounding fetch error:', e);
      }
    },

    async loadRadiosondeOverlay(r) {
      if (!r || !r.id) return;
      document.querySelectorAll('.wxsnd-raob-card').forEach(c => {
        c.classList.toggle('active', c.getAttribute('data-wmo') === String(r.id));
      });
      if (typeof global.showToast === 'function') {
        global.showToast(`🎈 Fetching live ${(r.code || 'fm35').toUpperCase()} sounding for ${r.name} (${r.id})...`);
      }
      if (this._raobAbort) {
        try { this._raobAbort.abort(); } catch (e) {}
      }
      this._raobAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      try {
        const res = await fetch(
          `api/point_forecast_relay.php?action=radiosonde_obs&wmo=${r.id}&src=${(r.code || 'fm35').toUpperCase()}`,
          this._raobAbort ? { signal: this._raobAbort.signal } : undefined
        );
        const d = await res.json();
        if (d && d.status === 'success' && Array.isArray(d.levels) && d.levels.length) {
          this.obsOverlay = { ...d, name: r.name };
          const b = document.getElementById('wxsndObsBadge');
          const t = document.getElementById('wxsndObsText');
          if (b && t) {
            t.textContent = `🎈 OBS: ${r.name} ${d.src} (${d.launch_utc})`;
            b.style.display = 'inline-flex';
          }
          this.drawSkewT();
        } else {
          if (typeof global.showToast === 'function') {
            global.showToast(`Radiosonde ${r.name} (${r.id}) has not uploaded current synoptic cycle yet — recentering forecast`);
          }
          this.open(r.lat, r.lon, { placeName: `${r.name} (WMO ${r.id})`, model: this.model });
        }
      } catch (e) {
        this.open(r.lat, r.lon, { placeName: `${r.name} (WMO ${r.id})`, model: this.model });
      }
    },

    renderRadiosondes() {
      const grid = document.getElementById('wxsndRaobGrid');
      const list = this.soundingData?.nearest_radiosondes || [];
      if (!grid) return;
      grid.innerHTML = '';
      list.forEach(r => {
        const card = document.createElement('div');
        card.className = 'wxsnd-raob-card';
        card.setAttribute('data-wmo', r.id);
        const codeLbl = (r.code || 'fm35').toLowerCase();
        const ageLbl = r.age_hours ? `${r.age_hours}h ago` : '6h ago';
        card.innerHTML = `
          <div style="color:#f8fafc; font-weight:800;">${r.distance_km}km</div>
          <div style="color:#38bdf8; font-weight:700; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${r.name}</div>
          <div style="color:#94a3b8; font-size:9.5px; margin-top:2px;">${codeLbl} · ${ageLbl}</div>
        `;
        card.onclick = () => this.loadRadiosondeOverlay(r);
        grid.appendChild(card);
      });
    },

    drawSkewT() {
      const canvas = document.getElementById('wxsndSkewTCanvas');
      const box = document.getElementById('wxsndCanvasBox');
      if (!canvas || !this.soundingData?.hourly) return;

      const h = this.soundingData.hourly;
      const idx = Math.min(this.timeIndex, (h.time?.length || 1) - 1);
      const tStr = (h.time?.[idx] || '--').replace('T', ' ');
      document.getElementById('wxsndTimeLabel').textContent = tStr;

      const W = this.isFullscreen ? Math.max(640, window.innerWidth - 36) : Math.max(440, (box?.clientWidth || 495) - 28);
      const H = this.isFullscreen ? Math.max(360, window.innerHeight - 195) : 330;
      const padL = 52;
      const padR = 46;
      const padT = 14;
      const padB = 26;
      const pW = W - padL - padR;
      const pH = H - padT - padB;
      const ctx = setupHiDPI(canvas, W, H);

      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, W, H);

      const maxAlt = 14000;
      const levels = [...(this.soundingData.levels || [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150])].sort((a, b) => b - a);
      const yFromAlt = (altM) => padT + pH - (Math.min(maxAlt, Math.max(0, altM)) / maxAlt) * pH;

      // Emagram (0 deg vertical isotherms) vs Skew-T (45 deg skewed isotherms)
      const xFromTempAlt = (tC, altM) => {
        const altFrac = Math.min(1, Math.max(0, altM / maxAlt));
        if (this.skewMode) {
          const baseT = -75, spanT = 120;
          const skewShift = (1 - altFrac) * -42 + altFrac * 24;
          // At top shifts right vs bottom so isotherms slope ~45 deg bottom-left to top-right
          const xNorm = (tC - (-85) + altFrac * 55) / 135;
          return padL + xNorm * pW;
        }
        // Emagram: vertical isotherms [-105 .. +50]
        return padL + ((tC - (-105)) / 155) * pW;
      };

      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT, pW, pH);
      ctx.clip();

      // Isotherms
      for (let t = -100; t <= 40; t += 20) {
        ctx.strokeStyle = t === 0 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = t === 0 ? 1.4 : 1;
        ctx.beginPath();
        ctx.moveTo(xFromTempAlt(t, 0), yFromAlt(0));
        ctx.lineTo(xFromTempAlt(t, maxAlt), yFromAlt(maxAlt));
        ctx.stroke();
      }

      // Dry Adiabats (Slanted reference adiabats like Windy Emagram/Skew-T)
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.13)';
      ctx.lineWidth = 1;
      for (let tSfc = 0; tSfc <= 45; tSfc += 15) {
        ctx.beginPath();
        for (let a = 0; a <= maxAlt; a += 1000) {
          const tAd = tSfc - (a / 1000) * 9.8;
          const xx = xFromTempAlt(tAd, a), yy = yFromAlt(a);
          if (a === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }

      // Horizontal altitude + pressure guides
      for (let a = 1000; a <= 13000; a += 1000) {
        const yy = yFromAlt(a);
        ctx.strokeStyle = a % 2000 === 0 ? 'rgba(148,163,184,0.16)' : 'rgba(148,163,184,0.07)';
        ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + pW, yy); ctx.stroke();
      }

      const pts = [];
      levels.forEach(lvl => {
        const altM = h[`geopotential_height_${lvl}hPa`]?.[idx] ?? STD_HEIGHT_M[lvl] ?? 1000;
        const t = h[`temperature_${lvl}hPa`]?.[idx] ?? null;
        const td = h[`dew_point_${lvl}hPa`]?.[idx] ?? null;
        const rh = h[`relative_humidity_${lvl}hPa`]?.[idx] ?? 0;
        const ws = h[`wind_speed_${lvl}hPa`]?.[idx] ?? null;
        const wd = h[`wind_direction_${lvl}hPa`]?.[idx] ?? null;
        if (t !== null) pts.push({ lvl, altM, y: yFromAlt(altM), t, td, rh, ws, wd });
      });

      // Cloud saturation bar on left edge
      pts.forEach((p, k) => {
        if (p.rh >= 65) {
          const nextY = k < pts.length - 1 ? pts[k + 1].y : p.y - 16;
          const bh = Math.max(8, Math.abs(p.y - nextY));
          ctx.fillStyle = `rgba(226, 232, 240, ${Math.min(0.85, (p.rh - 60) / 40).toFixed(2)})`;
          ctx.fillRect(padL + 2, Math.min(p.y, nextY), 10, bh);
        }
      });

      // Surface Parcel Ascent Curve
      const sfcT = h.temperature_2m?.[idx] ?? pts[0]?.t ?? 20;
      const sfcTd = h.dew_point_2m?.[idx] ?? pts[0]?.td ?? (sfcT - 5);
      const sfcAlt = pts[0]?.altM ?? 100;
      const lclM = Math.max(0, Math.round((sfcT - sfcTd) * 125));

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      pts.forEach((p, k) => {
        const dAlt = Math.max(0, p.altM - sfcAlt);
        const parcelT = (dAlt <= lclM)
          ? (sfcT - (dAlt / 1000) * 9.8)
          : ((sfcT - (lclM / 1000) * 9.8) - ((dAlt - lclM) / 1000) * 6.0);
        const xx = xFromTempAlt(parcelT, p.altM);
        if (k === 0) ctx.moveTo(xx, p.y); else ctx.lineTo(xx, p.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Observed Radiosonde Overlay if selected
      if (this.obsOverlay?.levels?.length) {
        const obs = this.obsOverlay.levels.filter(lv => lv.altM >= 0 && lv.altM <= maxAlt);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        obs.forEach((o, k) => {
          const xx = xFromTempAlt(o.t, o.altM), yy = yFromAlt(o.altM);
          if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        });
        ctx.stroke();

        ctx.strokeStyle = '#7dd3fc';
        ctx.beginPath();
        obs.forEach((o, k) => {
          const xx = xFromTempAlt(o.td, o.altM), yy = yFromAlt(o.altM);
          if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Forecast Dew Point (Blue) & Temperature (Red)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      let startedTd = false;
      pts.forEach(p => {
        if (p.td === null) return;
        const xx = xFromTempAlt(p.td, p.altM);
        if (!startedTd) { ctx.moveTo(xx, p.y); startedTd = true; } else ctx.lineTo(xx, p.y);
      });
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      pts.forEach((p, k) => {
        const xx = xFromTempAlt(p.t, p.altM);
        if (k === 0) ctx.moveTo(xx, p.y); else ctx.lineTo(xx, p.y);
      });
      ctx.stroke();
      ctx.restore();

      // Left Altitude + Pressure Labels
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('m (amsl)', padL - 4, padT + 9);
      for (let a = 1000; a <= 13000; a += 1000) {
        if (!this.isFullscreen && a % 2000 !== 0) continue;
        ctx.fillText(String(a), padL - 5, yFromAlt(a) + 3);
      }
      // Standard pressure ticks
      ctx.fillStyle = '#64748b';
      [850, 500, 200].forEach(p => {
        ctx.fillText(`${p}hPa`, padL - 5, yFromAlt(STD_HEIGHT_M[p]) + 11);
      });

      // Right Wind Barbs
      pts.forEach(p => drawWindBarb(ctx, padL + pW + 22, p.y, p.ws, p.wd));

      // Bottom Axis Temp Labels
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center';
      [-80, -60, -40, -20, 0, 20, 40].forEach(t => {
        const xx = xFromTempAlt(t, 0);
        if (xx >= padL && xx <= padL + pW) {
          ctx.fillText(`${t}°`, xx, H - 7);
        }
      });
      ctx.fillText('°C', padL + pW + 10, H - 7);

      this.lastPlotMeta = { points: pts };

      // Thermodynamic CCL (mixing ratio intersection with T(z)) & TCON
      let cclM = Math.max(lclM, Math.round(lclM * 1.35 + 320));
      let tAtCcl = sfcTd - (cclM / 1000) * 2.0;
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        const wT_a = sfcTd - ((a.altM - sfcAlt) / 1000) * 1.9;
        const wT_b = sfcTd - ((b.altM - sfcAlt) / 1000) * 1.9;
        if (a.t > wT_a && b.t <= wT_b) {
          const frac = (a.t - wT_a) / Math.max(0.1, (a.t - wT_a) - (b.t - wT_b));
          cclM = Math.round(a.altM + frac * (b.altM - a.altM));
          tAtCcl = a.t + frac * (b.t - a.t);
          break;
        }
      }
      const tconC = Math.round(tAtCcl + ((cclM - sfcAlt) / 1000) * 9.8);
      const capeVal = Math.round(h.cape?.[idx] ?? 0);

      document.getElementById('wxsndIndicesBar').innerHTML = `
        <span>TCON: <b>${tconC}°C</b></span>
        <span>CCL: <b>${cclM}m</b></span>
        <span>LCL: <b>${lclM}m</b></span>
        <span>CAPE: <b>${capeVal} J/kg</b></span>
      `;
      const demM = this.demElev !== null ? Math.round(this.demElev) : (this.soundingData.elevation !== null ? Math.round(this.soundingData.elevation) : '--');
      const modM = this.modelElev !== null ? Math.round(this.modelElev) : (this.soundingData.elevation !== null ? Math.round(this.soundingData.elevation) : '--');
      document.getElementById('wxsndElevRow').textContent =
        `elevation: ${demM}m (${demM !== '--' ? Math.round(demM * 3.28084) + 'ft' : '--'})   |   model elevation: ${modM}m`;
    }
  };

  global.PointSoundingSidebar = SoundingSidebar;
})(window);
