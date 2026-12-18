/**
 * js/ogimetStationEngine.js
 * 10-Day OGIMET Weather Station History Dock & Circular Wind-Compass Hover Card
 * Integrates live OGIMET/IEM ASOS historical METARs with Temperature Detail, Wind Detail,
 * Observation vs Forecast verification, About This Station sidebar, and Raw Analyzer hooks.
 */
(function (global) {
  'use strict';

  const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  function setupHiDPICanvas(canvas, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function calcRH(tempC, dewpC) {
    if (tempC === null || dewpC === null || isNaN(tempC) || isNaN(dewpC)) return null;
    const rh = 100 * Math.exp((17.625 * dewpC) / (243.04 + dewpC)) / Math.exp((17.625 * tempC) / (243.04 + tempC));
    return Math.max(1, Math.min(100, Math.round(rh)));
  }

  function windBg(kt) {
    if (kt === null || kt === undefined || isNaN(kt)) return 'rgba(51, 65, 85, 0.35)';
    if (kt < 4) return 'rgba(148, 163, 184, 0.25)';
    if (kt < 8) return 'rgba(56, 189, 248, 0.55)';
    if (kt < 14) return 'rgba(34, 197, 94, 0.72)';
    if (kt < 20) return 'rgba(234, 179, 8, 0.84)';
    if (kt < 28) return 'rgba(249, 115, 22, 0.88)';
    if (kt < 38) return 'rgba(239, 68, 68, 0.92)';
    return 'rgba(219, 39, 119, 0.95)';
  }

  function catColor(cat) {
    if (cat === 'LIFR') return '#e879f9';
    if (cat === 'IFR') return '#f87171';
    if (cat === 'MVFR') return '#60a5fa';
    return '#4ade80';
  }

  function drawVectorWeatherIcon(ctx, cx, cy, ob) {
    const phen = ob.phenomena || [];
    const wx = (ob.wx || '').toUpperCase();
    const cl = (ob.clouds || []).join(' ').toUpperCase();
    const hr = parseInt((ob.time_ist || '12:00').slice(11, 13), 10);
    const isNight = hr < 6 || hr >= 18;
    ctx.save();
    ctx.translate(cx, cy);

    const drawCloud = (ox, oy, col) => {
      ctx.fillStyle = col || '#cbd5e1';
      ctx.beginPath();
      ctx.arc(ox - 3.5, oy + 1, 3.8, 0, Math.PI * 2);
      ctx.arc(ox + 0.5, oy - 1.5, 4.6, 0, Math.PI * 2);
      ctx.arc(ox + 4.5, oy + 1, 3.5, 0, Math.PI * 2);
      ctx.fill();
    };

    if (phen.includes('TS') || wx.includes('TS')) {
      drawCloud(0, -2, '#94a3b8');
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(1, 0); ctx.lineTo(-2.5, 4.5); ctx.lineTo(0.2, 4.5); ctx.lineTo(-1, 8.5); ctx.lineTo(3, 3.5); ctx.lineTo(0.5, 3.5);
      ctx.closePath();
      ctx.fill();
    } else if (phen.includes('RA') || wx.includes('SHRA') || phen.includes('DZ') || wx.includes('DZ')) {
      drawCloud(0, -2.5, '#94a3b8');
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3, 3); ctx.lineTo(-4.5, 7);
      ctx.moveTo(0.5, 3); ctx.lineTo(-1, 7);
      ctx.moveTo(4, 3); ctx.lineTo(2.5, 7);
      ctx.stroke();
    } else if (phen.includes('FG') || phen.includes('BR') || phen.includes('HZ') || phen.includes('DUST')) {
      ctx.strokeStyle = (phen.includes('FG') ? '#cbd5e1' : '#fcd34d');
      ctx.lineWidth = 1.6;
      [-3.5, 0, 3.5].forEach(yy => {
        ctx.beginPath();
        ctx.moveTo(-6, yy); ctx.lineTo(6, yy);
        ctx.stroke();
      });
    } else if (cl.includes('OVC') || cl.includes('BKN')) {
      drawCloud(0, 0, '#cbd5e1');
    } else if (cl.includes('SCT') || cl.includes('FEW')) {
      if (!isNight) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(-3.5, -2.5, 3.6, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(-3.5, -2.5, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      drawCloud(1.5, 1.5, '#e2e8f0');
    } else {
      if (isNight) {
        ctx.fillStyle = '#fde68a';
        ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0b1120';
        ctx.beginPath(); ctx.arc(2.4, -1.2, 4.4, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.2;
        for (let a = 0; a < 8; a++) {
          const r1 = 6.2, r2 = 7.8, rad = a * Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(rad) * r1, Math.sin(rad) * r1);
          ctx.lineTo(Math.cos(rad) * r2, Math.sin(rad) * r2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function rainLevelFromWx(ob) {
    const wx = (ob.wx || '').toUpperCase();
    if (!wx) return 0;
    if (wx.includes('+TSRA') || wx.includes('+RA') || wx.includes('+SHRA')) return 8.5;
    if (wx.includes('TSRA') || wx.includes('SHRA') || wx.includes('RA')) return 4.2;
    if (wx.includes('-RA') || wx.includes('-SHRA')) return 1.5;
    if (wx.includes('DZ')) return 0.7;
    if (wx.includes('TS')) return 2.8;
    return 0;
  }

  function fmtVis(visM) {
    if (visM === null || visM === undefined) return '--';
    if (visM >= 9999) return '10+ km';
    if (visM >= 1000) return (visM / 1000).toFixed(visM % 1000 === 0 ? 0 : 1) + ' km';
    return visM + ' m';
  }

  function drawWindArrow(ctx, cx, cy, dirDeg, size, color) {
    if (dirDeg === null || dirDeg === undefined || isNaN(dirDeg)) {
      ctx.fillStyle = 'rgba(148,163,184,0.6)';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    // Meteorological wind direction is FROM, vector blows TOWARD dir + 180
    ctx.rotate(((dirDeg + 180) * Math.PI) / 180);
    ctx.fillStyle = color || '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.55, size * 0.7);
    ctx.lineTo(0, size * 0.32);
    ctx.lineTo(-size * 0.55, size * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const Engine = {
    dockEl: null,
    hoverEl: null,
    icao: '',
    meta: {},
    rawPayload: null,
    forecastPayload: null,
    mode: 'overview', // 'overview' | 'temp' | 'wind' | 'compare'
    hourly1h: false,
    colStepPx: 42,
    renderedSeries: [],
    compareSeries: [],
    hoveredIdx: -1,

    ensureDOM() {
      if (!this.dockEl) {
        const d = document.createElement('div');
        d.id = 'wxStationHistoryDock';
        d.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:space-between; padding:6px 14px; background:rgba(15,23,42,0.96); border-bottom:1px solid rgba(255,255,255,0.08); gap:10px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:9px; flex-wrap:wrap;">
              <button type="button" id="wxstCloseBtn" title="Close Station History" style="width:24px; height:24px; border-radius:50%; border:1px solid rgba(255,255,255,0.2); background:rgba(239,68,68,0.85); color:#fff; font-weight:800; cursor:pointer; line-height:1;">✕</button>
              <button type="button" id="wxstRawLeftBtn" title="Open Raw Data in SYNOP / METAR Analyzer" style="padding:4px 10px; border-radius:7px; border:1px solid rgba(56,189,248,0.65); background:rgba(14,165,233,0.25); color:#e0f2fe; font-size:11px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">📜 Raw Data</button>
              <span id="wxstTitleBadge" style="font-size:13px; font-weight:800; color:#f59e0b; letter-spacing:0.2px;">Station</span>
              <span id="wxstSourceBadge" style="font-size:10px; padding:2px 8px; border-radius:999px; background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.35); color:#7dd3fc; font-weight:700;">OGIMET 10d</span>
              <div id="wxstPhenPills" style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;"></div>
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <button type="button" id="wxstOpenAnalyzerBtn" style="padding:4px 10px; border-radius:7px; border:1px solid rgba(34,197,94,0.45); background:rgba(22,163,74,0.18); color:#dcfce7; font-size:11px; font-weight:700; cursor:pointer;">📊 All-India SYNOP &amp; METAR</button>
              <button type="button" id="wxstOpenPointFcstBtn" style="padding:4px 10px; border-radius:7px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.18); color:#fef3c7; font-size:11px; font-weight:700; cursor:pointer;">🔮 Detailed Forecast</button>
            </div>
          </div>

          <div class="wxst-body">
            <div style="flex:1; min-width:0; display:flex; position:relative; overflow:hidden; background:#0b1120;">
              <div id="wxstLeftAxis" style="width:116px; flex-shrink:0; background:rgba(15,23,42,0.96); border-right:1px solid rgba(255,255,255,0.08); display:flex; flex-direction:column; justify-content:space-between; padding:6px 10px 26px; font-size:10.5px; color:#94a3b8; font-weight:700; z-index:2; user-select:none;"></div>
              <div id="wxstScrollWrap" style="flex:1; min-width:0; overflow-x:auto; overflow-y:hidden; position:relative;">
                <canvas id="wxstCanvas" style="display:block; cursor:crosshair;"></canvas>
                <div id="wxstLoadingOverlay" style="position:absolute; inset:0; display:none; align-items:center; justify-content:center; background:rgba(11,17,32,0.82); color:#38bdf8; font-size:12.5px; font-weight:700;">Fetching 10-Day OGIMET &amp; IEM Archive...</div>
              </div>
            </div>

            <div id="wxstAboutSidebar" style="width:270px; flex-shrink:0; background:rgba(15,23,42,0.96); border-left:1px solid rgba(255,255,255,0.09); padding:10px 13px; overflow-y:auto; font-size:11px; color:#cbd5e1;">
              <div style="color:#64748b;">Select a station to view metadata...</div>
            </div>
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; padding:5px 14px; background:rgba(15,23,42,0.98); border-top:1px solid rgba(255,255,255,0.08); gap:10px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <button type="button" id="wxstHourlyBtn" style="padding:4px 10px; border-radius:999px; border:1px solid rgba(255,255,255,0.18); background:rgba(30,41,59,0.9); color:#e2e8f0; font-size:11px; font-weight:700; cursor:pointer;">⏱ 1h observations</button>
              <span style="width:1px; height:16px; background:rgba(255,255,255,0.12);"></span>
              <button type="button" class="wxst-mode-btn" data-mode="overview" style="padding:4px 11px; border-radius:999px; border:1px solid transparent; background:#dc2626; color:#fff; font-size:11px; font-weight:700; cursor:pointer;">📅 10d History Overview</button>
              <button type="button" class="wxst-mode-btn" data-mode="temp" style="padding:4px 11px; border-radius:999px; border:1px solid rgba(255,255,255,0.14); background:rgba(30,41,59,0.75); color:#cbd5e1; font-size:11px; font-weight:700; cursor:pointer;">🌡 Temperature detail</button>
              <button type="button" class="wxst-mode-btn" data-mode="wind" style="padding:4px 11px; border-radius:999px; border:1px solid rgba(255,255,255,0.14); background:rgba(30,41,59,0.75); color:#cbd5e1; font-size:11px; font-weight:700; cursor:pointer;">💨 Wind detail</button>
              <button type="button" class="wxst-mode-btn" data-mode="compare" style="padding:4px 11px; border-radius:999px; border:1px solid rgba(255,255,255,0.14); background:rgba(30,41,59,0.75); color:#cbd5e1; font-size:11px; font-weight:700; cursor:pointer;">⚖ Observation vs. forecast</button>
            </div>
            <div id="wxstFooterRight" style="font-size:10.5px; color:#94a3b8;">Hover timeline for circular Wind-Compass readout · Right-scroll for earlier days</div>
          </div>
        `;
        document.body.appendChild(d);
        this.dockEl = d;
        this.bindEvents();
      }

      if (!this.hoverEl) {
        const h = document.createElement('div');
        h.id = 'wxStationHoverCard';
        h.innerHTML = `
          <div style="flex-shrink:0; text-align:center;">
            <canvas id="wxstCompassCanvas" width="96" height="96"></canvas>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <div id="wxstHoverTime" style="font-size:12px; font-weight:800; color:#f8fafc;">--</div>
              <span id="wxstHoverCat" style="font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px; background:#166534; color:#dcfce7;">VFR</span>
            </div>
            <div class="wxst-tiles">
              <div class="wxst-tile" style="background:#fde68a;"><small>Temp / DP</small><span id="wxstHTemp">--</span></div>
              <div class="wxst-tile" style="background:#bae6fd;"><small>Wind</small><span id="wxstHWind">--</span></div>
              <div class="wxst-tile" style="background:#ddd6fe;"><small>Visibility</small><span id="wxstHVis">--</span></div>
              <div class="wxst-tile" style="background:#bbf7d0;"><small>Pressure</small><span id="wxstHQnh">--</span></div>
            </div>
            <div id="wxstHWx" style="margin-top:6px; font-size:10.5px; color:#cbd5e1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">--</div>
            <div id="wxstHRaw" style="margin-top:3px; font-family:monospace; font-size:9.5px; color:#94a3b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">--</div>
          </div>
        `;
        document.body.appendChild(h);
        this.hoverEl = h;
      }
    },

    bindEvents() {
      this.dockEl.querySelector('#wxstCloseBtn').onclick = () => this.close();
      const openStationRaw = () => {
        if (!global.IndiaSynopMetarAnalyzer) return;
        const rKind = (this.rawPayload && this.rawPayload.report_kind) || (this.meta.kind === 'wmo' || /^\d{5}$/.test(this.icao) ? 'SYNOP' : 'METAR');
        if (rKind === 'SYNOP') {
          global.IndiaSynopMetarAnalyzer.open({ tab: 'synop', wmo: this.icao, stationName: this.meta.name || this.icao });
        } else {
          global.IndiaSynopMetarAnalyzer.open({ tab: 'metar', icao: this.icao, stationName: this.meta.name || this.icao });
        }
      };
      const rawLeftBtn = this.dockEl.querySelector('#wxstRawLeftBtn');
      if (rawLeftBtn) rawLeftBtn.onclick = openStationRaw;
      this.dockEl.querySelector('#wxstOpenAnalyzerBtn').onclick = openStationRaw;
      this.dockEl.querySelector('#wxstOpenPointFcstBtn').onclick = () => {
        const lat = this.meta.lat || 25.59;
        const lon = this.meta.lon || 85.13;
        const label = `${this.icao}${this.meta.name ? ' - ' + this.meta.name : ''}`;
        this.close();
        if (global.PointForecastEngine) {
          global.PointForecastEngine.open(lat, lon, label, { station: Object.assign({ id: this.icao }, this.meta) });
        }
      };
      this.dockEl.querySelector('#wxstHourlyBtn').onclick = () => {
        this.hourly1h = !this.hourly1h;
        this.updateModeButtons();
        this.renderCurrentMode();
      };
      this.dockEl.querySelectorAll('.wxst-mode-btn').forEach(btn => {
        btn.onclick = async () => {
          this.mode = btn.getAttribute('data-mode');
          this.updateModeButtons();
          if (this.mode === 'compare' && !this.forecastPayload) {
            await this.loadForecastForComparison();
          }
          this.renderCurrentMode();
        };
      });

      const canvas = this.dockEl.querySelector('#wxstCanvas');
      canvas.addEventListener('mousemove', (e) => this.handleCanvasHover(e));
      canvas.addEventListener('mouseleave', () => {
        this.hoveredIdx = -1;
        if (this.hoverEl) this.hoverEl.classList.remove('visible');
        this.renderCurrentMode();
      });
    },

    updateModeButtons() {
      const hBtn = this.dockEl.querySelector('#wxstHourlyBtn');
      if (hBtn) {
        hBtn.style.background = this.hourly1h ? '#0284c7' : 'rgba(30,41,59,0.9)';
        hBtn.style.borderColor = this.hourly1h ? '#38bdf8' : 'rgba(255,255,255,0.18)';
        hBtn.style.color = this.hourly1h ? '#fff' : '#e2e8f0';
      }
      this.dockEl.querySelectorAll('.wxst-mode-btn').forEach(b => {
        const active = b.getAttribute('data-mode') === this.mode;
        b.style.background = active ? '#dc2626' : 'rgba(30,41,59,0.75)';
        b.style.color = active ? '#ffffff' : '#cbd5e1';
        b.style.borderColor = active ? '#f87171' : 'rgba(255,255,255,0.14)';
      });
    },

    async open(icaoOrWmo, stationMeta) {
      this.ensureDOM();
      this.icao = String(icaoOrWmo || 'VEPT').trim().toUpperCase();
      this.meta = Object.assign({ lat: 25.59, lon: 85.13, elevation_m: 52, name: '' }, stationMeta || {});
      this.mode = 'overview';
      this.forecastPayload = null;
      this.hoveredIdx = -1;

      const isWmo = this.meta.kind === 'wmo' || /^\d{5}$/.test(this.icao);
      const isBuoy = this.meta.kind === 'buoy';
      const rawLeftBtn = this.dockEl.querySelector('#wxstRawLeftBtn');
      if (rawLeftBtn) {
        rawLeftBtn.textContent = isBuoy ? `📜 Buoy Log (${this.icao})` : (isWmo ? `📜 Raw SYNOP (${this.icao})` : `📜 Raw METAR (${this.icao})`);
      }

      // Close point forecast dock if open so docks don't clash visually
      const pDock = document.getElementById('wxPointForecastDock');
      if (pDock) pDock.classList.remove('open');

      this.dockEl.classList.add('open');
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
      this.updateModeButtons();

      const titleBadge = this.dockEl.querySelector('#wxstTitleBadge');
      titleBadge.textContent = `${this.icao}${this.meta.name ? ' · ' + this.meta.name : ''} — ${isBuoy ? 'Buoy Telemetry' : (isWmo ? 'WMO SYNOP History' : 'Weather Station History')} (10d)`;

      const loading = this.dockEl.querySelector('#wxstLoadingOverlay');
      loading.style.display = 'flex';
      loading.textContent = `Fetching 10-Day OGIMET / NDBC Station History for ${this.icao}...`;

      try {
        const url = `api/ogimet_station_relay.php?action=station_metar_history&icao=${encodeURIComponent(this.icao)}&kind=${encodeURIComponent(this.meta.kind || 'auto')}${this.meta.wmo ? '&wmo=' + encodeURIComponent(this.meta.wmo) : ''}&days=10`;
        const res = await fetch(url);
        const data = await res.json();
        if (!data || data.status !== 'success') {
          throw new Error(data?.message || 'Station history unavailable');
        }
        this.rawPayload = data;
        if (rawLeftBtn) {
          const rk = data.report_kind || (isWmo ? 'SYNOP' : 'METAR');
          rawLeftBtn.textContent = `📜 Raw ${rk} (${this.icao})`;
        }
        loading.style.display = 'none';
        this.renderHeaderBadges();
        this.renderAboutSidebar();
        this.renderCurrentMode();

        // Scroll to most recent observations on the right end
        const sw = this.dockEl.querySelector('#wxstScrollWrap');
        setTimeout(() => { sw.scrollLeft = sw.scrollWidth; }, 40);
      } catch (err) {
        loading.style.display = 'flex';
        loading.textContent = `Station history unavailable for ${this.icao}: ${err.message}`;
      }
    },

    close() {
      if (this.dockEl) this.dockEl.classList.remove('open');
      if (global.WeatherXHoverCard) global.WeatherXHoverCard.hide();
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
    },

    async loadForecastForComparison() {
      const lat = this.meta.lat || 25.59;
      const lon = this.meta.lon || 85.13;
      const footer = this.dockEl.querySelector('#wxstFooterRight');
      if (footer) footer.textContent = 'Loading model forecast for Observation vs Forecast overlay...';
      try {
        const res = await fetch(`api/point_forecast_relay.php?action=forecast&lat=${lat}&lon=${lon}&model=best_match&days=5`);
        const json = await res.json();
        if (json && json.status === 'success') {
          this.forecastPayload = json;
        }
      } catch (e) {}
      if (footer) footer.textContent = 'Solid = Observed OGIMET/METAR · Dashed = Model Forecast (Observation vs Forecast)';
    },

    renderHeaderBadges() {
      const d = this.rawPayload || {};
      const srcEl = this.dockEl.querySelector('#wxstSourceBadge');
      if (srcEl) srcEl.textContent = `${d.source || 'OGIMET'} · ${d.count || 0} obs`;

      const pillsEl = this.dockEl.querySelector('#wxstPhenPills');
      if (!pillsEl) return;
      const pc = d.phenomena_counts || {};
      const items = [
        ['FG', pc.FG, '#c084fc'],
        ['BR', pc.BR, '#93c5fd'],
        ['HZ', pc.HZ, '#fcd34d'],
        ['TS', pc.TS, '#f87171'],
        ['RA', pc.RA, '#38bdf8'],
        ['GUST', pc.GUST, '#fb923c']
      ].filter(x => (x[1] || 0) > 0);

      pillsEl.innerHTML = items.length
        ? items.map(([k, v, col]) => `<span style="font-size:9.5px; padding:1px 6px; border-radius:4px; background:rgba(30,41,59,0.95); border:1px solid ${col}; color:${col}; font-weight:700;">${k}:${v}</span>`).join('')
        : `<span style="font-size:9.5px; color:#64748b;">No major haz/sigwx flags in 10d</span>`;
    },

    renderAboutSidebar() {
      const el = this.dockEl.querySelector('#wxstAboutSidebar');
      const d = this.rawPayload || {};
      const obs = d.observations || [];
      if (!el) return;

      const temps = obs.map(o => o.temp_c).filter(v => v !== null && !isNaN(v));
      const winds = obs.map(o => o.wind_kt).filter(v => v !== null && !isNaN(v));
      const gusts = obs.map(o => o.wind_gust).filter(v => v !== null && !isNaN(v));
      const tMax = temps.length ? Math.max(...temps) : '--';
      const tMin = temps.length ? Math.min(...temps) : '--';
      const peakGust = gusts.length ? Math.max(...gusts) : (winds.length ? Math.max(...winds) : '--');
      const cats = d.category_counts || {};
      const total = Math.max(1, obs.length);
      const vfrPct = Math.round(((cats.VFR || 0) / total) * 100);
      const latest = obs[obs.length - 1] || null;
      const elevM = this.meta.elevation_m || 52;
      const elevFt = Math.round(elevM * 3.28084);

      el.innerHTML = `
        <div style="font-size:12px; font-weight:800; color:#f8fafc; margin-bottom:6px; display:flex; align-items:center; justify-content:space-between;">
          <span>About this station</span>
          <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(34,197,94,0.16); color:#4ade80;">${this.icao}</span>
        </div>
        <div style="line-height:1.55; color:#cbd5e1; margin-bottom:8px;">
          <b>${esc(this.meta.name || this.icao + ' Meteorological Station')}</b><br>
          Pos: <b>${Number(this.meta.lat || 0).toFixed(3)}°N, ${Number(this.meta.lon || 0).toFixed(3)}°E</b><br>
          Elevation: <b>${elevFt}ft (${elevM}m)</b>${this.meta.wmo ? ` · WMO: <b>${esc(this.meta.wmo)}</b>` : ''}<br>
          Last Obs: <b>${latest ? esc(latest.time_ist) + ' IST' : '--'}</b>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:8px;">
          <div style="background:rgba(30,41,59,0.75); border:1px solid rgba(255,255,255,0.08); border-radius:7px; padding:5px 7px;">
            <div style="font-size:9px; color:#94a3b8;">10d Tmax / Tmin</div>
            <div style="font-size:12px; font-weight:800; color:#fbbf24;">${tMax}° / ${tMin}°C</div>
          </div>
          <div style="background:rgba(30,41,59,0.75); border:1px solid rgba(255,255,255,0.08); border-radius:7px; padding:5px 7px;">
            <div style="font-size:9px; color:#94a3b8;">Peak Gust · VFR</div>
            <div style="font-size:12px; font-weight:800; color:#38bdf8;">${peakGust} kt · ${vfrPct}%</div>
          </div>
        </div>
        ${latest ? `
          <div style="font-size:9.5px; color:#94a3b8; font-weight:700; margin-bottom:3px;">LATEST RAW REPORT</div>
          <div style="font-family:monospace; font-size:9.5px; line-height:1.4; background:#020617; border:1px solid rgba(255,255,255,0.1); border-radius:6px; padding:6px; color:#a5f3fc; word-break:break-word;">${esc(latest.raw)}</div>
        ` : ''}
      `;
    },

    buildSampledSeries() {
      const obs = (this.rawPayload && this.rawPayload.observations) ? this.rawPayload.observations : [];
      if (!obs.length) return [];
      if (this.hourly1h) {
        // Keep ~1h spacing (collapse 30-min METARs inside same hour by keeping last or SPECI)
        const byHour = new Map();
        for (const ob of obs) {
          const k = (ob.time_utc || '').slice(0, 13);
          const prev = byHour.get(k);
          if (!prev || ob.type === 'SPECI' || ob.ts > prev.ts) byHour.set(k, ob);
        }
        return Array.from(byHour.values()).sort((a, b) => a.ts - b.ts);
      } else {
        // Group into 3-hour synoptic slots (closest to 00, 03, 06, 09, 12, 15, 18, 21 UTC)
        const by3h = new Map();
        for (const ob of obs) {
          const bucket = Math.floor(ob.ts / 10800) * 10800;
          const prev = by3h.get(bucket);
          if (!prev || ob.ts > prev.ts) by3h.set(bucket, ob);
        }
        return Array.from(by3h.values()).sort((a, b) => a.ts - b.ts);
      }
    },

    renderCurrentMode() {
      if (!this.rawPayload) return;
      const canvas = this.dockEl.querySelector('#wxstCanvas');
      const leftAxis = this.dockEl.querySelector('#wxstLeftAxis');
      const H = 272;

      let series = this.buildSampledSeries();
      this.renderedSeries = series;

      if (!series.length) {
        const w = Math.max(600, this.dockEl.querySelector('#wxstScrollWrap').clientWidth);
        const ctx = setupHiDPICanvas(canvas, w, H);
        ctx.fillStyle = '#0b1120';
        ctx.fillRect(0, 0, w, H);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 13px Inter, sans-serif';
        ctx.fillText(`No recent METAR/SYNOP bulletins retrieved for ${this.icao} from OGIMET/IEM.`, 24, 136);
        leftAxis.innerHTML = '';
        return;
      }

      if (this.mode === 'compare') {
        this.renderCompareMode(canvas, leftAxis, H, series);
        return;
      }

      const stepW = this.hourly1h ? 34 : 44;
      this.colStepPx = stepW;
      const minW = Math.max(series.length * stepW + 24, this.dockEl.querySelector('#wxstScrollWrap').clientWidth || 720);
      const ctx = setupHiDPICanvas(canvas, minW, H);

      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, minW, H);

      if (this.mode === 'temp') {
        leftAxis.innerHTML = `
          <div>Day / Date</div>
          <div>Hour (IST)</div>
          <div style="color:#fbbf24;">Temp (°C)</div>
          <div style="color:#38bdf8;">Dew Point (°C)</div>
          <div style="color:#a7f3d0;">Rel Humidity %</div>
          <div>Spread (T-Td)</div>
          <div>Weather</div>
        `;
        this.drawTempDetail(ctx, series, minW, H, stepW);
      } else if (this.mode === 'wind') {
        leftAxis.innerHTML = `
          <div>Day / Date</div>
          <div>Hour (IST)</div>
          <div style="color:#38bdf8;">Wind Spd (kt)</div>
          <div style="color:#fb923c;">Wind Gusts (kt)</div>
          <div>Direction</div>
          <div>Visibility</div>
          <div>Flight Cat</div>
        `;
        this.drawWindDetail(ctx, series, minW, H, stepW);
      } else {
        leftAxis.innerHTML = `
          <div>Day / Date</div>
          <div>Hour (IST)</div>
          <div>Weather</div>
          <div style="color:#fbbf24;">Temperature</div>
          <div style="color:#7dd3fc;">Rain / Phen</div>
          <div style="color:#4ade80;">Wind / Gust</div>
          <div>Wind dir</div>
          <div style="color:#cbd5e1;">Pressure hPa</div>
          <div>Flight Cat</div>
        `;
        this.drawOverview(ctx, series, minW, H, stepW);
      }
    },

    drawDayAndHourHeaders(ctx, series, H, stepW) {
      let lastDayKey = '';
      series.forEach((ob, i) => {
        const x = i * stepW;
        const istStr = ob.time_ist || ob.time_utc;
        const dKey = istStr.slice(0, 10);
        const dt = new Date(dKey + 'T12:00:00Z');
        if (dKey !== lastDayKey) {
          lastDayKey = dKey;
          // vertical day divider
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px Inter, sans-serif';
          const lbl = `${DAY_SHORT[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTH_SHORT[dt.getUTCMonth()]}`;
          ctx.fillText(lbl, x + 5, 16);
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.035)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, 22);
          ctx.lineTo(x, H);
          ctx.stroke();
        }

        const hr = parseInt(istStr.slice(11, 13), 10);
        const h12 = hr === 0 ? '12a' : (hr < 12 ? hr + 'a' : (hr === 12 ? '12p' : (hr - 12) + 'p'));
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 9.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(h12, x + stepW / 2, 34);
        ctx.textAlign = 'left';

        // Highlight hovered column
        if (i === this.hoveredIdx) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.fillRect(x, 0, stepW, H);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
          ctx.beginPath();
          ctx.moveTo(x + stepW / 2, 22);
          ctx.lineTo(x + stepW / 2, H);
          ctx.stroke();
        }
      });
    },

    drawOverview(ctx, series, W, H, stepW) {
      this.drawDayAndHourHeaders(ctx, series, H, stepW);

      const temps = series.map(s => s.temp_c).filter(v => v !== null);
      const tMin = temps.length ? Math.min(...temps) - 2 : 5;
      const tMax = temps.length ? Math.max(...temps) + 3 : 40;
      const qnhs = series.map(s => s.qnh_hpa).filter(v => v !== null);
      const qMin = qnhs.length ? Math.min(...qnhs) - 2 : 995;
      const qMax = qnhs.length ? Math.max(...qnhs) + 2 : 1025;

      // Vector weather icons row (y: 44..60)
      series.forEach((ob, i) => {
        drawVectorWeatherIcon(ctx, i * stepW + stepW / 2, 52, ob);
      });

      // Temperature curve + soft fill (y: 66..118)
      const tTop = 72, tBot = 114;
      ctx.beginPath();
      let started = false;
      const pts = [];
      series.forEach((ob, i) => {
        if (ob.temp_c === null || ob.temp_c === undefined) return;
        const cx = i * stepW + stepW / 2;
        const cy = tBot - ((ob.temp_c - tMin) / Math.max(1, tMax - tMin)) * (tBot - tTop);
        pts.push({ cx, cy, t: ob.temp_c, i });
        if (!started) { ctx.moveTo(cx, cy); started = true; }
        else ctx.lineTo(cx, cy);
      });
      if (pts.length) {
        const grad = ctx.createLinearGradient(0, tTop, 0, tBot);
        grad.addColorStop(0, 'rgba(251, 146, 60, 0.36)');
        grad.addColorStop(1, 'rgba(251, 146, 60, 0.02)');
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.lineTo(pts[pts.length - 1].cx, tBot);
        ctx.lineTo(pts[0].cx, tBot);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.font = '700 10.5px Inter, sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      series.forEach((ob, i) => {
        if (ob.temp_c !== null && ob.temp_c !== undefined) {
          ctx.fillText(ob.temp_c + '°', i * stepW + stepW / 2, 126);
        }
      });

      // Rain / Wx bar row (y: 132..156)
      series.forEach((ob, i) => {
        const x = i * stepW;
        const rLv = rainLevelFromWx(ob);
        if (rLv > 0) {
          const bh = Math.min(20, rLv * 2.4);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + 8, 152 - bh, stepW - 16, bh);
        }
        if (ob.wx) {
          ctx.fillStyle = '#bae6fd';
          ctx.font = '700 8.5px Inter, sans-serif';
          ctx.fillText(ob.wx.slice(0, 6), x + stepW / 2, 145);
        }
      });

      // Wind speed strip + Gusts + Dir (y: 160..208)
      series.forEach((ob, i) => {
        const x = i * stepW;
        const kt = ob.wind_kt;
        ctx.fillStyle = windBg(kt);
        ctx.fillRect(x + 1, 160, stepW - 2, 20);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 10.5px Inter, sans-serif';
        ctx.fillText(kt !== null ? String(kt) : '-', x + stepW / 2, 174);

        // Gust tag
        if (ob.wind_gust) {
          ctx.fillStyle = '#fb923c';
          ctx.font = '700 9px Inter, sans-serif';
          ctx.fillText('G' + ob.wind_gust, x + stepW / 2, 190);
        }

        // Arrow
        drawWindArrow(ctx, x + stepW / 2, 203, ob.wind_dir, 5.5, '#cbd5e1');
      });

      // Pressure QNH curve (y: 214..248)
      const qTop = 218, qBot = 246;
      const qPts = [];
      ctx.beginPath();
      let qStart = false;
      series.forEach((ob, i) => {
        if (ob.qnh_hpa === null || ob.qnh_hpa === undefined) return;
        const cx = i * stepW + stepW / 2;
        const cy = qBot - ((ob.qnh_hpa - qMin) / Math.max(1, qMax - qMin)) * (qBot - qTop);
        qPts.push({ cx, cy, q: ob.qnh_hpa, i });
        if (!qStart) { ctx.moveTo(cx, cy); qStart = true; }
        else ctx.lineTo(cx, cy);
      });
      if (qPts.length) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 8.5px Inter, sans-serif';
        qPts.forEach((p, idx) => {
          if (idx % (this.hourly1h ? 6 : 3) === 0) {
            ctx.fillText(String(p.q), p.cx, Math.max(224, p.cy - 3));
          }
        });
      }

      // Flight category ribbon (y: 254..268)
      series.forEach((ob, i) => {
        const x = i * stepW;
        ctx.fillStyle = catColor(ob.flight_cat);
        ctx.fillRect(x + 1, 255, stepW - 2, 12);
        ctx.fillStyle = '#020617';
        ctx.font = '800 8.5px Inter, sans-serif';
        ctx.fillText(ob.flight_cat || 'VFR', x + stepW / 2, 264);
      });
      ctx.textAlign = 'left';
    },

    drawTempDetail(ctx, series, W, H, stepW) {
      this.drawDayAndHourHeaders(ctx, series, H, stepW);
      const allVals = [];
      series.forEach(s => {
        if (s.temp_c !== null) allVals.push(s.temp_c);
        if (s.dewp_c !== null) allVals.push(s.dewp_c);
      });
      const vMin = allVals.length ? Math.min(...allVals) - 2 : 0;
      const vMax = allVals.length ? Math.max(...allVals) + 3 : 45;
      const topY = 50, botY = 148;

      const tPts = [], dPts = [];
      series.forEach((ob, i) => {
        const cx = i * stepW + stepW / 2;
        if (ob.temp_c !== null) {
          tPts.push({ cx, cy: botY - ((ob.temp_c - vMin) / Math.max(1, vMax - vMin)) * (botY - topY), v: ob.temp_c });
        }
        if (ob.dewp_c !== null) {
          dPts.push({ cx, cy: botY - ((ob.dewp_c - vMin) / Math.max(1, vMax - vMin)) * (botY - topY), v: ob.dewp_c });
        }
      });

      // Shaded spread polygon between Temp & Dewpoint
      if (tPts.length && dPts.length && tPts.length === dPts.length) {
        ctx.beginPath();
        tPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy));
        for (let k = dPts.length - 1; k >= 0; k--) ctx.lineTo(dPts[k].cx, dPts[k].cy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.fill();
      }
      if (tPts.length) {
        ctx.beginPath();
        tPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy));
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      if (dPts.length) {
        ctx.beginPath();
        ctx.setLineDash([4, 3]);
        dPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy));
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.textAlign = 'center';
      series.forEach((ob, i) => {
        const cx = i * stepW + stepW / 2;
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 10.5px Inter, sans-serif';
        ctx.fillText(ob.temp_c !== null ? ob.temp_c + '°' : '--', cx, 168);

        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 10.5px Inter, sans-serif';
        ctx.fillText(ob.dewp_c !== null ? ob.dewp_c + '°' : '--', cx, 190);

        const rh = calcRH(ob.temp_c, ob.dewp_c);
        ctx.fillStyle = rh !== null && rh >= 90 ? '#4ade80' : '#a7f3d0';
        ctx.fillRect(i * stepW + 4, 200, stepW - 8, 16);
        ctx.fillStyle = '#020617';
        ctx.font = '800 9.5px Inter, sans-serif';
        ctx.fillText(rh !== null ? rh + '%' : '--', cx, 212);

        const spread = (ob.temp_c !== null && ob.dewp_c !== null) ? (ob.temp_c - ob.dewp_c) : null;
        ctx.fillStyle = spread !== null && spread <= 2 ? '#f472b6' : '#cbd5e1';
        ctx.font = '700 10px Inter, sans-serif';
        ctx.fillText(spread !== null ? spread + '°' : '--', cx, 236);

        drawVectorWeatherIcon(ctx, cx, 256, ob);
      });
      ctx.textAlign = 'left';
    },

    drawWindDetail(ctx, series, W, H, stepW) {
      this.drawDayAndHourHeaders(ctx, series, H, stepW);
      const maxW = Math.max(25, ...series.map(s => Math.max(s.wind_kt || 0, s.wind_gust || 0)));
      const topY = 54, botY = 148;

      // Bars for Wind & Gust envelope
      ctx.textAlign = 'center';
      series.forEach((ob, i) => {
        const x = i * stepW;
        const cx = x + stepW / 2;
        if (ob.wind_gust) {
          const gh = (ob.wind_gust / maxW) * (botY - topY);
          ctx.fillStyle = 'rgba(251, 146, 60, 0.35)';
          ctx.fillRect(x + 8, botY - gh, stepW - 16, gh);
        }
        if (ob.wind_kt !== null) {
          const wh = (ob.wind_kt / maxW) * (botY - topY);
          ctx.fillStyle = windBg(ob.wind_kt);
          ctx.fillRect(x + 8, botY - wh, stepW - 16, wh);
        }

        ctx.fillStyle = '#e0f2fe';
        ctx.font = '800 10.5px Inter, sans-serif';
        ctx.fillText(ob.wind_kt !== null ? ob.wind_kt + 'kt' : '--', cx, 168);

        ctx.fillStyle = '#fb923c';
        ctx.font = '700 10px Inter, sans-serif';
        ctx.fillText(ob.wind_gust ? ob.wind_gust + 'kt' : '-', cx, 188);

        drawWindArrow(ctx, cx, 212, ob.wind_dir, 7.5, '#38bdf8');
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 8.5px Inter, sans-serif';
        ctx.fillText(ob.wind_dir !== null ? ob.wind_dir + '°' : 'VRB', cx, 227);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 9.5px Inter, sans-serif';
        ctx.fillText(fmtVis(ob.vis_m), cx, 245);

        ctx.fillStyle = catColor(ob.flight_cat);
        ctx.fillRect(x + 2, 253, stepW - 4, 14);
        ctx.fillStyle = '#020617';
        ctx.font = '800 9px Inter, sans-serif';
        ctx.fillText(ob.flight_cat, cx, 263);
      });
      ctx.textAlign = 'left';
    },

    renderCompareMode(canvas, leftAxis, H, obsSeries) {
      leftAxis.innerHTML = `
        <div>Day / Time</div>
        <div>Source</div>
        <div style="color:#fbbf24;">Obs Temp vs Fcst</div>
        <div style="color:#38bdf8;">Obs Wind vs Fcst</div>
        <div>Temp Bias</div>
        <div>MSLP (hPa)</div>
        <div>Status</div>
      `;

      // Build combined timeline: last 48h observed + overlap & next 36h forecast matched by UTC timestamp
      const recentObs = obsSeries.slice(-18);
      const fcHourly = (this.forecastPayload && this.forecastPayload.hourly) ? this.forecastPayload.hourly : null;
      const fcMap = new Map();
      if (fcHourly && Array.isArray(fcHourly.time)) {
        fcHourly.time.forEach((tStr, idx) => {
          const ts = Math.floor(new Date(tStr + (tStr.endsWith('Z') ? '' : '+05:30')).getTime() / 1000);
          const slot = Math.round(ts / 10800) * 10800;
          fcMap.set(slot, {
            temp_c: fcHourly.temperature_2m ? fcHourly.temperature_2m[idx] : null,
            wind_kt: fcHourly.wind_speed_10m ? Math.round(fcHourly.wind_speed_10m[idx]) : null,
            qnh_hpa: fcHourly.pressure_msl ? Math.round(fcHourly.pressure_msl[idx]) : null,
            time_ist: tStr.replace('T', ' ')
          });
        });
      }

      const items = recentObs.map(ob => {
        const slot = Math.round(ob.ts / 10800) * 10800;
        const fc = fcMap.get(slot) || null;
        return { ob, fc, time_ist: ob.time_ist };
      });
      // Append next 12 forecast slots after last observation
      const lastTs = recentObs.length ? recentObs[recentObs.length - 1].ts : Math.floor(Date.now() / 1000);
      let added = 0;
      for (const [slot, fc] of Array.from(fcMap.entries()).sort((a, b) => a[0] - b[0])) {
        if (slot > lastTs && added < 12) {
          items.push({ ob: null, fc, time_ist: fc.time_ist, ts: slot });
          added++;
        }
      }

      this.renderedSeries = items.map(it => it.ob || {
        time_ist: it.time_ist,
        time_utc: it.time_ist,
        temp_c: it.fc?.temp_c ?? null,
        dewp_c: null,
        wind_kt: it.fc?.wind_kt ?? null,
        wind_dir: null,
        vis_m: 10000,
        qnh_hpa: it.fc?.qnh_hpa ?? null,
        flight_cat: 'VFR',
        wx: 'FORECAST',
        raw: 'Model Forecast Projection (Best Match)'
      });

      const stepW = 54;
      this.colStepPx = stepW;
      const W = Math.max(items.length * stepW + 20, this.dockEl.querySelector('#wxstScrollWrap').clientWidth || 720);
      const ctx = setupHiDPICanvas(canvas, W, H);
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, W, H);

      this.drawDayAndHourHeaders(ctx, this.renderedSeries, H, stepW);

      const vals = [];
      items.forEach(it => {
        if (it.ob && it.ob.temp_c !== null) vals.push(it.ob.temp_c);
        if (it.fc && it.fc.temp_c !== null) vals.push(it.fc.temp_c);
      });
      const vMin = vals.length ? Math.min(...vals) - 2 : 10;
      const vMax = vals.length ? Math.max(...vals) + 3 : 42;
      const tTop = 62, tBot = 136;

      // Plot Obs Temp line (solid amber) and Fcst Temp line (dashed cyan)
      ctx.beginPath();
      let st1 = false;
      items.forEach((it, i) => {
        if (!it.ob || it.ob.temp_c === null) return;
        const x = i * stepW + stepW / 2;
        const y = tBot - ((it.ob.temp_c - vMin) / Math.max(1, vMax - vMin)) * (tBot - tTop);
        if (!st1) { ctx.moveTo(x, y); st1 = true; } else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      let st2 = false;
      ctx.setLineDash([5, 4]);
      items.forEach((it, i) => {
        if (!it.fc || it.fc.temp_c === null) return;
        const x = i * stepW + stepW / 2;
        const y = tBot - ((it.fc.temp_c - vMin) / Math.max(1, vMax - vMin)) * (tBot - tTop);
        if (!st2) { ctx.moveTo(x, y); st2 = true; } else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.textAlign = 'center';
      items.forEach((it, i) => {
        const cx = i * stepW + stepW / 2;
        ctx.fillStyle = it.ob ? '#fbbf24' : '#38bdf8';
        ctx.font = '800 9px Inter, sans-serif';
        ctx.fillText(it.ob ? 'OBS' : 'FCST', cx, 50);

        const ot = it.ob?.temp_c;
        const ft = it.fc?.temp_c !== null && it.fc?.temp_c !== undefined ? Math.round(it.fc.temp_c) : null;
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 10px Inter, sans-serif';
        ctx.fillText(`${ot ?? '-'} / ${ft ?? '-'}`, cx, 156);

        const ow = it.ob?.wind_kt;
        const fw = it.fc?.wind_kt;
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(`${ow ?? '-'} / ${fw ?? '-'}`, cx, 184);

        if (ot !== null && ot !== undefined && ft !== null) {
          const diff = +(ot - ft).toFixed(1);
          ctx.fillStyle = Math.abs(diff) <= 1.5 ? '#4ade80' : '#fb923c';
          ctx.fillText((diff > 0 ? '+' : '') + diff + '°', cx, 214);
        } else {
          ctx.fillStyle = '#64748b';
          ctx.fillText('--', cx, 214);
        }

        const q = it.ob?.qnh_hpa ?? it.fc?.qnh_hpa;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(q ? String(q) : '--', cx, 240);

        ctx.fillStyle = it.ob ? 'rgba(245,158,11,0.22)' : 'rgba(56,189,248,0.22)';
        ctx.fillRect(i * stepW + 2, 252, stepW - 4, 15);
        ctx.fillStyle = it.ob ? '#fbbf24' : '#38bdf8';
        ctx.font = '700 8.5px Inter, sans-serif';
        ctx.fillText(it.ob ? 'VERIFIED' : 'MODEL', cx, 263);
      });
      ctx.textAlign = 'left';
    },

    handleCanvasHover(e) {
      const canvas = this.dockEl.querySelector('#wxstCanvas');
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const idx = Math.floor(x / this.colStepPx);
      if (idx < 0 || idx >= this.renderedSeries.length) {
        if (this.hoverEl) this.hoverEl.classList.remove('visible');
        return;
      }
      if (idx !== this.hoveredIdx) {
        this.hoveredIdx = idx;
        this.renderCurrentMode();
      }
      const ob = this.renderedSeries[idx];
      this.updateHoverCard(ob, e.clientX);
    },

    updateHoverCard(ob, clientX) {
      if (!ob) return;
      const dockH = (this.dockEl && this.dockEl.classList.contains('open')) ? (this.dockEl.offsetHeight + 10) : 325;
      SharedHoverCard.show({
        timeStr: `${ob.time_ist || ''} IST  (${(ob.time_utc || '').slice(11, 16)} UTC)`,
        badgeText: ob.flight_cat || ob.type || 'VFR',
        badgeBg: catColor(ob.flight_cat),
        badgeFg: '#020617',
        windDir: ob.wind_dir,
        windKt: ob.wind_kt,
        tiles: [
          { label: ob.sst_c !== undefined && ob.sst_c !== null ? 'Air / SST' : 'Temp / DP', value: ob.sst_c !== undefined && ob.sst_c !== null ? `${ob.temp_c ?? '--'}° / ${ob.sst_c}°` : `${ob.temp_c ?? '--'}° / ${ob.dewp_c ?? '--'}°`, bg: '#fde68a' },
          { label: 'Wind', value: `${ob.wind_dir !== null ? ob.wind_dir + '° ' : ''}${ob.wind_kt ?? '--'}kt${ob.wind_gust ? ' G' + ob.wind_gust : ''}`, bg: '#bae6fd' },
          { label: ob.wvht_m ? 'Wave / Vis' : 'Visibility', value: ob.wvht_m ? `${ob.wvht_m}m` : fmtVis(ob.vis_m), bg: '#ddd6fe' },
          { label: 'Pressure', value: ob.qnh_hpa ? ob.qnh_hpa + ' hPa' : '--', bg: '#bbf7d0' }
        ],
        line1: ob.decoded_text || ((ob.clouds || []).join(', ') || 'Clear / No sig wx'),
        line2: ob.raw || '',
        clientX,
        bottomPx: dockH
      });
    },

    drawCompassCanvas(ob) {
      const h = SharedHoverCard.ensureDOM();
      SharedHoverCard.drawCompassOnCanvas(h.querySelector('#wxstCompassCanvas'), ob?.wind_dir, ob?.wind_kt !== null && ob?.wind_kt !== undefined ? `${ob.wind_kt}kt` : 'CALM', ob?.wind_dir !== null && ob?.wind_dir !== undefined ? `${String(ob.wind_dir).padStart(3, '0')}°` : 'VRB');
    }
  };

  /**
   * Shared Circular Wind-Compass Hover Card (Reused by Station Dock, Forecast Tabs & Map Hover)
   */
  const SharedHoverCard = {
    el: null,
    ensureDOM() {
      if (this.el && document.body.contains(this.el)) return this.el;
      let existing = document.getElementById('wxStationHoverCard');
      if (!existing) {
        existing = document.createElement('div');
        existing.id = 'wxStationHoverCard';
        existing.innerHTML = `
          <div style="flex-shrink:0; text-align:center;">
            <canvas id="wxstCompassCanvas" width="96" height="96"></canvas>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <div id="wxstHoverTime" style="font-size:12px; font-weight:800; color:#f8fafc;">--</div>
              <span id="wxstHoverCat" style="font-size:10px; font-weight:800; padding:2px 7px; border-radius:5px; background:#166534; color:#dcfce7;">VFR</span>
            </div>
            <div class="wxst-tiles" id="wxstTilesWrap">
              <div class="wxst-tile" style="background:#fde68a;"><small id="wxstLbl0">Temp / DP</small><span id="wxstVal0">--</span></div>
              <div class="wxst-tile" style="background:#bae6fd;"><small id="wxstLbl1">Wind</small><span id="wxstVal1">--</span></div>
              <div class="wxst-tile" style="background:#ddd6fe;"><small id="wxstLbl2">Visibility</small><span id="wxstVal2">--</span></div>
              <div class="wxst-tile" style="background:#bbf7d0;"><small id="wxstLbl3">Pressure</small><span id="wxstVal3">--</span></div>
            </div>
            <div id="wxstHWx" style="margin-top:6px; font-size:10.5px; color:#cbd5e1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">--</div>
            <div id="wxstHRaw" style="margin-top:3px; font-family:monospace; font-size:9.5px; color:#94a3b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">--</div>
          </div>
        `;
        document.body.appendChild(existing);
      }
      this.el = existing;
      Engine.hoverEl = existing;
      return existing;
    },

    show(cfg) {
      const el = this.ensureDOM();
      el.classList.add('visible');
      const cardW = 440;
      const cx = (typeof cfg.clientX === 'number') ? cfg.clientX : (window.innerWidth / 2);
      const leftPos = Math.max(12, Math.min(window.innerWidth - cardW - 14, cx - cardW / 2));
      el.style.left = leftPos + 'px';
      el.style.bottom = (cfg.bottomPx || 325) + 'px';

      el.querySelector('#wxstHoverTime').textContent = cfg.timeStr || '--';
      const catEl = el.querySelector('#wxstHoverCat');
      catEl.textContent = cfg.badgeText || 'LIVE';
      catEl.style.background = cfg.badgeBg || '#0284c7';
      catEl.style.color = cfg.badgeFg || '#ffffff';

      const tiles = cfg.tiles || [];
      for (let i = 0; i < 4; i++) {
        const t = tiles[i] || { label: '--', value: '--' };
        const lbl = el.querySelector(`#wxstLbl${i}`);
        const val = el.querySelector(`#wxstVal${i}`);
        if (lbl) lbl.textContent = t.label || '--';
        if (val) val.textContent = t.value || '--';
        if (t.bg && lbl?.parentElement) lbl.parentElement.style.background = t.bg;
      }

      el.querySelector('#wxstHWx').textContent = cfg.line1 || '';
      el.querySelector('#wxstHRaw').textContent = cfg.line2 || '';

      const dir = cfg.windDir;
      const spdText = cfg.centerTop || (cfg.windKt !== null && cfg.windKt !== undefined ? `${Math.round(cfg.windKt)}kt` : 'CALM');
      const dirText = cfg.centerSub || (dir !== null && dir !== undefined && !isNaN(dir) ? `${String(Math.round(dir)).padStart(3, '0')}°` : 'VRB');
      this.drawCompassOnCanvas(el.querySelector('#wxstCompassCanvas'), dir, spdText, dirText, cfg.compassColor || '#38bdf8');
    },

    hide() {
      if (this.el) this.el.classList.remove('visible');
      else {
        const el = document.getElementById('wxStationHoverCard');
        if (el) el.classList.remove('visible');
      }
    },

    drawCompassOnCanvas(c, windDir, centerTop, centerBottom, wedgeColor) {
      if (!c) return;
      const ctx = setupHiDPICanvas(c, 96, 96);
      const cx = 48, cy = 48, r = 40;
      ctx.clearRect(0, 0, 96, 96);

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      for (let deg = 0; deg < 360; deg += 30) {
        const rad = ((deg - 90) * Math.PI) / 180;
        const r1 = r - 4, r2 = r - 9;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
        ctx.lineTo(cx + Math.cos(rad) * r2, cy + Math.sin(rad) * r2);
        ctx.strokeStyle = deg % 90 === 0 ? '#f8fafc' : 'rgba(148,163,184,0.45)';
        ctx.lineWidth = deg % 90 === 0 ? 1.8 : 1;
        ctx.stroke();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 9px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', cx, cy - r + 13);
      ctx.fillText('S', cx, cy + r - 13);
      ctx.fillText('E', cx + r - 13, cy);
      ctx.fillText('W', cx - r + 13, cy);

      if (windDir !== null && windDir !== undefined && !isNaN(windDir)) {
        const rad = ((windDir - 90) * Math.PI) / 180;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rad + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -r + 5);
        ctx.lineTo(9, -12);
        ctx.lineTo(-9, -12);
        ctx.closePath();
        ctx.fillStyle = wedgeColor || '#38bdf8';
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 13px Inter, sans-serif';
      ctx.fillText(centerTop || 'CALM', cx, cy - 2);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 8.5px Inter, sans-serif';
      ctx.fillText(centerBottom || 'VRB', cx, cy + 11);
    }
  };

  global.WeatherXHoverCard = SharedHoverCard;
  global.OgimetStationEngine = Engine;
})(window);
