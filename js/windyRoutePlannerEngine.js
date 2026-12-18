/**
 * js/windyRoutePlannerEngine.js
 * Windy-Grade Multi-Waypoint Aviation (VFR/IFR/Airgram), Marine (Boat) & Overland
 * (Elevation / Car & Hike) Route Planner Dock + Interactive Great-Circle Map Editor.
 */
(function (global) {
  'use strict';

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371.0;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  }

  function slerpCoord(lat1, lon1, lat2, lon2, t) {
    const r = Math.PI / 180;
    const f1 = lat1 * r, l1 = lon1 * r;
    const f2 = lat2 * r, l2 = lon2 * r;
    const x1 = Math.cos(f1) * Math.cos(l1), y1 = Math.cos(f1) * Math.sin(l1), z1 = Math.sin(f1);
    const x2 = Math.cos(f2) * Math.cos(l2), y2 = Math.cos(f2) * Math.sin(l2), z2 = Math.sin(f2);
    const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
    const omega = Math.acos(dot);
    if (omega < 1e-6) return [lat1, lon1];
    const s = Math.sin(omega);
    const w1 = Math.sin((1 - t) * omega) / s;
    const w2 = Math.sin(t * omega) / s;
    const x = w1 * x1 + w2 * x2, y = w1 * y1 + w2 * y2, z = w1 * z1 + w2 * z2;
    return [
      Math.atan2(z, Math.sqrt(x * x + y * y)) * 180 / Math.PI,
      Math.atan2(y, x) * 180 / Math.PI
    ];
  }

  function drawWindBarb(ctx, x, y, spdKt, deg, color) {
    if (spdKt === null || spdKt === undefined || isNaN(spdKt)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((deg || 0) * Math.PI) / 180);
    ctx.strokeStyle = color || '#0f172a';
    ctx.fillStyle = color || '#0f172a';
    ctx.lineWidth = 1.25;

    const len = 18;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -len);
    ctx.stroke();

    if (spdKt < 3) {
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    let rem = Math.round(spdKt / 5) * 5;
    let pos = -len;
    while (rem >= 50) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(7, pos + 2.5);
      ctx.lineTo(0, pos + 5);
      ctx.closePath();
      ctx.fill();
      rem -= 50;
      pos += 6.5;
    }
    while (rem >= 10) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(6.5, pos - 2);
      ctx.stroke();
      rem -= 10;
      pos += 3.5;
    }
    if (rem >= 5) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(4, pos - 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function fmtDuration(hr) {
    if (!hr || isNaN(hr)) return '0m';
    const totMin = Math.round(hr * 60);
    const d = Math.floor(totMin / 1440);
    const h = Math.floor((totMin % 1440) / 60);
    const m = totMin % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    return `${m}m`;
  }

  function pressureAtHeightM(hM) {
    return 1013.25 * Math.pow(Math.max(0.05, 1 - (hM / 44330)), 5.255);
  }

  function heightMAtPressure(hPa) {
    return 44330 * (1 - Math.pow(Math.max(50, hPa) / 1013.25, 1 / 5.255));
  }

  const MODES = [
    { id: 'elevation', label: 'Elevation', icon: 'fas fa-mountain', defSpd: 43.2 },
    { id: 'car', label: 'Car/hike', icon: 'fas fa-car', defSpd: 32.4 },
    { id: 'boat', label: 'Boat', icon: 'fas fa-ship', defSpd: 14.0 },
    { id: 'vfr', label: 'VFR', icon: 'fas fa-plane-departure', defSpd: 110.0 },
    { id: 'ifr', label: 'IFR', icon: 'fas fa-plane', defSpd: 420.0 },
    { id: 'airgram', label: 'Airgram', icon: 'fas fa-layer-group', defSpd: 120.0 }
  ];

  const Engine = {
    initialized: false,
    active: false,
    mode: 'airgram',
    distUnit: 'km', // 'km' | 'nm'
    speedKt: 43.2,
    cruiseFl: 100,
    waypoints: [], // [{ lat, lon, label }]
    routeData: null,
    layerGroup: null,
    syncMarker: null,
    loading: false,
    moreOptsOpen: false,

    ensureDOM() {
      if (this.initialized && document.getElementById('wxRoutePlannerDock')) return;
      this.initialized = true;

      const dock = document.createElement('div');
      dock.id = 'wxRoutePlannerDock';
      dock.innerHTML = `
        <div class="wxrp-body">
          <div class="wxrp-left-summary" id="wxrpLeftSummary">
            <button type="button" class="wxrp-close-btn" id="wxrpCloseBtn" title="Close Route Planner">&times;</button>
            <div style="margin-top:6px;">
              <div id="wxrpDistTotal" style="font-size:17px; font-weight:900; color:#0f172a; cursor:pointer;" title="Click to toggle km / NM">0 km</div>
              <div id="wxrpEtaTotal" style="font-size:11.5px; font-weight:700; color:#475569; margin-top:1px;">Duration: --</div>
            </div>

            <div id="wxrpElevStats" style="display:grid; grid-template-columns:1fr 1fr; gap:5px 8px; font-size:10.5px; color:#334155; margin:6px 0;">
              <div><span style="color:#64748b;">↑ Asc</span> <b id="wxrpAsc">--</b></div>
              <div><span style="color:#64748b;">↓ Desc</span> <b id="wxrpDesc">--</b></div>
              <div><span style="color:#64748b;">⛰ Max</span> <b id="wxrpMax">--</b></div>
              <div><span style="color:#64748b;">≈ Min</span> <b id="wxrpMin">--</b></div>
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
              <button type="button" id="wxrpMoreBtn" style="border:none;background:rgba(15,23,42,0.08);color:#0f172a;border-radius:6px;padding:3px 8px;font-size:10.5px;font-weight:700;cursor:pointer;">
                <i class="fas fa-sliders-h"></i> More options
              </button>
              <button type="button" id="wxrpUndoBtn" style="border:none;background:rgba(185,28,28,0.12);color:#991b1b;border-radius:6px;padding:3px 7px;font-size:10.5px;font-weight:800;cursor:pointer;" title="Remove last waypoint">
                Undo
              </button>
            </div>

            <div id="wxrpMorePopover" style="display:none; position:absolute; left:10px; bottom:44px; width:210px; background:#0f172a; color:#f8fafc; border-radius:10px; padding:10px; box-shadow:0 12px 30px rgba(0,0,0,0.55); z-index:20; font-size:11px;">
              <div style="font-weight:800; color:#fde047; margin-bottom:6px;">Route Preferences</div>
              <label style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <span>Distance Unit</span>
                <select id="wxrpUnitSelect" style="background:#1e293b; color:#fff; border:1px solid #475569; border-radius:4px; padding:2px 5px; font-size:10.5px;">
                  <option value="km">km / meters</option>
                  <option value="nm">NM / feet</option>
                </select>
              </label>
              <label style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <span>Cruise Level</span>
                <select id="wxrpCruiseSelect" style="background:#1e293b; color:#fff; border:1px solid #475569; border-radius:4px; padding:2px 5px; font-size:10.5px;">
                  <option value="50">FL050 (5,000ft)</option>
                  <option value="100" selected>FL100 (10,000ft)</option>
                  <option value="180">FL180 (18,000ft)</option>
                  <option value="300">FL300 (30,000ft)</option>
                </select>
              </label>
              <button type="button" id="wxrpReverseBtn" style="width:100%; border:none; background:#1e293b; color:#38bdf8; border-radius:5px; padding:4px; font-weight:700; cursor:pointer; font-size:10.5px;">
                ⇄ Reverse Waypoints
              </button>
            </div>
          </div>

          <div class="wxrp-canvas-wrap" id="wxrpCanvasWrap">
            <canvas id="wxrpCanvas" height="224"></canvas>
            <div id="wxrpHoverReadout" style="display:none; position:fixed; z-index:1280; background:rgba(15,23,42,0.95); border:1px solid rgba(255,255,255,0.22); color:#f8fafc; border-radius:8px; padding:6px 10px; font-size:11px; pointer-events:none; box-shadow:0 8px 20px rgba(0,0,0,0.5);"></div>
          </div>
        </div>

        <div class="wxrp-footer">
          <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;" id="wxrpModeBtns">
            ${MODES.map(m => `
              <button type="button" class="wxrp-mode-btn ${m.id === this.mode ? 'active' : ''}" data-mode="${m.id}">
                <i class="${m.icon}"></i> <span>${m.label}</span>
              </button>
            `).join('')}
          </div>

          <div style="display:flex; align-items:center; gap:8px; font-size:11.5px; font-weight:700;">
            <span>Speed:</span>
            <input type="number" id="wxrpSpeedInput" value="${this.speedKt}" min="1" max="900" step="0.5"
              style="width:58px; border-radius:6px; border:1px solid rgba(255,255,255,0.35); background:rgba(0,0,0,0.28); color:#fff; padding:2px 6px; font-size:11.5px; font-weight:800; text-align:right;" />
            <span id="wxrpSpeedUnit">kt</span>
            <span id="wxrpKmhHint" style="font-size:10px; color:#fecaca; font-weight:600;">(80 km/h)</span>
            <button type="button" id="wxrpClearBtn" title="Clear all waypoints"
              style="border:none; background:rgba(0,0,0,0.25); color:#fff; width:26px; height:26px; border-radius:6px; cursor:pointer;">
              <i class="fas fa-trash-alt"></i>
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(dock);
      this.bindEvents();
    },

    bindEvents() {
      document.getElementById('wxrpCloseBtn').onclick = () => this.close();
      document.getElementById('wxrpDistTotal').onclick = () => {
        this.distUnit = this.distUnit === 'km' ? 'nm' : 'km';
        document.getElementById('wxrpUnitSelect').value = this.distUnit;
        this.renderSummary();
        this.drawProfileCanvas();
      };
      document.getElementById('wxrpMoreBtn').onclick = () => {
        const p = document.getElementById('wxrpMorePopover');
        p.style.display = p.style.display === 'none' ? 'block' : 'none';
      };
      document.getElementById('wxrpUnitSelect').onchange = (e) => {
        this.distUnit = e.target.value;
        this.renderSummary();
        this.drawProfileCanvas();
      };
      document.getElementById('wxrpCruiseSelect').onchange = (e) => {
        this.cruiseFl = Number(e.target.value) || 100;
        this.drawProfileCanvas();
      };
      document.getElementById('wxrpReverseBtn').onclick = () => {
        this.waypoints.reverse();
        this.renderMapRoute();
        this.fetchRouteProfile();
      };
      document.getElementById('wxrpUndoBtn').onclick = () => {
        if (this.waypoints.length > 0) {
          this.waypoints.pop();
          this.renderMapRoute();
          if (this.waypoints.length >= 2) this.fetchRouteProfile();
          else {
            this.routeData = null;
            this.renderSummary();
            this.drawProfileCanvas();
          }
        }
      };
      document.getElementById('wxrpClearBtn').onclick = () => {
        this.waypoints = [];
        this.routeData = null;
        this.renderMapRoute();
        this.renderSummary();
        this.drawProfileCanvas();
      };

      document.querySelectorAll('#wxrpModeBtns .wxrp-mode-btn').forEach(btn => {
        btn.onclick = () => {
          const nextMode = btn.getAttribute('data-mode');
          this.mode = nextMode;
          document.querySelectorAll('#wxrpModeBtns .wxrp-mode-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const mObj = MODES.find(m => m.id === nextMode);
          if (mObj) {
            this.speedKt = mObj.defSpd;
            this.syncSpeedDOM();
          }
          if (this.waypoints.length >= 2) this.scheduleFetchRouteProfile(60);
          else this.drawProfileCanvas();
        };
      });

      const spdInp = document.getElementById('wxrpSpeedInput');
      let spdTimer = null;
      spdInp.addEventListener('input', () => {
        const val = parseFloat(spdInp.value);
        if (!val || val <= 0) return;
        this.speedKt = val;
        this.syncSpeedDOM(true);
        if (this.recomputeSpeedFromCache()) return;
        clearTimeout(spdTimer);
        spdTimer = setTimeout(() => {
          if (this.waypoints.length >= 2) this.fetchRouteProfile();
        }, 280);
      });

      // Canvas interactive hover syncing to Leaflet route cursor marker
      const canvas = document.getElementById('wxrpCanvas');
      const tip = document.getElementById('wxrpHoverReadout');
      canvas.addEventListener('mousemove', (e) => {
        if (!this.routeData?.samples?.length) return;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const padL = 44, padR = 16;
        const drawW = Math.max(10, rect.width - padL - padR);
        const frac = Math.max(0, Math.min(1, (x - padL) / drawW));
        const samples = this.routeData.samples;
        const idx = Math.min(samples.length - 1, Math.max(0, Math.round(frac * (samples.length - 1))));
        const s = samples[idx];
        if (!s) return;

        this.updateSyncMarker(s.lat, s.lon);
        const distTxt = this.distUnit === 'nm' ? `${s.dist_nm.toFixed(1)} NM` : `${s.dist_km.toFixed(1)} km`;
        const elevTxt = this.distUnit === 'nm' ? `${Math.round(s.elev_m * 3.28084)} ft` : `${Math.round(s.elev_m)} m`;
        const etaStr = s.eta_iso ? s.eta_iso.replace('T', ' ').slice(5, 16) + 'Z' : '';

        tip.style.display = 'block';
        tip.style.left = Math.min(window.innerWidth - 220, Math.max(12, e.clientX + 12)) + 'px';
        tip.style.top = Math.max(12, e.clientY - 76) + 'px';
        tip.innerHTML = `
          <div style="font-weight:800; color:#fde047;">${distTxt} · ${etaStr}</div>
          <div>Terrain: <b>${elevTxt}</b> · T: <b>${s.temp_c ?? '--'}°C</b></div>
          <div>Wind: <b>${Math.round(s.wdir ?? 0)}° ${Math.round(s.wind_kt ?? 0)}kt</b> · CloudBase: <b>${s.cloud_base_m ?? 'High'}m</b></div>
          ${this.mode === 'boat' ? `<div>Waves: <b>${s.wave_m ?? '--'}m</b> · Swell: <b>${s.swell_m ?? '--'}m</b></div>` : ''}
        `;
      });
      canvas.addEventListener('mouseleave', () => {
        tip.style.display = 'none';
        if (this.syncMarker && global.map) {
          global.map.removeLayer(this.syncMarker);
          this.syncMarker = null;
        }
      });
    },

    syncSpeedDOM(skipInput) {
      const inp = document.getElementById('wxrpSpeedInput');
      const hint = document.getElementById('wxrpKmhHint');
      if (inp && !skipInput) inp.value = this.speedKt;
      if (hint) hint.textContent = `(${Math.round(this.speedKt * 1.852)} km/h)`;
    },

    openWithStart(lat, lon, label) {
      this.ensureDOM();
      if (global.PointForecastEngine?.isOpen) {
        global.PointForecastEngine.close();
      }
      this.waypoints = [{ lat: +Number(lat).toFixed(4), lon: +Number(lon).toFixed(4), label: label || 'WP 1' }];
      this.routeData = null;
      this.open();
      if (typeof global.showToast === 'function') {
        global.showToast('✈️ Route Planner Active — Click anywhere on the map to add Waypoint 2, 3... (Drag pins anytime)');
      }
    },

    open() {
      this.ensureDOM();
      this.active = true;
      const dock = document.getElementById('wxRoutePlannerDock');
      dock.classList.add('open');
      if (global.map) global.map.getContainer().style.cursor = 'crosshair';
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
      this.syncSpeedDOM();
      this.renderMapRoute();
      this.renderSummary();
      this.drawProfileCanvas();
    },

    close() {
      this.active = false;
      const dock = document.getElementById('wxRoutePlannerDock');
      if (dock) dock.classList.remove('open');
      if (global.map) {
        global.map.getContainer().style.cursor = '';
        if (this.layerGroup) {
          global.map.removeLayer(this.layerGroup);
          this.layerGroup = null;
        }
        if (this.syncMarker) {
          global.map.removeLayer(this.syncMarker);
          this.syncMarker = null;
        }
      }
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
    },

    addWaypoint(lat, lon, label) {
      if (!this.active) return;
      this.waypoints.push({
        lat: +Number(lat).toFixed(4),
        lon: +Number(lon).toFixed(4),
        label: label || `WP ${this.waypoints.length + 1}`
      });
      this.renderMapRoute();
      if (this.waypoints.length >= 2) {
        this.renderSummary();
        this.scheduleFetchRouteProfile(180);
      } else {
        this.renderSummary();
        this.drawProfileCanvas();
      }
    },

    updateSyncMarker(lat, lon) {
      if (!global.map || typeof global.L === 'undefined') return;
      if (!this.syncMarker) {
        const icon = global.L.divIcon({
          className: 'wxrp-sync-icon',
          html: '<div style="width:14px;height:14px;border-radius:50%;background:#fde047;border:2px solid #991b1b;box-shadow:0 0 12px #fde047;"></div>',
          iconSize: [14, 14], iconAnchor: [7, 7]
        });
        this.syncMarker = global.L.marker([lat, lon], { icon, interactive: false }).addTo(global.map);
      } else {
        this.syncMarker.setLatLng([lat, lon]);
      }
    },

    renderMapRoute() {
      if (!global.map || typeof global.L === 'undefined') return;
      if (!this.layerGroup) this.layerGroup = global.L.layerGroup().addTo(global.map);
      this.layerGroup.clearLayers();

      // Great-Circle Slerp Polylines per leg
      for (let i = 0; i < this.waypoints.length - 1; i++) {
        const a = this.waypoints[i], b = this.waypoints[i + 1];
        const arc = [];
        const steps = 28;
        let prevLon = a.lon;
        for (let k = 0; k <= steps; k++) {
          const [lat, rawLon] = slerpCoord(a.lat, a.lon, b.lat, b.lon, k / steps);
          let lon = rawLon;
          while (lon - prevLon > 180) lon -= 360;
          while (prevLon - lon > 180) lon += 360;
          prevLon = lon;
          arc.push([lat, lon]);
        }
        global.L.polyline(arc, { color: '#ffffff', weight: 4.5, opacity: 0.92 }).addTo(this.layerGroup);
        global.L.polyline(arc, { color: '#dc2626', weight: 2.2, opacity: 0.95 }).addTo(this.layerGroup);
      }

      // Draggable numbered pins
      this.waypoints.forEach((wp, idx) => {
        const icon = global.L.divIcon({
          className: 'wxrp-wp-pin',
          html: `<div style="width:22px;height:22px;border-radius:50%;background:#ffffff;border:2.5px solid #991b1b;color:#991b1b;font-weight:900;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.45);cursor:grab;">${idx + 1}</div>`,
          iconSize: [22, 22], iconAnchor: [11, 11]
        });
        const marker = global.L.marker([wp.lat, wp.lon], { icon, draggable: true }).addTo(this.layerGroup);
        marker.bindTooltip(`WP ${idx + 1} (${wp.lat.toFixed(2)}, ${wp.lon.toFixed(2)}) · Drag to move, Right-click to remove`);
        marker.on('dragend', (ev) => {
          const ll = ev.target.getLatLng();
          this.waypoints[idx].lat = +ll.lat.toFixed(4);
          this.waypoints[idx].lon = +ll.lng.toFixed(4);
          this.renderMapRoute();
          if (this.waypoints.length >= 2) this.fetchRouteProfile();
        });
        marker.on('contextmenu', () => {
          this.waypoints.splice(idx, 1);
          this.renderMapRoute();
          if (this.waypoints.length >= 2) this.fetchRouteProfile();
          else {
            this.routeData = null;
            this.renderSummary();
            this.drawProfileCanvas();
          }
        });
      });
    },

    scheduleFetchRouteProfile(delayMs = 180) {
      clearTimeout(this._debTimer);
      this._debTimer = setTimeout(() => {
        if (this.waypoints.length >= 2) this.fetchRouteProfile();
      }, delayMs);
    },

    recomputeSpeedFromCache() {
      const d = this.routeData;
      if (!d || !Array.isArray(d.samples) || !d.samples.length || !d.samples[0]._hourly?.time?.length) return false;
      const speedKmh = Math.max(1.0, Number(this.speedKt) || 43.2) * 1.852;
      const totalKm = Number(d.stats?.total_km || 0);
      const newTotalHr = totalKm / speedKmh;
      const startTs = Number(d.start_ts || Math.floor(Date.now() / 1000));
      const firstTimes = d.samples[0]._hourly.time;
      const maxAvailTs = Date.parse(firstTimes[firstTimes.length - 1] + 'Z') / 1000;
      if (startTs + newTotalHr * 3600 > maxAvailTs + 7200) return false;

      d.speed_kt = this.speedKt;
      d.stats.total_hr = +newTotalHr.toFixed(1);
      d.samples.forEach(mp => {
        const h = mp._hourly;
        if (!h || !h.time || !h.time.length) return;
        mp.eta_ts = startTs + Math.round((mp.dist_km / speedKmh) * 3600);
        let bestTi = 0, bestDiff = Infinity;
        for (let i = 0; i < h.time.length; i++) {
          const tTs = Date.parse(h.time[i] + 'Z') / 1000;
          const df = Math.abs(mp.eta_ts - tTs);
          if (df < bestDiff) { bestDiff = df; bestTi = i; }
        }
        mp.eta_iso = h.time[bestTi] || mp.eta_iso;
        mp.temp_c  = h.t?.[bestTi] != null ? +Number(h.t[bestTi]).toFixed(1) : null;
        mp.dewp_c  = h.td?.[bestTi] != null ? +Number(h.td[bestTi]).toFixed(1) : null;
        mp.rain_mm = h.p?.[bestTi] != null ? +Number(h.p[bestTi]).toFixed(1) : 0;
        mp.wcode   = h.wc?.[bestTi] ?? 0;
        mp.wind_kt = h.ws?.[bestTi] != null ? Math.round(h.ws[bestTi]) : null;
        mp.gust_kt = h.wg?.[bestTi] != null ? Math.round(h.wg[bestTi]) : null;
        mp.wdir    = h.wd?.[bestTi] != null ? Math.round(h.wd[bestTi]) : null;
        mp.mslp    = h.mslp?.[bestTi] != null ? Math.round(h.mslp[bestTi]) : null;
        mp.cl      = Math.round(h.cl?.[bestTi] ?? 0);
        mp.cm      = Math.round(h.cm?.[bestTi] ?? 0);
        mp.ch      = Math.round(h.ch?.[bestTi] ?? 0);
        mp.freeze_m= h.fz?.[bestTi] != null ? Math.round(h.fz[bestTi]) : null;
        mp.cloud_base_m = (mp.temp_c !== null && mp.dewp_c !== null && mp.cl > 15)
          ? Math.max(50, Math.round((mp.temp_c - mp.dewp_c) * 125)) : null;
        if (h.upper && mp.upper) {
          Object.keys(h.upper).forEach(lv => {
            const u = h.upper[lv];
            mp.upper[lv] = {
              t:  u.t?.[bestTi] != null ? +Number(u.t[bestTi]).toFixed(1) : null,
              rh: u.rh?.[bestTi] != null ? Math.round(u.rh[bestTi]) : null,
              ws: u.ws?.[bestTi] != null ? Math.round(u.ws[bestTi]) : null,
              wd: u.wd?.[bestTi] != null ? Math.round(u.wd[bestTi]) : null
            };
          });
        }
        if (h.wv) {
          mp.wave_m = h.wv[bestTi] ?? null;
          mp.wave_p = h.wp?.[bestTi] ?? null;
          mp.swell_m = h.sw?.[bestTi] ?? null;
        }
      });
      this.renderSummary();
      this.drawProfileCanvas();
      return true;
    },

    async fetchRouteProfile() {
      if (this.waypoints.length < 2) return;
      if (this._routeAbort) { try { this._routeAbort.abort(); } catch (e) {} }
      this._routeAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;

      const ptsStr = this.waypoints.map(w => `${w.lat},${w.lon}`).join(';');
      const cacheKey = `${ptsStr}|${this.mode}|${Math.round(this.speedKt)}`;
      this._routeCache = this._routeCache || new Map();
      const cached = this._routeCache.get(cacheKey);
      if (cached && (Date.now() - cached.ts) < 600000) {
        this.routeData = cached.val;
        this.renderSummary();
        this.drawProfileCanvas();
        return;
      }

      this.loading = true;
      this.drawProfileCanvas();

      const url = `api/point_forecast_relay.php?action=route_profile&pts=${encodeURIComponent(ptsStr)}&speed_kt=${this.speedKt}&mode=${this.mode}`;
      try {
        const res = await fetch(url, this._routeAbort ? { signal: this._routeAbort.signal } : undefined);
        const d = await res.json();
        if (d && d.status === 'success') {
          this.routeData = d;
          if (this._routeCache.size >= 15) this._routeCache.delete(this._routeCache.keys().next().value);
          this._routeCache.set(cacheKey, { ts: Date.now(), val: d });
          this.renderSummary();
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.warn('Route profile fetch error:', e);
      } finally {
        this.loading = false;
        this.drawProfileCanvas();
      }
    },

    renderSummary() {
      const distEl = document.getElementById('wxrpDistTotal');
      const etaEl = document.getElementById('wxrpEtaTotal');
      const ascEl = document.getElementById('wxrpAsc');
      const descEl = document.getElementById('wxrpDesc');
      const maxEl = document.getElementById('wxrpMax');
      const minEl = document.getElementById('wxrpMin');
      if (!distEl) return;

      const st = this.routeData?.stats;
      if (!st) {
        let approxKm = 0;
        for (let i = 1; i < this.waypoints.length; i++) {
          approxKm += haversineKm(this.waypoints[i - 1].lat, this.waypoints[i - 1].lon, this.waypoints[i].lat, this.waypoints[i].lon);
        }
        distEl.textContent = this.distUnit === 'nm' ? `${Math.round(approxKm * 0.539957)} NM` : `${Math.round(approxKm)} km`;
        etaEl.textContent = this.waypoints.length < 2 ? 'Click map for WP 2...' : `Est. ${fmtDuration((approxKm * 0.539957) / this.speedKt)}`;
        ascEl.textContent = descEl.textContent = maxEl.textContent = minEl.textContent = '--';
        return;
      }

      distEl.textContent = this.distUnit === 'nm'
        ? `${Number(st.total_nm).toLocaleString()} NM`
        : `${Number(st.total_km).toLocaleString()} km`;
      etaEl.textContent = `Duration: ${fmtDuration(st.total_hr)}`;

      const mult = this.distUnit === 'nm' ? 3.28084 : 1;
      const u = this.distUnit === 'nm' ? 'ft' : 'm';
      ascEl.textContent = `${Math.round(st.ascent_m * mult).toLocaleString()} ${u}`;
      descEl.textContent = `${Math.round(st.descent_m * mult).toLocaleString()} ${u}`;
      maxEl.textContent = `${Math.round(st.highest_m * mult).toLocaleString()} ${u}`;
      minEl.textContent = `${Math.round(st.lowest_m * mult).toLocaleString()} ${u}`;
    },

    drawProfileCanvas() {
      const canvas = document.getElementById('wxrpCanvas');
      const wrap = document.getElementById('wxrpCanvasWrap');
      if (!canvas || !wrap) return;

      const W = Math.max(620, wrap.clientWidth || 780);
      const H = 224;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';

      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);

      if (this.waypoints.length < 2) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#334155';
        ctx.font = '700 14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Click anywhere on the map to place Waypoint 2 and generate your route profile', W / 2, H / 2 - 8);
        ctx.fillStyle = '#64748b';
        ctx.font = '500 12px Inter, sans-serif';
        ctx.fillText(`Current Start: ${this.waypoints[0]?.label || 'Point'} (${this.waypoints[0]?.lat?.toFixed(2) || '--'}, ${this.waypoints[0]?.lon?.toFixed(2) || '--'})`, W / 2, H / 2 + 14);
        return;
      }

      if (this.loading || !this.routeData) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#991b1b';
        ctx.font = '800 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Computing Great-Circle ${this.mode.toUpperCase()} cross-section across ${this.waypoints.length} waypoints...`, W / 2, H / 2);
        return;
      }

      const d = this.routeData;
      const samples = d.samples || [];
      const elevPts = d.elevation_profile || [];
      const totalKm = Math.max(1, d.stats?.total_km || 1);
      const padL = 44, padR = 16, padT = 38, padB = 20;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const xOfKm = (km) => padL + (km / totalKm) * plotW;

      // Sky background tailored to mode
      const skyGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      if (this.mode === 'ifr' || this.mode === 'airgram') {
        skyGrad.addColorStop(0, '#93c5fd');
        skyGrad.addColorStop(0.55, '#dbeafe');
        skyGrad.addColorStop(1, '#f8fafc');
      } else if (this.mode === 'boat') {
        skyGrad.addColorStop(0, '#e0f2fe');
        skyGrad.addColorStop(1, '#bae6fd');
      } else {
        skyGrad.addColorStop(0, '#bae6fd');
        skyGrad.addColorStop(1, '#f8fafc');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(padL, padT, plotW, plotH);

      // Top Time + Waypoint Timeline Header
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, W, padT);
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(0, padT);
      ctx.lineTo(W, padT);
      ctx.stroke();

      // Waypoint vertical dividers & white numbered badges
      (d.waypoints || []).forEach(wp => {
        const wx = xOfKm(wp.dist_km);
        ctx.strokeStyle = 'rgba(153,27,27,0.28)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(wx, padT);
        ctx.lineTo(wx, padT + plotH);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(wx, 18, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#991b1b';
        ctx.font = '800 10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(wp.idx), wx, 18.5);
      });
      ctx.textBaseline = 'alphabetic';

      // Max Altitude Ceiling per mode
      let maxAltM = Math.max(1500, (d.stats?.highest_m || 500) * 1.18);
      if (this.mode === 'vfr') maxAltM = Math.max(4600, maxAltM); // 15,000ft
      if (this.mode === 'ifr' || this.mode === 'airgram') maxAltM = 10400; // FL340 (~250hPa)
      if (this.mode === 'boat') maxAltM = 6; // wave meters scale

      const yOfAlt = (m) => padT + plotH - (Math.max(0, Math.min(maxAltM, m)) / maxAltM) * plotH;

      // Y-Axis Gridlines
      ctx.font = '600 9.5px Inter, sans-serif';
      ctx.textAlign = 'right';
      if (this.mode === 'ifr' || this.mode === 'airgram') {
        [1000, 850, 700, 500, 300, 250].forEach(hPa => {
          const hm = heightMAtPressure(hPa);
          const y = yOfAlt(hm);
          ctx.strokeStyle = 'rgba(15,23,42,0.12)';
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(padL + plotW, y);
          ctx.stroke();
          ctx.fillStyle = '#475569';
          ctx.fillText(`${hPa}`, padL - 4, y + 3);
        });
      } else if (this.mode === 'boat') {
        [1, 2, 3, 4, 5].forEach(wm => {
          const y = yOfAlt(wm);
          ctx.strokeStyle = 'rgba(2,132,199,0.18)';
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(padL + plotW, y);
          ctx.stroke();
          ctx.fillStyle = '#0369a1';
          ctx.fillText(`${wm}m`, padL - 4, y + 3);
        });
      } else {
        const steps = 4;
        for (let i = 1; i <= steps; i++) {
          const valM = (maxAltM / steps) * i;
          const y = yOfAlt(valM);
          ctx.strokeStyle = 'rgba(15,23,42,0.1)';
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(padL + plotW, y);
          ctx.stroke();
          ctx.fillStyle = '#475569';
          const lbl = this.distUnit === 'nm'
            ? `${Math.round(valM * 3.28084 / 100) * 100}ft`
            : `${Math.round(valM)}m`;
          ctx.fillText(lbl, padL - 4, y + 3);
        }
      }

      // CLOUD / WAVE / METEOROLOGICAL LAYERS BEFORE TERRAIN
      if (this.mode === 'vfr' || this.mode === 'ifr' || this.mode === 'airgram') {
        // Cloud cover vertical bands at each sample
        const colW = Math.max(8, plotW / Math.max(1, samples.length - 1));
        samples.forEach(s => {
          const cx = xOfKm(s.dist_km);
          const cb = s.cloud_base_m !== null && s.cloud_base_m !== undefined ? s.cloud_base_m : 1800;
          const cl = (s.cl || 0) / 100, cm = (s.cm || 0) / 100, ch = (s.ch || 0) / 100;
          if (cl > 0.15) {
            ctx.fillStyle = `rgba(148, 163, 184, ${(cl * 0.52).toFixed(2)})`;
            const y1 = yOfAlt(Math.max(cb, s.elev_m + 150));
            const y2 = yOfAlt(Math.min(maxAltM, cb + 1900));
            ctx.fillRect(cx - colW / 2, y2, colW + 1, Math.max(6, y1 - y2));
          }
          if (cm > 0.15 && maxAltM >= 5500) {
            ctx.fillStyle = `rgba(100, 116, 139, ${(cm * 0.48).toFixed(2)})`;
            const y1 = yOfAlt(2800), y2 = yOfAlt(6000);
            ctx.fillRect(cx - colW / 2, y2, colW + 1, Math.max(6, y1 - y2));
          }
          if (ch > 0.15 && maxAltM >= 8000) {
            ctx.fillStyle = `rgba(226, 232, 240, ${(ch * 0.55).toFixed(2)})`;
            const y1 = yOfAlt(6500), y2 = yOfAlt(9800);
            ctx.fillRect(cx - colW / 2, y2, colW + 1, Math.max(6, y1 - y2));
          }
        });
      }

      if (this.mode === 'boat') {
        // Wave height & Swell filled wave curves
        ctx.beginPath();
        ctx.moveTo(padL, padT + plotH);
        samples.forEach(s => ctx.lineTo(xOfKm(s.dist_km), yOfAlt(s.wave_m || 0)));
        ctx.lineTo(padL + plotW, padT + plotH);
        ctx.closePath();
        ctx.fillStyle = 'rgba(2, 132, 199, 0.48)';
        ctx.fill();
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Swell dashed overlay
        ctx.beginPath();
        samples.forEach((s, i) => {
          const x = xOfKm(s.dist_km), y = yOfAlt(s.swell_m || 0);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = '#7c3aed';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // TERRAIN POLYGON SILHOUETTE
        const tSrc = elevPts.length ? elevPts : samples;
        const terrGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        terrGrad.addColorStop(0, '#94a3b8');
        terrGrad.addColorStop(0.35, '#a16207');
        terrGrad.addColorStop(0.75, '#65a30d');
        terrGrad.addColorStop(1, '#4d7c0f');

        ctx.beginPath();
        ctx.moveTo(padL, padT + plotH);
        tSrc.forEach(pt => ctx.lineTo(xOfKm(pt.dist_km), yOfAlt(pt.elev_m || 0)));
        ctx.lineTo(padL + plotW, padT + plotH);
        ctx.closePath();
        ctx.fillStyle = terrGrad;
        ctx.fill();
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // 0°C Freezing Level line for VFR / IFR / Airgram
      if (this.mode === 'vfr' || this.mode === 'ifr' || this.mode === 'airgram') {
        ctx.beginPath();
        let started = false;
        samples.forEach(s => {
          if (s.freeze_m === null || s.freeze_m === undefined) return;
          const x = xOfKm(s.dist_km), y = yOfAlt(s.freeze_m);
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.7;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Cruise altitude line for VFR/IFR
      if (this.mode === 'vfr' || this.mode === 'ifr') {
        const cruiseM = (this.cruiseFl * 100) / 3.28084;
        const cy = yOfAlt(cruiseM);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([8, 4]);
        ctx.beginPath();
        ctx.moveTo(padL, cy);
        ctx.lineTo(padL + plotW, cy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#991b1b';
        ctx.font = '800 9.5px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`FL${String(this.cruiseFl).padStart(3, '0')}`, padL + 4, cy - 4);
      }

      // Stacked Upper-Air Wind Barbs (Airgram & IFR) OR Surface Vectors (Car / Boat / VFR)
      const stride = Math.max(1, Math.floor(samples.length / 13));
      samples.forEach((s, idx) => {
        if (idx % stride !== 0) return;
        const sx = xOfKm(s.dist_km);

        // ETA time stamp inside top bar
        if (s.eta_iso) {
          ctx.fillStyle = '#334155';
          ctx.font = '700 9.5px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(s.eta_iso.slice(11, 16) + 'Z', sx, 33);
        }

        if ((this.mode === 'airgram' || this.mode === 'ifr') && s.upper) {
          [850, 700, 500, 300].forEach(lvl => {
            const u = s.upper[lvl];
            if (!u) return;
            const hm = heightMAtPressure(lvl);
            if (hm <= (s.elev_m || 0) + 250) return;
            drawWindBarb(ctx, sx, yOfAlt(hm), u.ws, u.wd, '#1e293b');
          });
        } else if (this.mode === 'vfr') {
          const u = s.upper?.[850] || { ws: s.wind_kt, wd: s.wdir };
          drawWindBarb(ctx, sx, yOfAlt(Math.max(1800, (s.elev_m || 0) + 1200)), u.ws, u.wd, '#0f172a');
        } else if (this.mode === 'car' || this.mode === 'boat') {
          ctx.fillStyle = '#0f172a';
          ctx.font = '800 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          const mainLbl = this.mode === 'boat'
            ? `${Math.round(s.wind_kt || 0)}kt`
            : `${s.temp_c !== null ? Math.round(s.temp_c) + '°' : '--'}`;
          ctx.fillText(mainLbl, sx, padT + 16);
        }

        // Bottom distance axis labels
        const distLbl = this.distUnit === 'nm'
          ? `${Math.round(s.dist_nm)} NM`
          : `${Math.round(s.dist_km)} km`;
        ctx.fillStyle = '#475569';
        ctx.font = '700 9.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(distLbl, sx, H - 5);
      });
    },

    attachToMap(leafletMap) {
      if (!leafletMap || leafletMap._wxrpAttached) return;
      leafletMap._wxrpAttached = true;

      leafletMap.on('click', (e) => {
        if (!this.active || !e.latlng) return;
        this.addWaypoint(e.latlng.lat, e.latlng.lng);
      });
    },

    init() {
      this.ensureDOM();
      if (global.map) this.attachToMap(global.map);
    }
  };

  function waitForMap() {
    if (global.map && typeof global.map.on === 'function') {
      Engine.init();
    } else {
      setTimeout(waitForMap, 500);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForMap);
  } else {
    waitForMap();
  }

  global.WindyRoutePlanner = Engine;
})(window);
