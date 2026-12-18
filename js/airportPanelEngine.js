/**
 * js/airportPanelEngine.js
 * Indian Airports Map Layer (Flight Rules + VFR Airspaces) &
 * Right-Side VOMD-IXM Style Airport Intelligence Panel (Runways, Satellite Aerial,
 * Decoded/Raw METAR & TAF, Embedded Meteogram, Display as Station & Detailed Forecast)
 */
(function (global) {
  'use strict';

  const CAT_COLORS = {
    VFR:  '#22c55e',
    MVFR: '#3b82f6',
    IFR:  '#ef4444',
    LIFR: '#d946ef'
  };

  function computeRunwayWind(rwyHeading, windDir, windKt) {
    if (windDir === null || windKt === null || isNaN(windDir) || isNaN(windKt)) {
      return { head: 0, cross: 0, headDir: '↓', crossDir: '→' };
    }
    const rad = ((windDir - rwyHeading) * Math.PI) / 180;
    const head = Math.round(windKt * Math.cos(rad));
    const cross = Math.round(windKt * Math.sin(rad));
    return {
      head: Math.abs(head),
      cross: Math.abs(cross),
      headDir: head >= 0 ? '⬇' : '⬆',
      crossDir: cross >= 0 ? '➡' : '⬅',
      headOk: head >= 0
    };
  }

  const AirportEngine = {
    initialized: false,
    layerVisible: false,
    airspacesVisible: false,
    airports: [],
    markerLayer: null,
    airspaceLayer: null,
    activeIcao: 'VOMD',
    activeTab: 'rwy', // 'rwy' | 'metar'
    rawMode: false,
    miniMap: null,
    briefData: null,
    meteogramModel: 'best_match',

    ensureDOM() {
      if (this.initialized && document.getElementById('wxAirportSidebar')) return;
      this.initialized = true;

      const sb = document.createElement('div');
      sb.id = 'wxAirportSidebar';
      sb.innerHTML = `
        <div class="wxap-hdr">
          <div>
            <div class="wxap-code" id="wxapCodeHdr">VOMD - IXM</div>
            <div class="wxap-sub" id="wxapNameSub">Madurai Airport</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="wxpf-btn-sounding-hdr" id="wxapAllIndiaBtn" title="Open All-India SYNOP &amp; METAR Phenomena Modal" style="padding:3px 8px; font-size:10px;">
              <i class="fas fa-table"></i> India All Stations
            </button>
            <button type="button" class="wxpf-close-btn" id="wxapCloseBtn" title="Close Airport Panel">
              <i class="fas fa-times"></i>
            </button>
          </div>
        </div>

        <div class="wxap-tabs">
          <button type="button" class="wxap-tab active" data-tab="rwy">Rwys, info</button>
          <button type="button" class="wxap-tab" data-tab="metar">METAR &amp; TAF</button>
          <button type="button" class="wxap-tab" id="wxapTabPhen">10d Phenomena</button>
        </div>

        <div class="wxap-body" id="wxapBody"></div>
      `;
      document.body.appendChild(sb);

      document.getElementById('wxapCloseBtn').onclick = () => this.closePanel();
      document.getElementById('wxapAllIndiaBtn').onclick = () => {
        if (global.IndiaSynopMetarAnalyzer) global.IndiaSynopMetarAnalyzer.open({ icao: this.activeIcao });
      };
      document.getElementById('wxapTabPhen').onclick = () => {
        if (global.IndiaSynopMetarAnalyzer) global.IndiaSynopMetarAnalyzer.open({ icao: this.activeIcao, tab: 'metar' });
      };

      sb.querySelectorAll('.wxap-tab[data-tab]').forEach(btn => {
        btn.onclick = () => {
          this.activeTab = btn.getAttribute('data-tab');
          sb.querySelectorAll('.wxap-tab[data-tab]').forEach(b => b.classList.toggle('active', b === btn));
          this.renderPanel();
        };
      });
    },

    async toggleLayer(force) {
      this.layerVisible = (typeof force === 'boolean') ? force : !this.layerVisible;
      const btn = document.getElementById('btnTopAirports');
      if (btn) btn.classList.toggle('active', this.layerVisible);

      if (!global.map) return;
      if (!this.markerLayer) this.markerLayer = L.layerGroup();
      if (!this.airspaceLayer) this.airspaceLayer = L.layerGroup();

      if (this.layerVisible) {
        if (!this.airports.length) await this.loadCatalog();
        this.renderMapMarkers();
        this.markerLayer.addTo(global.map);
        if (this.airspacesVisible) this.airspaceLayer.addTo(global.map);
        if (typeof global.showToast === 'function') {
          global.showToast(`✈️ Indian Airports Layer ON (${this.airports.length} airports) — Click any airport pin`);
        }
      } else {
        global.map.removeLayer(this.markerLayer);
        global.map.removeLayer(this.airspaceLayer);
      }
    },

    toggleAirspaces() {
      this.airspacesVisible = !this.airspacesVisible;
      if (!global.map || !this.airspaceLayer) return;
      if (this.airspacesVisible && this.layerVisible) this.airspaceLayer.addTo(global.map);
      else global.map.removeLayer(this.airspaceLayer);
    },

    async loadCatalog() {
      try {
        const res = await fetch('api/ogimet_station_relay.php?action=airports_catalog');
        const data = await res.json();
        if (data && Array.isArray(data.airports)) {
          this.airports = data.airports;
        }
      } catch (e) {
        console.warn('Airports catalog load failed:', e);
      }
    },

    renderMapMarkers() {
      if (!this.markerLayer || !global.map) return;
      this.markerLayer.clearLayers();
      this.airspaceLayer.clearLayers();

      this.airports.forEach(ap => {
        const cat = ap.flight_cat || 'VFR';
        const col = CAT_COLORS[cat] || '#38bdf8';
        const isMajor = ['International', 'Domestic', 'International Airport'].includes(ap.type) || ap.live_metar;

        const m = L.circleMarker([ap.lat, ap.lon], {
          radius: isMajor ? 6 : 4,
          color: '#ffffff',
          weight: 1.5,
          fillColor: col,
          fillOpacity: 0.92
        });

        const tipTxt = `<b>✈️ ${ap.icao}${ap.iata ? ' / ' + ap.iata : ''}</b> — ${ap.name}<br>`
                     + (ap.live_metar ? `<span style="color:${col};font-weight:700;">${cat}</span> · ${ap.temp_c ?? '--'}°C · ${ap.wind_kt ?? '--'}kt` : ap.city || ap.state);
        m.bindTooltip(tipTxt, { direction: 'top', opacity: 0.95 });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.openAirport(ap.icao);
        });
        this.markerLayer.addLayer(m);

        if (isMajor) {
          L.circle([ap.lat, ap.lon], {
            radius: 26000, // 14 NM VFR terminal airspace ring
            color: 'rgba(148, 163, 184, 0.35)',
            weight: 1,
            dashArray: '3 4',
            fill: false,
            interactive: false
          }).addTo(this.airspaceLayer);
        }
      });
    },

    async openAirport(icao) {
      this.ensureDOM();
      this.activeIcao = String(icao || 'VOMD').toUpperCase();
      document.getElementById('wxapCodeHdr').textContent = this.activeIcao;
      document.getElementById('wxapNameSub').textContent = 'Loading airport METAR & TAF...';

      const sb = document.getElementById('wxAirportSidebar');
      sb.style.display = 'flex';
      requestAnimationFrame(() => {
        sb.classList.add('open');
        if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
      });

      try {
        const res = await fetch(`api/ogimet_station_relay.php?action=airport_brief&icao=${encodeURIComponent(this.activeIcao)}`);
        const data = await res.json();
        if (data && data.status === 'success') {
          this.briefData = data;
          const ap = data.airport || {};
          document.getElementById('wxapCodeHdr').textContent = `${ap.icao}${ap.iata ? ' - ' + ap.iata : ''}`;
          document.getElementById('wxapNameSub').textContent = ap.name || this.activeIcao;
          if (global.map && ap.lat && ap.lon) {
            global.map.panTo([ap.lat, ap.lon]);
          }
          this.renderPanel();
        }
      } catch (e) {
        document.getElementById('wxapBody').innerHTML = '<div style="padding:20px;color:#ef4444;">Failed to load airport telemetry.</div>';
      }
    },

    closePanel() {
      const sb = document.getElementById('wxAirportSidebar');
      if (!sb) return;
      sb.classList.remove('open');
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
      setTimeout(() => { sb.style.display = 'none'; }, 240);
    },

    renderPanel() {
      const body = document.getElementById('wxapBody');
      if (!body || !this.briefData) return;
      const ap = this.briefData.airport || {};
      const sun = this.briefData.sun_info || {};
      const m = this.briefData.latest_metar;
      const rwys = ap.runways || [];
      const elevFt = Math.round((ap.elevation_m || 50) * 3.28084);

      if (this.activeTab === 'rwy') {
        body.innerHTML = `
          <div class="wxap-minimap" id="wxapMiniMapContainer"></div>

          <div>
            <div class="wxap-section-title"><span>${ap.name || ap.icao}</span></div>
            <div class="wxap-kv-list">
              Lat <b>${ap.lat}</b>, Lon <b>${ap.lon}</b>, ${ap.type || 'Airport'}<br>
              Elevation: <b>${elevFt}.0ft (${ap.elevation_m || 50} m)</b><br>
              ICAO: <b>${ap.icao}</b>${ap.iata ? `, IATA: <b>${ap.iata}</b>` : ''}<br>
              Mag declination: <b>${this.briefData.mag_decl || '2°W'}</b>
            </div>
          </div>

          <div>
            <div class="wxap-section-title"><span>Runways</span></div>
            ${rwys.length ? rwys.map(r => {
              const rw = computeRunwayWind(r.heading || 90, m?.wind_dir, m?.wind_kt);
              const lFt = Math.round((r.lengthM || 2000) * 3.28084);
              return `
                <div class="wxap-rwy-strip" style="margin-bottom:5px;">
                  <span>RWY <b>${r.rwy}</b> (${r.heading}°) · ${lFt.toLocaleString()} ft (${r.lengthM} m)</span>
                  <span style="color:${rw.headOk ? '#4ade80' : '#f87171'};">${rw.headDir} ${rw.head}kt &nbsp; ${rw.crossDir} ${rw.cross}kt</span>
                </div>
              `;
            }).join('') : '<div style="font-size:11px; color:#94a3b8;">Runway data indexed dynamically from METAR/AIP.</div>'}
          </div>

          <div>
            <div class="wxap-section-title"><span>Time info</span></div>
            <div class="wxap-kv-list">
              Timezone: <b>${sun.tz || 'Asia/Kolkata, UTC +05:30'}</b><br>
              Sunrise: <b>${sun.sunrise || '--'}</b><br>
              Sunset: <b>${sun.sunset || '--'}</b><br>
              Dusk: <b>${sun.dusk || '--'}</b> <span style="font-size:10px;color:#94a3b8;">end of VFR day</span>
            </div>
          </div>

          ${this.renderActionButtons(ap)}
        `;

        setTimeout(() => {
          const el = document.getElementById('wxapMiniMapContainer');
          if (el && typeof L !== 'undefined') {
            if (this.miniMap) { try { this.miniMap.remove(); } catch (e) {} }
            this.miniMap = L.map(el, { center: [ap.lat, ap.lon], zoom: 14, zoomControl: true, attributionControl: false });
            L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18 }).addTo(this.miniMap);
            L.circleMarker([ap.lat, ap.lon], { radius: 6, color: '#f59e0b', fillOpacity: 0.7 }).addTo(this.miniMap);
          }
        }, 60);
      } else {
        // METAR & TAF Tab
        const recent = this.briefData.recent_metars || [];
        const pastList = recent.slice(1, 6);
        body.innerHTML = `
          <div>
            <div class="wxap-section-title">
              <span>METAR</span>
              <label style="font-size:10.5px; color:#cbd5e1; cursor:pointer; display:flex; align-items:center; gap:5px;">
                <input type="checkbox" id="wxapRawSwitch" ${this.rawMode ? 'checked' : ''}> Raw mode
              </label>
            </div>
            ${m ? `
              <div class="wxap-metar-box">
                <div style="font-size:10px; color:#94a3b8; margin-bottom:4px;">${m.time_ist} IST (${m.time_utc} UTC)</div>
                <span class="wxap-cat-pill wxap-cat-${m.flight_cat}">${m.flight_cat}</span>
                ${this.rawMode ? `<div class="wxap-raw-mono">${m.raw}</div>` : `<span>${m.decoded_text || m.raw}</span>`}
              </div>
              <div style="margin-top:6px; display:flex; flex-direction:column; gap:3px;">
                ${pastList.map((pm, idx) => `
                  <details style="background:rgba(15,23,42,0.55); border-radius:6px; padding:4px 8px; font-size:10.5px;">
                    <summary style="cursor:pointer; color:#cbd5e1;">${pm.time_utc} UTC <span class="wxap-cat-pill wxap-cat-${pm.flight_cat}">${pm.flight_cat}</span> ${pm.wx || ''}</summary>
                    <div class="wxap-raw-mono" style="margin-top:4px;">${pm.raw}</div>
                  </details>
                `).join('')}
              </div>
            ` : '<div class="wxap-metar-box">No recent live METAR transmitted.</div>'}
          </div>

          ${rwys.length ? `
          <div>
            <div class="wxap-section-title"><span>Runways Wind Impact</span></div>
            <div class="wxap-rwy-strip">
              ${rwys.slice(0, 2).map(r => {
                const rw = computeRunwayWind(r.heading || 90, m?.wind_dir, m?.wind_kt);
                return `<span><b>${r.rwy}:</b> <span style="color:${rw.headOk ? '#4ade80' : '#f87171'};">${rw.headDir} ${rw.head}kt</span> ${rw.crossDir} ${rw.cross}kt</span>`;
              }).join('')}
            </div>
          </div>` : ''}

          <div>
            <div class="wxap-section-title"><span>TAF</span></div>
            <div class="wxap-metar-box">
              ${this.briefData.raw_taf
                ? `<div class="wxap-raw-mono">${this.briefData.raw_taf}</div>`
                : '<span style="color:#94a3b8;">No active TAF bulletin available for this aerodrome.</span>'}
            </div>
          </div>

          <div>
            <div class="wxap-section-title">
              <span>Meteogram (${ap.icao})</span>
              <span style="font-size:9.5px; color:#38bdf8;">Select model below</span>
            </div>
            <div style="overflow-x:auto; border:1px solid rgba(255,255,255,0.1); border-radius:8px; background:#0b1120; padding:4px;">
              <canvas id="wxapMiniMeteogramCanvas"></canvas>
            </div>
            <div style="display:flex; gap:4px; margin-top:5px; flex-wrap:wrap;" id="wxapModelBtns">
              ${['best_match', 'ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'].map(mk => `
                <button type="button" class="wxcld-pill ${this.meteogramModel === mk ? 'active' : ''}" data-m="${mk}" style="font-size:10px; background:rgba(30,41,59,0.9);">
                  ${mk === 'best_match' ? 'Best Match' : mk.replace('_ifs025', '').replace('_seamless', '').toUpperCase()}
                </button>
              `).join('')}
            </div>
          </div>

          ${this.renderActionButtons(ap)}
        `;

        const rawChk = document.getElementById('wxapRawSwitch');
        if (rawChk) rawChk.onchange = () => { this.rawMode = rawChk.checked; this.renderPanel(); };

        body.querySelectorAll('#wxapModelBtns [data-m]').forEach(b => {
          b.onclick = () => {
            this.meteogramModel = b.getAttribute('data-m');
            this.loadCompactMeteogram(ap.lat, ap.lon);
            body.querySelectorAll('#wxapModelBtns [data-m]').forEach(x => x.classList.toggle('active', x === b));
          };
        });
        this.loadCompactMeteogram(ap.lat, ap.lon);
      }
    },

    renderActionButtons(ap) {
      const stMeta = { id: ap.icao, icao: ap.icao, wmo: ap.wmo || '', name: ap.name, lat: ap.lat, lon: ap.lon, elevation_m: ap.elevation_m, kind: 'airport', station_kind: 'airport' };
      const stJson = JSON.stringify(stMeta).replace(/"/g, '&quot;');
      const labelEsc = (ap.icao + ' - ' + (ap.name || '')).replace(/'/g, '');
      return `
        <div class="wxap-action-stack">
          <button type="button" class="wxap-action-btn" onclick="if(window.OgimetStationEngine) OgimetStationEngine.open('${ap.icao}', ${stJson})">
            📈 Display ${ap.icao} as weather station
          </button>
          <button type="button" class="wxap-action-btn" onclick="if(window.PointForecastEngine) PointForecastEngine.open(${ap.lat}, ${ap.lon}, '${labelEsc}', { station: ${stJson} })">
            🔮 Detailed forecast for ${ap.icao}
          </button>
          <button type="button" class="wxap-action-btn" style="background:rgba(22,163,74,0.22); border-color:rgba(34,197,94,0.55); color:#86efac;" onclick="if(window.IndiaSynopMetarAnalyzer) IndiaSynopMetarAnalyzer.open({ tab:'metar', icao:'${ap.icao}', stationName:'${(ap.name || ap.icao).replace(/'/g, '')}' })">
            📜 Raw METAR &amp; 10d Phenomena (${ap.icao})
          </button>
        </div>
      `;
    },

    async loadCompactMeteogram(lat, lon) {
      const canvas = document.getElementById('wxapMiniMeteogramCanvas');
      if (!canvas || !global.PointForecastCharts) return;
      try {
        const res = await fetch(`api/point_forecast_relay.php?action=forecast&lat=${lat}&lon=${lon}&model=${this.meteogramModel}&days=5`);
        const data = await res.json();
        if (data && data.status === 'success') {
          global.PointForecastCharts.renderMeteogram(canvas, data, {
            stepHours: 3,
            horizonDays: 5,
            units: { temp: 'C', wind: 'kt', rain: 'mm' }
          });
        }
      } catch (e) {}
    }
  };

  global.AirportPanelEngine = AirportEngine;
})(window);
