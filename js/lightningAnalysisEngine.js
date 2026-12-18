/**
 * lightningAnalysisEngine.js
 * Comprehensive Lightning Intelligence, Hierarchical District & Block Aggregation,
 * Convex Hull Storm Cell Clustering, and Movement Vector Tracking Engine.
 * SWFC Nowcast System
 */

(function (window) {
  'use strict';

  const LightningAnalysisEngine = {
    // Cached GeoJSON references
    biharSubdistrictsGeoJSON: null,
    indiaSubdistrictsGeoJSON: null,
    indiaStatesGeoJSON: null,
    indiaDistrictsGeoJSON: null,
    subdistrictSpatialIndex: [], // Precomputed bounding boxes for ultra-fast point-in-polygon
    subdistrictsByState: new Map(), // Fast index grouped by normalized Indian state
    stateSpatialIndex: [],       // Precomputed Indian states bounding boxes
    districtSpatialIndex: [],    // Precomputed Indian districts bounding boxes
    stateCache: new Map(),
    districtCache: new Map(),

    // Layer groups references for Leaflet maps
    activeMap: null,
    clusterLayerGroup: null,
    vectorLayerGroup: null,
    hudElement: null,

    // Settings
    showClusters: false,
    showMovement: false,
    spatialCache: new Map(),

    // Current active analysis state
    lastAnalysis: null,

    /**
     * Standardize Indian State & UT names across various GeoJSON schemas
     */
    normalizeState(name) {
      if (!name) return '';
      let clean = String(name).trim().toUpperCase().replace(/\s+/g, ' ');
      const aliases = {
        'CHATTISGARH': 'CHHATTISGARH',
        'CHHATTISGARH': 'CHHATTISGARH',
        'TAMILNADU': 'TAMIL NADU',
        'TAMIL NADU': 'TAMIL NADU',
        'DADRA AND NAGAR HAVELI': 'DADRA & NAGAR HAVELI',
        'DADRA & NAGAR HAVELI': 'DADRA & NAGAR HAVELI',
        'DADAR & NAGAR HAVELI': 'DADRA & NAGAR HAVELI',
        'DAMAN AND DIU': 'DAMAN & DIU',
        'DAMAN & DIU': 'DAMAN & DIU',
        'JAMMU AND KASHMIR': 'JAMMU & KASHMIR',
        'JAMMU & KASHMIR': 'JAMMU & KASHMIR',
        'ANDAMAN AND NICOBAR': 'ANDAMAN & NICOBAR',
        'ANDAMAN & NICOBAR': 'ANDAMAN & NICOBAR',
        'ANDAMAN & NICOBAR ISLANDS': 'ANDAMAN & NICOBAR',
        'ANDAMAN AND NICOBAR ISLANDS': 'ANDAMAN & NICOBAR',
        'DELHI': 'DELHI',
        'NCT OF DELHI': 'DELHI',
        'NATIONAL CAPITAL TERRITORY OF DELHI': 'DELHI',
        'ODISHA': 'ODISHA',
        'ORISSA': 'ODISHA',
        'UTTARAKHAND': 'UTTARAKHAND',
        'UTTARANCHAL': 'UTTARAKHAND',
        'PONDICHERRY': 'PUDUCHERRY',
        'PUDUCHERRY': 'PUDUCHERRY'
      };
      if (aliases[clean]) return aliases[clean];
      clean = clean.replace(/ AND /g, ' & ');
      if (aliases[clean]) return aliases[clean];
      return clean;
    },

    /**
     * Check if a given district name belongs to Bihar (all 38 districts + aliases)
     */
    isBiharDistrict(name) {
      if (!name) return false;
      const clean = String(name).trim().toUpperCase();
      const biharDistricts = [
        'ARARIA', 'ARWAL', 'AURANGABAD', 'BANKA', 'BEGUSARAI', 'BHAGALPUR', 'BHOJPUR', 'BUXAR',
        'DARBHANGA', 'EAST CHAMPARAN', 'PURBA CHAMPARAN', 'GAYA', 'GOPALGANJ', 'JAMUI', 'JEHANABAD',
        'KAIMUR', 'BHABUA', 'KAIMUR (BHABUA)', 'KATIHAR', 'KHAGARIA', 'KISHANGANJ', 'LAKHISARAI',
        'MADHEPURA', 'MADHUBANI', 'MUNGER', 'MONGHYR', 'MUZAFFARPUR', 'NALANDA', 'NAWADA', 'PATNA',
        'PURNIA', 'PURNEA', 'ROHTAS', 'SAHARSA', 'SAMASTIPUR', 'SARAN', 'SHEIKHPURA', 'SHEOHAR',
        'SITAMARHI', 'SIWAN', 'SUPAUL', 'VAISHALI', 'WEST CHAMPARAN', 'PASHCHIM CHAMPARAN'
      ];
      return biharDistricts.some(d => clean === d || clean.includes(d) || d.includes(clean));
    },

    /**
     * Detect if a state/zone name belongs to oceanic / international waters / border regions
     */
    isMaritimeOrOceanic(name) {
      if (!name) return false;
      const n = String(name).toLowerCase();
      return (
        n.includes('maritime') ||
        n.includes('border') ||
        n.includes('sea') ||
        n.includes('ocean') ||
        n.includes('समुद्र') ||
        n.includes('सागर') ||
        n.includes('खाड़ी') ||
        n.includes('bay of bengal') ||
        n.includes('arabian') ||
        n.includes('andaman') ||
        n.includes('indian ocean')
      );
    },

    /**
     * Spatial heuristic for external oceanic & maritime sectors surrounding India
     */
    detectMaritimeZone(lat, lng) {
      if (lat >= 8.0 && lat <= 23.5 && lng >= 81.0 && lng <= 95.0) {
        return 'Bay of Bengal (समुद्र)';
      }
      if (lat >= 5.0 && lat <= 16.0 && lng >= 92.0 && lng <= 98.5) {
        return 'Andaman Sea (अंडमान सागर)';
      }
      if (lat >= 7.0 && lat <= 24.5 && lng >= 65.0 && lng <= 77.0) {
        return 'Arabian Sea (अरब सागर)';
      }
      if (lat < 8.0 && lng >= 70.0 && lng <= 95.0) {
        return 'Indian Ocean (हिंद महासागर)';
      }
      return 'Maritime / Border';
    },

    /**
     * Map oceanic zones to detailed natural sectors (districts) and open-water blocks
     */
    resolveMaritimeZone(lat, lng, hintZone = '') {
      let state = hintZone || this.detectMaritimeZone(lat, lng);
      let district = 'Coastal Maritime Waters (तटीय समुद्री क्षेत्र)';
      let block = 'Offshore / Open Sea Waters (खुला समुद्री क्षेत्र)';

      const sNorm = String(state).toLowerCase();
      if (sNorm.includes('bay of bengal') || sNorm.includes('बंगाल')) {
        state = 'Bay of Bengal (समुद्र)';
        if (lat >= 18.5) district = 'North Bay of Bengal (उत्तरी बंगाल की खाड़ी)';
        else if (lat >= 14.0) district = 'Central Bay of Bengal (मध्य बंगाल की खाड़ी)';
        else district = 'South Bay of Bengal (दक्षिणी बंगाल की खाड़ी)';
        block = 'Offshore / Maritime Waters (अपतटीय जल क्षेत्र)';
      } else if (sNorm.includes('arabian') || sNorm.includes('अरब')) {
        state = 'Arabian Sea (अरब सागर)';
        if (lat >= 18.5) district = 'North Arabian Sea (उत्तरी अरब सागर)';
        else if (lat >= 13.0) district = 'Central Arabian Sea (मध्य अरब सागर)';
        else district = 'South Arabian Sea (दक्षिणी अरब सागर)';
        block = 'Offshore / Maritime Waters (अपतटीय जल क्षेत्र)';
      } else if (sNorm.includes('andaman') || sNorm.includes('अंडमान')) {
        state = 'Andaman Sea (अंडमान सागर)';
        district = 'Andaman Oceanic Basin (अंडमान समुद्री बेसिन)';
        block = 'Offshore / Maritime Waters (अपतटीय जल क्षेत्र)';
      } else if (sNorm.includes('indian ocean') || sNorm.includes('हिंद')) {
        state = 'Indian Ocean (हिंद महासागर)';
        district = 'Equatorial Indian Ocean (भूमध्यरेखीय हिंद महासागर)';
        block = 'Deep Oceanic Waters (गहरा समुद्री क्षेत्र)';
      } else {
        state = 'Maritime / Border';
        if (lat >= 24.0 && lng < 74.0) district = 'Western Border Sector (पश्चिमी सीमा क्षेत्र)';
        else if (lat >= 27.0 && lng >= 74.0 && lng <= 88.0) district = 'Northern Himalayan Border (उत्तरी सीमा क्षेत्र)';
        else if (lng > 88.0) district = 'Eastern Border Sector (पूर्वी सीमा क्षेत्र)';
        else district = 'Coastal Maritime Waters (तटीय समुद्री क्षेत्र)';
        block = 'Maritime & Border Waters (सीमावर्ती समुद्री क्षेत्र)';
      }

      return { state, district, block, isMaritime: true };
    },

    /**
     * Initialize GeoJSON data for block/subdistrict resolution
     */
    async init(options = {}) {
      if (!this.spatialCache) this.spatialCache = new Map();
      if (!this.stateCache) this.stateCache = new Map();
      if (!this.districtCache) this.districtCache = new Map();
      if (options.biharGeoJSON) {
        this.setSubdistrictsGeoJSON(options.biharGeoJSON, 'Bihar');
      } else {
        await this.loadDefaultSubdistricts();
      }
    },

    async loadDefaultSubdistricts() {
      // 1. Bihar Subdistricts
      try {
        let res = await fetch('Geojson/Bihar/BIHAR_SUBDISTRICTS.geojson');
        if (!res.ok) res = await fetch('geojson/Bihar/BIHAR_SUBDISTRICTS.geojson');
        if (!res.ok) res = await fetch('data/bihar_subdistricts_wgs84.json');
        if (res.ok) {
          const geoData = await res.json();
          this.setSubdistrictsGeoJSON(geoData, 'Bihar');
        }
      } catch (err) {
        console.warn('[LightningEngine] Default Bihar subdistricts load error:', err);
      }

      // 2. Load all 36 Indian states for nationwide state-wise intelligence
      if (typeof window !== 'undefined' && window.indiaStatesData) {
        this.setIndiaStatesGeoJSON(window.indiaStatesData);
      } else {
        try {
          let resStates = await fetch('Geojson/India/INDIA-states.geojso.geojson');
          if (!resStates.ok) resStates = await fetch('geojson/India/INDIA-states.geojso.geojson');
          if (resStates.ok) {
            const statesGeo = await resStates.json();
            this.setIndiaStatesGeoJSON(statesGeo);
          }
        } catch (err) {
          console.warn('[LightningEngine] India states geojson load error:', err);
        }
      }

      // 3. Load 820 Indian districts for district & state spatial resolution
      if (typeof window !== 'undefined' && window.indiaDistrictsData) {
        this.setIndiaDistrictsGeoJSON(window.indiaDistrictsData);
      } else {
        try {
          let resDist = await fetch('Geojson/India/INDIA_DISTRICTS.geojson');
          if (!resDist.ok) resDist = await fetch('geojson/India/INDIA_DISTRICTS.geojson');
          if (resDist.ok) {
            const distGeo = await resDist.json();
            this.setIndiaDistrictsGeoJSON(distGeo);
          }
        } catch (err) {
          console.warn('[LightningEngine] India districts geojson load error:', err);
        }
      }

      // 4. India Subdistricts (Blocks) are loaded lazily on-demand when user opens Deep Analysis modal
      // This eliminates the massive 7.8MB download and main thread JSON parsing freeze on initial page load.
    },

    /**
     * Ensure Indian Subdistricts GeoJSON is loaded and indexed
     */
    async ensureIndiaSubdistrictsLoaded() {
      if (this.indiaSubdistrictsGeoJSON) return this.indiaSubdistrictsGeoJSON;
      if (this._subdistrictsLoadingPromise) return this._subdistrictsLoadingPromise;

      this._subdistrictsLoadingPromise = (async () => {
        try {
          let res = await fetch('Geojson/India/INDIAN_SUB_DISTRICTS.geojson');
          if (!res.ok) res = await fetch('geojson/India/INDIAN_SUB_DISTRICTS.geojson');
          if (res.ok) {
            const geoData = await res.json();
            this.setIndiaSubdistrictsGeoJSON(geoData);
            return geoData;
          }
        } catch (err) {
          console.warn('[LightningEngine] Error loading Indian subdistricts:', err);
        } finally {
          this._subdistrictsLoadingPromise = null;
        }
        return null;
      })();

      return this._subdistrictsLoadingPromise;
    },

    setIndiaStatesGeoJSON(statesGeo) {
      if (!statesGeo || !statesGeo.features) return;
      this.indiaStatesGeoJSON = statesGeo;
      if (!this.stateCache) this.stateCache = new Map();
      this.stateCache.clear();

      const index = [];
      statesGeo.features.forEach((f, idx) => {
        if (!f.geometry) return;
        let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
        function scan(c) {
          if (!c || c.length === 0) return;
          if (typeof c[0] === 'number') {
            const lng = c[0], lat = c[1];
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
          } else {
            for (let i = 0; i < c.length; i++) scan(c[i]);
          }
        }
        scan(f.geometry.coordinates);

        index.push({
          idx,
          name: (f.properties.STNAME_SH || f.properties.ST_NAME || f.properties.STNAME || f.properties.st_name || f.properties.NAME || 'State').trim(),
          minLat, maxLat, minLng, maxLng,
          feature: f
        });
      });

      this.stateSpatialIndex = index;
    },

    resolveState(lat, lng) {
      if ((!this.stateSpatialIndex || this.stateSpatialIndex.length === 0) && typeof window !== 'undefined' && window.indiaStatesData) {
        this.setIndiaStatesGeoJSON(window.indiaStatesData);
      }
      if (!this.stateSpatialIndex || this.stateSpatialIndex.length === 0) return null;
      if (!this.stateCache) this.stateCache = new Map();
      const gridKey = Math.round(lat * 50) + '_' + Math.round(lng * 50);
      if (this.stateCache.has(gridKey)) return this.stateCache.get(gridKey);

      for (let i = 0; i < this.stateSpatialIndex.length; i++) {
        const item = this.stateSpatialIndex[i];
        if (lat >= item.minLat && lat <= item.maxLat && lng >= item.minLng && lng <= item.maxLng) {
          const geom = item.feature.geometry;
          let inside = false;
          if (geom.type === 'Polygon') {
            inside = this.pointInPolygon([lng, lat], geom.coordinates[0]);
          } else if (geom.type === 'MultiPolygon') {
            for (let k = 0; k < geom.coordinates.length; k++) {
              if (this.pointInPolygon([lng, lat], geom.coordinates[k][0])) {
                inside = true;
                break;
              }
            }
          }
          if (inside) {
            this.stateCache.set(gridKey, item.name);
            return item.name;
          }
        }
      }
      this.stateCache.set(gridKey, null);
      return null;
    },

    setIndiaDistrictsGeoJSON(distGeo) {
      if (!distGeo || !distGeo.features) return;
      this.indiaDistrictsGeoJSON = distGeo;
      if (!this.districtCache) this.districtCache = new Map();
      this.districtCache.clear();

      const index = [];
      distGeo.features.forEach((f, idx) => {
        if (!f.geometry) return;
        let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
        function scan(c) {
          if (!c || c.length === 0) return;
          if (typeof c[0] === 'number') {
            const lng = c[0], lat = c[1];
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
          } else {
            for (let i = 0; i < c.length; i++) scan(c[i]);
          }
        }
        scan(f.geometry.coordinates);

        index.push({
          idx,
          district: f.properties.district || f.properties.DISTRICT || f.properties.dtname || 'Unknown',
          state: f.properties.state || f.properties.STATE || f.properties.stname || 'India',
          minLat, maxLat, minLng, maxLng,
          feature: f
        });
      });

      this.districtSpatialIndex = index;
    },

    resolveDistrict(lat, lng) {
      if ((!this.districtSpatialIndex || this.districtSpatialIndex.length === 0) && typeof window !== 'undefined' && window.indiaDistrictsData) {
        this.setIndiaDistrictsGeoJSON(window.indiaDistrictsData);
      }
      if (!this.districtSpatialIndex || this.districtSpatialIndex.length === 0) return null;
      if (!this.districtCache) this.districtCache = new Map();
      const gridKey = Math.round(lat * 50) + '_' + Math.round(lng * 50);
      if (this.districtCache.has(gridKey)) return this.districtCache.get(gridKey);

      for (let i = 0; i < this.districtSpatialIndex.length; i++) {
        const item = this.districtSpatialIndex[i];
        if (lat >= item.minLat && lat <= item.maxLat && lng >= item.minLng && lng <= item.maxLng) {
          const geom = item.feature.geometry;
          let inside = false;
          if (geom.type === 'Polygon') {
            inside = this.pointInPolygon([lng, lat], geom.coordinates[0]);
          } else if (geom.type === 'MultiPolygon') {
            for (let k = 0; k < geom.coordinates.length; k++) {
              if (this.pointInPolygon([lng, lat], geom.coordinates[k][0])) {
                inside = true;
                break;
              }
            }
          }
          if (inside) {
            const res = { district: item.district, state: item.state };
            this.districtCache.set(gridKey, res);
            return res;
          }
        }
      }
      this.districtCache.set(gridKey, null);
      return null;
    },

    setSubdistrictsGeoJSON(geoData, state = 'Bihar') {
      if (!geoData || !geoData.features) return;
      if (!this.spatialCache) this.spatialCache = new Map();
      this.spatialCache.clear();
      if (state.toLowerCase() === 'bihar') {
        this.biharSubdistrictsGeoJSON = geoData;
      } else {
        this.indiaSubdistrictsGeoJSON = geoData;
      }
      this.buildSpatialIndex(geoData);
    },

    setIndiaSubdistrictsGeoJSON(geoData) {
      if (!geoData || !geoData.features) return;
      this.indiaSubdistrictsGeoJSON = geoData;
      if (!this.spatialCache) this.spatialCache = new Map();
      this.spatialCache.clear();
      this.buildSpatialIndex(geoData);
    },

    /**
     * Precompute bounding boxes and state buckets for ray-casting Point-In-Polygon optimization
     */
    buildSpatialIndex(geoData) {
      if (!geoData || !geoData.features) return;
      const index = [];
      const stateBuckets = new Map();

      geoData.features.forEach((feat, idx) => {
        if (!feat.geometry) return;
        const coords = feat.geometry.coordinates;

        let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
        function scan(c) {
          if (!c || c.length === 0) return;
          if (typeof c[0] === 'number') {
            const lng = c[0], lat = c[1];
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
          } else {
            for (let i = 0; i < c.length; i++) scan(c[i]);
          }
        }
        scan(coords);

        const p = feat.properties || {};
        const rawState = (p.stname || p.STATE || p.st_name || '').trim();
        const normState = this.normalizeState(rawState);
        const dtname = (p.dtname || p.DISTRICT || p.District || p.D_NAME || '').trim();
        const sdtname = (p.sdtname || p.SUB_DISTRICT || p.Sub_District || p.block || p.Block || '').trim();

        const item = {
          featIdx: idx,
          minLat, maxLat, minLng, maxLng,
          rawState,
          stname: rawState,
          normState,
          dtname,
          sdtname,
          feature: feat
        };

        index.push(item);

        if (normState) {
          if (!stateBuckets.has(normState)) stateBuckets.set(normState, []);
          stateBuckets.get(normState).push(item);
        }
      });

      this.subdistrictSpatialIndex = index;
      this.subdistrictsByState = stateBuckets;
    },

    /**
     * Get Total Known Blocks / Sub-districts for a District
     */
    getDistrictTotalBlocks(districtName) {
      if (!districtName) return 0;
      const dNorm = districtName.toLowerCase().trim();
      if (this.subdistrictSpatialIndex && this.subdistrictSpatialIndex.length > 0) {
        const foundBlocks = new Set();
        for (let i = 0; i < this.subdistrictSpatialIndex.length; i++) {
          const item = this.subdistrictSpatialIndex[i];
          if (item.dtname && item.dtname.toLowerCase().trim() === dNorm && item.sdtname) {
            foundBlocks.add(item.sdtname.toLowerCase().trim());
          }
        }
        if (foundBlocks.size > 0) return foundBlocks.size;
      }
      const BIHAR_BLOCK_COUNTS = {
        'patna': 23, 'gaya': 24, 'muzaffarpur': 16, 'bhagalpur': 16, 'saharsa': 10,
        'khagaria': 7, 'madhepura': 13, 'supaul': 11, 'purnia': 14, 'katihar': 16,
        'araria': 9, 'kishanganj': 7, 'darbhanga': 18, 'samastipur': 20, 'madhubani': 21,
        'begusarai': 18, 'munger': 9, 'lakhisarai': 7, 'sheikhpura': 6, 'nalanda': 20,
        'jamui': 10, 'banka': 11, 'nawada': 14, 'aurangabad': 11, 'jehanabad': 7,
        'arwal': 5, 'rohtas': 19, 'kaimur': 11, 'buxar': 11, 'bhojpur': 14,
        'saran': 20, 'siwan': 19, 'gopalganj': 14, 'vaishali': 16,
        'east champaran': 27, 'west champaran': 18, 'sitamarhi': 17, 'sheohar': 5
      };
      return BIHAR_BLOCK_COUNTS[dNorm] || 0;
    },

    /**
     * Fast Ray-Casting Point In Polygon
     */
    pointInPolygon(point, polygon) {
      const x = point[0], y = point[1];
      let inside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i][0], yi = polygon[i][1];
        const xj = polygon[j][0], yj = polygon[j][1];
        const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    },

    /**
     * Resolve Block (Subdistrict / Tehsil) from coordinates with State-level candidate optimization
     */
    resolveBlock(lat, lng, hintState = null, hintDistrict = null) {
      if (!this.subdistrictSpatialIndex || this.subdistrictSpatialIndex.length === 0) {
        return null;
      }
      // If only Bihar subdistricts loaded, check Bihar bounds; otherwise check India bounds
      if (this.biharSubdistrictsGeoJSON && !this.indiaSubdistrictsGeoJSON) {
        if (lat < 24.2 || lat > 27.6 || lng < 83.2 || lng > 88.4) return null;
      } else {
        if (lat < 6.0 || lat > 38.0 || lng < 68.0 || lng > 98.0) return null;
      }

      if (!this.spatialCache) this.spatialCache = new Map();
      const gridKey = lat.toFixed(3) + '_' + lng.toFixed(3);
      if (this.spatialCache.has(gridKey)) {
        return this.spatialCache.get(gridKey);
      }

      // Check candidate list: if state is known or resolved, test only that state's subdistricts (100-300 items)
      let candidates = this.subdistrictSpatialIndex;
      let targetState = hintState ? this.normalizeState(hintState) : null;
      if (!targetState) {
        const detectedState = this.resolveState(lat, lng);
        if (detectedState) targetState = this.normalizeState(detectedState);
      }

      if (targetState && this.subdistrictsByState && this.subdistrictsByState.has(targetState)) {
        candidates = this.subdistrictsByState.get(targetState);
      }

      // 1. Ray-casting point-in-polygon on candidates
      for (let i = 0; i < candidates.length; i++) {
        const item = candidates[i];
        if (lat >= item.minLat && lat <= item.maxLat && lng >= item.minLng && lng <= item.maxLng) {
          const geom = item.feature.geometry;
          let inside = false;
          if (geom.type === 'Polygon') {
            inside = this.pointInPolygon([lng, lat], geom.coordinates[0]);
          } else if (geom.type === 'MultiPolygon') {
            for (let k = 0; k < geom.coordinates.length; k++) {
              if (this.pointInPolygon([lng, lat], geom.coordinates[k][0])) {
                inside = true;
                break;
              }
            }
          }
          if (inside) {
            const res = { state: item.stname, district: item.dtname, block: item.sdtname };
            this.spatialCache.set(gridKey, res);
            return res;
          }
        }
      }

      // 2. If candidates was restricted to state and no hit (e.g. state border mismatch), fallback to all
      if (candidates !== this.subdistrictSpatialIndex) {
        for (let i = 0; i < this.subdistrictSpatialIndex.length; i++) {
          const item = this.subdistrictSpatialIndex[i];
          if (lat >= item.minLat && lat <= item.maxLat && lng >= item.minLng && lng <= item.maxLng) {
            const geom = item.feature.geometry;
            let inside = false;
            if (geom.type === 'Polygon') {
              inside = this.pointInPolygon([lng, lat], geom.coordinates[0]);
            } else if (geom.type === 'MultiPolygon') {
              for (let k = 0; k < geom.coordinates.length; k++) {
                if (this.pointInPolygon([lng, lat], geom.coordinates[k][0])) {
                  inside = true;
                  break;
                }
              }
            }
            if (inside) {
              const res = { state: item.stname, district: item.dtname, block: item.sdtname };
              this.spatialCache.set(gridKey, res);
              return res;
            }
          }
        }
      }

      // 3. Nearest subdistrict fallback (for boundary points slightly outside simplified polygons)
      const fallbackList = (candidates && candidates.length > 0) ? candidates : this.subdistrictSpatialIndex;
      if (fallbackList && fallbackList.length > 0) {
        let bestDist = Infinity;
        let bestItem = null;
        for (let i = 0; i < fallbackList.length; i++) {
          const item = fallbackList[i];
          const cLat = (item.minLat + item.maxLat) * 0.5;
          const cLng = (item.minLng + item.maxLng) * 0.5;
          const dLat = lat - cLat;
          const dLng = lng - cLng;
          const distSq = dLat * dLat + dLng * dLng;
          if (distSq < bestDist) {
            bestDist = distSq;
            bestItem = item;
          }
        }
        // If within ~0.35 degrees (~38 km) of a subdistrict center
        if (bestItem && bestDist < 0.12) {
          const res = { state: bestItem.stname, district: bestItem.dtname, block: bestItem.sdtname };
          this.spatialCache.set(gridKey, res);
          return res;
        }
      }

      this.spatialCache.set(gridKey, null);
      return null;
    },

    /**
     * Perform Deep Lightning Analysis on Strikes Array
     */
    analyze(strikes) {
      if (!Array.isArray(strikes)) strikes = [];

      let totalStrikes = 0;
      let totalRed = 0, totalYellow = 0, totalGreen = 0, totalArchived = 0;
      const districtMap = {};
      const stateMap = {};
      const validPoints = [];

      strikes.forEach(s => {
        const lat = Number(s.latitude !== undefined ? s.latitude : s.lat);
        const lng = Number(s.longitude !== undefined ? s.longitude : s.lng);
        if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) return;

        totalStrikes++;
        const tier = s.age_category || s.tier || 'red';
        if (tier === 'red') totalRed++;
        else if (tier === 'yellow') totalYellow++;
        else if (tier === 'green') totalGreen++;
        else totalArchived++;

        // Auto-resolve District, State, and Block
        let resolvedDistrict = s.district;
        let resolvedState = s._resolvedState || s.state;
        let resolvedBlock = s.block;

        const isGenericState = !resolvedState || resolvedState === 'India' || resolvedState === 'India Region' || resolvedState === 'Other' || resolvedState === '-';

        // 1. Spatial Resolution: Always test coordinate against 820 Indian Districts & 36 States/UTs first
        const matchedDist = this.resolveDistrict(lat, lng);
        const matchedState = matchedDist ? matchedDist.state : this.resolveState(lat, lng);

        let isMaritime = false;

        if (matchedState || (resolvedState && !isGenericState && !this.isMaritimeOrOceanic(resolvedState))) {
          // Strike is within Indian Terrestrial Borders!
          resolvedState = matchedState || resolvedState;
          if (matchedDist) {
            resolvedDistrict = matchedDist.district;
          } else if (!resolvedDistrict || resolvedDistrict === 'Other' || resolvedDistrict.includes('Region') || resolvedDistrict.includes('Border') || resolvedDistrict === 'Unknown') {
            resolvedDistrict = `${resolvedState} Sector`;
          }

          // Auto-resolve Block (Subdistrict / Tehsil) with candidate fallback
          const matchedBlock = this.resolveBlock(lat, lng, resolvedState, resolvedDistrict);
          if (matchedBlock) {
            resolvedBlock = matchedBlock.block;
            if (!resolvedDistrict || resolvedDistrict.includes('Region') || resolvedDistrict === 'Unknown') {
              resolvedDistrict = matchedBlock.district;
            }
          } else {
            resolvedBlock = `${resolvedDistrict} Tehsil Block`;
          }
          isMaritime = false;
        } else {
          // Strike is Outside India (Oceanic Seas / International Maritime Waters)
          const mInfo = this.resolveMaritimeZone(lat, lng, this.isMaritimeOrOceanic(resolvedState) ? resolvedState : '');
          resolvedState = mInfo.state;
          resolvedDistrict = mInfo.district;
          resolvedBlock = mInfo.block;
          isMaritime = true;
        }

        // Cleanup: Guarantee no "Unclassified Block" or "India Region"
        const isMaritimeFinal = this.isMaritimeOrOceanic(resolvedState);
        if (!resolvedDistrict || resolvedDistrict === 'Other' || resolvedDistrict === 'India Region') {
          resolvedDistrict = isMaritimeFinal ? 'Coastal Maritime Sector' : (resolvedState ? `${resolvedState} Sector` : 'General Sector');
        }
        if (!resolvedBlock || resolvedBlock === '-' || resolvedBlock.toLowerCase() === 'unknown' || resolvedBlock === 'Unclassified Block') {
          resolvedBlock = isMaritimeFinal ? 'Offshore / Open Sea Waters' : `${resolvedDistrict} Sector Block`;
        }

        s.district = resolvedDistrict;
        s.state = resolvedState;
        s._resolvedState = resolvedState;
        s.block = resolvedBlock;

        const distKey = ((resolvedState || 'Maritime / Border') + '___' + (resolvedDistrict || 'Unknown')).trim().toUpperCase();
        const blockKey = (resolvedBlock || 'Sector Block').trim();
        const stateKey = (resolvedState || 'Maritime / Border').trim().toUpperCase();

        // 1. Build District Map
        if (!districtMap[distKey]) {
          districtMap[distKey] = {
            districtName: resolvedDistrict || 'Unknown',
            stateName: resolvedState || 'Maritime / Border',
            isMaritime: isMaritimeFinal,
            total: 0,
            red: 0,
            yellow: 0,
            green: 0,
            archived: 0,
            blocks: {},
            lats: [],
            lngs: []
          };
        }

        const dData = districtMap[distKey];
        dData.total++;
        if (tier === 'red') dData.red++;
        else if (tier === 'yellow') dData.yellow++;
        else if (tier === 'green') dData.green++;
        else dData.archived++;

        dData.lats.push(lat);
        dData.lngs.push(lng);

        if (!dData.blocks[blockKey]) {
          dData.blocks[blockKey] = {
            blockName: blockKey,
            districtName: resolvedDistrict,
            stateName: resolvedState,
            isMaritime: isMaritimeFinal,
            total: 0,
            red: 0,
            yellow: 0,
            green: 0,
            archived: 0,
            lats: [],
            lngs: []
          };
        }

        const bData = dData.blocks[blockKey];
        bData.total++;
        if (tier === 'red') bData.red++;
        else if (tier === 'yellow') bData.yellow++;
        else if (tier === 'green') bData.green++;
        else bData.archived++;
        bData.lats.push(lat);
        bData.lngs.push(lng);

        // 2. Build State Hierarchy (State -> District -> Block)
        if (!stateMap[stateKey]) {
          stateMap[stateKey] = {
            stateName: resolvedState || 'Maritime / Border',
            isMaritime: isMaritimeFinal,
            total: 0,
            red: 0,
            yellow: 0,
            green: 0,
            archived: 0,
            districts: {},
            lats: [],
            lngs: []
          };
        }

        const sData = stateMap[stateKey];
        sData.total++;
        if (tier === 'red') sData.red++;
        else if (tier === 'yellow') sData.yellow++;
        else if (tier === 'green') sData.green++;
        else sData.archived++;
        sData.lats.push(lat);
        sData.lngs.push(lng);

        if (!sData.districts[distKey]) {
          sData.districts[distKey] = {
            districtName: resolvedDistrict || 'Unknown',
            stateName: resolvedState,
            isMaritime: isMaritimeFinal,
            total: 0,
            red: 0,
            yellow: 0,
            green: 0,
            archived: 0,
            blocks: {},
            lats: [],
            lngs: []
          };
        }

        const sdData = sData.districts[distKey];
        sdData.total++;
        if (tier === 'red') sdData.red++;
        else if (tier === 'yellow') sdData.yellow++;
        else if (tier === 'green') sdData.green++;
        else sdData.archived++;
        sdData.lats.push(lat);
        sdData.lngs.push(lng);

        if (!sdData.blocks[blockKey]) {
          sdData.blocks[blockKey] = {
            blockName: blockKey,
            districtName: resolvedDistrict,
            stateName: resolvedState,
            isMaritime: isMaritimeFinal,
            total: 0,
            red: 0,
            yellow: 0,
            green: 0,
            archived: 0,
            lats: [],
            lngs: []
          };
        }

        const sdbData = sdData.blocks[blockKey];
        sdbData.total++;
        if (tier === 'red') sdbData.red++;
        else if (tier === 'yellow') sdbData.yellow++;
        else if (tier === 'green') sdbData.green++;
        else sdbData.archived++;
        sdbData.lats.push(lat);
        sdbData.lngs.push(lng);

        validPoints.push({
          id: s.id || (lat + '_' + lng + '_' + totalStrikes),
          lat,
          lng,
          time: s.stroke_time || s.timestamp || s.time || '',
          tier,
          state: resolvedState,
          district: resolvedDistrict,
          block: resolvedBlock,
          isMaritime: isMaritimeFinal,
          intensity: s.intensity_ka || 0,
          raw: s
        });
      });

      // Prepare sorted district list
      const districtList = Object.values(districtMap).map(d => {
        const blocksList = Object.values(d.blocks).sort((a, b) => b.total - a.total);
        const centerLat = d.lats.reduce((a, b) => a + b, 0) / (d.lats.length || 1);
        const centerLng = d.lngs.reduce((a, b) => a + b, 0) / (d.lngs.length || 1);
        const threatLevel = d.red >= 10 ? 'Severe' : (d.red > 0 ? 'High' : (d.yellow > 0 ? 'Moderate' : 'Low'));
        return {
          ...d,
          blocksCount: blocksList.length,
          blocksList,
          centerLat,
          centerLng,
          threatLevel
        };
      }).sort((a, b) => b.total - a.total);

      // Prepare sorted state list with nested districts and blocks
      const stateList = Object.values(stateMap).map(st => {
        const districtsList = Object.values(st.districts).map(d => {
          const blocksList = Object.values(d.blocks).sort((a, b) => b.total - a.total);
          const centerLat = d.lats.reduce((a, b) => a + b, 0) / (d.lats.length || 1);
          const centerLng = d.lngs.reduce((a, b) => a + b, 0) / (d.lngs.length || 1);
          const threatLevel = d.red >= 10 ? 'Severe' : (d.red > 0 ? 'High' : (d.yellow > 0 ? 'Moderate' : 'Low'));
          return {
            ...d,
            blocksCount: blocksList.length,
            blocksList,
            centerLat,
            centerLng,
            threatLevel
          };
        }).sort((a, b) => b.total - a.total);

        const centerLat = st.lats.reduce((a, b) => a + b, 0) / (st.lats.length || 1);
        const centerLng = st.lngs.reduce((a, b) => a + b, 0) / (st.lngs.length || 1);
        const threatLevel = st.red >= 20 ? 'Severe' : (st.red > 0 ? 'High' : (st.yellow > 0 ? 'Moderate' : 'Low'));

        let totalStateBlocks = 0;
        districtsList.forEach(d => { totalStateBlocks += d.blocksCount; });
        const primaryDistrict = districtsList.length > 0 ? districtsList[0].districtName : '-';
        const primaryDistrictCount = districtsList.length > 0 ? districtsList[0].total : 0;

        return {
          ...st,
          isMaritime: st.isMaritime,
          districtsCount: districtsList.length,
          districtsList,
          totalBlocksCount: totalStateBlocks,
          primaryDistrict,
          primaryDistrictCount,
          centerLat,
          centerLng,
          threatLevel
        };
      }).sort((a, b) => b.total - a.total);

      // Compute Total Affected Blocks Count across all districts
      let totalBlocksCount = 0;
      districtList.forEach(d => { totalBlocksCount += d.blocksCount; });

      // Storm Movement & Spatial Clustering
      const clusterData = this.computeStormClustersAndMovement(validPoints);

      const totalStatesCount = stateList.filter(s => !s.isMaritime).length;
      const totalMaritimeCount = stateList.filter(s => s.isMaritime).length;

      const result = {
        totalStrikes,
        totalRed,
        totalYellow,
        totalGreen,
        totalArchived,
        totalStatesCount,
        totalMaritimeCount,
        totalDistrictsCount: districtList.length,
        totalBlocksCount,
        stateList,
        districtList,
        validPoints,
        movement: clusterData.movement,
        clusters: clusterData.clusters,
        dominantThreat: totalRed >= 20 ? 'Extreme Warning' : (totalRed >= 5 ? 'High Alert' : (totalYellow > 0 ? 'Moderate Alert' : 'Advisory')),
        analyzedAt: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false }) + ' IST'
      };

      this.lastAnalysis = result;
      return result;
    },

    /**
     * Compute Monotone Chain 2D Convex Hull
     */
    computeConvexHull(points) {
      if (points.length < 3) return points;
      const pts = points.slice().sort((a, b) => a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]);

      function cross(o, a, b) {
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      }

      const lower = [];
      for (let i = 0; i < pts.length; i++) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pts[i]) <= 0) {
          lower.pop();
        }
        lower.push(pts[i]);
      }

      const upper = [];
      for (let i = pts.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pts[i]) <= 0) {
          upper.pop();
        }
        upper.push(pts[i]);
      }

      upper.pop();
      lower.pop();
      return lower.concat(upper);
    },

    /**
     * Buffer Convex Hull coordinates outwards slightly for smooth map presentation
     */
    bufferHull(hullCoords, bufferDeg = 0.05) {
      if (hullCoords.length === 0) return [];
      if (hullCoords.length < 3) {
        const lat = hullCoords[0][0], lng = hullCoords[0][1];
        return [
          [lat + bufferDeg, lng],
          [lat, lng + bufferDeg * 1.1],
          [lat - bufferDeg, lng],
          [lat, lng - bufferDeg * 1.1]
        ];
      }

      let cLat = 0, cLng = 0;
      hullCoords.forEach(pt => { cLat += pt[0]; cLng += pt[1]; });
      cLat /= hullCoords.length;
      cLng /= hullCoords.length;

      return hullCoords.map(pt => {
        const dLat = pt[0] - cLat;
        const dLng = pt[1] - cLng;
        const dist = Math.sqrt(dLat * dLat + dLng * dLng) || 1;
        return [
          Number((pt[0] + (dLat / dist) * bufferDeg).toFixed(5)),
          Number((pt[1] + (dLng / dist) * bufferDeg).toFixed(5))
        ];
      });
    },

    /**
     * Compute Bearing (Azimuth angle in degrees) from point 1 to point 2
     */
    computeBearing(lat1, lng1, lat2, lng2) {
      const toRad = deg => deg * Math.PI / 180;
      const toDeg = rad => rad * 180 / Math.PI;

      const phi1 = toRad(lat1);
      const phi2 = toRad(lat2);
      const deltaLambda = toRad(lng2 - lng1);

      const y = Math.sin(deltaLambda) * Math.cos(phi2);
      const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

      let brng = toDeg(Math.atan2(y, x));
      brng = (brng + 360) % 360;
      return brng;
    },

    /**
     * Map Bearing degrees (0-360) to 16 Cardinal Compass Directions
     */
    bearingToCardinal(deg) {
      const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
      const index = Math.round(deg / 22.5) % 16;
      return dirs[index];
    },

    /**
     * Compute Haversine distance in kilometers
     */
    haversineDistanceKm(lat1, lon1, lat2, lon2) {
      const R = 6371; // km
      const dLat = (lat2 - lat1) * Math.PI / 180;
      const dLon = (lon2 - lon1) * Math.PI / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return R * c;
    },

    /**
     * Project destination point given start point, bearing, and distance (km)
     */
    projectPoint(lat, lng, bearingDeg, distKm) {
      const R = 6371;
      const d = distKm / R;
      const brng = bearingDeg * Math.PI / 180;
      const lat1 = lat * Math.PI / 180;
      const lon1 = lng * Math.PI / 180;

      const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng));
      const lon2 = lon1 + Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));

      return [lat2 * 180 / Math.PI, lon2 * 180 / Math.PI];
    },

    /**
     * Cluster strikes and compute movement vector
     */
    computeStormClustersAndMovement(validPoints) {
      if (!validPoints || validPoints.length === 0) {
        return {
          clusters: [],
          movement: {
            hasMovement: false,
            direction: 'Stationary / Localized',
            cardinal: 'N/A',
            bearingDeg: 0,
            speedKmH: 0,
            confidence: 'Low (Insufficient Strikes)',
            trend: 'Static Convection',
            forecastDistricts: []
          }
        };
      }

      // Focus storm cell clustering on top 350 most recent convective strikes for real-time responsiveness
      const pointsToCluster = validPoints.length > 350 ? validPoints.slice(0, 350) : validPoints;
      const clusters = [];
      const assigned = new Array(pointsToCluster.length).fill(false);

      for (let i = 0; i < pointsToCluster.length; i++) {
        if (assigned[i]) continue;
        const currentCluster = [pointsToCluster[i]];
        assigned[i] = true;

        for (let j = i + 1; j < pointsToCluster.length; j++) {
          if (assigned[j]) continue;
          // Quick lat/lng distance prune (<0.1ms float comparison) before expensive haversine trigonometry
          const dLat = Math.abs(pointsToCluster[i].lat - pointsToCluster[j].lat);
          if (dLat > 0.72) continue; // > ~75km latitude
          const dLng = Math.abs(pointsToCluster[i].lng - pointsToCluster[j].lng);
          if (dLng > 0.82) continue; // > ~75km longitude

          const dist = this.haversineDistanceKm(pointsToCluster[i].lat, pointsToCluster[i].lng, pointsToCluster[j].lat, pointsToCluster[j].lng);
          if (dist <= 75) {
            currentCluster.push(pointsToCluster[j]);
            assigned[j] = true;
          }
        }
        clusters.push(currentCluster);
      }

      clusters.sort((a, b) => b.length - a.length);

      const processedClusters = clusters.slice(0, 3).map((cl, idx) => {
        const rawCoords = cl.map(p => [p.lat, p.lng]);
        const hull = this.computeConvexHull(rawCoords);
        const bufferedHull = this.bufferHull(hull, 0.05);

        let cLat = 0, cLng = 0;
        cl.forEach(p => { cLat += p.lat; cLng += p.lng; });
        cLat /= cl.length;
        cLng /= cl.length;

        const redCount = cl.filter(p => p.tier === 'red').length;
        return {
          clusterId: idx + 1,
          strikeCount: cl.length,
          redCount,
          centerLat: cLat,
          centerLng: cLng,
          polygonCoords: bufferedHull,
          strikes: cl
        };
      });

      function parsePtTime(p) {
        if (!p) return 0;
        const str = p.time || (p.raw && (p.raw.stroke_time || p.raw.timestamp || p.raw.time));
        if (!str) return 0;
        const ms = new Date(typeof str === 'string' ? str.replace(' ', 'T') : str).getTime();
        return isNaN(ms) ? 0 : ms;
      }

      const sortedByTime = validPoints.slice().sort((a, b) => {
        return parsePtTime(a) - parsePtTime(b);
      });

      let pastPoints = [], recentPoints = [];
      const now = Date.now();

      sortedByTime.forEach(p => {
        const t = parsePtTime(p);
        const ageMin = t > 0 ? (now - t) / 60000 : 999;
        if (p.tier === 'red' || (ageMin <= 30 && ageMin >= 0)) {
          recentPoints.push(p);
        } else {
          pastPoints.push(p);
        }
      });

      if (pastPoints.length < 2 || recentPoints.length < 2) {
        const half = Math.floor(sortedByTime.length / 2);
        pastPoints = sortedByTime.slice(0, half);
        recentPoints = sortedByTime.slice(half);
      }

      let movement = {
        hasMovement: false,
        direction: 'Stationary / Developing Cell',
        cardinal: 'STATIONARY',
        bearingDeg: 0,
        speedKmH: 0,
        distanceKm: 0,
        confidence: 'Moderate',
        trend: 'Stationary Thunderstorm Activity',
        pastCentroid: null,
        recentCentroid: null,
        projectedVector: null,
        forecastDistricts: []
      };

      if (pastPoints.length > 0 && recentPoints.length > 0) {
        let pLat = 0, pLng = 0;
        pastPoints.forEach(p => { pLat += p.lat; pLng += p.lng; });
        pLat /= pastPoints.length;
        pLng /= pastPoints.length;

        let rLat = 0, rLng = 0;
        recentPoints.forEach(p => { rLat += p.lat; rLng += p.lng; });
        rLat /= recentPoints.length;
        rLng /= recentPoints.length;

        const distKm = this.haversineDistanceKm(pLat, pLng, rLat, rLng);

        if (distKm >= 3) {
          const bearing = this.computeBearing(pLat, pLng, rLat, rLng);
          const cardinal = this.bearingToCardinal(bearing);

          let speed = Math.round(distKm * 2.2);
          if (speed < 15) speed = 18;
          if (speed > 65) speed = 55;

          const pt30 = this.projectPoint(rLat, rLng, bearing, speed * 0.5);
          const pt60 = this.projectPoint(rLat, rLng, bearing, speed * 1.0);

          const coneL = this.projectPoint(rLat, rLng, (bearing - 18 + 360) % 360, speed * 0.9);
          const coneR = this.projectPoint(rLat, rLng, (bearing + 18) % 360, speed * 0.9);

          const forecastDistricts = [];
          const testDist1 = this.resolveBlock(pt30[0], pt30[1]);
          if (testDist1 && testDist1.district) forecastDistricts.push(testDist1.district + (testDist1.block ? ` (${testDist1.block})` : ''));
          const testDist2 = this.resolveBlock(pt60[0], pt60[1]);
          if (testDist2 && testDist2.district && !forecastDistricts.includes(testDist2.district)) {
            forecastDistricts.push(testDist2.district + (testDist2.block ? ` (${testDist2.block})` : ''));
          }

          movement = {
            hasMovement: true,
            direction: `Moving ${cardinal} (${Math.round(bearing)}°)`,
            cardinal,
            bearingDeg: Math.round(bearing),
            speedKmH: speed,
            distanceKm: Number(distKm.toFixed(1)),
            confidence: 'High (Dynamic Centroid Vector)',
            trend: recentPoints.length > pastPoints.length ? 'Intensifying & Propagating' : 'Steady Propagation',
            pastCentroid: [pLat, pLng],
            recentCentroid: [rLat, rLng],
            projectedVector: {
              start: [rLat, rLng],
              next30m: pt30,
              next60m: pt60,
              cone: [
                [rLat, rLng],
                coneL,
                pt60,
                coneR,
                [rLat, rLng]
              ]
            },
            forecastDistricts
          };
        }
      }

      return {
        clusters: processedClusters,
        movement
      };
    },

    /**
     * Map Rendering: Render Convex Hull Polygons & Movement Vectors on Leaflet Map
     */
    renderOnMap(map, analysisData) {
      if (!map || typeof L === 'undefined') return;
      this.activeMap = map;

      if (!this.clusterLayerGroup) {
        this.clusterLayerGroup = L.layerGroup().addTo(map);
      } else {
        this.clusterLayerGroup.clearLayers();
        if (this.showClusters && !map.hasLayer(this.clusterLayerGroup)) map.addLayer(this.clusterLayerGroup);
      }

      if (!this.vectorLayerGroup) {
        this.vectorLayerGroup = L.layerGroup();
        if (this.showMovement) this.vectorLayerGroup.addTo(map);
      } else {
        this.vectorLayerGroup.clearLayers();
        if (this.showMovement && !map.hasLayer(this.vectorLayerGroup)) map.addLayer(this.vectorLayerGroup);
        if (!this.showMovement && map.hasLayer(this.vectorLayerGroup)) map.removeLayer(this.vectorLayerGroup);
      }

      const data = analysisData || this.lastAnalysis;
      if (!data) return;

      // 1. Render Storm Cluster Polygons
      if (this.showClusters && data.clusters && data.clusters.length > 0) {
        data.clusters.forEach(cl => {
          if (!cl.polygonCoords || cl.polygonCoords.length < 3) return;

          const isSevere = cl.redCount > 5;
          const polyColor = isSevere ? '#ef4444' : '#f59e0b';

          const poly = L.polygon(cl.polygonCoords, {
            color: polyColor,
            weight: 2.2,
            opacity: 0.9,
            fillColor: polyColor,
            fillOpacity: 0.16,
            dashArray: '5, 5',
            className: 'animated-storm-polygon'
          });

          const popupContent = `
            <div style="font-family:'Inter',sans-serif; padding:4px;">
              <div style="display:flex;align-items:center;gap:6px;font-weight:800;color:${polyColor};border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:5px;margin-bottom:6px;">
                <i class="fas fa-bolt"></i> Active Storm Cell #${cl.clusterId}
              </div>
              <div style="font-size:11.5px;color:#cbd5e1;display:flex;justify-content:space-between;margin-bottom:3px;">
                <span>Total Cell Strikes:</span> <b style="color:#f8fafc;">${cl.strikeCount} ⚡</b>
              </div>
              <div style="font-size:11.5px;color:#cbd5e1;display:flex;justify-content:space-between;margin-bottom:3px;">
                <span>High Alert (&lt;30m):</span> <b style="color:#ef4444;">${cl.redCount}</b>
              </div>
              <div style="font-size:11px;color:#94a3b8;margin-top:6px;">
                Centroid: ${cl.centerLat.toFixed(3)}°N, ${cl.centerLng.toFixed(3)}°E
              </div>
            </div>
          `;

          poly.bindPopup(popupContent);
          poly.bindTooltip(`⚡ Storm Cell #${cl.clusterId}: ${cl.strikeCount} Strikes`, { sticky: true, className: 'leaflet-data-pill' });
          this.clusterLayerGroup.addLayer(poly);
        });
      }

      // 2. Render Movement Vector & Trajectory Path
      if (this.showMovement && data.movement && data.movement.hasMovement) {
        const mov = data.movement;
        const p1 = mov.pastCentroid;
        const p2 = mov.recentCentroid;
        const proj = mov.projectedVector;

        if (p1 && p2) {
          const pastLine = L.polyline([p1, p2], {
            color: '#38bdf8',
            weight: 3.5,
            opacity: 0.85,
            dashArray: '6, 6'
          });
          pastLine.bindTooltip(`Storm Displacement: ${mov.distanceKm} km`, { sticky: true });
          this.vectorLayerGroup.addLayer(pastLine);

          const pastDot = L.circleMarker(p1, {
            radius: 5,
            color: '#38bdf8',
            fillColor: '#0284c7',
            fillOpacity: 0.9,
            weight: 2
          }).bindPopup(`<b>Prior Storm Centroid</b><br>Tracked from older strikes`);
          this.vectorLayerGroup.addLayer(pastDot);
        }

        if (p2) {
          const recentMarker = L.circleMarker(p2, {
            radius: 8,
            color: '#ffffff',
            fillColor: '#ef4444',
            fillOpacity: 1,
            weight: 3,
            className: 'active-centroid-marker'
          }).bindPopup(`<b>⚡ Active Convective Center</b><br>${mov.direction}<br>Speed: ~${mov.speedKmH} km/h`);
          this.vectorLayerGroup.addLayer(recentMarker);
        }

        if (proj && proj.cone) {
          const conePoly = L.polygon(proj.cone, {
            color: '#f97316',
            weight: 1.5,
            opacity: 0.8,
            fillColor: '#f59e0b',
            fillOpacity: 0.12,
            dashArray: '4, 4'
          }).bindTooltip(`Forecast Impact Corridor (Next 30–60 mins)`, { sticky: true });
          this.vectorLayerGroup.addLayer(conePoly);
        }

        if (proj && proj.start && proj.next60m) {
          const forwardLine = L.polyline([proj.start, proj.next60m], {
            color: '#f59e0b',
            weight: 4.5,
            opacity: 0.95,
            className: 'storm-vector-arrow-line'
          });
          this.vectorLayerGroup.addLayer(forwardLine);

          // +15m Forecast Position Marker (Suggestion B)
          if (proj.next15m) {
            const m15Icon = L.divIcon({
              className: 'nowcast-vector-icon',
              html: `
                <div class="nowcast-pill nowcast-15m">
                  <i class="fas fa-bolt" style="color:#facc15;"></i> +15m Forecast
                </div>
              `,
              iconSize: [110, 24],
              iconAnchor: [55, 12]
            });
            const m15 = L.marker(proj.next15m, { icon: m15Icon })
              .bindPopup(`<b>⚡ +15 Min Projected Storm Position</b><br>Bearing: ${mov.bearingDeg}° (${mov.cardinal})<br>Est. Speed: ~${mov.speedKmH} km/h`);
            this.vectorLayerGroup.addLayer(m15);
          }

          // +30m Forecast Position Marker (Suggestion B)
          if (proj.next30m) {
            const m30Icon = L.divIcon({
              className: 'nowcast-vector-icon',
              html: `
                <div class="nowcast-pill nowcast-30m">
                  <i class="fas fa-bullseye" style="color:#ef4444;"></i> +30m Front
                </div>
              `,
              iconSize: [100, 24],
              iconAnchor: [50, 12]
            });
            const m30 = L.marker(proj.next30m, { icon: m30Icon })
              .bindPopup(`<b>⚠️ +30 Min Severe Storm Front</b><br>Bearing: ${mov.bearingDeg}° (${mov.cardinal})<br>Est. Speed: ~${mov.speedKmH} km/h`);
            this.vectorLayerGroup.addLayer(m30);
          }

          const arrowIcon = L.divIcon({
            className: 'storm-vector-arrow-icon',
            html: `
              <div style="transform: rotate(${mov.bearingDeg}deg); width:32px; height:32px; display:flex; align-items:center; justify-content:center; color:#f59e0b; font-size:24px; text-shadow: 0 0 10px #000, 0 0 15px #f59e0b;">
                <i class="fas fa-location-arrow"></i>
              </div>
            `,
            iconSize: [32, 32],
            iconAnchor: [16, 16]
          });

          const arrowMarker = L.marker(proj.next60m, { icon: arrowIcon })
            .bindPopup(`<b>Projected Storm Front (+60 min)</b><br>Direction: ${mov.cardinal} (${mov.bearingDeg}°)<br>Speed: ~${mov.speedKmH} km/h`);
          this.vectorLayerGroup.addLayer(arrowMarker);
        }
      }

      this.updateMapHUD(data);
    },

    updateMapHUD(data) {
      let hud = document.getElementById('stormMovementHUD');
      if (!hud) {
        hud = document.createElement('div');
        hud.id = 'stormMovementHUD';
        hud.className = 'storm-movement-hud';
        document.body.appendChild(hud);
      }

      // Sync display state with showMovement (default off)
      hud.style.display = this.showMovement ? 'block' : 'none';

      const mov = data.movement;
      const isMoving = mov && mov.hasMovement;

      hud.innerHTML = `
        <div class="smh-header">
          <div class="smh-title"><i class="fas fa-radar fa-spin" style="--fa-animation-duration:4s; color:#f59e0b;"></i> NOWCAST STORM TRACKING</div>
          <div style="display:flex; align-items:center; gap:6px;">
            <span class="smh-badge ${isMoving ? 'active' : 'idle'}">${isMoving ? mov.cardinal : 'STATIONARY'}</span>
            <button onclick="LightningAnalysisEngine.toggleMovement()" style="background:none; border:none; color:#94a3b8; cursor:pointer; font-size:12px; padding:0 3px; line-height:1;" title="Close Nowcast HUD">✕</button>
          </div>
        </div>
        <div class="smh-body">
          <div class="smh-row">
            <span class="smh-label">Vector Heading:</span>
            <span class="smh-val" style="color:#38bdf8;">${isMoving ? `${mov.cardinal} (${mov.bearingDeg}°)` : 'No prevailing vector'}</span>
          </div>
          <div class="smh-row">
            <span class="smh-label">Estimated Speed:</span>
            <span class="smh-val" style="color:#f59e0b;">${isMoving ? `~${mov.speedKmH} km/h` : 'Developing In-Situ'}</span>
          </div>
          <div class="smh-row">
            <span class="smh-label">Active Convective Cells:</span>
            <span class="smh-val">${data.clusters ? data.clusters.length : 0} Cluster(s)</span>
          </div>
          ${(mov && mov.forecastDistricts && mov.forecastDistricts.length > 0) ? `
            <div class="smh-warning-path">
              <i class="fas fa-exclamation-triangle" style="color:#ef4444;"></i>
              <span>Warning Path: <b>${mov.forecastDistricts.slice(0, 3).join(', ')}</b></span>
            </div>
          ` : ''}
        </div>
      `;
    },

    toggleClusters() {
      this.showClusters = !this.showClusters;
      if (this.activeMap && this.clusterLayerGroup) {
        if (this.showClusters) this.activeMap.addLayer(this.clusterLayerGroup);
        else this.activeMap.removeLayer(this.clusterLayerGroup);
      }
      return this.showClusters;
    },

    toggleMovement() {
      this.showMovement = !this.showMovement;
      if (this.activeMap && this.vectorLayerGroup) {
        if (this.showMovement) this.activeMap.addLayer(this.vectorLayerGroup);
        else this.activeMap.removeLayer(this.vectorLayerGroup);
      }
      let hud = document.getElementById('stormMovementHUD');
      if (hud) {
        hud.style.display = this.showMovement ? 'block' : 'none';
      }
      // Keep UI quick bar button in sync if present
      const btn = document.getElementById('btnLayerStormVector');
      if (btn) btn.classList.toggle('active', this.showMovement);
      return this.showMovement;
    },

    exportPolygonsAsGeoJSON() {
      const analysis = this.lastAnalysis;
      if (!analysis || !analysis.clusters || analysis.clusters.length === 0) {
        return null;
      }
      const features = analysis.clusters.map(c => {
        if (!c.polygonCoords || c.polygonCoords.length < 3) return null;
        const coords = c.polygonCoords.map(p => [p[1], p[0]]);
        if (coords.length > 0 && (coords[0][0] !== coords[coords.length - 1][0] || coords[0][1] !== coords[coords.length - 1][1])) {
          coords.push(coords[0]);
        }
        return {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [coords]
          },
          properties: {
            clusterId: c.clusterId,
            strikeCount: c.strikeCount,
            redCount: c.redCount,
            centerLat: c.centerLat,
            centerLng: c.centerLng
          }
        };
      }).filter(Boolean);

      return {
        type: 'FeatureCollection',
        features: features
      };
    },

    /**
     * Interactive Deep Analysis Modal Component
     */
    openModal(customData = null) {
      const data = customData || this.lastAnalysis;
      if (!data) {
        alert('कृपया पहले लाइटनिंग डेटा लोड होने दें!');
        return;
      }

      let modal = document.getElementById('deepAnalysisModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'deepAnalysisModal';
        modal.className = 'dam-overlay';
        document.body.appendChild(modal);
      }

      const isBiharPage = window.location.pathname.toLowerCase().includes('bihar') || (window.STATE && (window.STATE.selectedState === 'BIHAR' || window.STATE.pageMode === 'bihar'));
      const isIndiaPage = !isBiharPage && (window.location.pathname.toLowerCase().includes('india') || (data.stateList && data.stateList.length > 1));
      const selectedState = (window.STATE && window.STATE.selectedState) ? window.STATE.selectedState : (isBiharPage ? 'BIHAR' : null);

      let activeData = data;
      if (isBiharPage) {
        // Filter strictly to Bihar districts that have active lightning strikes (total > 0)
        let biharDistricts = (data.districtList || []).filter(d => {
          const isBihar = (d.stateName && d.stateName.toUpperCase() === 'BIHAR') || this.isBiharDistrict(d.districtName);
          return isBihar && d.total > 0;
        });

        // Inside each district, filter strictly to blocks with active lightning strikes (total > 0)
        biharDistricts.forEach(d => {
          d.blocksList = (d.blocksList || []).filter(b => b.total > 0).sort((a, b) => b.total - a.total);
          d.blocksCount = d.blocksList.length;
        });

        biharDistricts.sort((a, b) => b.total - a.total);

        const biharPoints = (data.validPoints || []).filter(p => (p.state && p.state.toUpperCase() === 'BIHAR') || this.isBiharDistrict(p.district));
        const totalStrikes = biharDistricts.reduce((s, d) => s + d.total, 0);
        const totalRed = biharDistricts.reduce((s, d) => s + d.red, 0);
        const totalYellow = biharDistricts.reduce((s, d) => s + d.yellow, 0);
        const totalGreen = biharDistricts.reduce((s, d) => s + d.green, 0);
        const totalArchived = biharDistricts.reduce((s, d) => s + d.archived, 0);
        const totalBlocksCount = biharDistricts.reduce((s, d) => s + d.blocksCount, 0);

        activeData = {
          ...data,
          totalStrikes,
          totalRed,
          totalYellow,
          totalGreen,
          totalArchived,
          totalDistrictsCount: biharDistricts.length,
          totalBlocksCount,
          districtList: biharDistricts,
          validPoints: biharPoints,
          dominantThreat: totalRed >= 15 ? 'Extreme Warning' : (totalRed >= 5 ? 'High Alert' : (totalYellow > 0 ? 'Moderate Alert' : 'Advisory'))
        };
      }

      this.activeModalData = activeData;
      const mov = activeData.movement || {};

      modal.innerHTML = `
        <div class="dam-box">
          <!-- Modal Header -->
          <div class="dam-header">
            <div class="dam-title-wrap">
              <div class="dam-title"><i class="fas fa-bolt" style="color:#f59e0b;"></i> Lightning Analysis Report ${isBiharPage ? '• <span style="color:#fdba74;">Bihar (Active Impacted Districts &amp; Blocks)</span>' : (selectedState ? `• <span style="color:#fdba74;">${selectedState}</span>` : '')} (लाइव विश्लेषण)</div>
              <div class="dam-subtitle">${isBiharPage ? 'Bihar Statewide Intelligence • Active Impacted Districts &amp; Blocks Breakdown' : (selectedState ? `State: ${selectedState} • Comprehensive District &amp; Block Breakdown` : 'State, District &amp; Block Breakdown • Storm Movement Vector • Real-Time Spatial Hierarchy')}</div>
            </div>
            <div class="dam-actions">
              <button type="button" class="dam-btn dam-btn-export" onclick="LightningAnalysisEngine.exportCSV()"><i class="fas fa-file-csv"></i> Export CSV</button>
              <button type="button" class="dam-close" onclick="LightningAnalysisEngine.closeModal()">✕</button>
            </div>
          </div>

          <!-- KPI Summary Cards -->
          <div class="dam-kpi-row">
            <div class="dam-kpi-card">
              <div class="dam-kpi-label">TOTAL STRIKES</div>
              <div class="dam-kpi-val" style="color:#f8fafc;">${activeData.totalStrikes} ⚡</div>
              <div class="dam-kpi-sub">${isBiharPage ? 'Inside Bihar State' : (selectedState ? `Inside ${selectedState}` : 'Across active selection')}</div>
            </div>
            <div class="dam-kpi-card red">
              <div class="dam-kpi-label">HIGH ALERT (&lt;30m)</div>
              <div class="dam-kpi-val" style="color:#ef4444;">${activeData.totalRed}</div>
              <div class="dam-kpi-sub">Severe active danger</div>
            </div>
            ${isIndiaPage && !selectedState ? `
              <div class="dam-kpi-card purple" style="border-left: 3px solid #a855f7;">
                <div class="dam-kpi-label">STATES &amp; MARITIME ZONES</div>
                <div class="dam-kpi-val" style="color:#c084fc;">${activeData.stateList ? activeData.stateList.length : 0}</div>
                <div class="dam-kpi-sub">${activeData.totalStatesCount || 0} States • ${activeData.totalMaritimeCount || 0} Maritime / Seas</div>
              </div>
            ` : ''}
            <div class="dam-kpi-card yellow">
              <div class="dam-kpi-label">DISTRICTS / SECTORS</div>
              <div class="dam-kpi-val" style="color:#f59e0b;">${activeData.totalDistrictsCount}</div>
              <div class="dam-kpi-sub">${isBiharPage ? 'Impacted Bihar Districts' : (selectedState ? `In ${selectedState}` : 'Counties / Sectors affected')}</div>
            </div>
            <div class="dam-kpi-card blue">
              <div class="dam-kpi-label">BLOCKS / WATERS</div>
              <div class="dam-kpi-val" style="color:#38bdf8;">${activeData.totalBlocksCount}</div>
              <div class="dam-kpi-sub">${isBiharPage ? 'Impacted Bihar Blocks' : 'Sub-districts / Waters affected'}</div>
            </div>
            <div class="dam-kpi-card green">
              <div class="dam-kpi-label">STORM MOVEMENT</div>
              <div class="dam-kpi-val" style="font-size:1.3rem; color:#10b981;">${mov.hasMovement ? `${mov.cardinal} (${mov.bearingDeg}°)` : 'Stationary'}</div>
              <div class="dam-kpi-sub">${mov.hasMovement ? `Speed: ~${mov.speedKmH} km/h` : 'In-situ convection'}</div>
            </div>
          </div>

          <!-- Navigation Tabs -->
          <div class="dam-tabs-bar">
            ${isIndiaPage ? `
              <button type="button" class="dam-tab-btn ${(isIndiaPage && !selectedState) ? 'active' : ''}" id="tabBtnStates" onclick="LightningAnalysisEngine.switchTab('states')">
                <i class="fas fa-layer-group"></i> All States &amp; Maritime Zones (राज्य एवं समुद्री क्षेत्र)
              </button>
            ` : ''}
            <button type="button" class="dam-tab-btn ${(selectedState || isBiharPage || !isIndiaPage) ? 'active' : ''}" id="tabBtnDistricts" onclick="LightningAnalysisEngine.switchTab('districts')">
              <i class="fas fa-sitemap"></i> ${isBiharPage ? 'Bihar Impacted Districts &amp; Blocks (सक्रिय जिले एवं प्रखंड)' : (selectedState ? `${selectedState} Districts &amp; Blocks` : 'District &amp; Blocks Breakdown')}
            </button>
            <button type="button" class="dam-tab-btn" id="tabBtnStrikes" onclick="LightningAnalysisEngine.switchTab('strikes')">
              <i class="fas fa-list-ol"></i> Detailed Strikes Log (विस्तृत स्ट्राइक सूची)
            </button>
            <button type="button" class="dam-tab-btn" id="tabBtnMovement" onclick="LightningAnalysisEngine.switchTab('movement')">
              <i class="fas fa-compass"></i> Storm Track &amp; Nowcast Warning (तूफान दिशा व गति)
            </button>
          </div>

          ${isIndiaPage ? `
            <!-- TAB 0: Indian States & Maritime Zones Breakdown -->
            <div class="dam-tab-content ${(isIndiaPage && !selectedState) ? 'active' : ''}" id="tabContentStates">
              <div class="dam-table-filter-bar">
                <input type="text" id="damStateSearch" class="dam-search-input" placeholder="🔍 Search State, Maritime Zone, District, or Block..." oninput="LightningAnalysisEngine.filterStateTable(this.value)">
                <div class="dam-table-stats-pill">
                  Showing <b>${activeData.totalStatesCount || 0}</b> Indian States &amp; <b style="color:#22d3ee;">${activeData.totalMaritimeCount || 0}</b> Maritime Zones with <b>${activeData.totalDistrictsCount}</b> Districts/Sectors &amp; <b>${activeData.totalBlocksCount}</b> Blocks
                </div>
              </div>

              <div class="dam-table-scroll">
                <table class="dam-table" id="damStateTable">
                  <thead>
                    <tr>
                      <th style="width:40px;"></th>
                      <th>State / Maritime Zone</th>
                      <th>Total Strikes</th>
                      <th>🔴 &lt;30m</th>
                      <th>🟡 30-60m</th>
                      <th>🟢 60-90m</th>
                      <th>⚪ &gt;90m</th>
                      <th>Districts / Sectors</th>
                      <th>Primary Impacted District / Sector</th>
                      <th>Threat Level</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody id="damStateTableBody">
                  </tbody>
                  <tfoot>
                    <tr class="dam-tfoot-row">
                      <td></td>
                      <td><b>TOTAL SUMMARY (INDIA &amp; MARITIME)</b></td>
                      <td><b>${activeData.totalStrikes} ⚡</b></td>
                      <td><b style="color:#ef4444;">${activeData.totalRed}</b></td>
                      <td><b style="color:#f59e0b;">${activeData.totalYellow}</b></td>
                      <td><b style="color:#10b981;">${activeData.totalGreen}</b></td>
                      <td><b style="color:#94a3b8;">${activeData.totalArchived}</b></td>
                      <td><b>${activeData.totalDistrictsCount} Districts/Sectors (${activeData.totalBlocksCount} Blocks)</b></td>
                      <td>-</td>
                      <td><span class="dam-badge ${activeData.dominantThreat.toLowerCase().replace(/\s+/g,'-')}">${activeData.dominantThreat}</span></td>
                      <td>-</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ` : ''}

          <!-- TAB 1: District & Block Hierarchical Table -->
          <div class="dam-tab-content ${(selectedState || isBiharPage || !isIndiaPage) ? 'active' : ''}" id="tabContentDistricts">
            <div class="dam-table-filter-bar">
              <input type="text" id="damDistSearch" class="dam-search-input" placeholder="🔍 Search District or Block..." oninput="LightningAnalysisEngine.filterDistrictTable(this.value)">
              <div class="dam-table-stats-pill">
                Showing <b>${activeData.districtList.length}</b> ${isBiharPage ? 'Active Bihar Districts' : 'Districts'} with <b>${activeData.totalBlocksCount}</b> Impacted Blocks
              </div>
            </div>

            <div class="dam-table-scroll">
              <table class="dam-table" id="damDistrictTable">
                <thead>
                  <tr>
                    <th style="width:40px;"></th>
                    <th>District Name</th>
                    <th>Total Strikes</th>
                    <th>🔴 &lt;30m</th>
                    <th>🟡 30-60m</th>
                    <th>🟢 60-90m</th>
                    <th>⚪ &gt;90m</th>
                    <th>Active Impacted Blocks (प्रभावित प्रखंड)</th>
                    <th>Threat Level</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody id="damDistrictTableBody">
                </tbody>
                <tfoot>
                  <tr class="dam-tfoot-row">
                    <td></td>
                    <td><b>TOTAL SUMMARY</b></td>
                    <td><b>${activeData.totalStrikes} ⚡</b></td>
                    <td><b style="color:#ef4444;">${activeData.totalRed}</b></td>
                    <td><b style="color:#f59e0b;">${activeData.totalYellow}</b></td>
                    <td><b style="color:#10b981;">${activeData.totalGreen}</b></td>
                    <td><b style="color:#94a3b8;">${activeData.totalArchived}</b></td>
                    <td><b>${activeData.totalBlocksCount} Active Blocks</b></td>
                    <td><span class="dam-badge ${activeData.dominantThreat.toLowerCase().replace(/\s+/g,'-')}">${activeData.dominantThreat}</span></td>
                    <td>-</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <!-- TAB 2: Detailed Individual Strikes Table -->
          <div class="dam-tab-content" id="tabContentStrikes">
            <div class="dam-table-filter-bar">
              <input type="text" id="damStrikeSearch" class="dam-search-input" placeholder="🔍 Search Strikes by ID, District, Block, Time..." oninput="LightningAnalysisEngine.filterStrikeLog(this.value)">
              <div class="dam-table-stats-pill">
                Total <b>${activeData.validPoints.length}</b> Individual Lightning Strikes Recorded
              </div>
            </div>

            <div class="dam-table-scroll">
              <table class="dam-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Timestamp (IST)</th>
                    <th>District</th>
                    <th>Block / Sub-District</th>
                    <th>Coordinates</th>
                    <th>Alert Tier</th>
                    <th>Intensity (kA)</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody id="damStrikeLogBody">
                </tbody>
              </table>
            </div>
          </div>

          <!-- TAB 3: Storm Movement & Trajectory Report -->
          <div class="dam-tab-content" id="tabContentMovement">
            <div class="dam-movement-view">
              <div class="dam-mv-card">
                <h3><i class="fas fa-location-arrow" style="color:#f59e0b;"></i> Storm Cell Movement & Nowcast Vector</h3>
                <div class="dam-mv-grid">
                  <div class="dam-mv-item">
                    <span class="dam-mv-lbl">Movement Direction:</span>
                    <span class="dam-mv-txt" style="color:#38bdf8; font-size:1.2rem; font-weight:800;">${mov.hasMovement ? `${mov.cardinal} (${mov.bearingDeg}° Azimuth)` : 'Stationary Thunderstorm'}</span>
                  </div>
                  <div class="dam-mv-item">
                    <span class="dam-mv-lbl">Estimated Storm Speed:</span>
                    <span class="dam-mv-txt" style="color:#f59e0b; font-size:1.2rem; font-weight:800;">${mov.hasMovement ? `~${mov.speedKmH} km/h` : '0 km/h (In-Situ)'}</span>
                  </div>
                  <div class="dam-mv-item">
                    <span class="dam-mv-lbl">Centroid Traversal Distance:</span>
                    <span class="dam-mv-txt">${mov.distanceKm || 0} km displacement</span>
                  </div>
                  <div class="dam-mv-item">
                    <span class="dam-mv-lbl">Convective Evolution Trend:</span>
                    <span class="dam-mv-txt" style="color:#10b981;">${mov.trend || 'Normal'}</span>
                  </div>
                </div>

                <div class="dam-mv-warning-box">
                  <h4><i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> Projected Threat Corridor (Next 30–60 Minutes Nowcast)</h4>
                  <p>
                    ${mov.hasMovement && mov.forecastDistricts && mov.forecastDistricts.length > 0 ?
                      `Based on forward trajectory projection, the convective storm cell is advancing towards: <b style="color:#fef08a;">${mov.forecastDistricts.join(', ')}</b>. Residents and field officials in these blocks are advised to take immediate lightning precautions.` :
                      `Lightning strikes are primarily clustered and stationary over the impacted districts. Localized severe downbursts and cloud-to-ground strikes expected to continue in the affected blocks.`
                    }
                  </p>
                </div>
              </div>

              <div class="dam-mv-clusters">
                <h3><i class="fas fa-circle-nodes" style="color:#a855f7;"></i> Active Storm Cell Clusters</h3>
                <div class="dam-cluster-list">
                  ${(activeData.clusters || []).map(cl => `
                    <div class="dam-cluster-card">
                      <div class="dam-cluster-header">
                        <span class="dam-cluster-id"><i class="fas fa-bolt" style="color:#ef4444;"></i> Storm Cluster #${cl.clusterId}</span>
                        <span class="dam-badge ${cl.redCount > 5 ? 'severe' : 'high'}">${cl.redCount > 5 ? 'Severe Cell' : 'Active Cell'}</span>
                      </div>
                      <div class="dam-cluster-body">
                        <div>Strikes: <b>${cl.strikeCount}</b></div>
                        <div>High Alert (&lt;30m): <b style="color:#ef4444;">${cl.redCount}</b></div>
                        <div>Location: <b>${cl.centerLat.toFixed(3)}°N, ${cl.centerLng.toFixed(3)}°E</b></div>
                      </div>
                      <button type="button" class="dam-btn dam-btn-sm" onclick="LightningAnalysisEngine.zoomToCoord(${cl.centerLat}, ${cl.centerLng}, 11)">
                        <i class="fas fa-crosshairs"></i> Focus Cluster on Map
                      </button>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>

          <!-- Modal Footer -->
          <div class="dam-footer">
            <span><i class="fas fa-sync-alt"></i> Data Synchronized: <b>${activeData.analyzedAt || data.analyzedAt}</b></span>
            <button type="button" class="dam-btn dam-btn-primary" onclick="LightningAnalysisEngine.closeModal()"><i class="fas fa-check"></i> Close & Back to Map</button>
          </div>
        </div>
      `;

      modal.classList.add('open');
      if (activeData.stateList && isIndiaPage) this.renderStateRows(activeData.stateList);
      this.renderDistrictRows(activeData.districtList);
      this.renderStrikeLogRows(activeData.validPoints);
      if (selectedState || isBiharPage) {
        this.switchTab('districts');
      }
    },

    closeModal() {
      const m = document.getElementById('deepAnalysisModal');
      if (m) m.classList.remove('open');
    },

    switchTab(tabId) {
      document.querySelectorAll('.dam-tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.dam-tab-content').forEach(c => c.classList.remove('active'));

      if (tabId === 'states') {
        document.getElementById('tabBtnStates')?.classList.add('active');
        document.getElementById('tabContentStates')?.classList.add('active');
      } else if (tabId === 'districts') {
        document.getElementById('tabBtnDistricts')?.classList.add('active');
        document.getElementById('tabContentDistricts')?.classList.add('active');
      } else if (tabId === 'strikes') {
        document.getElementById('tabBtnStrikes')?.classList.add('active');
        document.getElementById('tabContentStrikes')?.classList.add('active');
      } else if (tabId === 'movement') {
        document.getElementById('tabBtnMovement')?.classList.add('active');
        document.getElementById('tabContentMovement')?.classList.add('active');
      }
    },

    renderStateRows(stateList) {
      const tbody = document.getElementById('damStateTableBody');
      if (!tbody) return;
      tbody.innerHTML = '';

      if (!stateList || stateList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:30px; color:#94a3b8;">No state lightning data available</td></tr>`;
        return;
      }

      stateList.forEach((st, sIdx) => {
        const isMaritime = st.isMaritime || this.isMaritimeOrOceanic(st.stateName);
        const tr = document.createElement('tr');
        tr.className = 'dam-state-row' + (isMaritime ? ' dam-maritime-row' : '');
        tr.id = `stateRow_${sIdx}`;

        tr.innerHTML = `
          <td style="text-align:center;">
            <button type="button" class="dam-expand-btn" id="stateExpBtn_${sIdx}" onclick="LightningAnalysisEngine.toggleStateRow(${sIdx})">
              <i class="fas fa-chevron-right"></i>
            </button>
          </td>
          <td>
            ${isMaritime ? `
              <b style="color:#22d3ee; font-size:13.5px;"><i class="fas fa-water" style="color:#06b6d4; margin-right:6px;"></i>${st.stateName}</b>
              <span class="dam-maritime-badge"><i class="fas fa-compass" style="font-size:9px;"></i> Maritime / Sea</span>
            ` : `
              <b style="color:#38bdf8; font-size:13.5px;"><i class="fas fa-map-marker-alt" style="color:#f59e0b; margin-right:6px;"></i>${st.stateName}</b>
              <span class="dam-state-badge">🇮🇳 State/UT</span>
            `}
          </td>
          <td><b style="color:#f59e0b; font-size:13px;">${st.total} ⚡</b></td>
          <td><span class="dam-count red">${st.red}</span></td>
          <td><span class="dam-count yellow">${st.yellow}</span></td>
          <td><span class="dam-count green">${st.green}</span></td>
          <td><span class="dam-count gray">${st.archived}</span></td>
          <td>
            ${isMaritime ? `
              <span class="dam-blocks-pill" style="background:rgba(6,182,212,0.18); border-color:#0891b2; color:#22d3ee;">${st.districtsCount} Sectors (${st.totalBlocksCount} Waters)</span>
            ` : `
              <span class="dam-blocks-pill" style="background:rgba(56,189,248,0.18); border-color:#0284c7; color:#38bdf8;">${st.districtsCount} Districts (${st.totalBlocksCount} Blocks)</span>
            `}
          </td>
          <td>
            <b style="color:${isMaritime ? '#67e8f9' : '#fde047'};">${st.primaryDistrict}</b> <small style="color:#94a3b8;">(${st.primaryDistrictCount} ⚡)</small>
          </td>
          <td><span class="dam-badge ${st.threatLevel.toLowerCase()}">${st.threatLevel}</span></td>
          <td>
            <button type="button" class="dam-btn-focus" style="${isMaritime ? 'border-color:#06b6d4; color:#67e8f9; background:rgba(6,182,212,0.15);' : ''}" onclick="if (typeof window.selectState === 'function') { window.selectState('${st.stateName}'); LightningAnalysisEngine.closeModal(); } else { LightningAnalysisEngine.zoomToCoord(${st.centerLat}, ${st.centerLng}, 7, '${st.stateName}'); }">
              <i class="fas fa-crosshairs"></i> Select &amp; View
            </button>
          </td>
        `;
        tbody.appendChild(tr);

        // Nested sub-row containing all districts of this state/zone
        const subTr = document.createElement('tr');
        subTr.className = 'dam-state-subrow';
        subTr.id = `stateSubRow_${sIdx}`;
        subTr.style.display = 'none';

        let distTableHtml = `
          <td colspan="11" class="dam-nested-td" style="padding:10px 14px 14px 20px; background:rgba(15, 23, 42, 0.65);">
            <div class="dam-block-card" style="background:rgba(15, 23, 42, 0.85); border:1px solid ${isMaritime ? 'rgba(6, 182, 212, 0.4)' : 'rgba(56, 189, 248, 0.35)'};">
              <div class="dam-block-card-title" style="color:${isMaritime ? '#22d3ee' : '#38bdf8'};">
                <i class="${isMaritime ? 'fas fa-water' : 'fas fa-sitemap'}" style="color:${isMaritime ? '#06b6d4' : '#38bdf8'};"></i>
                ${isMaritime ? `Oceanic Sectors &amp; Waters Breakdown for <b>${st.stateName}</b> (${st.districtsCount} Sectors, ${st.totalBlocksCount} Water Areas)` : `Districts &amp; Blocks Breakdown for <b>${st.stateName}</b> (${st.districtsCount} Districts, ${st.totalBlocksCount} Blocks)`}
              </div>
              <table class="dam-block-table">
                <thead>
                  <tr>
                    <th style="width:36px;"></th>
                    <th>${isMaritime ? 'Oceanic Sector Name' : 'District Name'}</th>
                    <th>Total Strikes</th>
                    <th>🔴 &lt;30m</th>
                    <th>🟡 30-60m</th>
                    <th>🟢 60-90m</th>
                    <th>⚪ &gt;90m</th>
                    <th>${isMaritime ? 'Water Sectors' : 'Affected Blocks'}</th>
                    <th>% Share in Zone</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
        `;

        st.districtsList.forEach((d, dIdx) => {
          const share = Math.round((d.total / (st.total || 1)) * 100);
          distTableHtml += `
            <tr class="dam-state-dist-row" id="sDistRow_${sIdx}_${dIdx}">
              <td style="text-align:center;">
                <button type="button" class="dam-expand-btn" id="sDistExpBtn_${sIdx}_${dIdx}" onclick="LightningAnalysisEngine.toggleStateDistrictRow(${sIdx}, ${dIdx})">
                  <i class="fas fa-chevron-right"></i>
                </button>
              </td>
              <td><b style="color:${isMaritime ? '#67e8f9' : '#f8fafc'};">${isMaritime ? '<i class="fas fa-compass" style="color:#06b6d4; font-size:10px; margin-right:5px;"></i>' : ''}${d.districtName}</b></td>
              <td><b style="color:#f59e0b;">${d.total} ⚡</b></td>
              <td><span class="dam-count red">${d.red}</span></td>
              <td><span class="dam-count yellow">${d.yellow}</span></td>
              <td><span class="dam-count green">${d.green}</span></td>
              <td><span class="dam-count gray">${d.archived}</span></td>
              <td><span class="dam-blocks-pill" style="${isMaritime ? 'background:rgba(6,182,212,0.18); border-color:#0891b2; color:#22d3ee;' : ''}">${d.blocksCount} ${isMaritime ? 'Waters' : 'Blocks'}</span></td>
              <td>
                <div style="display:flex; align-items:center; gap:6px;">
                  <div class="dam-share-bar"><div class="dam-share-fill" style="width:${share}%; ${isMaritime ? 'background:#06b6d4;' : ''}"></div></div>
                  <span style="font-size:11px; font-weight:700;">${share}%</span>
                </div>
              </td>
              <td>
                <button type="button" class="dam-btn-focus-sm" onclick="LightningAnalysisEngine.zoomToCoord(${d.centerLat}, ${d.centerLng}, 10, '${d.districtName} (${st.stateName})')">
                  <i class="fas fa-crosshairs"></i> Focus
                </button>
              </td>
            </tr>
            <tr class="dam-state-dist-subrow" id="sDistSubRow_${sIdx}_${dIdx}" style="display:none;">
              <td colspan="10" class="dam-nested-td" style="padding:6px 12px 12px 28px; background:rgba(2, 6, 23, 0.75);">
                <div style="background:rgba(15, 23, 42, 0.9); border:1px solid rgba(255,255,255,0.08); border-radius:6px; padding:8px;">
                  <div style="font-size:11.5px; font-weight:700; color:#cbd5e1; margin-bottom:6px;">
                    <i class="${isMaritime ? 'fas fa-water' : 'fas fa-th-large'}" style="color:${isMaritime ? '#06b6d4' : '#f59e0b'};"></i> ${isMaritime ? 'Open Waters in' : 'Blocks in'} <b>${d.districtName}</b> (${d.blocksCount} ${isMaritime ? 'Waters' : 'Blocks'}):
                  </div>
                  <table class="dam-block-table" style="font-size:11px;">
                    <thead>
                      <tr>
                        <th>${isMaritime ? 'Water Sector / Area Name' : 'Block / Sub-District Name'}</th>
                        <th>Total Strikes</th>
                        <th>🔴 &lt;30m</th>
                        <th>🟡 30-60m</th>
                        <th>🟢 60-90m</th>
                        <th>⚪ &gt;90m</th>
                        <th>% Share in ${isMaritime ? 'Sector' : 'District'}</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${d.blocksList.map(b => {
                        const bShare = Math.round((b.total / (d.total || 1)) * 100);
                        const bLat = b.lats.reduce((x, y) => x + y, 0) / (b.lats.length || 1);
                        const bLng = b.lngs.reduce((x, y) => x + y, 0) / (b.lngs.length || 1);
                        return `
                          <tr>
                            <td><b style="color:${isMaritime ? '#a5f3fc' : '#e2e8f0'};">${b.blockName}</b></td>
                            <td><b style="color:#f59e0b;">${b.total} ⚡</b></td>
                            <td><span class="dam-count red">${b.red}</span></td>
                            <td><span class="dam-count yellow">${b.yellow}</span></td>
                            <td><span class="dam-count green">${b.green}</span></td>
                            <td><span class="dam-count gray">${b.archived}</span></td>
                            <td>${bShare}%</td>
                            <td>
                              <button type="button" class="dam-btn-focus-sm" onclick="LightningAnalysisEngine.zoomToCoord(${bLat}, ${bLng}, 12, '${b.blockName} (${d.districtName})')">
                                <i class="fas fa-crosshairs"></i> View
                              </button>
                            </td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              </td>
            </tr>
          `;
        });

        distTableHtml += `
                </tbody>
              </table>
            </div>
          </td>
        `;

        subTr.innerHTML = distTableHtml;
        tbody.appendChild(subTr);
      });
    },

    toggleStateRow(sIdx) {
      const subRow = document.getElementById(`stateSubRow_${sIdx}`);
      const btn = document.getElementById(`stateExpBtn_${sIdx}`);
      if (!subRow || !btn) return;
      const isHidden = subRow.style.display === 'none';
      subRow.style.display = isHidden ? 'table-row' : 'none';
      btn.innerHTML = isHidden ? '<i class="fas fa-chevron-down"></i>' : '<i class="fas fa-chevron-right"></i>';
      btn.classList.toggle('expanded', isHidden);
    },

    toggleStateDistrictRow(sIdx, dIdx) {
      const subRow = document.getElementById(`sDistSubRow_${sIdx}_${dIdx}`);
      const btn = document.getElementById(`sDistExpBtn_${sIdx}_${dIdx}`);
      if (!subRow || !btn) return;
      const isHidden = subRow.style.display === 'none';
      subRow.style.display = isHidden ? 'table-row' : 'none';
      btn.innerHTML = isHidden ? '<i class="fas fa-chevron-down"></i>' : '<i class="fas fa-chevron-right"></i>';
      btn.classList.toggle('expanded', isHidden);
    },

    filterStateTable(query) {
      const q = (query || '').toLowerCase().trim();
      const states = (this.lastAnalysis ? this.lastAnalysis.stateList : []);
      if (!q) {
        this.renderStateRows(states);
        return;
      }
      const filtered = states.filter(st => {
        if (st.stateName.toLowerCase().includes(q)) return true;
        return st.districtsList.some(d => {
          if (d.districtName.toLowerCase().includes(q)) return true;
          return d.blocksList.some(b => b.blockName.toLowerCase().includes(q));
        });
      });
      this.renderStateRows(filtered);
    },

    renderDistrictRows(districtList) {
      const tbody = document.getElementById('damDistrictTableBody');
      if (!tbody) return;
      tbody.innerHTML = '';

      const selectedState = (window.STATE && window.STATE.selectedState) ? window.STATE.selectedState : null;

      if (!districtList || districtList.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="10" style="text-align:center; padding:35px 20px; color:#94a3b8;">
              <i class="fas fa-shield-alt" style="font-size:2rem; color:#22c55e; margin-bottom:10px; display:block;"></i>
              ${selectedState ? `No active lightning strikes in <b style="color:#f8fafc;">${selectedState}</b> in this time window (Safe / कोई आकाशीय बिजली नहीं)` : 'No district lightning data available'}
            </td>
          </tr>
        `;
        return;
      }

      districtList.forEach((d, idx) => {
        const isMaritime = d.isMaritime || (d.stateName && this.isMaritimeOrOceanic(d.stateName));
        const tr = document.createElement('tr');
        tr.className = 'dam-dist-row' + (isMaritime ? ' dam-maritime-dist-row' : '');
        tr.id = `distRow_${idx}`;

        const activeBlocks = (d.blocksList || []).filter(b => b.total > 0);
        const totalDistrictBlocks = this.getDistrictTotalBlocks(d.districtName);
        const activeCount = activeBlocks.length;
        const blocksPillText = totalDistrictBlocks > 0
          ? `<b>${activeCount}/${totalDistrictBlocks}</b> ${isMaritime ? 'Waters' : 'Blocks'} (${Math.round((activeCount / totalDistrictBlocks) * 100)}%)`
          : `<b>${activeCount}</b> ${isMaritime ? 'Waters' : 'Blocks'}`;

        tr.innerHTML = `
          <td style="text-align:center;">
            <button type="button" class="dam-expand-btn" id="expBtn_${idx}" onclick="LightningAnalysisEngine.toggleBlockRow(${idx})">
              <i class="fas fa-chevron-right"></i>
            </button>
          </td>
          <td>
            <b style="color:${isMaritime ? '#22d3ee' : '#f8fafc'}; font-size:13px;">
              ${isMaritime ? '<i class="fas fa-water" style="color:#06b6d4; margin-right:5px; font-size:11px;"></i>' : ''}${d.districtName}
            </b>
            ${!selectedState && d.stateName ? `<span style="font-size:10.5px; color:${isMaritime ? '#67e8f9' : '#38bdf8'}; font-weight:600; margin-left:5px;">(${d.stateName})</span>` : ''}
          </td>
          <td><b style="color:#f59e0b; font-size:13px;">${d.total} ⚡</b></td>
          <td><span class="dam-count red">${d.red}</span></td>
          <td><span class="dam-count yellow">${d.yellow}</span></td>
          <td><span class="dam-count green">${d.green}</span></td>
          <td><span class="dam-count gray">${d.archived}</span></td>
          <td>
            <span class="dam-blocks-pill" style="${isMaritime ? 'background:rgba(6,182,212,0.18); border-color:#0891b2; color:#22d3ee;' : 'background:rgba(56,189,248,0.18); border-color:#0284c7; color:#38bdf8; font-weight:700;'}">
              <i class="fas fa-layer-group" style="font-size:10px; margin-right:4px;"></i>
              ${blocksPillText}
            </span>
          </td>
          <td><span class="dam-badge ${d.threatLevel.toLowerCase()}">${d.threatLevel}</span></td>
          <td>
            <button type="button" class="dam-btn-focus" style="${isMaritime ? 'border-color:#06b6d4; color:#67e8f9; background:rgba(6,182,212,0.15);' : ''}" onclick="LightningAnalysisEngine.zoomToCoord(${d.centerLat}, ${d.centerLng}, 10, '${d.districtName}${d.stateName ? ` (${d.stateName})` : ''}')">
              <i class="fas fa-crosshairs"></i> View
            </button>
          </td>
        `;
        tbody.appendChild(tr);

        const subTr = document.createElement('tr');
        subTr.className = 'dam-block-subrow';
        subTr.id = `blockSubRow_${idx}`;
        subTr.style.display = 'none';

        let blocksHtml = `
          <td colspan="10" class="dam-nested-td">
            <div class="dam-block-card" style="${isMaritime ? 'border-left: 3px solid #06b6d4;' : ''}">
              <div class="dam-block-card-title" style="color:${isMaritime ? '#22d3ee' : '#38bdf8'};">
                <i class="${isMaritime ? 'fas fa-water' : 'fas fa-th-large'}" style="color:${isMaritime ? '#06b6d4' : '#38bdf8'};"></i>
                ${isMaritime ? `Oceanic Waters Breakdown for <b>${d.districtName}</b> (${activeBlocks.length} Water Areas)` : `Sub-Districts / Blocks Breakdown for <b>${d.districtName}</b> (${activeBlocks.length} Blocks Affected)`}
              </div>
              <table class="dam-block-table">
                <thead>
                  <tr>
                    <th>${isMaritime ? 'Water Sector / Area Name' : 'Block / Tehsil Name'}</th>
                    <th>Total Strikes</th>
                    <th>🔴 &lt;30m</th>
                    <th>🟡 30-60m</th>
                    <th>🟢 60-90m</th>
                    <th>⚪ &gt;90m</th>
                    <th>% Share in ${isMaritime ? 'Sector' : 'District'}</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
        `;

        activeBlocks.forEach(b => {
          const share = Math.round((b.total / (d.total || 1)) * 100);
          const bLat = b.lats.reduce((x, y) => x + y, 0) / (b.lats.length || 1);
          const bLng = b.lngs.reduce((x, y) => x + y, 0) / (b.lngs.length || 1);

          blocksHtml += `
            <tr>
              <td><b style="color:${isMaritime ? '#a5f3fc' : '#e2e8f0'};">${b.blockName}</b></td>
              <td><b style="color:#f59e0b;">${b.total} ⚡</b></td>
              <td><span class="dam-count red">${b.red}</span></td>
              <td><span class="dam-count yellow">${b.yellow}</span></td>
              <td><span class="dam-count green">${b.green}</span></td>
              <td><span class="dam-count gray">${b.archived}</span></td>
              <td>
                <div style="display:flex; align-items:center; gap:6px;">
                  <div class="dam-share-bar"><div class="dam-share-fill" style="width:${share}%; ${isMaritime ? 'background:#06b6d4;' : ''}"></div></div>
                  <span style="font-size:11px; font-weight:700;">${share}%</span>
                </div>
              </td>
              <td>
                <button type="button" class="dam-btn-focus-sm" onclick="LightningAnalysisEngine.zoomToCoord(${bLat}, ${bLng}, 12, '${b.blockName} (${d.districtName})')">
                  <i class="fas fa-crosshairs"></i> Focus ${isMaritime ? 'Sector' : 'Block'}
                </button>
              </td>
            </tr>
          `;
        });

        blocksHtml += `
                </tbody>
              </table>
            </div>
          </td>
        `;

        subTr.innerHTML = blocksHtml;
        tbody.appendChild(subTr);
      });
    },

    toggleBlockRow(idx) {
      const subRow = document.getElementById(`blockSubRow_${idx}`);
      const btn = document.getElementById(`expBtn_${idx}`);
      if (!subRow || !btn) return;

      const isHidden = subRow.style.display === 'none';
      subRow.style.display = isHidden ? 'table-row' : 'none';
      btn.innerHTML = isHidden ? '<i class="fas fa-chevron-down"></i>' : '<i class="fas fa-chevron-right"></i>';
      btn.classList.toggle('expanded', isHidden);
    },

    renderStrikeLogRows(validPoints) {
      const tbody = document.getElementById('damStrikeLogBody');
      if (!tbody) return;
      tbody.innerHTML = '';

      if (!validPoints || validPoints.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:30px; color:#94a3b8;">No strike incident log</td></tr>`;
        return;
      }

      validPoints.slice(0, 200).forEach(p => {
        const tr = document.createElement('tr');
        const tierBadge = {
          red: '<span class="dam-badge severe">🔴 &lt;30m (High)</span>',
          yellow: '<span class="dam-badge high">🟡 30-60m</span>',
          green: '<span class="dam-badge moderate">🟢 60-90m</span>',
          archived: '<span class="dam-badge low">⚪ &gt;90m</span>'
        }[p.tier] || `<span class="dam-badge low">${p.tier}</span>`;

        tr.innerHTML = `
          <td style="color:#94a3b8; font-weight:700;">#${p.id}</td>
          <td style="white-space:nowrap; font-weight:600;">${p.time}</td>
          <td><b style="color:#f59e0b;">${p.district || '-'}</b></td>
          <td><span class="dam-block-tag">${p.block || 'Regional'}</span></td>
          <td style="font-family:monospace; font-size:11px;">${p.lat.toFixed(4)}°N, ${p.lng.toFixed(4)}°E</td>
          <td>${tierBadge}</td>
          <td><b style="color:#f8fafc;">${p.intensity ? p.intensity + ' kA' : 'ILDN'}</b></td>
          <td>
            <button type="button" class="dam-btn-focus-sm" onclick="LightningAnalysisEngine.zoomToCoord(${p.lat}, ${p.lng}, 13, 'Strike #${p.id}')">
              <i class="fas fa-crosshairs"></i> Locate
            </button>
          </td>
        `;
        tbody.appendChild(tr);
      });
    },

    filterDistrictTable(query) {
      const q = (query || '').toLowerCase().trim();
      const current = this.activeModalData || this.lastAnalysis;
      const dists = current ? (current.districtList || []) : [];
      if (!q) {
        this.renderDistrictRows(dists);
        return;
      }
      const filtered = dists.filter(d => {
        if (d.districtName.toLowerCase().includes(q)) return true;
        return d.blocksList.some(b => b.blockName.toLowerCase().includes(q));
      });
      this.renderDistrictRows(filtered);
    },

    filterStrikeLog(query) {
      const q = (query || '').toLowerCase().trim();
      const current = this.activeModalData || this.lastAnalysis;
      const points = current ? (current.validPoints || []) : [];
      if (!q) {
        this.renderStrikeLogRows(points);
        return;
      }
      const filtered = points.filter(p => {
        return (
          String(p.id).includes(q) ||
          (p.district && p.district.toLowerCase().includes(q)) ||
          (p.block && p.block.toLowerCase().includes(q)) ||
          (p.time && p.time.toLowerCase().includes(q))
        );
      });
      this.renderStrikeLogRows(filtered);
    },

    zoomToCoord(lat, lng, zoom = 11, label = '') {
      this.closeModal();
      if (this.activeMap) {
        this.activeMap.setView([lat, lng], zoom);

        const highlightCircle = L.circleMarker([lat, lng], {
          radius: 20,
          color: '#ef4444',
          weight: 3,
          fillColor: '#f59e0b',
          fillOpacity: 0.4
        }).addTo(this.activeMap);

        if (label) {
          highlightCircle.bindPopup(`<b>${label}</b><br>Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`).openPopup();
        }

        setTimeout(() => {
          this.activeMap.removeLayer(highlightCircle);
        }, 8000);
      }
    },

    exportCSV() {
      const current = this.activeModalData || this.lastAnalysis;
      if (!current) return;
      let csv = '';
      if (current.stateList && current.stateList.length > 0 && !window.location.pathname.toLowerCase().includes('bihar')) {
        csv = 'State,District,Block,Total_Strikes,Red_Under_30m,Yellow_30_60m,Green_60_90m,Archived_Over_90m,Threat_Level\n';
        current.stateList.forEach(st => {
          st.districtsList.forEach(d => {
            d.blocksList.forEach(b => {
              csv += `"${st.stateName}","${d.districtName}","${b.blockName}",${b.total},${b.red},${b.yellow},${b.green},${b.archived},"${d.threatLevel}"\n`;
            });
          });
        });
      } else if (current.districtList) {
        csv = 'District,Block,Total_Strikes,Red_Under_30m,Yellow_30_60m,Green_60_90m,Archived_Over_90m,Threat_Level\n';
        current.districtList.forEach(d => {
          d.blocksList.forEach(b => {
            csv += `"${d.districtName}","${b.blockName}",${b.total},${b.red},${b.yellow},${b.green},${b.archived},"${d.threatLevel}"\n`;
          });
        });
      }

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `SWFC_Lightning_Analysis_${new Date().toISOString().slice(0,10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // Inject Styles for Modal, HUD, and Animations
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    /* ─── LIGHTNING ANALYSIS MODAL & HUD CSS ─── */
    .animated-storm-polygon {
      filter: drop-shadow(0 0 8px rgba(239, 68, 68, 0.6));
      animation: stormPolyGlow 2.5s infinite alternate ease-in-out;
    }
    @keyframes stormPolyGlow {
      from { stroke-width: 2px; fill-opacity: 0.12; }
      to { stroke-width: 3.5px; fill-opacity: 0.24; }
    }

    .storm-vector-arrow-line {
      filter: drop-shadow(0 0 6px rgba(245, 158, 11, 0.8));
    }

    .active-centroid-marker {
      animation: centroidPulse 1.6s infinite ease-out;
    }
    @keyframes centroidPulse {
      0% { transform: scale(0.9); }
      50% { transform: scale(1.25); }
      100% { transform: scale(0.9); }
    }

    /* Forecast Badges on Vector Line (Suggestion B) */
    .nowcast-vector-icon { background: transparent; border: none; }
    .nowcast-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 20px;
      font-size: 11px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0,0,0,0.6);
      letter-spacing: 0.3px;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    .nowcast-15m {
      background: rgba(234, 179, 8, 0.88);
      color: #0f172a;
      border: 1px solid #facc15;
      animation: nowcastPulse15 1.8s infinite alternate;
    }
    .nowcast-30m {
      background: rgba(239, 68, 68, 0.88);
      color: #ffffff;
      border: 1px solid #f87171;
      animation: nowcastPulse30 1.8s infinite alternate;
    }
    @keyframes nowcastPulse15 {
      from { transform: scale(0.96); box-shadow: 0 0 8px rgba(234, 179, 8, 0.5); }
      to { transform: scale(1.05); box-shadow: 0 0 16px rgba(234, 179, 8, 0.9); }
    }
    @keyframes nowcastPulse30 {
      from { transform: scale(0.96); box-shadow: 0 0 8px rgba(239, 68, 68, 0.5); }
      to { transform: scale(1.05); box-shadow: 0 0 16px rgba(239, 68, 68, 0.9); }
    }

    /* On-Map Movement HUD */
    .storm-movement-hud {
      position: fixed;
      top: 180px; /* Positioned below Leaflet +/- zoom buttons (top:96px to ~170px) so controls are never obscured */
      left: 14px;
      z-index: 850;
      background: rgba(10, 18, 35, 0.94);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(245, 158, 11, 0.45);
      border-radius: 12px;
      padding: 10px 14px;
      width: 270px;
      color: #f8fafc;
      font-size: 11.5px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.6);
      transition: all 0.25s ease;
      font-family: 'Inter', system-ui, sans-serif;
    }
    .smh-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      padding-bottom: 6px;
      margin-bottom: 6px;
    }
    .smh-title {
      font-size: 10.5px;
      font-weight: 800;
      color: #f59e0b;
      letter-spacing: 0.6px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .smh-badge {
      font-size: 9.5px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 10px;
      text-transform: uppercase;
    }
    .smh-badge.active { background: rgba(239, 68, 68, 0.3); border: 1px solid #ef4444; color: #fca5a5; }
    .smh-badge.idle { background: rgba(148, 163, 184, 0.2); border: 1px solid #94a3b8; color: #cbd5e1; }
    .smh-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;
    }
    .smh-label { color: #94a3b8; font-size: 11px; }
    .smh-val { font-weight: 700; }
    .smh-warning-path {
      margin-top: 6px;
      padding-top: 5px;
      border-top: 1px dashed rgba(239, 68, 68, 0.4);
      color: #fca5a5;
      font-size: 10.5px;
      display: flex;
      align-items: flex-start;
      gap: 6px;
    }

    /* ─── FULL DEEP ANALYSIS MODAL ─── */
    .dam-overlay {
      position: fixed;
      inset: 0;
      background: rgba(4, 8, 18, 0.85);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      z-index: 9999;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
      font-family: 'Inter', system-ui, sans-serif;
    }
    .dam-overlay.open { display: flex; animation: damFade 0.2s cubic-bezier(0.16, 1, 0.3, 1); }
    @keyframes damFade { from { opacity: 0; transform: scale(0.97); } to { opacity: 1; transform: scale(1); } }

    .dam-box {
      background: #0f172a;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 16px;
      width: 95vw;
      max-width: 1250px;
      height: 90vh;
      display: flex;
      flex-direction: column;
      box-shadow: 0 25px 60px rgba(0,0,0,0.8);
      color: #f8fafc;
      overflow: hidden;
    }

    .dam-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 22px;
      background: rgba(30, 41, 59, 0.7);
      border-bottom: 1px solid rgba(255,255,255,0.1);
    }
    .dam-title { font-size: 16px; font-weight: 800; color: #fff; display: flex; align-items: center; gap: 8px; }
    .dam-subtitle { font-size: 11.5px; color: #94a3b8; margin-top: 2px; }
    .dam-actions { display: flex; align-items: center; gap: 10px; }
    .dam-close {
      background: rgba(255,255,255,0.1);
      border: none;
      color: #cbd5e1;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      cursor: pointer;
      font-size: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
    }
    .dam-close:hover { background: #ef4444; color: #fff; }

    /* KPI Row */
    .dam-kpi-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px;
      padding: 14px 20px;
      background: rgba(15, 23, 42, 0.6);
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .dam-kpi-card {
      background: rgba(30, 41, 59, 0.6);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 10px;
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      border-left: 4px solid #3b82f6;
    }
    .dam-kpi-card.red { border-left-color: #ef4444; }
    .dam-kpi-card.yellow { border-left-color: #f59e0b; }
    .dam-kpi-card.blue { border-left-color: #38bdf8; }
    .dam-kpi-card.green { border-left-color: #10b981; }
    .dam-kpi-label { font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; }
    .dam-kpi-val { font-size: 1.6rem; font-weight: 900; line-height: 1.1; }
    .dam-kpi-sub { font-size: 10.5px; color: #64748b; }

    /* Tabs Bar */
    .dam-tabs-bar {
      display: flex;
      gap: 6px;
      padding: 10px 20px 0;
      background: rgba(15, 23, 42, 0.9);
      border-bottom: 1px solid rgba(255,255,255,0.1);
      overflow-x: auto;
    }
    .dam-tab-btn {
      background: transparent;
      border: none;
      border-bottom: 3px solid transparent;
      padding: 8px 16px;
      color: #94a3b8;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: all 0.2s;
      white-space: nowrap;
    }
    .dam-tab-btn:hover { color: #fff; }
    .dam-tab-btn.active {
      color: #f59e0b;
      border-bottom-color: #f59e0b;
      background: rgba(245, 158, 11, 0.08);
      border-radius: 6px 6px 0 0;
    }

    /* Tab Contents */
    .dam-tab-content {
      display: none;
      flex: 1;
      overflow: hidden;
      flex-direction: column;
      padding: 16px 20px;
    }
    .dam-tab-content.active { display: flex; }

    .dam-table-filter-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }
    .dam-search-input {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 8px;
      color: #fff;
      padding: 7px 12px;
      font-size: 12.5px;
      width: 280px;
      outline: none;
    }
    .dam-search-input:focus { border-color: #f59e0b; }
    .dam-table-stats-pill {
      font-size: 12px;
      color: #94a3b8;
      background: rgba(255,255,255,0.05);
      padding: 4px 12px;
      border-radius: 20px;
    }

    /* Tables */
    .dam-table-scroll {
      flex: 1;
      overflow-y: auto;
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.4);
    }
    .dam-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      text-align: left;
    }
    .dam-table th {
      background: #1e293b;
      color: #94a3b8;
      font-weight: 700;
      padding: 10px 12px;
      position: sticky;
      top: 0;
      z-index: 10;
      border-bottom: 1px solid #334155;
    }
    .dam-table td {
      padding: 9px 12px;
      border-bottom: 1px solid rgba(255,255,255,0.05);
      color: #cbd5e1;
    }
    .dam-table tbody tr:hover { background: rgba(245, 158, 11, 0.06); }
    .dam-tfoot-row td {
      background: #1e293b;
      color: #f8fafc;
      font-weight: 800;
      border-top: 2px solid #334155;
    }

    /* Expand button */
    .dam-expand-btn {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.15);
      color: #f59e0b;
      border-radius: 4px;
      width: 22px;
      height: 22px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      cursor: pointer;
      transition: all 0.2s;
    }
    .dam-expand-btn:hover { background: #f59e0b; color: #000; }
    .dam-expand-btn.expanded { background: #f59e0b; color: #000; }

    /* Badges & Counts */
    .dam-count { font-weight: 800; padding: 2px 6px; border-radius: 4px; }
    .dam-count.red { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
    .dam-count.yellow { background: rgba(245, 158, 11, 0.2); color: #fde047; }
    .dam-count.green { background: rgba(16, 185, 129, 0.2); color: #86efac; }
    .dam-count.gray { background: rgba(148, 163, 184, 0.2); color: #cbd5e1; }
    .dam-blocks-pill {
      background: rgba(56, 189, 248, 0.15);
      border: 1px solid rgba(56, 189, 248, 0.3);
      color: #38bdf8;
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 700;
    }
    .dam-block-tag {
      background: rgba(168, 85, 247, 0.15);
      border: 1px solid rgba(168, 85, 247, 0.3);
      color: #d8b4fe;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
    }

    .dam-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .dam-badge.severe { background: rgba(239, 68, 68, 0.25); border: 1px solid #ef4444; color: #fca5a5; }
    .dam-badge.high { background: rgba(249, 115, 22, 0.25); border: 1px solid #f97316; color: #fdba74; }
    .dam-badge.moderate { background: rgba(245, 158, 11, 0.25); border: 1px solid #f59e0b; color: #fde047; }
    .dam-badge.low { background: rgba(16, 185, 129, 0.25); border: 1px solid #10b981; color: #86efac; }

    /* Maritime / Oceanic Distinctions */
    .dam-state-row.dam-maritime-row {
      background: linear-gradient(90deg, rgba(6, 182, 212, 0.12) 0%, rgba(15, 23, 42, 0.6) 100%) !important;
      border-left: 4px solid #06b6d4 !important;
    }
    .dam-state-row.dam-maritime-row:hover {
      background: linear-gradient(90deg, rgba(6, 182, 212, 0.22) 0%, rgba(15, 23, 42, 0.8) 100%) !important;
    }
    .dam-dist-row.dam-maritime-dist-row {
      background: linear-gradient(90deg, rgba(6, 182, 212, 0.08) 0%, rgba(15, 23, 42, 0.4) 100%) !important;
      border-left: 3px solid #0891b2 !important;
    }
    .dam-maritime-badge {
      background: rgba(6, 182, 212, 0.2);
      border: 1px solid rgba(6, 182, 212, 0.6);
      color: #67e8f9;
      padding: 2px 7px;
      border-radius: 10px;
      font-size: 10px;
      font-weight: 700;
      margin-left: 6px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      letter-spacing: 0.3px;
    }
    .dam-state-badge {
      background: rgba(59, 130, 246, 0.18);
      border: 1px solid rgba(59, 130, 246, 0.5);
      color: #93c5fd;
      padding: 2px 7px;
      border-radius: 10px;
      font-size: 10px;
      font-weight: 700;
      margin-left: 6px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      letter-spacing: 0.3px;
    }

    /* Nested Block Table */
    .dam-nested-td {
      padding: 0 !important;
      background: rgba(15, 23, 42, 0.95);
      border-bottom: 2px solid rgba(56, 189, 248, 0.3) !important;
    }
    .dam-block-card { padding: 12px 16px 16px 40px; }
    .dam-block-card-title {
      font-size: 12px;
      font-weight: 700;
      color: #38bdf8;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .dam-block-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      background: rgba(30, 41, 59, 0.6);
      border-radius: 8px;
      overflow: hidden;
    }
    .dam-block-table th {
      background: rgba(51, 65, 85, 0.8);
      color: #94a3b8;
      padding: 6px 10px;
    }
    .dam-block-table td { padding: 6px 10px; border-bottom: 1px solid rgba(255,255,255,0.04); }
    .dam-share-bar {
      width: 60px;
      height: 6px;
      background: #334155;
      border-radius: 4px;
      overflow: hidden;
    }
    .dam-share-fill { height: 100%; background: #f59e0b; }

    /* Buttons */
    .dam-btn {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.15);
      color: #fff;
      padding: 6px 13px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s;
    }
    .dam-btn:hover { background: #f59e0b; color: #000; }
    .dam-btn-primary { background: #f59e0b; color: #000; border-color: #f59e0b; }
    .dam-btn-primary:hover { background: #d97706; }
    .dam-btn-export { background: rgba(16, 185, 129, 0.2); border-color: #10b981; color: #86efac; }
    .dam-btn-export:hover { background: #10b981; color: #000; }
    .dam-btn-focus {
      background: rgba(56, 189, 248, 0.15);
      border: 1px solid rgba(56, 189, 248, 0.4);
      color: #38bdf8;
      padding: 3px 8px;
      border-radius: 5px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .dam-btn-focus:hover { background: #38bdf8; color: #000; }
    .dam-btn-focus-sm {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.15);
      color: #e2e8f0;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
    }
    .dam-btn-focus-sm:hover { background: #f59e0b; color: #000; }
    .dam-btn-sm { font-size: 10.5px; padding: 4px 8px; margin-top: 6px; }

    /* Movement Tab */
    .dam-movement-view {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 16px;
      overflow-y: auto;
    }
    .dam-mv-card {
      background: rgba(30, 41, 59, 0.6);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 12px;
      padding: 16px;
    }
    .dam-mv-card h3, .dam-mv-clusters h3 {
      font-size: 13.5px;
      font-weight: 800;
      color: #f8fafc;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .dam-mv-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 16px;
    }
    .dam-mv-item {
      background: rgba(15, 23, 42, 0.6);
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.05);
    }
    .dam-mv-lbl { font-size: 11px; color: #94a3b8; display: block; margin-bottom: 2px; }
    .dam-mv-txt { font-weight: 700; color: #e2e8f0; }
    .dam-mv-warning-box {
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.4);
      border-radius: 8px;
      padding: 12px 14px;
      color: #fca5a5;
    }
    .dam-mv-warning-box h4 { font-size: 12.5px; font-weight: 800; margin-bottom: 4px; display: flex; align-items: center; gap: 6px; }
    .dam-mv-warning-box p { font-size: 11.5px; line-height: 1.5; margin: 0; color: #e2e8f0; }

    .dam-cluster-list { display: flex; flex-direction: column; gap: 10px; }
    .dam-cluster-card {
      background: rgba(30, 41, 59, 0.6);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 10px;
      padding: 12px;
    }
    .dam-cluster-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
    .dam-cluster-id { font-weight: 800; font-size: 12px; }
    .dam-cluster-body { font-size: 11.5px; color: #cbd5e1; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }

    .dam-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 20px;
      background: rgba(30, 41, 59, 0.7);
      border-top: 1px solid rgba(255,255,255,0.1);
      font-size: 11.5px;
      color: #94a3b8;
    }
  `;
  document.head.appendChild(styleEl);

  // Auto-initialize subdistricts, states, and districts spatial indices
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => LightningAnalysisEngine.init());
    } else {
      LightningAnalysisEngine.init();
    }
  }

  window.LightningAnalysisEngine = LightningAnalysisEngine;
})(window);
