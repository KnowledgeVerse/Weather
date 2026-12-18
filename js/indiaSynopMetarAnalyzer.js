/**
 * js/indiaSynopMetarAnalyzer.js
 * All-India 400+ WMO SYNOP Matrix (MeteoDataX parity) & Multi-Phenomena METAR Raw Analyzer
 * Fetches live OGIMET gsynres summaries, raw WMO FM-12 SYNOP bulletins, and 10-day airport METARs.
 */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  function altToEmoji(alt) {
    const t = String(alt || '').toLowerCase();
    if (!t || t.includes('nsw') || t.includes('no data')) return '·';
    if (t.includes('thunder') || t.includes('storm') || t.includes('tormenta')) return '⛈️';
    if (t.includes('rain') || t.includes('shower') || t.includes('lluvia')) return '🌧️';
    if (t.includes('drizzle') || t.includes('llovizna')) return '🌦️';
    if (t.includes('fog') || t.includes('mist') || t.includes('haze') || t.includes('niebla') || t.includes('calima')) return '🌫️';
    if (t.includes('snow') || t.includes('nieve')) return '🌨️';
    if (t.includes('overcast') || t.includes('cloudy') || t.includes('cubierto')) return '☁️';
    if (t.includes('partly') || t.includes('few') || t.includes('scattered') || t.includes('broken') || t.includes('nuboso') || t.includes('lunanub')) return '⛅';
    return '☀️';
  }

  function catColors(cat) {
    if (cat === 'LIFR') return { bg: 'rgba(192, 38, 211, 0.25)', fg: '#f0abfc', br: '#e879f9' };
    if (cat === 'IFR') return { bg: 'rgba(239, 68, 68, 0.25)', fg: '#fca5a5', br: '#f87171' };
    if (cat === 'MVFR') return { bg: 'rgba(59, 130, 246, 0.25)', fg: '#93c5fd', br: '#60a5fa' };
    return { bg: 'rgba(34, 197, 94, 0.22)', fg: '#86efac', br: '#4ade80' };
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 200);
  }

  function todayUTCDate() {
    return new Date().toISOString().slice(0, 10);
  }

  function bestDefaultHora() {
    const h = new Date().getUTCHours();
    if (h >= 13) return '12';
    if (h >= 7) return '06';
    if (h >= 4) return '03';
    return '00';
  }

  const Analyzer = {
    modalEl: null,
    activeTab: 'synop', // 'synop' | 'metar'
    airportsList: [],

    // SYNOP state
    synopDate: todayUTCDate(),
    synopHora: bestDefaultHora(),
    synopStateFilter: 'All',
    synopSearch: '',
    synopSortCol: 'name',
    synopSortAsc: true,
    synopData: null,
    selectedWmoStation: null,
    selectedWmoRaw: null,

    // METAR state
    metarIcao: 'VOMD',
    metarDays: 10,
    metarPhenFilter: 'ALL',
    metarCatFilter: 'ALL',
    metarSearch: '',
    metarViewRaw: false,
    metarData: null,

    ensureDOM() {
      if (this.modalEl) return;
      const m = document.createElement('div');
      m.id = 'wxIndiaAnalyzerModal';
      m.innerHTML = `
        <div class="wxinz-hdr">
          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-size:18px;">🌐</span>
              <div>
                <div style="font-size:14.5px; font-weight:800; color:#f8fafc; letter-spacing:0.2px;">WeatherX All-India &amp; Global OGIMET SYNOP &amp; METAR Analyzer</div>
                <div style="font-size:10.5px; color:#94a3b8;">MeteoDataX 400+ WMO GTS Stations Matrix &amp; Global Metar/Synop Multi-Phenomena Decoder</div>
              </div>
            </div>
            <div style="display:flex; gap:6px; background:rgba(30,41,59,0.9); padding:4px; border-radius:9px; border:1px solid rgba(255,255,255,0.1);">
              <button type="button" class="wxinz-tab-btn" data-tab="synop" style="padding:5px 12px; border-radius:6px; border:none; font-size:11.5px; font-weight:700; cursor:pointer;">🌐 All-India WMO SYNOP</button>
              <button type="button" class="wxinz-tab-btn" data-tab="metar" style="padding:5px 12px; border-radius:6px; border:none; font-size:11.5px; font-weight:700; cursor:pointer;">✈️ Airport Phenomena &amp; Raw METAR</button>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <button type="button" id="wxinzCloseBtn" style="padding:6px 14px; border-radius:8px; border:1px solid rgba(239,68,68,0.5); background:rgba(239,68,68,0.18); color:#fca5a5; font-weight:700; font-size:12px; cursor:pointer;">✕ Close</button>
          </div>
        </div>
        <div class="wxinz-body" id="wxinzBody"></div>
      `;
      document.body.appendChild(m);
      this.modalEl = m;

      m.querySelector('#wxinzCloseBtn').onclick = () => this.close();
      m.querySelectorAll('.wxinz-tab-btn').forEach(btn => {
        btn.onclick = () => {
          this.activeTab = btn.getAttribute('data-tab');
          this.syncTabButtons();
          this.renderActiveTab();
        };
      });
    },

    syncTabButtons() {
      if (!this.modalEl) return;
      this.modalEl.querySelectorAll('.wxinz-tab-btn').forEach(btn => {
        const isAct = btn.getAttribute('data-tab') === this.activeTab;
        btn.style.background = isAct ? '#0284c7' : 'transparent';
        btn.style.color = isAct ? '#ffffff' : '#94a3b8';
      });
    },

    async ensureAirportsCatalog() {
      if (this.airportsList.length) return;
      try {
        const res = await fetch('api/ogimet_station_relay.php?action=airports_catalog');
        const json = await res.json();
        if (json && Array.isArray(json.airports)) {
          this.airportsList = json.airports;
        }
      } catch (e) {}
    },

    async open(opts) {
      this.ensureDOM();
      const o = opts || {};
      if (o.tab === 'metar' || o.tab === 'synop') this.activeTab = o.tab;
      if (o.icao) this.metarIcao = String(o.icao).toUpperCase();
      if (o.state) this.synopStateFilter = o.state;
      this.customStationName = o.stationName || '';

      this.modalEl.classList.add('open');
      this.syncTabButtons();
      this.ensureAirportsCatalog();

      if (this.activeTab === 'synop') {
        const wmoTarget = o.wmo ? String(o.wmo) : null;
        if (wmoTarget) {
          this.loadRawSynopStation(wmoTarget, this.customStationName || `WMO ${wmoTarget}`);
          if (!this.synopData) this.loadSynopSummary(false);
        } else {
          await this.loadSynopSummary(false);
        }
      } else {
        await this.loadMetarHistory(false);
      }
    },

    close() {
      if (this.modalEl) this.modalEl.classList.remove('open');
    },

    renderActiveTab() {
      if (this.activeTab === 'synop') {
        if (!this.synopData) this.loadSynopSummary(false);
        else this.renderSynopTab();
      } else {
        if (!this.metarData || this.metarData.icao !== this.metarIcao || this.metarData.days !== this.metarDays) {
          this.loadMetarHistory(false);
        } else {
          this.renderMetarTab();
        }
      }
    },

    async loadSynopSummary(forceRefresh) {
      const body = this.modalEl.querySelector('#wxinzBody');
      body.innerHTML = `<div style="padding:40px; text-align:center; color:#38bdf8; font-weight:700;">⏳ Fetching All-India WMO SYNOP Matrix (${esc(this.synopDate)} ${esc(this.synopHora)}:00 UTC) from OGIMET...</div>`;
      try {
        const url = `api/ogimet_station_relay.php?action=india_synop_summary&date=${encodeURIComponent(this.synopDate)}&hora=${encodeURIComponent(this.synopHora)}${forceRefresh ? '&refresh=1' : ''}`;
        const res = await fetch(url);
        const json = await res.json();
        if (!json || json.status !== 'success') throw new Error(json?.message || 'Failed');
        this.synopData = json;
        this.renderSynopTab();
      } catch (err) {
        body.innerHTML = `<div style="padding:30px; text-align:center; color:#fca5a5;">Error loading All-India SYNOP: ${esc(err.message)}</div>`;
      }
    },

    getFilteredSynops() {
      const all = (this.synopData && this.synopData.stations) ? this.synopData.stations : [];
      const q = this.synopSearch.trim().toLowerCase();
      const filtered = all.filter(st => {
        if (this.synopStateFilter !== 'All' && st.state !== this.synopStateFilter) return false;
        if (q && !(`${st.name} ${st.wmo} ${st.state}`.toLowerCase().includes(q))) return false;
        return true;
      });

      const col = this.synopSortCol;
      const asc = this.synopSortAsc ? 1 : -1;
      filtered.sort((a, b) => {
        const va = a[col]; const vb = b[col];
        if (col === 'name' || col === 'state' || col === 'wmo') {
          return String(va || '').localeCompare(String(vb || '')) * asc;
        }
        const na = parseFloat(String(va).replace(/[^\d.-]/g, ''));
        const nb = parseFloat(String(vb).replace(/[^\d.-]/g, ''));
        const validA = !isNaN(na), validB = !isNaN(nb);
        if (!validA && !validB) return 0;
        if (!validA) return 1;
        if (!validB) return -1;
        return (na - nb) * asc;
      });
      return filtered;
    },

    renderSynopTab() {
      const body = this.modalEl.querySelector('#wxinzBody');
      const d = this.synopData || { stations: [], station_count: 0 };
      const states = ['All', ...Array.from(new Set((d.stations || []).map(s => s.state).filter(Boolean))).sort()];
      const rows = this.getFilteredSynops();

      body.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:12px; background:rgba(15,23,42,0.85); padding:10px 12px; border-radius:10px; border:1px solid rgba(255,255,255,0.1);">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <label style="font-size:11px; color:#94a3b8; font-weight:700;">Date (UTC):
              <input type="date" id="wxinzSynopDate" value="${esc(this.synopDate)}" style="margin-left:4px; background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:4px 7px; font-size:11px;">
            </label>
            <label style="font-size:11px; color:#94a3b8; font-weight:700;">Synoptic Hora:
              <select id="wxinzSynopHora" style="margin-left:4px; background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:4px 7px; font-size:11px;">
                ${['00', '03', '06', '09', '12', '15', '18', '21'].map(h => `<option value="${h}" ${this.synopHora === h ? 'selected' : ''}>${h}:00 UTC</option>`).join('')}
              </select>
            </label>
            <label style="font-size:11px; color:#94a3b8; font-weight:700;">State / Region:
              <select id="wxinzSynopState" style="margin-left:4px; background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:4px 7px; font-size:11px; max-width:180px;">
                ${states.map(s => `<option value="${esc(s)}" ${this.synopStateFilter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </label>
            <input type="text" id="wxinzSynopSearch" placeholder="Search station name or WMO..." value="${esc(this.synopSearch)}" style="background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:5px 9px; font-size:11px; width:175px;">
            <input type="text" id="wxinzGlobalWmoInput" placeholder="Any WMO ID (e.g. 71815)" value="${esc(this.selectedWmoStation?.wmo || '')}" style="background:#020617; color:#fde68a; border:1px solid rgba(245,158,11,0.4); border-radius:6px; padding:5px 8px; font-size:11px; width:145px;">
            <button type="button" id="wxinzGlobalWmoBtn" style="padding:5px 9px; border-radius:6px; border:1px solid #f59e0b; background:rgba(245,158,11,0.2); color:#fde68a; font-weight:700; font-size:11px; cursor:pointer;">🌍 Load Global WMO Raw</button>
            <button type="button" id="wxinzSynopFetchBtn" style="padding:5px 10px; border-radius:6px; border:1px solid #38bdf8; background:#0284c7; color:#fff; font-weight:700; font-size:11px; cursor:pointer;">↻ Reload Live</button>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:11px; color:#7dd3fc; font-weight:700;">Showing <b>${rows.length}</b> / ${d.station_count || 0} Stations · ${esc(d.source || 'OGIMET')}</span>
            <button type="button" id="wxinzSynopCsvBtn" style="padding:5px 10px; border-radius:6px; border:1px solid rgba(74,222,128,0.5); background:rgba(34,197,94,0.18); color:#86efac; font-weight:700; font-size:11px; cursor:pointer;">⬇ Export CSV</button>
          </div>
        </div>

        <div style="display:flex; gap:14px; align-items:flex-start;">
          <div style="flex:1; min-width:0; overflow-x:auto; border-radius:10px; border:1px solid rgba(255,255,255,0.1); max-height:calc(100vh - 185px);">
            <table class="wxinz-table">
              <thead>
                <tr>
                  <th data-col="name" style="background:#5ac05a; cursor:pointer;">Station (WMO · Click for Raw)</th>
                  <th data-col="state" style="background:#5ac05a; cursor:pointer;">State</th>
                  <th data-col="temp_max" style="background:#a3c35a; cursor:pointer;">Tmax</th>
                  <th data-col="temp_min" style="background:#a3c35a; cursor:pointer;">Tmin</th>
                  <th data-col="temp_avg" style="background:#a3c35a; cursor:pointer;">Tavg</th>
                  <th data-col="dewp" style="background:#c0a35a; cursor:pointer;">Td</th>
                  <th data-col="rh" style="background:#c0a35a; cursor:pointer;">RH%</th>
                  <th data-col="app_temp" style="background:#81F1C7; cursor:pointer;">T.A.</th>
                  <th data-col="wind_dir" style="background:#c05a5a; cursor:pointer;">Dir</th>
                  <th data-col="wind_kmh" style="background:#c05a5a; cursor:pointer;">Wind</th>
                  <th data-col="mslp_hpa" style="background:#c0a35a; cursor:pointer;">MSLP</th>
                  <th data-col="rain_mm" style="background:#C0C05a; cursor:pointer;">Rain</th>
                  <th data-col="tot_cloud" style="background:#c781F1; cursor:pointer;">TotCld</th>
                  <th data-col="low_cloud" style="background:#c781F1; cursor:pointer;">LowCld</th>
                  <th data-col="vis_km" style="background:#97c1F1; cursor:pointer;">Vis</th>
                  <th colspan="8" style="background:#5ac05a;">8-Slot 3h Weather Summary (00..21Z)</th>
                </tr>
              </thead>
              <tbody>
                ${rows.length ? rows.map(st => {
                  const rainNum = parseFloat(st.rain_mm);
                  const rainBg = (!isNaN(rainNum) && rainNum > 0) ? 'background:rgba(14,165,233,0.28); color:#7dd3fc; font-weight:800;' : '';
                  const slotsHtml = (st.slots_3h || Array(8).fill({})).slice(0, 8).map(sl => {
                    const title = esc(sl.alt || 'No data');
                    if (sl.src) {
                      return `<td title="${title}" style="width:22px; padding:1px; background:#4040ff; border-color:#2828d0;"><img src="${esc(sl.src)}" alt="" width="16" height="16" style="display:block; margin:auto;" onerror="this.outerHTML='${altToEmoji(sl.alt)}'"></td>`;
                    }
                    return `<td title="${title}" style="width:22px; padding:1px; background:#4040ff; border-color:#2828d0; font-size:11px;">${sl.alt ? altToEmoji(sl.alt) : ''}</td>`;
                  }).join('');
                  return `
                    <tr class="wxinz-synop-row" data-wmo="${esc(st.wmo)}" data-name="${esc(st.name)}" style="cursor:pointer;">
                      <td style="text-align:left; font-weight:700; color:#f8fafc; white-space:nowrap;">${esc(st.name)} <span style="color:#64748b; font-size:10px;">(${esc(st.wmo)})</span></td>
                      <td style="text-align:left; color:#94a3b8; white-space:nowrap;">${esc(st.state)}</td>
                      <td style="color:#fbbf24; font-weight:700;">${esc(st.temp_max)}</td>
                      <td style="color:#7dd3fc;">${esc(st.temp_min)}</td>
                      <td>${esc(st.temp_avg)}</td>
                      <td>${esc(st.dewp)}</td>
                      <td>${esc(st.rh)}</td>
                      <td style="color:#5eead4;">${esc(st.app_temp)}</td>
                      <td>${esc(st.wind_dir)}</td>
                      <td style="font-weight:700;">${esc(st.wind_kmh)}</td>
                      <td>${esc(st.mslp_hpa)}</td>
                      <td style="${rainBg}">${esc(st.rain_mm)}</td>
                      <td>${esc(st.tot_cloud)}</td>
                      <td>${esc(st.low_cloud)}</td>
                      <td>${esc(st.vis_km)}</td>
                      ${slotsHtml}
                    </tr>
                  `;
                }).join('') : `<tr><td colspan="23" style="padding:24px; color:#94a3b8;">No stations matched filter. Try selecting "All" states or reloading live data.</td></tr>`}
              </tbody>
            </table>
          </div>

          <div id="wxinzSynopRawDrawer" style="width:360px; flex-shrink:0; background:rgba(15,23,42,0.95); border:1px solid rgba(56,189,248,0.3); border-radius:10px; padding:12px; max-height:calc(100vh - 185px); overflow-y:auto; display:${this.selectedWmoStation ? 'block' : 'none'};">
            ${this.renderSynopRawDrawerInner()}
          </div>
        </div>
      `;

      body.querySelector('#wxinzSynopDate').onchange = (e) => { this.synopDate = e.target.value; this.loadSynopSummary(false); };
      body.querySelector('#wxinzSynopHora').onchange = (e) => { this.synopHora = e.target.value; this.loadSynopSummary(false); };
      body.querySelector('#wxinzSynopState').onchange = (e) => { this.synopStateFilter = e.target.value; this.renderSynopTab(); };
      body.querySelector('#wxinzSynopSearch').oninput = (e) => { this.synopSearch = e.target.value; this.renderSynopTab(); };
      body.querySelector('#wxinzGlobalWmoBtn').onclick = () => {
        const wId = (body.querySelector('#wxinzGlobalWmoInput')?.value || '').trim();
        if (wId) this.loadRawSynopStation(wId, `WMO ${wId}`);
      };
      body.querySelector('#wxinzSynopFetchBtn').onclick = () => this.loadSynopSummary(true);
      body.querySelector('#wxinzSynopCsvBtn').onclick = () => this.exportSynopCsv(rows);

      body.querySelectorAll('th[data-col]').forEach(th => {
        th.onclick = () => {
          const c = th.getAttribute('data-col');
          if (this.synopSortCol === c) this.synopSortAsc = !this.synopSortAsc;
          else { this.synopSortCol = c; this.synopSortAsc = (c === 'name' || c === 'state'); }
          this.renderSynopTab();
        };
      });

      body.querySelectorAll('.wxinz-synop-row').forEach(tr => {
        tr.onclick = () => this.loadRawSynopStation(tr.getAttribute('data-wmo'), tr.getAttribute('data-name'));
      });

      const closeDrw = body.querySelector('#wxinzCloseRawDrwBtn');
      if (closeDrw) closeDrw.onclick = () => { this.selectedWmoStation = null; this.renderSynopTab(); };
      const tlWmoBtn = body.querySelector('#wxinzWmoTimelineBtn');
      if (tlWmoBtn && this.selectedWmoStation) {
        tlWmoBtn.onclick = () => {
          const stObj = this.selectedWmoStation;
          const fullRow = (this.synopData?.stations || []).find(x => x.wmo === stObj.wmo);
          this.close();
          if (global.OgimetStationEngine) {
            global.OgimetStationEngine.open(stObj.wmo, { name: stObj.name, lat: fullRow?.lat || 25.59, lon: fullRow?.lon || 85.13, wmo: stObj.wmo, kind: 'wmo' });
          }
        };
      }
      const dlRawBtn = body.querySelector('#wxinzDlRawSynopBtn');
      if (dlRawBtn && this.selectedWmoRaw) {
        dlRawBtn.onclick = () => downloadFile(`SYNOP_${this.selectedWmoStation.wmo}_10d.txt`, this.selectedWmoRaw.raw_text || '');
      }
    },

    renderSynopRawDrawerInner() {
      if (!this.selectedWmoStation) return '';
      const st = this.selectedWmoStation;
      const r = this.selectedWmoRaw;
      if (!r) {
        return `<div style="color:#38bdf8; font-weight:700;">⏳ Loading 10-Day Raw WMO FM-12 SYNOP Bulletins for ${esc(st.name)} (${esc(st.wmo)})...</div>`;
      }
      return `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
          <div>
            <div style="font-size:13px; font-weight:800; color:#f8fafc;">${esc(st.name)}</div>
            <div style="font-size:10.5px; color:#38bdf8;">WMO ${esc(st.wmo)} · ${r.count || 0} Raw SYNOPs (10d)</div>
          </div>
          <button type="button" id="wxinzCloseRawDrwBtn" style="padding:3px 8px; border-radius:6px; border:1px solid rgba(255,255,255,0.2); background:rgba(30,41,59,0.9); color:#cbd5e1; cursor:pointer;">✕</button>
        </div>
        <div style="margin-bottom:8px; display:flex; gap:6px;">
          <button type="button" id="wxinzWmoTimelineBtn" style="padding:5px 8px; border-radius:6px; border:1px solid rgba(245,158,11,0.5); background:rgba(245,158,11,0.18); color:#fde68a; font-size:11px; font-weight:700; cursor:pointer;">📈 10d Timeline</button>
          <button type="button" id="wxinzDlRawSynopBtn" style="flex:1; padding:5px 8px; border-radius:6px; border:1px solid #38bdf8; background:rgba(14,165,233,0.2); color:#e0f2fe; font-size:11px; font-weight:700; cursor:pointer;">⬇ Download Raw (.txt)</button>
        </div>
        <pre style="margin:0; font-family:monospace; font-size:10px; line-height:1.45; background:#020617; border:1px solid rgba(255,255,255,0.1); border-radius:8px; padding:9px; color:#a5f3fc; white-space:pre-wrap; word-break:break-word;">${esc(r.raw_text || 'No WMO FM-12 bulletins returned.')}</pre>
      `;
    },

    async loadRawSynopStation(wmo, name) {
      this.selectedWmoStation = { wmo, name };
      this.selectedWmoRaw = null;
      this.renderSynopTab();
      try {
        const res = await fetch(`api/ogimet_station_relay.php?action=synop_history&wmo=${encodeURIComponent(wmo)}&days=10`);
        const json = await res.json();
        this.selectedWmoRaw = json;
      } catch (e) {
        this.selectedWmoRaw = { count: 0, raw_text: 'Failed to load OGIMET raw SYNOP bulletins.' };
      }
      this.renderSynopTab();
    },

    exportSynopCsv(rows) {
      const hdr = ['WMO', 'Station', 'State', 'Tmax', 'Tmin', 'Tavg', 'Td', 'RH%', 'AppTemp', 'WindDir', 'Wind_kmh', 'MSLP_hPa', 'Rain_mm', 'TotCloud', 'LowCloud', 'Vis_km'];
      const lines = [hdr.join(',')];
      rows.forEach(r => {
        lines.push([r.wmo, `"${(r.name || '').replace(/"/g, '""')}"`, `"${(r.state || '').replace(/"/g, '""')}"`, r.temp_max, r.temp_min, r.temp_avg, r.dewp, r.rh, r.app_temp, r.wind_dir, r.wind_kmh, r.mslp_hpa, r.rain_mm, r.tot_cloud, r.low_cloud, r.vis_km].join(','));
      });
      downloadFile(`India_SYNOP_${this.synopDate}_${this.synopHora}Z.csv`, lines.join('\n'), 'text/csv');
    },

    // =========================================================================
    // TAB 2: AIRPORT PHENOMENA & RAW METAR ANALYZER
    // =========================================================================
    async loadMetarHistory(forceRefresh) {
      const body = this.modalEl.querySelector('#wxinzBody');
      body.innerHTML = `<div style="padding:40px; text-align:center; color:#38bdf8; font-weight:700;">⏳ Fetching ${this.metarDays}-Day OGIMET &amp; IEM METAR History for ${esc(this.metarIcao)}...</div>`;
      try {
        const url = `api/ogimet_station_relay.php?action=station_metar_history&icao=${encodeURIComponent(this.metarIcao)}&days=${this.metarDays}${forceRefresh ? '&refresh=1' : ''}`;
        const res = await fetch(url);
        const json = await res.json();
        if (!json || json.status !== 'success') throw new Error(json?.message || 'Failed');
        this.metarData = json;
        this.renderMetarTab();
      } catch (err) {
        body.innerHTML = `<div style="padding:30px; text-align:center; color:#fca5a5;">Error loading METARs for ${esc(this.metarIcao)}: ${esc(err.message)}</div>`;
      }
    },

    renderMetarTab() {
      const body = this.modalEl.querySelector('#wxinzBody');
      const d = this.metarData || { observations: [], phenomena_counts: {}, category_counts: {} };
      const allObs = (d.observations || []).slice().reverse(); // newest first for table reading

      const q = this.metarSearch.trim().toLowerCase();
      const filtered = allObs.filter(ob => {
        if (this.metarPhenFilter !== 'ALL' && !(ob.phenomena || []).includes(this.metarPhenFilter)) return false;
        if (this.metarCatFilter !== 'ALL' && ob.flight_cat !== this.metarCatFilter) return false;
        if (q && !(`${ob.raw} ${ob.decoded_text} ${ob.wx}`.toLowerCase().includes(q))) return false;
        return true;
      });

      const pc = d.phenomena_counts || {};
      const cc = d.category_counts || {};
      const phenMeta = [
        ['ALL', allObs.length, 'All Reports'],
        ['FG', pc.FG || 0, 'Fog (FG)'],
        ['BR', pc.BR || 0, 'Mist (BR)'],
        ['HZ', pc.HZ || 0, 'Haze (HZ)'],
        ['TS', pc.TS || 0, 'Thunderstorm (TS)'],
        ['RA', pc.RA || 0, 'Rain (RA/SHRA)'],
        ['DZ', pc.DZ || 0, 'Drizzle (DZ)'],
        ['GUST', pc.GUST || 0, 'Gust ≥25kt'],
        ['DUST', pc.DUST || 0, 'Dust / Sand']
      ];

      const hasInList = this.airportsList.some(a => a.icao === this.metarIcao);
      const customOpt = !hasInList
        ? `<option value="${esc(this.metarIcao)}" selected>${esc(this.metarIcao)}${this.customStationName ? ' — ' + esc(this.customStationName) : ' — Global Airport'}</option>`
        : '';
      const airportOptions = customOpt + (this.airportsList.length
        ? this.airportsList.map(a => `<option value="${esc(a.icao)}" ${a.icao === this.metarIcao ? 'selected' : ''}>${esc(a.icao)} — ${esc(a.name)}</option>`).join('')
        : (!customOpt ? `<option value="${esc(this.metarIcao)}">${esc(this.metarIcao)}</option>` : ''));

      body.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:12px; background:rgba(15,23,42,0.85); padding:10px 12px; border-radius:10px; border:1px solid rgba(255,255,255,0.1);">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <label style="font-size:11px; color:#94a3b8; font-weight:700;">Airport:
              <select id="wxinzApSelect" style="margin-left:4px; background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:4px 7px; font-size:11px; max-width:230px;">
                ${airportOptions}
              </select>
            </label>
            <input type="text" id="wxinzCustomIcao" placeholder="ICAO (e.g. VOMD)" value="${esc(this.metarIcao)}" style="width:92px; text-transform:uppercase; background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:5px 7px; font-size:11px; font-weight:700;">
            <select id="wxinzMetarDays" style="background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:4px 7px; font-size:11px;">
              ${[1, 3, 7, 10].map(n => `<option value="${n}" ${this.metarDays === n ? 'selected' : ''}>Last ${n} Days</option>`).join('')}
            </select>
            <select id="wxinzCatFilter" style="background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:4px 7px; font-size:11px;">
              ${['ALL', 'VFR', 'MVFR', 'IFR', 'LIFR'].map(c => `<option value="${c}" ${this.metarCatFilter === c ? 'selected' : ''}>Cat: ${c} ${c !== 'ALL' ? '(' + (cc[c] || 0) + ')' : ''}</option>`).join('')}
            </select>
            <input type="text" id="wxinzMetarSearch" placeholder="Search raw / decoded..." value="${esc(this.metarSearch)}" style="background:#020617; color:#f8fafc; border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:5px 9px; font-size:11px; width:165px;">
            <button type="button" id="wxinzMetarLoadBtn" style="padding:5px 10px; border-radius:6px; border:1px solid #38bdf8; background:#0284c7; color:#fff; font-weight:700; font-size:11px; cursor:pointer;">Fetch</button>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <button type="button" id="wxinzToggleRawViewBtn" style="padding:5px 10px; border-radius:6px; border:1px solid ${this.metarViewRaw ? '#f59e0b' : 'rgba(255,255,255,0.2)'}; background:${this.metarViewRaw ? '#d97706' : 'rgba(30,41,59,0.9)'}; color:#fff; font-weight:700; font-size:11px; cursor:pointer;">${this.metarViewRaw ? '📊 Show Decoded Table' : '📜 View Raw METAR Bulletins'}</button>
            <button type="button" id="wxinzOpenDockFromModalBtn" style="padding:5px 10px; border-radius:6px; border:1px solid rgba(245,158,11,0.5); background:rgba(245,158,11,0.18); color:#fde68a; font-weight:700; font-size:11px; cursor:pointer;">📈 10d Timeline Dock</button>
            <button type="button" id="wxinzMetarCsvBtn" style="padding:5px 9px; border-radius:6px; border:1px solid rgba(74,222,128,0.5); background:rgba(34,197,94,0.18); color:#86efac; font-weight:700; font-size:11px; cursor:pointer;">⬇ CSV</button>
            <button type="button" id="wxinzMetarTxtBtn" style="padding:5px 9px; border-radius:6px; border:1px solid rgba(56,189,248,0.5); background:rgba(14,165,233,0.18); color:#7dd3fc; font-weight:700; font-size:11px; cursor:pointer;">⬇ Raw TXT</button>
          </div>
        </div>

        <div class="wxinz-phen-grid">
          ${phenMeta.map(([code, cnt, label]) => {
            const act = this.metarPhenFilter === code;
            return `
              <div class="wxinz-phen-card" data-phen="${code}" style="cursor:pointer; border-color:${act ? '#f59e0b' : 'rgba(56,189,248,0.25)'}; background:${act ? 'rgba(245,158,11,0.18)' : 'rgba(30,41,59,0.8)'};">
                <div class="cnt" style="color:${act ? '#fbbf24' : '#38bdf8'};">${cnt}</div>
                <div class="lbl">${label}</div>
              </div>
            `;
          }).join('')}
        </div>

        ${this.metarViewRaw ? `
          <div style="background:#020617; border:1px solid rgba(56,189,248,0.3); border-radius:10px; padding:12px;">
            <div style="font-size:11.5px; color:#7dd3fc; font-weight:700; margin-bottom:8px;">Raw METAR / SPECI Bulletins (${filtered.length} matching reports · Source: ${esc(d.source || 'OGIMET')})</div>
            <pre style="margin:0; font-family:monospace; font-size:11px; line-height:1.55; color:#e2e8f0; white-space:pre-wrap; word-break:break-word; max-height:calc(100vh - 300px); overflow:auto;">${esc(filtered.map(o => `${o.time_utc}Z  ${o.raw}`).join('\n') || 'No matching raw METAR bulletins.')}</pre>
          </div>
        ` : `
          <div style="overflow:auto; border-radius:10px; border:1px solid rgba(255,255,255,0.1); max-height:calc(100vh - 295px);">
            <table class="wxinz-table">
              <thead>
                <tr>
                  <th style="background:#5ac05a;">Time (IST)</th>
                  <th style="background:#5ac05a;">UTC</th>
                  <th style="background:#97c1F1;">Cat</th>
                  <th style="background:#c05a5a;">Wind (kt)</th>
                  <th style="background:#97c1F1;">Vis</th>
                  <th style="background:#5ac05a;">Phenomena</th>
                  <th style="background:#c781F1;">Clouds</th>
                  <th style="background:#a3c35a;">Temp / Td</th>
                  <th style="background:#c0a35a;">QNH</th>
                  <th style="background:#0ea5e9; color:#fff;">Raw METAR / SPECI</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length ? filtered.map(ob => {
                  const ccSt = catColors(ob.flight_cat);
                  return `
                    <tr>
                      <td style="white-space:nowrap; font-weight:700; color:#f8fafc;">${esc(ob.time_ist)}</td>
                      <td style="white-space:nowrap; color:#94a3b8;">${esc(ob.time_utc)}</td>
                      <td><span style="padding:2px 6px; border-radius:4px; font-size:10px; font-weight:800; background:${ccSt.bg}; color:${ccSt.fg}; border:1px solid ${ccSt.br};">${esc(ob.flight_cat)}</span></td>
                      <td style="white-space:nowrap; font-weight:700;">${ob.wind_dir !== null ? ob.wind_dir + '° ' : ''}${ob.wind_kt ?? '--'}${ob.wind_gust ? ' <span style="color:#fb923c;">G' + ob.wind_gust + '</span>' : ''}</td>
                      <td>${ob.vis_m !== null ? ob.vis_m + 'm' : '--'}</td>
                      <td style="color:#fde68a; font-weight:700;">${esc(ob.wx || '--')}</td>
                      <td style="font-size:10px; color:#d8b4fe;">${esc((ob.clouds || []).join(', ') || '--')}</td>
                      <td style="white-space:nowrap;">${ob.temp_c ?? '--'}° / ${ob.dewp_c ?? '--'}°</td>
                      <td>${ob.qnh_hpa ?? '--'}</td>
                      <td style="text-align:left; font-family:monospace; font-size:10px; color:#a5f3fc;">${esc(ob.raw)}</td>
                    </tr>
                  `;
                }).join('') : `<tr><td colspan="10" style="padding:24px; color:#94a3b8;">No matching METAR/SPECI bulletins for ${esc(this.metarIcao)}.</td></tr>`}
              </tbody>
            </table>
          </div>
        `}
      `;

      body.querySelector('#wxinzApSelect').onchange = (e) => {
        this.metarIcao = e.target.value;
        this.loadMetarHistory(false);
      };
      body.querySelector('#wxinzMetarLoadBtn').onclick = () => {
        const cust = body.querySelector('#wxinzCustomIcao').value.trim().toUpperCase();
        if (cust.length >= 3) this.metarIcao = cust;
        this.metarDays = parseInt(body.querySelector('#wxinzMetarDays').value, 10) || 10;
        this.loadMetarHistory(true);
      };
      body.querySelector('#wxinzMetarDays').onchange = (e) => {
        this.metarDays = parseInt(e.target.value, 10) || 10;
        this.loadMetarHistory(false);
      };
      body.querySelector('#wxinzCatFilter').onchange = (e) => {
        this.metarCatFilter = e.target.value;
        this.renderMetarTab();
      };
      body.querySelector('#wxinzMetarSearch').oninput = (e) => {
        this.metarSearch = e.target.value;
        this.renderMetarTab();
      };
      body.querySelectorAll('.wxinz-phen-card').forEach(card => {
        card.onclick = () => {
          this.metarPhenFilter = card.getAttribute('data-phen');
          this.renderMetarTab();
        };
      });
      body.querySelector('#wxinzToggleRawViewBtn').onclick = () => {
        this.metarViewRaw = !this.metarViewRaw;
        this.renderMetarTab();
      };
      body.querySelector('#wxinzOpenDockFromModalBtn').onclick = () => {
        const apMeta = this.airportsList.find(a => a.icao === this.metarIcao) || { name: this.metarIcao, lat: 25.59, lon: 85.13 };
        this.close();
        if (global.OgimetStationEngine) global.OgimetStationEngine.open(this.metarIcao, apMeta);
      };
      body.querySelector('#wxinzMetarCsvBtn').onclick = () => {
        const hdr = ['ICAO', 'Time_IST', 'Time_UTC', 'Type', 'FlightCat', 'Temp_C', 'Dewp_C', 'WindDir', 'WindKt', 'GustKt', 'Vis_m', 'QNH_hPa', 'Wx', 'Raw'];
        const lines = [hdr.join(',')];
        filtered.forEach(o => {
          lines.push([o.icao, o.time_ist, o.time_utc, o.type, o.flight_cat, o.temp_c, o.dewp_c, o.wind_dir, o.wind_kt, o.wind_gust, o.vis_m, o.qnh_hpa, `"${(o.wx || '').replace(/"/g, '""')}"`, `"${(o.raw || '').replace(/"/g, '""')}"`].join(','));
        });
        downloadFile(`METAR_${this.metarIcao}_${this.metarDays}d.csv`, lines.join('\n'), 'text/csv');
      };
      body.querySelector('#wxinzMetarTxtBtn').onclick = () => {
        downloadFile(`METAR_${this.metarIcao}_${this.metarDays}d_RAW.txt`, filtered.map(o => o.raw).join('\n'), 'text/plain');
      };
    }
  };

  global.IndiaSynopMetarAnalyzer = Analyzer;
})(window);
