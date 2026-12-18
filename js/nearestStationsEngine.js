/**
 * js/nearestStationsEngine.js
 * Persistent Windy-Style Bottom-Left Nearest Weather Stations Pill & Panel
 * Fetches India-wide METAR / Airport / SYNOP / CPCB AQI Stations around map center or clicked point.
 */
(function (global) {
  'use strict';

  function drawMiniArrow(deg) {
    if (deg === null || deg === undefined || isNaN(deg)) return '';
    return `<span style="display:inline-block; transform:rotate(${(deg + 180)}deg);">↑</span>`;
  }

  const StationsEngine = {
    initialized: false,
    panelOpen: false,
    lat: 25.659,
    lon: 85.443,
    mode: 'professional', // 'professional' | 'distance'
    stations: [],

    ensureDOM() {
      if (this.initialized && document.getElementById('wxNearestPill')) return;
      this.initialized = true;

      const pill = document.createElement('div');
      pill.id = 'wxNearestPill';
      pill.title = 'Click to view Nearest Weather & Air Quality Stations (METAR / IMD / CPCB)';
      pill.innerHTML = `
        <div class="wxnst-temp-badge" id="wxnstBadge">
          <span id="wxnstTopTemp">--°</span>
          <small id="wxnstTopDist">--km</small>
        </div>
        <span>Nearest weather stations</span>
      `;
      document.body.appendChild(pill);

      const panel = document.createElement('div');
      panel.id = 'wxNearestPanel';
      panel.innerHTML = `
        <div class="wxnst-hdr">
          <div class="wxnst-hdr-top">
            <span><i class="fas fa-broadcast-tower" style="color:#38bdf8; margin-right:6px;"></i>Nearest weather stations</span>
            <button type="button" class="wxpf-close-btn" id="wxnstCloseBtn" style="width:24px;height:24px;"><i class="fas fa-times"></i></button>
          </div>
          <div class="wxnst-sort-tabs">
            <button type="button" class="wxnst-sort-btn active" id="wxnstBtnProf">Professional first</button>
            <button type="button" class="wxnst-sort-btn" id="wxnstBtnDist">By distance</button>
          </div>
        </div>
        <div class="wxnst-grid" id="wxnstGrid">
          <div style="padding:20px; color:#38bdf8; font-size:12px;">Loading nearest stations...</div>
        </div>
      `;
      document.body.appendChild(panel);

      pill.onclick = () => this.togglePanel();
      document.getElementById('wxnstCloseBtn').onclick = () => this.togglePanel(false);
      document.getElementById('wxnstBtnProf').onclick = () => this.setSortMode('professional');
      document.getElementById('wxnstBtnDist').onclick = () => this.setSortMode('distance');
    },

    setSortMode(mode) {
      this.mode = mode;
      document.getElementById('wxnstBtnProf').classList.toggle('active', mode === 'professional');
      document.getElementById('wxnstBtnDist').classList.toggle('active', mode === 'distance');
      this.fetchStations(this.lat, this.lon);
    },

    togglePanel(force) {
      const panel = document.getElementById('wxNearestPanel');
      if (!panel) return;
      this.panelOpen = (typeof force === 'boolean') ? force : !this.panelOpen;
      panel.classList.toggle('open', this.panelOpen);
      if (this.panelOpen && !this.stations.length) {
        this.fetchStations(this.lat, this.lon);
      }
    },

    updatePillPosition(dockOpen) {
      const pill = document.getElementById('wxNearestPill');
      const panel = document.getElementById('wxNearestPanel');
      if (!pill) return;
      const dockEl = document.getElementById('wxPointForecastDock');
      const dockH = (dockOpen && dockEl) ? dockEl.offsetHeight : 0;
      pill.style.bottom = dockOpen ? `${dockH + 10}px` : '18px';
      if (panel) panel.style.bottom = dockOpen ? `${dockH + 62}px` : '72px';
    },

    applyStationsData(data) {
      if (!data || data.status !== 'success' || !Array.isArray(data.stations)) return;
      this.ensureDOM();
      this.stations = data.stations;
      global._wxStationRegistry = global._wxStationRegistry || {};
      data.stations.forEach(s => {
        global._wxStationRegistry[String(s.id)] = s;
      });
      const firstMetar = data.stations.find(s => s.temp_c !== null && s.temp_c !== undefined);
      if (firstMetar) {
        const tEl = document.getElementById('wxnstTopTemp');
        const dEl = document.getElementById('wxnstTopDist');
        if (tEl) tEl.textContent = `${Math.round(firstMetar.temp_c)}°`;
        if (dEl) dEl.textContent = `${Math.round(firstMetar.distance)}km`;
      }
      if (global.PointForecastEngine && typeof global.PointForecastEngine.updateStationQuickLinks === 'function') {
        global.PointForecastEngine.updateStationQuickLinks(this.stations);
      }
      this.renderGrid();
    },

    async fetchStations(lat, lon) {
      this.ensureDOM();
      this.lat = Number(lat).toFixed(3);
      this.lon = Number(lon).toFixed(3);
      if (this._fetchAbort) {
        try { this._fetchAbort.abort(); } catch (e) {}
      }
      this._fetchAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      try {
        const res = await fetch(
          `api/point_forecast_relay.php?action=nearest_stations&lat=${this.lat}&lon=${this.lon}&mode=${this.mode}`,
          this._fetchAbort ? { signal: this._fetchAbort.signal } : undefined
        );
        const data = await res.json();
        this.applyStationsData(data);
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    },

    openAction(id, mode) {
      const reg = global._wxStationRegistry || {};
      const s = reg[String(id)];
      if (!s) return;
      const sk = s.station_kind || (s.type === 'WMO' ? 'wmo' : (s.type === 'BUOY' ? 'buoy' : (s.type === 'AIR QUALITY' ? 'aqi' : 'airport')));
      if (mode === 'forecast') {
        this.togglePanel(false);
        if (global.PointForecastEngine) {
          global.PointForecastEngine.open(s.lat, s.lon, s.name, { station: s });
        }
      } else if (mode === 'timeline') {
        this.togglePanel(false);
        if (global.OgimetStationEngine) {
          global.OgimetStationEngine.open(s.id, {
            name: s.name, lat: s.lat, lon: s.lon, wmo: s.wmo || '', kind: sk === 'wmo' ? 'wmo' : (sk === 'buoy' ? 'buoy' : 'airport')
          });
        }
      } else if (mode === 'raw') {
        if (global.IndiaSynopMetarAnalyzer) {
          if (sk === 'wmo') {
            global.IndiaSynopMetarAnalyzer.open({ tab: 'synop', wmo: s.id, stationName: s.name });
          } else {
            global.IndiaSynopMetarAnalyzer.open({ tab: 'metar', icao: s.id, stationName: s.name });
          }
        }
      }
    },

    renderGrid() {
      const grid = document.getElementById('wxnstGrid');
      if (!grid) return;
      if (!this.stations.length) {
        grid.innerHTML = '<div style="padding:18px; color:#94a3b8; font-size:12px;">No nearby stations found in 500km radius.</div>';
        return;
      }

      const escAttr = (v) => String(v || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
      const btnStyle = 'padding:2px 6px; border-radius:4px; border:1px solid rgba(56,189,248,0.4); background:rgba(14,165,233,0.16); color:#bae6fd; font-size:9px; font-weight:700; cursor:pointer;';

      grid.innerHTML = this.stations.map(s => {
        const sidEsc = escAttr(s.id);
        const sk = s.station_kind || (s.type === 'WMO' ? 'wmo' : (s.type === 'BUOY' ? 'buoy' : (s.type === 'AIR QUALITY' ? 'aqi' : 'airport')));

        if (s.type === 'AIR QUALITY') {
          return `
            <div class="wxnst-card" title="Click for Forecast &amp; Raw Details" onclick="NearestStationsEngine.openAction('${sidEsc}', 'forecast')">
              <div class="wxnst-card-left" style="background:linear-gradient(160deg,#15803d,#16a34a);">
                <i class="fas fa-leaf" style="font-size:11px; margin-bottom:2px;"></i>
                <span>${s.aqi ?? '--'}</span>
              </div>
              <div class="wxnst-card-right">
                <div class="wxnst-meta"><span class="wxnst-tag">AIR QUALITY</span>${s.distance}km away</div>
                <div class="wxnst-name">${s.name}</div>
                <div class="wxnst-chips">
                  <span class="wxnst-chip">PM2.5 ${s.pm25}</span>
                  <span class="wxnst-chip">PM10 ${s.pm10}</span>
                </div>
              </div>
            </div>
          `;
        }
        return `
          <div class="wxnst-card" title="Click for Detailed Forecast, 10d Timeline &amp; Raw Data" onclick="NearestStationsEngine.openAction('${sidEsc}', 'forecast')">
            <div class="wxnst-card-left" style="${sk === 'wmo' ? 'background:linear-gradient(160deg,#0f766e,#0d9488);' : (sk === 'buoy' ? 'background:linear-gradient(160deg,#1d4ed8,#2563eb);' : '')}">
              <span>${s.temp_c !== null && s.temp_c !== undefined ? Math.round(s.temp_c) + '°C' : '--'}</span>
              ${s.dewp_c !== null && s.dewp_c !== undefined ? `<small style="font-size:9px;opacity:0.85;">DP ${Math.round(s.dewp_c)}°</small>` : ''}
            </div>
            <div class="wxnst-card-right">
              <div class="wxnst-meta"><span class="wxnst-tag" style="background:rgba(56,189,248,0.2);color:#38bdf8;">${s.type}</span>${s.id} · ${s.age_min}m ago · ${s.distance}km away</div>
              <div class="wxnst-name">${s.name}</div>
              <div class="wxnst-chips">
                ${s.wind_kt !== null && s.wind_kt !== undefined ? `<span class="wxnst-chip">${drawMiniArrow(s.wind_dir)} ${s.wind_kt}kt</span>` : ''}
                ${s.pres_hpa ? `<span class="wxnst-chip" style="background:rgba(245,158,11,0.22);color:#fde68a;">${s.pres_hpa}hPa</span>` : ''}
                ${s.wvht_m ? `<span class="wxnst-chip" style="background:rgba(56,189,248,0.22);color:#7dd3fc;">🌊 ${s.wvht_m}m</span>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');
    },

    init(leafletMap) {
      this.ensureDOM();
      const center = leafletMap?.getCenter ? leafletMap.getCenter() : { lat: 25.659, lng: 85.443 };
      this.fetchStations(center.lat, center.lng);
      if (leafletMap && !leafletMap._wxnstAttached) {
        leafletMap._wxnstAttached = true;
        leafletMap.on('moveend', () => {
          const c = leafletMap.getCenter();
          this.fetchStations(c.lat, c.lng);
        });
      }
    }
  };

  function bootStations() {
    if (global.map && typeof global.map.getCenter === 'function') {
      StationsEngine.init(global.map);
    } else {
      setTimeout(bootStations, 700);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootStations);
  } else {
    bootStations();
  }

  global.NearestStationsEngine = StationsEngine;
})(window);
