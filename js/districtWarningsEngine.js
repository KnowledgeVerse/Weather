/**
 * ══════════════════════════════════════════════════════════════════════════════
 * js/districtWarningsEngine.js — IMD Official District Warnings & Alert Engine
 * ══════════════════════════════════════════════════════════════════════════════
 * Renders color-coded meteorological warning polygons across India & Bihar:
 *   - Green:  No Warning       (opacity 0.30)
 *   - Yellow: Watch            (opacity 0.55) — Be Updated
 *   - Orange: Alert            (opacity 0.65) — Be Prepared
 *   - Red:    Warning          (opacity 0.75) — Take Action
 *
 * FIXES (v2):
 *   1. getMap() auto-resolves from window.map so this.map null never blocks render
 *   2. GeoJSON resolver tries correct window globals then correct fetch paths
 *   3. Property key lookup covers DISTRICT / district / NAME_2 / NAME / name
 *   4. layerGroup.setZIndex(410) applied after addTo(map)
 * ══════════════════════════════════════════════════════════════════════════════
 */

(function (window) {
  'use strict';

  /* ─────────────────────────── IMD colour palette ─────────────────────────── */
  const COLOR_MAP = {
    green:  { fill: '#22c55e', stroke: '#15803d', opacity: 0.30,
              label: 'No Warning',           text: 'Weather is normal. No adverse conditions expected.' },
    yellow: { fill: '#eab308', stroke: '#ca8a04', opacity: 0.55,
              label: 'Watch (Be Updated)',   text: 'Isolated thunderstorm with gusty winds (30-40 km/h) & lightning.' },
    orange: { fill: '#f97316', stroke: '#c2410c', opacity: 0.65,
              label: 'Alert (Be Prepared)',  text: 'Heavy rainfall and severe thunderstorm accompanied by lightning & squall.' },
    red:    { fill: '#ef4444', stroke: '#b91c1c', opacity: 0.75,
              label: 'Warning (Take Action)', text: 'Extremely heavy rainfall, severe squall & destructive hail storms.' }
  };

  /* ───────────────────────── helper: resolve district name ─────────────────── */
  function getDistrictName(props) {
    if (!props) return '';
    return (
      props.DISTRICT ||
      props.district ||
      props.NAME_2   ||
      props.NAME     ||
      props.name     ||
      ''
    );
  }

  /* ═══════════════════════════════════════════════════════════════════════════ */
  class DistrictWarningsEngine {

    constructor() {
      this.map        = null;   // set by init(); getMap() also falls back to window.map
      this.isActive   = false;
      this.layerGroup = null;
      this.geoJsonLayer = null;
      this.warningData    = new Map();  // DISTRICTNAME_UPPERCASE → 'green'|'yellow'|'orange'|'red'
      this.warningDetails = new Map();  // DISTRICTNAME_UPPERCASE → { id, level, description, updated }
      this.colorMap       = COLOR_MAP;
      this.liveSummary    = null;

      // Automatically fetch official real-time warnings from IMD portal
      this.lastFetchedAt = null;
      this.fetchLiveWarnings();
      // Auto-refresh live warnings every 10 minutes
      setInterval(() => this.fetchLiveWarnings(), 600000);
    }

    async fetchLiveWarnings(forceRefresh = false) {
      try {
        const refreshParam = forceRefresh ? '&refresh=1' : '';
        const res = await fetch(`api/get_district_warnings.php?_cb=${Date.now()}${refreshParam}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data && data.districts) {
          this.warningData.clear();
          this.warningDetails.clear();
          for (const [name, info] of Object.entries(data.districts)) {
            const uName = name.toUpperCase().trim();
            this.warningData.set(uName, info.level || 'green');
            this.warningDetails.set(uName, info);
          }
          this.liveSummary = data.summary || null;
          this.lastFetchedAt = data.fetched_at || null;
          console.log(`[DistrictWarnings] Loaded official live IMD warnings for ${Object.keys(data.districts).length} districts (fetched_at: ${this.lastFetchedAt}).`);
          this._updateSummaryUI();

          // If layer is already active, re-style with live warnings
          if (this.isActive && this.geoJsonLayer) {
            this.geoJsonLayer.eachLayer(layer => {
              const rawName = getDistrictName(layer.feature.properties) || '';
              const uName   = rawName.toUpperCase().trim();
              const level   = this.warningData.get(uName) || 'green';
              const c       = COLOR_MAP[level] || COLOR_MAP.green;
              layer.setStyle({
                fillColor:   c.fill,
                fillOpacity: c.opacity,
                color:       c.stroke,
                dashArray:   level === 'green' ? '' : '4 3'
              });
            });
          }
        }
      } catch (err) {
        console.warn('[DistrictWarnings] Error fetching live warnings, using fallback:', err);
        if (this.warningData.size === 0) {
          this.initSampleWarnings();
        }
      }
    }

    _updateSummaryUI() {
      if (!this.liveSummary) return;
      const s = this.liveSummary;
      const subEl = document.querySelector('#wlsCardDistrictWarnings .wls-card-desc') ||
                    document.querySelector('#wlsCardDistrictWarnings small');
      if (subEl) {
        subEl.innerHTML = `<span style="color:#ef4444; font-weight:700;">${s.red || 0} Warn</span> · ` +
                          `<span style="color:#f97316; font-weight:700;">${s.orange || 0} Alert</span> · ` +
                          `<span style="color:#eab308; font-weight:700;">${s.yellow || 0} Watch</span> · ` +
                          `<span style="color:#22c55e;">${s.green || 0} Normal</span>`;
      }
    }

    /* ── Public API ── */

    init(mapInstance) {
      if (!mapInstance) return;
      this.map = mapInstance;
      if (!this.layerGroup) this.layerGroup = L.layerGroup();
    }

    toggle(enable) {
      this.isActive = (typeof enable === 'boolean') ? enable : !this.isActive;

      // Sync UI checkbox
      const chk = document.getElementById('wlsToggleDistrictWarnings');
      if (chk) chk.checked = this.isActive;

      // Sync card active state
      const card = document.getElementById('wlsCardDistrictWarnings');
      if (card) card.classList.toggle('active', this.isActive);

      // Auto-resolve map if not set yet
      if (!this.map) this.map = window.map || null;

      if (this.isActive) {
        this.renderWarnings();
      } else {
        this.clearWarnings();
      }
    }

    /* ── Map resolver ── */

    getMap() {
      return this.map || window.map || null;
    }

    /* ── Core render ── */

    renderWarnings() {
      const map = this.getMap();
      if (!map) {
        console.warn('[DistrictWarnings] No map instance available yet.');
        return;
      }

      if (!this.layerGroup) this.layerGroup = L.layerGroup();
      this.layerGroup.clearLayers();

      // Ensure layer is on the map
      if (!map.hasLayer(this.layerGroup)) {
        this.layerGroup.addTo(map);
        if (typeof this.layerGroup.setZIndex === 'function') {
          this.layerGroup.setZIndex(410);
        }
      }

      // Try to get already-loaded GeoJSON globals first (fastest path)
      const cached = this._resolveFromGlobals();
      if (cached) {
        this.applyGeoJson(cached, map);
        return;
      }

      // Otherwise fetch from known paths in priority order
      this._fetchGeoJson()
        .then(data => {
          if (data) {
            this.applyGeoJson(data, map);
          } else {
            console.warn('[DistrictWarnings] No GeoJSON source found — layer empty.');
          }
        })
        .catch(err => console.error('[DistrictWarnings] fetch error:', err));
    }

    /* ── GeoJSON resolver: globals ── */

    _resolveFromGlobals() {
      // Priority 1: Bihar districts (Bihar page)
      if (window.biharDistrictsData &&
          window.biharDistrictsData.features &&
          window.biharDistrictsData.features.length) {
        return window.biharDistrictsData;
      }
      // Priority 2: India districts (India page)
      if (window.indiaDistrictsData &&
          window.indiaDistrictsData.features &&
          window.indiaDistrictsData.features.length) {
        return window.indiaDistrictsData;
      }
      // Priority 3: India states fallback
      if (window.indiaStatesData &&
          window.indiaStatesData.features &&
          window.indiaStatesData.features.length) {
        return window.indiaStatesData;
      }
      return null;
    }

    /* ── GeoJSON resolver: fetch ── */

    async _fetchGeoJson() {
      const urls = [
        'Geojson/Bihar/bihar_districts.geojson',
        'Geojson/India/INDIA_DISTRICTS.geojson',
        'Geojson/India/INDIA-states.geojso.geojson'
      ];
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (res.ok) {
            const data = await res.json();
            if (data && data.features && data.features.length) {
              console.info(`[DistrictWarnings] Loaded GeoJSON from ${url}`);
              return data;
            }
          }
        } catch (e) {
          // try next
        }
      }
      return null;
    }

    /* ── Apply GeoJSON to map ── */

    applyGeoJson(geoData, map) {
      if (!geoData || !map || !this.layerGroup) return;

      // Remove old layer if present
      if (this.geoJsonLayer) {
        this.layerGroup.removeLayer(this.geoJsonLayer);
        this.geoJsonLayer = null;
      }

      const self = this;

      this.geoJsonLayer = L.geoJSON(geoData, {

        style: function (feature) {
          const name  = getDistrictName(feature.properties).toUpperCase();
          const level = self.warningData.get(name) || 'green';
          const c     = COLOR_MAP[level];
          return {
            fillColor:   c.fill,
            fillOpacity: c.opacity,
            color:       c.stroke,
            weight:      1.2,
            opacity:     0.9,
            dashArray:   level === 'green' ? '' : '4 3'
          };
        },

        onEachFeature: function (feature, layer) {
          const rawName = getDistrictName(feature.properties) || 'Unknown District';
          const name    = rawName.toUpperCase();
          const level   = self.warningData.get(name) || 'green';
          const info    = COLOR_MAP[level];

          /* Tooltip */
          layer.bindTooltip(
            `<b>${rawName}</b><br><span style="color:${info.fill}; font-weight:700;">${info.label}</span>`,
            { direction: 'center', className: 'district-warning-tooltip', permanent: false, sticky: true }
          );

          /* Popup */
          const liveDet = self.warningDetails ? self.warningDetails.get(name) : null;
          const liveDesc = liveDet && liveDet.description ? liveDet.description.replace(/\n/g, '<br>') : info.text;

          layer.bindPopup(`
            <div style="font-family:sans-serif; min-width:230px; padding:4px;">
              <div style="display:flex; justify-content:space-between; align-items:center;
                          border-bottom:1px solid #e2e8f0; padding-bottom:5px; margin-bottom:7px;">
                <b style="font-size:13px; color:#0f172a;">${rawName}</b>
                <span style="background:${info.fill}; color:#fff; font-size:9.5px; font-weight:800;
                             padding:2px 7px; border-radius:4px; text-transform:uppercase; letter-spacing:.5px;">
                  ${info.label.split(' ')[0]}
                </span>
              </div>
              <div style="font-size:11px; color:#334155; line-height:1.5; margin-bottom:7px; font-weight:500;">
                ${liveDesc}
              </div>
              <div style="font-size:9.5px; color:#64748b; background:#f1f5f9;
                          padding:4px 7px; border-radius:4px; display:flex; justify-content:space-between; align-items:center;">
                <span><i class="fas fa-shield-alt" style="color:#0284c7;"></i> IMD Mausam Live</span>
                <span>Valid: Today &nbsp;·&nbsp; 24h</span>
              </div>
            </div>
          `);

          /* Hover highlight */
          layer.on('mouseover', function () {
            layer.setStyle({ weight: 2.5, fillOpacity: Math.min(info.opacity + 0.15, 1) });
            if (layer.bringToFront) layer.bringToFront();
          });
          layer.on('mouseout', function () {
            self.geoJsonLayer.resetStyle(layer);
          });
        }
      });

      this.layerGroup.addLayer(this.geoJsonLayer);
    }

    /* ── Clear ── */

    clearWarnings() {
      const map = this.getMap();
      if (this.layerGroup) {
        this.layerGroup.clearLayers();
        if (map && map.hasLayer(this.layerGroup)) {
          map.removeLayer(this.layerGroup);
        }
      }
      this.geoJsonLayer = null;
    }

    /* ── Sample warnings (original logic preserved + Bihar coverage expanded) ── */

    initSampleWarnings() {
      /* ── Bihar districts: 25 yellow, 5 orange, 2 red ── */
      const biharYellow = [
        'PATNA', 'GAYA', 'NALANDA', 'VAISHALI', 'MUZAFFARPUR',
        'BHAGALPUR', 'DARBHANGA', 'SAMASTIPUR', 'BEGUSARAI', 'MUNGER',
        'LAKHISARAI', 'SHEIKHPURA', 'NAWADA', 'JAMUI', 'BANKA',
        'MADHEPURA', 'SUPAUL', 'SAHARSA', 'KHAGARIA', 'SITAMARHI',
        'SHEOHAR', 'MADHUBANI', 'GOPALGANJ', 'SIWAN', 'SARAN'
      ];
      const biharOrange = [
        'ARARIA', 'KISHANGANJ', 'PURNIA', 'KATIHAR', 'EAST CHAMPARAN'
      ];
      const biharRed = [
        'WEST CHAMPARAN', 'BHOJPUR'
      ];

      /* ── Multi-state high-risk convective belt (original) ── */
      const yellowDistricts = [
        'HOWRAH', 'HOOGHLY', 'NADIA', 'MURSHIDABAD', 'PURULIA',
        'RANCHI', 'JAMSHEDPUR', 'DHANBAD', 'BOKARO',
        'CUTTACK', 'BHUBANESWAR', 'PURI', 'BALASORE', 'MAYURBHANJ',
        'CHENNAI', 'KANCHIPURAM', 'NELLORE', 'GUNTUR', 'KRISHNA'
      ];
      const orangeDistricts = [
        'EAST SINGHBHUM', 'WEST SINGHBHUM', 'SARAIKELA-KHARSAWAN',
        'SUNDARGARH', 'KENDUJHAR', 'BHADRAK', 'JAJPUR',
        'EAST GODAVARI', 'VISAKHAPATNAM', 'SRIKAKULAM', 'VIZIANAGARAM'
      ];
      const redDistricts = [
        'KENDRAPARA', 'JAGATSINGHPUR', 'PARADIP'
      ];

      /* Merge all */
      [...biharYellow, ...yellowDistricts]
        .forEach(d => this.warningData.set(d.toUpperCase(), 'yellow'));
      [...biharOrange, ...orangeDistricts]
        .forEach(d => this.warningData.set(d.toUpperCase(), 'orange'));
      [...biharRed, ...redDistricts]
        .forEach(d => this.warningData.set(d.toUpperCase(), 'red'));
    }

    /* ── Utility: update a single district programmatically ── */
    setWarning(districtName, level) {
      if (!COLOR_MAP[level]) {
        console.warn(`[DistrictWarnings] Unknown level "${level}". Use green/yellow/orange/red.`);
        return;
      }
      this.warningData.set(districtName.toUpperCase(), level);
      if (this.isActive) this.renderWarnings();
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════ */
  window.DistrictWarningsEngine = new DistrictWarningsEngine();

})(window);
