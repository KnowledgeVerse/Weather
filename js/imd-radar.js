/**
 * js/imd-radar.js
 * Universal IMD Doppler Weather Radar (DWR) — Multi-Station Radar Studio Engine
 * Handles all 26 IMD DWR stations, georeferenced Leaflet overlay, range rings,
 * auto-refresh, and dual-source switching (IMD vs RainViewer).
 */

(function (window, document) {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════
  // ALL 26 IMD DWR STATIONS
  // ═══════════════════════════════════════════════════════════════════════
  const STATIONS = {
    patna:  { code:'ptn',   name:'Met Centre Patna (VEPT)',    lat:25.5941, lon:85.0877, band:'S', range:250, imdId:'Patna', isDefault:true },
    delhi:  { code:'delhi', name:'Safdarjung/Palam (VIDP)',    lat:28.5651, lon:77.1033, band:'S', range:250, imdId:'Delhi' },
    kolkata:{ code:'kol',   name:'Kolkata DWR (VECC)',         lat:22.5726, lon:88.3639, band:'S', range:250, imdId:'Kolkata' },
    mumbai: { code:'vrv',   name:'Mumbai Colaba (VABB)',        lat:19.0760, lon:72.8777, band:'S', range:250, imdId:'Mumbai' },
    lucknow:{ code:'lkn',   name:'Lucknow DWR (VILK)',         lat:26.7606, lon:80.8893, band:'C', range:250, imdId:'Lucknow' },
    bhopal: { code:'bhp',   name:'Bhopal DWR (VABP)',          lat:23.2599, lon:77.4126, band:'S', range:250, imdId:'Bhopal' },
    hyderabad:{ code:'hyd', name:'Hyderabad DWR (VOHY)',       lat:17.4065, lon:78.4772, band:'S', range:250, imdId:'Hyderabad' },
    chennai:{ code:'cni',   name:'Chennai DWR (VOMM)',         lat:13.0827, lon:80.2707, band:'S', range:250, imdId:'Chennai' },
    visakhapatnam:{ code:'vsk', name:'Visakhapatnam (VOVZ)',   lat:17.6868, lon:83.2185, band:'S', range:250, imdId:'Visakhapatnam' },
    paradip:{ code:'pdp',   name:'Paradip DWR (VEBS)',         lat:20.3167, lon:86.6111, band:'S', range:250, imdId:'Paradip' },
    jaipur: { code:'jpr',   name:'Jaipur DWR (VIJP)',          lat:26.9124, lon:75.7873, band:'C', range:250, imdId:'Jaipur' },
    kochi:  { code:'koc',   name:'Kochi DWR (VOCI)',           lat:9.9312,  lon:76.2673, band:'C', range:250, imdId:'Kochi' },
    patiala:{ code:'ptl',   name:'Patiala DWR (VIPT)',         lat:30.3398, lon:76.3869, band:'S', range:250, imdId:'Patiala' },
    agartala:{ code:'agt',  name:'Agartala DWR (VEAT)',        lat:23.8869, lon:91.2619, band:'C', range:250, imdId:'Agartala' },
    mohanbari:{ code:'mbr', name:'Mohanbari DWR (VEMN)',       lat:27.4836, lon:95.0176, band:'C', range:250, imdId:'Mohanbari' },
    sriharikota:{ code:'shr', name:'Sriharikota DWR',         lat:13.7205, lon:80.2298, band:'S', range:250, imdId:'Sriharikota' },
    karaikal:{ code:'kkl',  name:'Karaikal DWR',               lat:10.9254, lon:79.8381, band:'S', range:250, imdId:'Karaikal' },
    machilipatnam:{ code:'mpt', name:'Machilipatnam DWR',      lat:16.1875, lon:81.1389, band:'S', range:250, imdId:'Machilipatnam' },
    gopalpur:{ code:'gop',  name:'Gopalpur DWR',               lat:19.2732, lon:84.9045, band:'S', range:250, imdId:'Gopalpur' },
    goa:    { code:'goa',   name:'Goa DWR (VAGO)',             lat:15.4909, lon:73.8278, band:'C', range:250, imdId:'Goa' },
    srinagar:{ code:'srn',  name:'Srinagar DWR (VISR)',        lat:34.0836, lon:74.7973, band:'S', range:250, imdId:'Srinagar' },
    mukteshwar:{ code:'mks', name:'Mukteshwar DWR',            lat:29.4650, lon:79.6440, band:'S', range:250, imdId:'Mukteshwar' },
    bhuj:   { code:'bhj',   name:'Bhuj DWR (VABJ)',            lat:23.2500, lon:69.6667, band:'S', range:250, imdId:'Bhuj' },
    nagpur: { code:'ngp',   name:'Nagpur DWR (VANP)',          lat:21.1458, lon:79.0882, band:'S', range:250, imdId:'Nagpur' },
    sohra:  { code:'cpj',   name:'Sohra/Cherrapunji DWR',      lat:25.2600, lon:91.7300, band:'S', range:250, imdId:'Sohra' },
    thiruvananthapuram:{ code:'tvm', name:'Thiruvananthapuram DWR (VOTV)', lat:8.5241, lon:76.9366, band:'S', range:250, imdId:'Thiruvananthapuram' }
  };

  // Station metadata & radar calibration (default: Patna)
  const PATNA_COORDS = [25.5941, 85.0877]; // Met Centre Patna / VEPT

  // Georeferenced bounding boxes: [SouthWest, NorthEast]
  const BOUNDS_250KM = [
    [23.342, 82.595], // SW [lat, lon]
    [27.846, 87.581]  // NE [lat, lon]
  ];

  const BOUNDS_150KM = [
    [24.243, 83.592],
    [26.945, 86.584]
  ];

  // Radar Products Definition
  const PRODUCTS = {
    MAXZ: {
      code: 'MAXZ',
      title: 'MAX (Z) — Maximum Reflectivity',
      shortTitle: 'MAX (Z)',
      desc: 'Composite dBZ showing storm cores, hail potential, and deep convection across Bihar.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: false,
      proxyUrl: 'api/get_imd_radar.php?product=MAXZ',
      directUrl: 'https://mausam.imd.gov.in/Radar/caz_ptn.gif',
      unit: 'dBZ',
      type: 'Reflectivity'
    },
    PPI: {
      code: 'PPI',
      title: 'PPI (Z) — Close Range (150 km)',
      shortTitle: 'PPI 150km',
      desc: 'High-resolution reflectivity focused on radar site and adjoining central districts.',
      rangeKm: 150,
      bounds: BOUNDS_150KM,
      isSpatial: true,
      isAnim: false,
      proxyUrl: 'api/get_imd_radar.php?product=PPI',
      directUrl: 'https://mausam.imd.gov.in/Radar/ppi_ptn.gif',
      unit: 'dBZ',
      type: 'Reflectivity'
    },
    SRI: {
      code: 'SRI',
      title: 'SRI — Surface Rainfall Intensity',
      shortTitle: 'Rain Rate (SRI)',
      desc: 'Calibrated surface rain rate (mm/hr) instantaneous observation.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: false,
      proxyUrl: 'api/get_imd_radar.php?product=SRI',
      directUrl: 'https://mausam.imd.gov.in/Radar/sri_ptn.gif',
      unit: 'mm/h',
      type: 'Rainfall Rate'
    },
    PPZ: {
      code: 'PPZ',
      title: 'PPI (Z) — Standard Range Surveillance (250/500 km)',
      shortTitle: 'Surveillance (PPZ)',
      desc: 'Wide-area surveillance scan of cloud and precipitation systems.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: false,
      proxyUrl: 'api/get_imd_radar.php?product=PPZ',
      directUrl: 'https://mausam.imd.gov.in/Radar/ppz_ptn.gif',
      unit: 'dBZ',
      type: 'Reflectivity'
    },
    PAC: {
      code: 'PAC',
      title: 'PAC — Precipitation Accumulation',
      shortTitle: 'Accumulation (PAC)',
      desc: 'Accumulated rainfall depth (mm) over radar scanning cycle.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: false,
      proxyUrl: 'api/get_imd_radar.php?product=PAC',
      directUrl: 'https://mausam.imd.gov.in/Radar/pac_ptn.gif',
      unit: 'mm',
      type: 'Accumulation'
    },
    PPV: {
      code: 'PPV',
      title: 'PPI (V) — Radial Velocity (Doppler Wind)',
      shortTitle: 'Velocity (PPV)',
      desc: 'Doppler wind motion towards/away from radar. Detects wind shear & gusts.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: false,
      proxyUrl: 'api/get_imd_radar.php?product=PPV',
      directUrl: 'https://mausam.imd.gov.in/Radar/ppv_ptn.gif',
      unit: 'm/s',
      type: 'Doppler Velocity'
    },
    VVP2: {
      code: 'VVP2',
      title: 'VVP-2 — Volume Velocity Processing (Vertical Wind Profile)',
      shortTitle: 'Wind Profile (VVP-2)',
      desc: 'Vertical profile showing wind speed and direction with altitude above radar site.',
      rangeKm: 0,
      bounds: null,
      isSpatial: false,
      isAnim: false,
      proxyUrl: 'api/get_imd_radar.php?product=VVP2',
      directUrl: 'https://mausam.imd.gov.in/Radar/vp2_ptn.gif',
      unit: 'knots/km',
      type: 'Profile Graph'
    },
    ANIM_MAXZ: {
      code: 'ANIM_MAXZ',
      title: '3-Hour Loop — MAX (Z) Dynamic Animation',
      shortTitle: '3-Hr Loop MAX(Z)',
      desc: 'Dynamic 3-hour animation loop showing thunderstorm evolution and propagation.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: true,
      proxyUrl: 'api/get_imd_radar.php?product=ANIM_MAXZ',
      directUrl: 'https://mausam.imd.gov.in/Radar/animation/Converted/PTN_MAXZ.gif',
      unit: 'dBZ Loop',
      type: 'Dynamic Loop'
    },
    ANIM_SRI: {
      code: 'ANIM_SRI',
      title: '3-Hour Loop — SRI Rain Intensity Dynamic Animation',
      shortTitle: '3-Hr Loop SRI',
      desc: 'Dynamic 3-hour animation loop showing rainfall intensity progression.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: true,
      proxyUrl: 'api/get_imd_radar.php?product=ANIM_SRI',
      directUrl: 'https://mausam.imd.gov.in/Radar/animation/Converted/PTN_SRI.gif',
      unit: 'mm/h Loop',
      type: 'Dynamic Loop'
    },
    ISOSURFACE_3D: {
      code: 'ISOSURFACE_3D',
      title: '3D Isosurface View — Volumetric Reflectivity (0-20 km)',
      shortTitle: '3D Isosurface View',
      desc: 'Multi-level dBZ volumetric cloud & storm cores with district ground boundaries.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: false,
      is3D: true,
      proxyUrl: 'api/get_radar_3d_isosurface.php?action=image&type=3d',
      directUrl: 'api/get_radar_3d_isosurface.php?action=image&type=3d',
      unit: 'dBZ 3D',
      type: '3D Isosurface'
    },
    DASHBOARD_3COL: {
      code: 'DASHBOARD_3COL',
      title: 'Live Radar Dashboard — 3-Column Multi-Product Matrix',
      shortTitle: '3-Column Dashboard',
      desc: '2D Reflectivity + 120-min Animation Loop + 3D Isosurface + AI Intelligence.',
      rangeKm: 250,
      bounds: BOUNDS_250KM,
      isSpatial: true,
      isAnim: true,
      isDashboard: true,
      proxyUrl: 'api/get_radar_3d_isosurface.php?action=latest',
      directUrl: 'api/get_radar_3d_isosurface.php?action=latest',
      unit: 'Multi-Panel',
      type: 'Live Dashboard'
    }
  };

  // State Management
  const state = {
    source: 'others',         // 'others' (Global All-India RainViewer default) or 'imd'
    globalMosaicEnabled: true,// Header quick-switch master persistence (stays ON until turned off from header)
    globalRadarActive: true,  // RainViewer All-India Precipitation Radar Mosaic
    globalCloudActive: false, // Global IR Cloud Satellite (OFF by default; user toggles ON manually)
    rvColorScheme: 2,         // 2=Universal Blue, 4=TWC, 6=NEXRAD, 8=Dark Sky
    cloudOpacity: 0.56,       // Global IR Cloud opacity
    activeProduct: 'MAXZ',    // Current IMD product
    activeStation: 'patna',   // Current active station key
    overlayEnabled: false,    // IMD station-level overlay active?
    opacity: 0.78,            // Radar layer opacity (0 to 1)
    showRangeRings: true,     // Are distance rings shown?
    autoRefresh: true,        // Auto refresh every 5 min
    refreshIntervalMs: 300000,
    timerId: null,
    overlayLayer: null,
    rangeRingsLayer: null,
    allStationsLayer: null,   // All-India interactive DWR station pins
    centerMarker: null,
    studioModalOpen: false,
    studioLayout: 'single',   // 'single', '3d', 'dashboard'
    isFullscreen: false,      // Fullscreen mode (100vw x 100vh)
    isSidebarCollapsed: false,// Left sidebar collapsed state
    productMode: 'static',    // 'static' or 'anim'
    dashCol1Mode: 'static',   // Col 1: 'static' or 'anim'
    dashCol2Mode: 'anim_maxz',// Col 2: 'anim_maxz', 'anim_sri', 'sri_static'
    lastUpdate: null
  };

  // Safe accessor to Leaflet map (guards against HTML id="map" element lookup before Leaflet initializes)
  function getMap() {
    return typeof window.map !== 'undefined' && window.map && typeof window.map.getPane === 'function' ? window.map : null;
  }

  function notify(msg) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    } else {
      console.log('[IMDRadar]', msg);
    }
  }

  // Generate Image URL via local caching proxy — multi-station aware
  function getProductUrl(prodCode, stationKey) {
    const stKey = stationKey || state.activeStation;
    const st = STATIONS[stKey] || STATIONS.patna;
    const cb = Date.now();

    if (prodCode === 'ISOSURFACE_3D') {
      return `api/get_radar_3d_isosurface.php?action=image&type=3d&station=${stKey}&t=${cb}`;
    }
    if (prodCode === 'DASHBOARD_3COL') {
      return `api/get_radar_3d_isosurface.php?action=image&type=2d&station=${stKey}&t=${cb}`;
    }

    const prod = PRODUCTS[prodCode] || PRODUCTS.MAXZ;
    return `api/get_imd_radar.php?station=${stKey}&product=${prodCode}&t=${cb}`;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Station Switcher
  // ═══════════════════════════════════════════════════════════════════════

  function setStation(stationKey) {
    if (!STATIONS[stationKey]) {
      console.warn('[IMDRadar] Unknown station key:', stationKey);
      return;
    }
    state.activeStation = stationKey;
    const st = STATIONS[stationKey];
    notify(`📡 Switched to ${st.name}`);

    // Synchronize station dropdown in Weather Layers drawer
    const sel = document.getElementById('wlsRadarStationSelect');
    if (sel && sel.value !== stationKey) {
      sel.value = stationKey;
    }

    // Highlight map marker pin
    document.querySelectorAll('.dwr-radar-pin').forEach(pin => pin.classList.remove('active'));
    const activePin = document.getElementById(`dwrPin_${stationKey}`);
    if (activePin) activePin.classList.add('active');

    // Redraw range rings around newly selected station
    updateRangeRings();

    // Update studio content if open
    if (state.studioModalOpen) {
      updateStudioContent();
    }

    // Re-render map overlay if active
    if (state.overlayEnabled && state.source === 'imd') {
      renderOverlay();
    }

    updateUI();
  }

  function getStations() {
    return STATIONS;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Multi-Station Leaflet Pins & Interactive Range Rings
  // ═══════════════════════════════════════════════════════════════════════

  function renderAllRadarStations() {
    const map = getMap();
    if (!map) return;

    removeAllRadarStations();

    state.allStationsLayer = L.layerGroup();

    Object.keys(STATIONS).forEach(stKey => {
      const st = STATIONS[stKey];
      const isSelected = (stKey === state.activeStation);

      const pinIcon = L.divIcon({
        className: 'dwr-pin-container',
        html: `
          <div class="dwr-radar-pin ${isSelected ? 'active' : ''}" id="dwrPin_${stKey}" title="${st.name} (${st.band}-Band DWR)">
            <i class="fas fa-satellite-dish"></i>
            <span class="dwr-pin-pulse"></span>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14]
      });

      const marker = L.marker([st.lat, st.lon], {
        icon: pinIcon,
        zIndexOffset: isSelected ? 500 : 200
      });

      const popupHtml = `
        <div class="radar-station-popup">
          <div class="rsp-title">
            <i class="fas fa-satellite-dish"></i>
            <span>${st.name}</span>
          </div>
          <div class="rsp-detail">
            <div><b>Radar Model:</b> ${st.band}-Band Doppler Radar</div>
            <div><b>Surveillance Range:</b> ${st.range || 250} km Surveillance</div>
            <div><b>Site Coordinates:</b> ${st.lat.toFixed(4)}°N, ${st.lon.toFixed(4)}°E</div>
          </div>
          <div class="rsp-actions">
            <button type="button" class="rsp-btn-map-echoes" id="btnMapEchoes_${stKey}" onclick="window.IMDRadar.toggleMapEchoLayer('${stKey}')">
              <i class="fas fa-map-marked-alt"></i> Plot Geo-Echoes on Map
            </button>
            <button type="button" class="rsp-btn-3d" onclick="window.IMDRadar.openStation3DExplorer('${stKey}')">
              <i class="fas fa-cube"></i> 3D View (3D Explorer)
            </button>
            <button type="button" class="rsp-btn-studio" onclick="window.IMDRadar.openStudio('MAXZ')">
              <i class="fas fa-desktop"></i> Open Radar Studio Window
            </button>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, { className: 'radar-leaflet-popup', maxWidth: 300 });

      marker.on('click', function () {
        selectStationFromMap(stKey);
      });

      state.allStationsLayer.addLayer(marker);
    });

    state.allStationsLayer.addTo(map);
  }

  function removeAllRadarStations() {
    const map = getMap();
    if (state.allStationsLayer && map) {
      try {
        map.removeLayer(state.allStationsLayer);
      } catch (e) {}
      state.allStationsLayer = null;
    }
  }

  function selectStationFromMap(stKey) {
    if (!STATIONS[stKey]) return;
    state.activeStation = stKey;
    const st = STATIONS[stKey];

    // Highlight marker pin
    document.querySelectorAll('.dwr-radar-pin').forEach(pin => pin.classList.remove('active'));
    const activePin = document.getElementById(`dwrPin_${stKey}`);
    if (activePin) activePin.classList.add('active');

    // Sync drawer dropdown
    const sel = document.getElementById('wlsRadarStationSelect');
    if (sel) sel.value = stKey;

    // Draw range rings for this station
    updateRangeRings();

    // If studio is open, update studio
    if (state.studioModalOpen) {
      updateStudioContent();
    }
  }

  function openStation3DExplorer(stKey) {
    if (!STATIONS[stKey]) return;
    selectStationFromMap(stKey);
    const st = STATIONS[stKey];

    // Compute square bounding box circumscribing radar surveillance range R
    const rangeKm = st.range || 250;
    const dLat = rangeKm / 111.0;
    const dLon = rangeKm / (111.0 * Math.cos(st.lat * Math.PI / 180));
    const minLat = st.lat - dLat;
    const maxLat = st.lat + dLat;
    const minLon = st.lon - dLon;
    const maxLon = st.lon + dLon;
    const widthKm = Math.round(rangeKm * 2);
    const heightKm = Math.round(rangeKm * 2);

    const bbox = {
      minLat,
      maxLat,
      minLon,
      maxLon,
      centerLat: st.lat,
      centerLon: st.lon,
      widthKm,
      heightKm,
      stationName: st.name
    };

    const map = getMap();
    if (map) {
      // Close open marker popup
      try { map.closePopup(); } catch (e) {}

      // Draw or update 3D area selection rectangle on map
      if (window.Atmospheric3D) {
        if (window.Atmospheric3D.currentDrawRect) {
          try { map.removeLayer(window.Atmospheric3D.currentDrawRect); } catch (e) {}
        }
        window.Atmospheric3D.map = map;
        window.Atmospheric3D.selectedBBox = bbox;
        window.Atmospheric3D.currentDrawRect = L.rectangle([[minLat, minLon], [maxLat, maxLon]], {
          color: '#38bdf8',
          weight: 2,
          dashArray: '5, 5',
          fillColor: '#0284c7',
          fillOpacity: 0.15
        }).addTo(map);

        window.Atmospheric3D.currentDrawRect.on('click', () => {
          window.Atmospheric3D.openWithBBox(bbox);
        });
      }

      // Smooth pan and zoom into the radar coverage bounding box
      map.flyToBounds([[minLat, minLon], [maxLat, maxLon]], {
        padding: [25, 25],
        maxZoom: 9,
        duration: 0.8
      });
    }

    // Launch 3D Area Explorer modal with computed bounding box
    if (window.Atmospheric3D && typeof window.Atmospheric3D.openWithBBox === 'function') {
      window.Atmospheric3D.openWithBBox(bbox);
      notify(`🧊 3D Explorer: ${st.name} (${widthKm}×${heightKm} km)`);
    } else if (window.Atmospheric3D && typeof window.Atmospheric3D.open === 'function') {
      window.Atmospheric3D.open();
    } else {
      notify(`📡 ${st.name} — 3D Area Selected (${widthKm}×${heightKm} km)`);
    }
  }

  let activeMapEchoLayer = null;
  let activeEchoStation = null;

  async function toggleMapEchoLayer(stKey) {
    const map = getMap();
    if (!map) {
      console.warn('[IMDRadar] Leaflet map instance not found.');
      return;
    }

    // Toggle off if clicking same station
    if (activeMapEchoLayer && activeEchoStation === stKey) {
      map.removeLayer(activeMapEchoLayer);
      activeMapEchoLayer = null;
      activeEchoStation = null;
      const btn = document.getElementById(`btnMapEchoes_${stKey}`);
      if (btn) {
        btn.innerHTML = `<i class="fas fa-map-marked-alt"></i> Plot Geo-Echoes on Map`;
        btn.classList.remove('active');
      }
      notify('Radar echo layer hidden.');
      return;
    }

    if (activeMapEchoLayer) {
      map.removeLayer(activeMapEchoLayer);
      activeMapEchoLayer = null;
      activeEchoStation = null;
    }

    const btn = document.getElementById(`btnMapEchoes_${stKey}`);
    if (btn) btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Loading Echoes...`;

    try {
      const resp = await fetch(`api/get_radar_3d_isosurface.php?action=voxels&station=${stKey}&min_dbz=12`);
      const data = await resp.json();

      if (!data || !data.voxels || data.voxels.length === 0) {
        if (btn) btn.innerHTML = `<i class="fas fa-sun"></i> Clear Sky (No Echoes)`;
        notify(`No precipitation echoes detected around ${stKey.toUpperCase()}.`);
        setTimeout(() => {
          if (btn) btn.innerHTML = `<i class="fas fa-map-marked-alt"></i> Plot Geo-Echoes on Map`;
        }, 3000);
        return;
      }

      // Exact 15-Bin IMD Calibrated Colormap matching official IMD radar legend
      function getImd15Color(dbz) {
        const val = Number(dbz);
        if (val < 20.0) return 'rgba(0,0,0,0)';
        if (val < 22.7) return '#2a0082'; // Deep Indigo
        if (val < 25.3) return '#1700cb'; // Dark Blue
        if (val < 28.0) return '#0024e4'; // Royal Blue
        if (val < 30.7) return '#0063fc'; // Medium Blue
        if (val < 33.3) return '#0096fc'; // Dodger Blue
        if (val < 36.0) return '#00c5fb'; // Sky Blue
        if (val < 38.7) return '#63fbff'; // Bright Cyan
        if (val < 41.3) return '#ffffcd'; // Pale Cream / White
        if (val < 44.0) return '#ffff99'; // Light Yellow
        if (val < 46.7) return '#ffff00'; // Pure Yellow
        if (val < 49.3) return '#ffcb00'; // Amber
        if (val < 52.0) return '#ff8000'; // Deep Orange
        if (val < 54.7) return '#ff4000'; // Red-Orange
        if (val < 57.3) return '#cb0000'; // Pure Red
        return '#930030';                 // Crimson Magenta (>= 57.3)
      }

      const group = L.layerGroup();

      // 1. Continuous Georeferenced Radar Raster Layer (Exact 100% Match to Official Radar Studio)
      if (data.image_url && data.bounds) {
        const radarImg = L.imageOverlay(data.image_url, data.bounds, {
          opacity: 0.90,
          interactive: true,
          className: 'radar-geo-echo-layer',
          zIndex: 420
        });
        group.addLayer(radarImg);

        // Interactive Click Inspector on the continuous radar overlay
        radarImg.on('click', (e) => {
          if (!data.voxels || data.voxels.length === 0) return;
          const clickLat = e.latlng.lat;
          const clickLon = e.latlng.lng;
          let nearest = null;
          let minDist = Infinity;
          for (let i = 0; i < data.voxels.length; i++) {
            const v = data.voxels[i];
            const d = Math.hypot(v.lat - clickLat, v.lon - clickLon);
            if (d < minDist) {
              minDist = d;
              nearest = v;
            }
          }
          if (nearest && minDist < 0.20) { // within ~20 km of an echo
            const col = nearest.color || getImd15Color(nearest.dbz);
            L.popup()
              .setLatLng([nearest.lat, nearest.lon])
              .setContent(`
                <div style="font-size:12px; font-family:sans-serif; color:#0f172a; line-height:1.45; min-width:170px;">
                  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:5px; border-bottom:1px solid #cbd5e1; padding-bottom:3px;">
                    <b style="color:#0284c7; text-transform:uppercase;">${(data.station && data.station.name) || stKey.toUpperCase()}</b>
                    <span style="font-size:10px; background:#e0f2fe; color:#0369a1; padding:1px 5px; border-radius:3px; font-weight:600;">Geo-Echo</span>
                  </div>
                  <div>Reflectivity: <b style="color:${col}; font-size:13px;">${nearest.dbz} dBZ</b></div>
                  <div>Convective: <b style="color:#334155; text-transform:capitalize;">${nearest.cat || 'Precipitation'}</b></div>
                  <div>Altitude: <b>${nearest.alt_km} km AGL</b></div>
                  <div style="font-size:10px; color:#64748b; margin-top:3px;">Coord: ${nearest.lat.toFixed(4)}°N, ${nearest.lon.toFixed(4)}°E</div>
                </div>
              `)
              .openOn(map);
          }
        });

        // 250 km surveillance boundary range ring
        const stLat = (data.station && data.station.lat) || 0;
        const stLon = (data.station && data.station.lon) || 0;
        if (stLat && stLon) {
          const rngCircle = L.circle([stLat, stLon], {
            radius: 250000,
            color: '#ef4444',
            weight: 1.2,
            dashArray: '5, 5',
            fill: false,
            interactive: false
          });
          group.addLayer(rngCircle);
        }
      } else {
        // Fallback: seamless canvas/circle dots without white borders
        const step = data.voxels.length > 3000 ? Math.ceil(data.voxels.length / 3000) : 1;
        for (let i = 0; i < data.voxels.length; i += step) {
          const v = data.voxels[i];
          const col = v.color || getImd15Color(v.dbz);
          const cm = L.circleMarker([v.lat, v.lon], {
            radius: 3.5,
            fillColor: col,
            fillOpacity: 0.85,
            stroke: false
          });
          cm.bindPopup(`
            <div style="font-size:11px; font-family:sans-serif; color:#0f172a; line-height:1.4;">
              <b style="color:#0284c7;">IMD DWR Geo-Echo</b><br>
              Reflectivity: <b style="color:${col}; font-weight:bold;">${v.dbz} dBZ</b><br>
              Altitude: <b>${v.alt_km} km AGL</b><br>
              Coordinates: <b>${v.lat.toFixed(4)}°N, ${v.lon.toFixed(4)}°E</b>
            </div>
          `);
          group.addLayer(cm);
        }
      }

      group.addTo(map);
      activeMapEchoLayer = group;
      activeEchoStation = stKey;

      if (btn) {
        btn.innerHTML = `<i class="fas fa-eye-slash"></i> Hide Echoes (${data.voxels.length} pts)`;
        btn.classList.add('active');
      }
      notify(`Plotted ${data.voxels.length} radar echo points on 2D map.`);
    } catch (err) {
      console.error('[IMDRadar] Failed to plot radar echoes on map:', err);
      if (btn) btn.innerHTML = `<i class="fas fa-exclamation-triangle"></i> Error Loading`;
    }
  }

  function openStationRawProducts(stKey) {
    if (stKey) selectStationFromMap(stKey);

    // Ensure Weather Layers Drawer is open
    const drawer = document.getElementById('weatherLayersDrawer');
    if (drawer && !drawer.classList.contains('open')) {
      if (typeof window.toggleWeatherLayersDrawer === 'function') {
        window.toggleWeatherLayersDrawer();
      } else {
        drawer.classList.add('open');
      }
    }

    // Scroll smoothly to raw radar products section
    const imdBox = document.getElementById('wlsImdBox');
    if (imdBox) {
      imdBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      imdBox.style.boxShadow = '0 0 20px rgba(56, 189, 248, 0.7)';
      setTimeout(() => { imdBox.style.boxShadow = ''; }, 2200);
    }

    notify(`📡 Selected ${STATIONS[stKey]?.name || stKey} — Raw Products Ready`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Leaflet Map Overlay Logic
  // ═══════════════════════════════════════════════════════════════════════

  function renderOverlay() {
    renderAllRadarStations();
    updateRangeRings();

    // When IMD source is selected for map overlay, activate the live IMD NOVA tracking engine
    if (window.NOVATracking && typeof window.NOVATracking.activate === 'function') {
      window.NOVATracking.activate();
    }
    updateUI();
  }

  function removeOverlay() {
    removeAllRadarStations();
    removeRangeRings();

    // Deactivate IMD NOVA tracking overlay if active
    if (window.NOVATracking && typeof window.NOVATracking.deactivate === 'function') {
      window.NOVATracking.deactivate();
    }
    const map = getMap();
    if (state.overlayLayer && map) {
      try {
        map.removeLayer(state.overlayLayer);
      } catch (e) {}
      state.overlayLayer = null;
    }
    updateUI();
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Range Rings (50km, 100km, 150km, 200km, 250km)
  // ═══════════════════════════════════════════════════════════════════════

  function updateRangeRings() {
    const map = getMap();
    if (!map) return;

    removeRangeRings();

    if (!state.overlayEnabled || state.source !== 'imd' || !state.showRangeRings) {
      return;
    }

    const st = STATIONS[state.activeStation] || STATIONS.patna;
    const stCoords = [st.lat, st.lon];

    state.rangeRingsLayer = L.layerGroup();

    // Active station radar center marker
    state.centerMarker = L.circleMarker(stCoords, {
      radius: 6,
      fillColor: '#ef4444',
      color: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 0.9,
      zIndexOffset: 1000
    }).bindTooltip(`📡 <b>${st.name}</b><br>Lat: ${st.lat.toFixed(3)}° N, Lon: ${st.lon.toFixed(3)}° E`, {
      permanent: false,
      direction: 'top',
      className: 'radar-station-tooltip'
    });
    state.rangeRingsLayer.addLayer(state.centerMarker);

    // Concentric range rings up to station range with outer range boundary
    const maxRange = st.range || 250;
    const rings = [
      { km: 50,  color: '#38bdf8', dash: '3, 4', weight: 1.2 },
      { km: 100, color: '#38bdf8', dash: '4, 5', weight: 1.2 },
      { km: 150, color: '#0ea5e9', dash: '4, 5', weight: 1.2 },
      { km: 200, color: '#0284c7', dash: '4, 5', weight: 1.3 },
      { km: 250, color: '#3b82f6', dash: '5, 5', weight: 1.4, isOuter: (maxRange <= 250) }
    ];

    if (maxRange > 250) {
      rings.push(
        { km: 350, color: '#8b5cf6', dash: '5, 5', weight: 1.5 },
        { km: 450, color: '#ef4444', dash: '8, 8', weight: 2.4, isOuter: true }
      );
    }

    rings.forEach(r => {
      const circle = L.circle(stCoords, {
        radius: r.km * 1000,
        color: r.color,
        weight: r.weight,
        opacity: r.isOuter ? 0.95 : 0.65,
        fill: false,
        dashArray: r.dash,
        interactive: false
      });
      state.rangeRingsLayer.addLayer(circle);

      // Distance tag marker to the North
      const labelLat = stCoords[0] + (r.km / 111.0);
      const labelText = r.isOuter ? `RANGE ${r.km} KM` : `${r.km} km`;
      const labelMarker = L.marker([labelLat, stCoords[1]], {
        icon: L.divIcon({
          className: 'radar-ring-label',
          html: `<span style="${r.isOuter ? 'background:rgba(239,68,68,0.92); color:#fff; border-color:#fff; font-weight:900;' : ''}">${labelText}</span>`,
          iconSize: r.isOuter ? [96, 20] : [48, 16],
          iconAnchor: r.isOuter ? [48, 10] : [24, 8]
        }),
        interactive: false
      });
      state.rangeRingsLayer.addLayer(labelMarker);
    });

    state.rangeRingsLayer.addTo(map);
  }

  function removeRangeRings() {
    const map = getMap();
    if (state.rangeRingsLayer && map) {
      try {
        map.removeLayer(state.rangeRingsLayer);
      } catch (e) {}
      state.rangeRingsLayer = null;
    }
    state.centerMarker = null;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // RainViewer Global & All-India Tile Overlay Engine (2h Past + IR Cloud)
  // ═══════════════════════════════════════════════════════════════════════

  let rvHost = "https://tilecache.rainviewer.com";
  let rvPastFrames = [];
  let rvSatFrames = [];
  let rvRadarPath = null;
  let rvSatPath = null;
  let rvTileLayer = null;
  let rvImergPrecipLayer = null;
  let rvCloudTileLayer = null;
  let rvActiveFramePath = null;
  const rvRadarLayerPool = new Map(); // framePath -> L.tileLayer for zero-flicker 2h scrubbing
  const EMPTY_TILE_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  function ensureMosaicPanes(map) {
    if (!map) return;
    if (!map.getPane('rvCloudPane')) {
      const p = map.createPane('rvCloudPane');
      p.style.zIndex = 345;
      p.style.pointerEvents = 'none';
    }
    if (!map.getPane('rvPrecipSatPane')) {
      const pSat = map.createPane('rvPrecipSatPane');
      pSat.style.zIndex = 353;
      pSat.style.pointerEvents = 'none';
    }
    if (!map.getPane('rvRadarPane')) {
      const p2 = map.createPane('rvRadarPane');
      p2.style.zIndex = 356;
      p2.style.pointerEvents = 'none';
    }
  }

  function renderGlobalImergPrecipUnderlay(map) {
    if (!map || !state.globalMosaicEnabled || !state.globalRadarActive) {
      if (rvImergPrecipLayer && map) {
        try { if (map.hasLayer(rvImergPrecipLayer)) map.removeLayer(rvImergPrecipLayer); } catch (e) {}
      }
      rvImergPrecipLayer = null;
      return;
    }
    ensureMosaicPanes(map);
    const satPrecipOpacity = Math.min(0.88, Math.max(0.35, state.opacity * 0.78));
    if (!rvImergPrecipLayer) {
      rvImergPrecipLayer = L.tileLayer(
        'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
        {
          pane: 'rvPrecipSatPane',
          opacity: satPrecipOpacity,
          maxZoom: 18,
          maxNativeZoom: 6,
          noWrap: false,
          errorTileUrl: EMPTY_TILE_DATA_URL,
          attribution: 'NASA GPM IMERG Global Precipitation'
        }
      );
      rvImergPrecipLayer.addTo(map);
    } else {
      if (!map.hasLayer(rvImergPrecipLayer)) rvImergPrecipLayer.addTo(map);
      rvImergPrecipLayer.setOpacity(satPrecipOpacity);
    }
  }

  async function fetchRainViewerMeta() {
    try {
      const res = await fetch("https://api.rainviewer.com/public/weather-maps.json");
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.host) rvHost = data.host;
      if (data && data.radar && Array.isArray(data.radar.past) && data.radar.past.length > 0) {
        rvPastFrames = data.radar.past.slice();
        rvRadarPath = rvPastFrames[rvPastFrames.length - 1].path;
      }
      if (data && data.satellite && Array.isArray(data.satellite.infrared) && data.satellite.infrared.length > 0) {
        rvSatFrames = data.satellite.infrared.slice();
        rvSatPath = rvSatFrames[rvSatFrames.length - 1].path;
      } else {
        rvSatFrames = [];
        rvSatPath = null;
      }

      if (window.RainViewerPlayer && typeof window.RainViewerPlayer.onMetaUpdated === 'function') {
        window.RainViewerPlayer.onMetaUpdated(rvPastFrames, rvHost);
      }

      if (state.globalMosaicEnabled) {
        renderGlobalMosaic();
      }
    } catch (e) {
      console.warn('[IMDRadar] RainViewer metadata fetch failed:', e);
    }
  }

  function renderRadarFrameByPath(framePath) {
    const map = getMap();
    if (!map) return;
    ensureMosaicPanes(map);

    if (!state.globalMosaicEnabled || !state.globalRadarActive) {
      removeRadarMosaicLayers();
      return;
    }

    renderGlobalImergPrecipUnderlay(map);
    const targetPath = framePath || rvRadarPath;
    if (!targetPath) return;

    const scheme = state.rvColorScheme || 2;
    const url = `${rvHost}${targetPath}/256/{z}/{x}/{y}/${scheme}/1_1.png`;
    const poolKey = `${targetPath}_c${scheme}`;

    // Swap cleanly inside pooled layers for zero white flicker during 2h playback
    rvRadarLayerPool.forEach((lyr, key) => {
      if (key !== poolKey && map.hasLayer(lyr)) {
        lyr.setOpacity(0);
      }
    });

    if (rvRadarLayerPool.has(poolKey)) {
      const existing = rvRadarLayerPool.get(poolKey);
      if (!map.hasLayer(existing)) existing.addTo(map);
      existing.setOpacity(state.opacity);
      rvTileLayer = existing;
    } else {
      const layer = L.tileLayer(url, {
        pane: 'rvRadarPane',
        opacity: state.opacity,
        maxZoom: 18,
        maxNativeZoom: 7,
        noWrap: false,
        errorTileUrl: EMPTY_TILE_DATA_URL,
        attribution: 'RainViewer Global Precipitation Radar'
      });
      layer.addTo(map);
      rvRadarLayerPool.set(poolKey, layer);
      rvTileLayer = layer;

      // Keep pool bounded
      if (rvRadarLayerPool.size > 18) {
        const firstKey = rvRadarLayerPool.keys().next().value;
        if (firstKey && firstKey !== poolKey) {
          const old = rvRadarLayerPool.get(firstKey);
          try { if (map.hasLayer(old)) map.removeLayer(old); } catch (e) {}
          rvRadarLayerPool.delete(firstKey);
        }
      }
    }
    renderGlobalImergPrecipUnderlay(map);
    rvActiveFramePath = targetPath;
  }

  function prewarmRadarFrame(framePath) {
    const map = getMap();
    if (!map || !framePath || !state.globalMosaicEnabled || !state.globalRadarActive) return;
    ensureMosaicPanes(map);
    const scheme = state.rvColorScheme || 2;
    const poolKey = `${framePath}_c${scheme}`;
    if (rvRadarLayerPool.has(poolKey)) return;
    const url = `${rvHost}${framePath}/256/{z}/{x}/{y}/${scheme}/1_1.png`;
    const lyr = L.tileLayer(url, {
      pane: 'rvRadarPane',
      opacity: 0,
      maxZoom: 18,
      maxNativeZoom: 7,
      noWrap: false,
      errorTileUrl: EMPTY_TILE_DATA_URL,
      attribution: 'RainViewer Global Precipitation Radar'
    });
    lyr.addTo(map);
    rvRadarLayerPool.set(poolKey, lyr);
  }

  function createGlobalIRCanvasLayer(opacityVal) {
    const GlobalIRLayer = L.GridLayer.extend({
      createTile: function (coords, done) {
        const tile = document.createElement('canvas');
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const z = Math.min(6, Math.max(0, coords.z));
        const dim = 1 << z;
        if (coords.y < 0 || coords.y >= dim) {
          setTimeout(() => done(null, tile), 0);
          return tile;
        }
        const x = ((coords.x % dim) + dim) % dim;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = function () {
          if (!img.naturalWidth || !img.naturalHeight) {
            done(null, tile);
            return;
          }
          try {
            const ctx = tile.getContext('2d');
            ctx.drawImage(img, 0, 0, size.x, size.y);
            const imgData = ctx.getImageData(0, 0, size.x, size.y);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              if (lum <= 64) {
                d[i + 3] = 0;
              } else if (lum <= 145) {
                const t = (lum - 64) / 81;
                d[i] = 226;
                d[i + 1] = 236;
                d[i + 2] = 248;
                d[i + 3] = Math.round(t * 175);
              } else {
                const t = Math.min(1, (lum - 145) / 110);
                // Cold convective / frontal cloud tops enhanced slightly toward cool cyan-white
                d[i] = Math.round(248 - t * 38);
                d[i + 1] = Math.round(252 - t * 12);
                d[i + 2] = 255;
                d[i + 3] = Math.round(175 + t * 75);
              }
            }
            ctx.putImageData(imgData, 0, 0);
          } catch (err) {}
          done(null, tile);
        };
        img.onerror = function () {
          done(null, tile);
        };
        img.src = `api/get_imd_radar.php?action=realearth_globalir&z=${z}&x=${x}&y=${coords.y}`;
        return tile;
      }
    });
    return new GlobalIRLayer({
      pane: 'rvCloudPane',
      opacity: opacityVal,
      maxZoom: 18,
      maxNativeZoom: 6,
      noWrap: false,
      attribution: 'SSEC RealEarth Global IR Cloud Composite (-180 to +180)'
    });
  }

  function renderCloudSatelliteOverlay() {
    const map = getMap();
    if (!map) return;
    ensureMosaicPanes(map);
    removeCloudSatelliteOverlay();

    if (!state.globalMosaicEnabled || !state.globalCloudActive) return;

    if (rvSatPath) {
      rvCloudTileLayer = L.tileLayer(`${rvHost}${rvSatPath}/256/{z}/{x}/{y}/0/1_1.png`, {
        pane: 'rvCloudPane',
        opacity: state.cloudOpacity,
        maxZoom: 18,
        maxNativeZoom: 7,
        noWrap: false,
        errorTileUrl: EMPTY_TILE_DATA_URL,
        attribution: 'RainViewer Global IR Satellite'
      });
    } else {
      // Seamless 100% Planetary IR Clouds (-180..+180) with zero hemisphere cutoffs
      rvCloudTileLayer = createGlobalIRCanvasLayer(state.cloudOpacity);
    }
    rvCloudTileLayer.addTo(map);
  }

  function renderRainViewerOverlay(type = 'radar') {
    if (type === 'sat') {
      state.globalCloudActive = true;
      renderCloudSatelliteOverlay();
    } else if (type === 'both') {
      state.globalRadarActive = true;
      state.globalCloudActive = true;
      renderGlobalMosaic();
    } else {
      state.globalRadarActive = true;
      renderRadarFrameByPath(rvActiveFramePath || rvRadarPath);
    }
    updateUI();
  }

  function renderGlobalMosaic() {
    if (!state.globalMosaicEnabled) {
      removeRainViewerOverlay();
      return;
    }
    if (state.globalCloudActive) renderCloudSatelliteOverlay();
    else removeCloudSatelliteOverlay();

    if (state.globalRadarActive) renderRadarFrameByPath(rvActiveFramePath || rvRadarPath);
    else removeRadarMosaicLayers();

    updateUI();
  }

  function removeRadarMosaicLayers() {
    const map = getMap();
    rvRadarLayerPool.forEach(lyr => {
      try { if (map && map.hasLayer(lyr)) map.removeLayer(lyr); } catch (e) {}
    });
    rvRadarLayerPool.clear();
    if (rvTileLayer && map) {
      try { if (map.hasLayer(rvTileLayer)) map.removeLayer(rvTileLayer); } catch (e) {}
      rvTileLayer = null;
    }
    if (rvImergPrecipLayer && map) {
      try { if (map.hasLayer(rvImergPrecipLayer)) map.removeLayer(rvImergPrecipLayer); } catch (e) {}
      rvImergPrecipLayer = null;
    }
  }

  function removeCloudSatelliteOverlay() {
    const map = getMap();
    if (rvCloudTileLayer && map) {
      try { if (map.hasLayer(rvCloudTileLayer)) map.removeLayer(rvCloudTileLayer); } catch (e) {}
      rvCloudTileLayer = null;
    }
  }

  function removeRainViewerOverlay() {
    removeRadarMosaicLayers();
    removeCloudSatelliteOverlay();
  }

  function setGlobalMosaic(enable, silent) {
    const next = (typeof enable === 'boolean') ? enable : !state.globalMosaicEnabled;
    state.globalMosaicEnabled = next;

    if (next) {
      state.globalRadarActive = true;
      if (!rvPastFrames.length) {
        fetchRainViewerMeta();
      } else {
        renderGlobalMosaic();
      }
      if (window.RainViewerPlayer) {
        window.RainViewerPlayer.syncVisibility(true);
      }
      if (!silent) notify('📡 All-India Live Radar Mosaic Enabled');
    } else {
      if (window.RainViewerPlayer) {
        window.RainViewerPlayer.stopPlay();
        window.RainViewerPlayer.syncVisibility(false);
      }
      removeRainViewerOverlay();
      if (!silent) notify('📡 All-India Live Radar Mosaic Disabled');
    }

    updateUI();
  }

  function toggleGlobalSubLayer(kind) {
    if (!state.globalMosaicEnabled) {
      state.globalMosaicEnabled = true;
      state.globalRadarActive = (kind === 'radar');
      state.globalCloudActive = (kind === 'sat');
    } else if (kind === 'radar') {
      state.globalRadarActive = !state.globalRadarActive;
    } else if (kind === 'sat') {
      state.globalCloudActive = !state.globalCloudActive;
    }
    renderGlobalMosaic();
    if (window.RainViewerPlayer) window.RainViewerPlayer.syncVisibility(state.globalMosaicEnabled && state.globalRadarActive);
  }

  function setRvColorScheme(schemeId) {
    const s = parseInt(schemeId, 10);
    if (![2, 4, 6, 8].includes(s)) return;
    state.rvColorScheme = s;
    removeRadarMosaicLayers();
    if (state.globalMosaicEnabled && state.globalRadarActive) {
      renderRadarFrameByPath(rvActiveFramePath || rvRadarPath);
    }
    updateUI();
  }

  function setCloudOpacity(val) {
    const num = parseFloat(val);
    if (isNaN(num)) return;
    state.cloudOpacity = Math.max(0, Math.min(1, num));
    if (rvCloudTileLayer) rvCloudTileLayer.setOpacity(state.cloudOpacity);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Source & Product Controllers (Decoupled from Persistent Header Mosaic)
  // ═══════════════════════════════════════════════════════════════════════

  function setSource(src) {
    if (src !== 'imd' && src !== 'others') return;
    state.source = src;

    if (src === 'imd') {
      // Persistent header Global Mosaic stays ON unless user explicitly turns off top header switch!
      if (state.overlayEnabled) {
        renderOverlay();
      }
      const st = STATIONS[state.activeStation] || STATIONS.patna;
      notify(`🇮🇳 Active Radar Drawer: IMD ${st.name}`);
    } else {
      removeOverlay();
      if (state.globalMosaicEnabled) {
        renderGlobalMosaic();
      }
      notify('🌐 Active Radar Drawer: Global All-India Mosaic (RainViewer)');
    }

    updateUI();
  }

  function setProduct(code) {
    if (!PRODUCTS[code]) return;
    state.activeProduct = code;
    state.source = 'imd';

    // Directly open in high-definition Radar Studio window
    openStudio(code);
    updateUI();
  }

  function toggleOverlay(forceState) {
    const newState = (typeof forceState === 'boolean') ? forceState : !state.overlayEnabled;
    state.overlayEnabled = newState;

    if (state.source === 'imd') {
      if (newState) {
        renderOverlay();
        notify(`📡 IMD Radar (${PRODUCTS[state.activeProduct].shortTitle}) Activated`);
      } else {
        removeOverlay();
        notify('📡 IMD Station Overlay Deactivated');
      }
    } else if (newState) {
      // Ensure All-India Mosaic shows if Radar card toggled ON without overriding top-level off state
      if (!state.globalMosaicEnabled) setGlobalMosaic(true, true);
      renderGlobalMosaic();
      notify('📡 All-India Radar Mosaic (RainViewer) Active');
    } else {
      // Do NOT remove Persistent Header Mosaic when toggling off Priority Radar card unless top switch is turned off!
      removeOverlay();
    }

    updateUI();
  }

  function setOpacity(val) {
    const num = parseFloat(val);
    if (isNaN(num)) return;
    state.opacity = Math.max(0, Math.min(1, num));
    if (state.overlayLayer) {
      state.overlayLayer.setOpacity(state.opacity);
    }
    if (rvTileLayer) {
      rvTileLayer.setOpacity(state.opacity);
    }
    if (rvImergPrecipLayer) {
      rvImergPrecipLayer.setOpacity(Math.min(0.88, Math.max(0.35, state.opacity * 0.78)));
    }
    const sliders = document.querySelectorAll('.rsm-opacity-slider, #wlsRadarOpacitySlider');
    sliders.forEach(s => s.value = Math.round(state.opacity * 100));
  }

  function toggleRangeRings(forceState) {
    state.showRangeRings = (typeof forceState === 'boolean') ? forceState : !state.showRangeRings;
    updateRangeRings();
    updateUI();
  }

  // Auto Refresh Cycle
  function startAutoRefresh() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = setInterval(() => {
      if (state.overlayEnabled && state.source === 'imd') {
        renderOverlay();
      }
      if (state.globalMosaicEnabled) {
        fetchRainViewerMeta();
      }
    }, state.refreshIntervalMs);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Radar Studio / Inspector Modal Logic
  // ═══════════════════════════════════════════════════════════════════════

  function openStudio(initialProduct) {
    if (initialProduct && PRODUCTS[initialProduct]) {
      state.activeProduct = initialProduct;
    }

    let modal = document.getElementById('imdRadarStudioModal');
    if (!modal) {
      modal = createStudioModalElement();
      document.body.appendChild(modal);
    }

    if (state.activeProduct === 'ISOSURFACE_3D') {
      state.studioLayout = '3d';
    } else if (state.activeProduct === 'DASHBOARD_3COL') {
      state.studioLayout = 'dashboard';
    }

    updateStudioContent();
    modal.classList.add('open');
    state.studioModalOpen = true;
  }

  function closeStudio() {
    const modal = document.getElementById('imdRadarStudioModal');
    if (modal) {
      modal.classList.remove('open');
      if (modal.classList.contains('rsm-fullscreen')) {
        toggleFullscreen();
      }
    }
    state.studioModalOpen = false;
  }

  function createStudioModalElement() {
    const el = document.createElement('div');
    el.id = 'imdRadarStudioModal';
    el.className = 'imd-radar-studio-modal';

    el.innerHTML = `
      <div class="rsm-backdrop" onclick="IMDRadar.closeStudio()"></div>
      <div class="rsm-window">
        <!-- Header -->
        <div class="rsm-header">
          <div class="rsm-header-left">
            <button type="button" class="rsm-sidebar-toggle-btn" id="rsmSidebarToggleBtn" onclick="IMDRadar.toggleSidebar()" title="Toggle Sidebar (Expand Viewport to 100%)">
              <i class="fas fa-chevron-left"></i> <span id="rsmSidebarToggleText">Hide Sidebar</span>
            </button>
            <div class="rsm-badge"><span class="rsm-pulse"></span>LIVE DWR</div>
            <div class="rsm-title-group">
              <h3 class="rsm-title" id="rsmStationTitle">IMD Doppler Weather Radar Studio</h3>
              <p class="rsm-subtitle" id="rsmStationSubtitle">Official IMD Weather Surveillance &amp; Convective Nowcasting</p>
            </div>
            <!-- Layout Switcher Pills -->
            <div class="rsm-layout-pills">
              <button type="button" class="rsm-layout-pill active" id="rsmBtnLayoutSingle" onclick="IMDRadar.setStudioLayout('single')" title="Single Product View">
                <i class="fas fa-image"></i> 2D Product
              </button>
              <button type="button" class="rsm-layout-pill" id="rsmBtnLayout3D" onclick="IMDRadar.setStudioLayout('3d')" title="3D Isosurface View">
                <i class="fas fa-cube"></i> 3D Isosurface
              </button>
              <button type="button" class="rsm-layout-pill" id="rsmBtnLayoutDash" onclick="IMDRadar.setStudioLayout('dashboard')" title="3-Column Live Dashboard">
                <i class="fas fa-columns"></i> 3-Column Dashboard
              </button>
            </div>
          </div>
          <div class="rsm-header-right">
            <button class="rsm-head-btn" id="rsmFullscreenBtn" onclick="IMDRadar.toggleFullscreen()" title="Toggle Fullscreen Mode (100vw × 100vh)">
              <i class="fas fa-expand"></i> <span class="rsm-btn-text">Fullscreen</span>
            </button>
            <button class="rsm-head-btn" onclick="IMDRadar.refreshNow()" title="Fetch Latest IMD Scan">
              <i class="fas fa-sync-alt"></i> Refresh
            </button>
            <button class="rsm-head-btn rsm-close-btn" onclick="IMDRadar.closeStudio()" title="Close Studio">
              <i class="fas fa-times"></i>
            </button>
          </div>
        </div>

        <!-- Body -->
        <div class="rsm-body">
          <!-- Sidebar: Product List -->
          <div class="rsm-sidebar" id="rsmSidebar">
            <div class="rsm-side-section-title">STATIC PRODUCTS (LATEST SCAN)</div>
            <div class="rsm-prod-list" id="rsmStaticProdList"></div>

            <div class="rsm-side-section-title" style="margin-top:14px;">3-HOUR DYNAMIC ANIMATIONS</div>
            <div class="rsm-prod-list" id="rsmAnimProdList"></div>

            <div class="rsm-side-section-title" style="margin-top:14px;">3D VOLUMETRIC &amp; DASHBOARD</div>
            <div class="rsm-prod-list" id="rsm3DProdList"></div>

            <div class="rsm-side-info-card" id="rsmStationInfoCard" style="margin-top:14px;">
              <div class="rsm-info-row"><b>Radar Site:</b> <span id="rsmInfoSite">—</span></div>
              <div class="rsm-info-row"><b>Center:</b> <span id="rsmInfoCenter">—</span></div>
              <div class="rsm-info-row"><b>Band:</b> <span id="rsmInfoBand">—</span></div>
              <div class="rsm-info-row"><b>Max Range:</b> <span id="rsmInfoRange">250 km</span></div>
              <div class="rsm-info-row"><b>Update Cycle:</b> ~10 Minutes</div>
              <a id="rsmPortalLink" href="https://mausam.imd.gov.in/patna/index_radar.php?id=Patna" target="_blank" class="rsm-link-out">
                <i class="fas fa-external-link-alt"></i> IMD Radar Portal
              </a>
            </div>
          </div>

          <!-- Main Viewport -->
          <div class="rsm-viewport">
            <button type="button" class="rsm-floating-sidebar-btn" id="rsmFloatingSidebarBtn" onclick="IMDRadar.toggleSidebar()" title="Show Sidebar">
              <i class="fas fa-chevron-right"></i> <span>Show Sidebar</span>
            </button>
            <div class="rsm-view-toolbar">
              <div class="rsm-active-label" id="rsmActiveLabel">MAX (Z) — Maximum Reflectivity</div>
              <div class="rsm-tools">
                <!-- Dual-Mode Switcher: Static Scan vs Dynamic Loop -->
                <div class="rsm-dual-mode-pill" id="rsmDualModePill">
                  <button type="button" class="rsm-mode-btn active" id="rsmModeBtnStatic" onclick="IMDRadar.setProductMode('static')" title="Latest Static Scan">
                    <i class="fas fa-camera"></i> Static Scan
                  </button>
                  <button type="button" class="rsm-mode-btn" id="rsmModeBtnAnim" onclick="IMDRadar.setProductMode('anim')" title="3-Hour Dynamic Animation Loop">
                    <i class="fas fa-play-circle"></i> Dynamic Loop
                  </button>
                </div>
                <a id="rsmPortalToolBtn" href="https://mausam.imd.gov.in/patna/index_radar.php?id=Patna" target="_blank" class="rsm-tool-btn" title="Open Official IMD Radar Portal">
                  <i class="fas fa-external-link-alt"></i> IMD Portal
                </a>
                <button class="rsm-tool-btn" onclick="IMDRadar.zoomStudioImage(1.2)" title="Zoom In">
                  <i class="fas fa-search-plus"></i>
                </button>
                <button class="rsm-tool-btn" onclick="IMDRadar.zoomStudioImage(0.8)" title="Zoom Out">
                  <i class="fas fa-search-minus"></i>
                </button>
                <button class="rsm-tool-btn" onclick="IMDRadar.resetStudioZoom()" title="Reset Zoom">
                  <i class="fas fa-compress-arrows-alt"></i>
                </button>
                <a id="rsmDownloadBtn" class="rsm-tool-btn" href="#" target="_blank" download="imd_radar.gif" title="Download Full Res Product">
                  <i class="fas fa-download"></i>
                </a>
              </div>
            </div>

            <!-- Stage 1: Standard 2D Image Stage -->
            <div class="rsm-img-stage" id="rsmImgStage">
              <div class="rsm-spinner" id="rsmSpinner"><i class="fas fa-circle-notch fa-spin"></i> Loading radar product...</div>
              <img id="rsmMainImage" src="" alt="IMD Radar" onload="IMDRadar.onStudioImageLoad()" onerror="IMDRadar.onStudioImageError()" />
            </div>

            <!-- Stage 2: 3D Isosurface View (Matching Image 5) -->
            <div class="rsm-3d-stage" id="rsm3DStage" style="display:none;">
              <div class="rsm-3d-header">
                <div class="rsm-3d-title">
                  <i class="fas fa-cube" style="color:#38bdf8;"></i>
                  <span id="rsm3DStationTitle">3D ISOSURFACE VIEW</span>
                </div>
                <div class="rsm-3d-controls-row">
                  <div class="rsm-3d-mode-toggle">
                    <button type="button" class="rsm-3d-mode-btn active" id="rsmBtn3DModePng" onclick="IMDRadar.set3DDisplayMode('png')"><i class="fas fa-image"></i> High-Res 3D View</button>
                    <button type="button" class="rsm-3d-mode-btn" id="rsmBtn3DModeOrbit" onclick="IMDRadar.set3DDisplayMode('orbit')"><i class="fas fa-sync"></i> Interactive 3D Orbit</button>
                  </div>
                  <div class="rsm-3d-subtitle">2 dBZ Isosurfaces (20–64 dBZ) • SE Oblique View</div>
                </div>
              </div>
              <div class="rsm-3d-canvas-wrap">
                <div class="rsm-spinner" id="rsm3DSpinner" style="display:none;"><i class="fas fa-circle-notch fa-spin"></i> Loading Volumetric 3D Isosurface...</div>
                <img id="rsm3DImage" src="" alt="3D Isosurface View" onload="IMDRadar.onStudio3DLoad()" onerror="IMDRadar.onStudio3DError()" />
                <div id="rsm3DFallbackBox" style="display:none; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:32px; gap:12px; background:rgba(15,23,42,0.85); border:1px solid rgba(56,189,248,0.28); border-radius:14px; backdrop-filter:blur(12px); max-width:440px;">
                  <i class="fas fa-cubes" style="font-size:38px; color:#38bdf8;"></i>
                  <h4 style="margin:0; font-size:15px; color:#f8fafc;">3D Isosurface Snapshot Unavailable</h4>
                  <p style="margin:0; font-size:12px; color:#94a3b8; line-height:1.5;">You can launch the live Interactive 3D WebGL Orbit viewer directly in your browser or retry loading the radar scan.</p>
                  <div style="display:flex; gap:10px; margin-top:6px;">
                    <button type="button" class="rsm-head-btn active" onclick="IMDRadar.set3DDisplayMode('orbit')" style="padding:7px 14px; font-size:12px;"><i class="fas fa-cube"></i> Launch Interactive 3D Orbit</button>
                    <button type="button" class="rsm-head-btn" onclick="IMDRadar.loadStudio3DView()" style="padding:7px 14px; font-size:12px;"><i class="fas fa-sync-alt"></i> Retry</button>
                  </div>
                </div>
                <iframe id="rsm3DFrame" src="" style="display:none; width:100%; height:100%; border:none; border-radius:8px;" allowfullscreen></iframe>
              </div>
              <div class="rsm-3d-footer-info">
                <span id="rsm3DFooterStats">Radar: Met Centre Patna • dBZ scale: data-driven [0–42] • Extents: X[-250,250] Y[-250,250] Z[0.0,15.0] km • District boundaries on ground plane</span>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="rsm-head-btn" onclick="IMDRadar.zoom3DImage(1.2)" style="padding:3px 8px; font-size:10px;"><i class="fas fa-search-plus"></i></button>
                  <button type="button" class="rsm-head-btn" onclick="IMDRadar.zoom3DImage(0.8)" style="padding:3px 8px; font-size:10px;"><i class="fas fa-search-minus"></i></button>
                  <button type="button" class="rsm-head-btn" onclick="IMDRadar.reset3DZoom()" style="padding:3px 8px; font-size:10px;"><i class="fas fa-compress-arrows-alt"></i></button>
                </div>
              </div>
            </div>

            <!-- Stage 3: 3-Column Live Dashboard (Expanded & High-Res) -->
            <div class="rsm-dash-stage" id="rsmDashStage" style="display:none;">
              <div class="rsm-dash-topbar">
                <h4><i class="fas fa-bolt" style="color:#f59e0b;"></i> Live Radar Dashboard — Multi-Product Matrix</h4>
                <span class="rsm-badge"><span class="rsm-pulse"></span> Auto-refresh: 60s</span>
              </div>

              <div class="rsm-dash-grid">
                <!-- Col 1: Reflectivity (Static / Loop Switchable) -->
                <div class="rsm-dash-card">
                  <div class="rsm-dash-card-header">
                    <div class="rsm-dash-card-title" id="rsmDashTitle2D">MAX(Z) Reflectivity</div>
                    <div class="rsm-card-pill-group">
                      <button type="button" class="rsm-card-pill-btn active" id="rsmCol1BtnStatic" onclick="IMDRadar.setDashboardCol1Mode('static')" title="Latest Static Scan">
                        <i class="fas fa-camera"></i> Static
                      </button>
                      <button type="button" class="rsm-card-pill-btn" id="rsmCol1BtnAnim" onclick="IMDRadar.setDashboardCol1Mode('anim')" title="Dynamic Loop">
                        <i class="fas fa-play"></i> Loop
                      </button>
                    </div>
                  </div>
                  <div class="rsm-dash-img-wrap" onclick="IMDRadar.openStudio(IMDRadar.state.dashCol1Mode === 'anim' ? 'ANIM_MAXZ' : 'MAXZ')" title="Click to open Full 2D View">
                    <img id="rsmDashImg2D" src="" alt="2D Reflectivity" />
                    <span class="rsm-dash-expand-hint"><i class="fas fa-expand"></i> Focus</span>
                  </div>
                </div>

                <!-- Col 2: Dynamic Storm Loop / Rain Rate (Multi-Option Switchable) -->
                <div class="rsm-dash-card">
                  <div class="rsm-dash-card-header">
                    <div class="rsm-dash-card-title" id="rsmDashTitleGif">Dynamic Loop</div>
                    <div class="rsm-card-pill-group">
                      <button type="button" class="rsm-card-pill-btn active" id="rsmCol2BtnMaxzLoop" onclick="IMDRadar.setDashboardCol2Mode('anim_maxz')" title="3-Hour MAX(Z) Storm Evolution Loop">
                        MAX(Z) Loop
                      </button>
                      <button type="button" class="rsm-card-pill-btn" id="rsmCol2BtnSriLoop" onclick="IMDRadar.setDashboardCol2Mode('anim_sri')" title="3-Hour SRI Rain Intensity Loop">
                        SRI Loop
                      </button>
                      <button type="button" class="rsm-card-pill-btn" id="rsmCol2BtnSriStatic" onclick="IMDRadar.setDashboardCol2Mode('sri_static')" title="Static SRI Rain Rate">
                        SRI Static
                      </button>
                    </div>
                  </div>
                  <div class="rsm-dash-img-wrap" onclick="IMDRadar.openDashboardCol2Focus()" title="Click to open Focus View">
                    <img id="rsmDashImgGif" src="" alt="Animation Loop" />
                    <span class="rsm-dash-expand-hint"><i class="fas fa-expand"></i> Focus</span>
                  </div>
                </div>

                <!-- Col 3: 3D Isosurface View -->
                <div class="rsm-dash-card">
                  <div class="rsm-dash-card-header">
                    <div class="rsm-dash-card-title" id="rsmDashTitle3D">3D Isosurface View</div>
                    <div class="rsm-card-pill-group">
                      <button type="button" class="rsm-card-pill-btn active" onclick="IMDRadar.setStudioLayout('3d')" title="Open 3D Orbit View">
                        <i class="fas fa-cube"></i> 3D Studio
                      </button>
                    </div>
                  </div>
                  <div class="rsm-dash-img-wrap" onclick="IMDRadar.setStudioLayout('3d')" title="Click to open Full 3D Isosurface View">
                    <img id="rsmDashImg3D" src="" alt="3D Isosurface View" />
                    <span class="rsm-dash-expand-hint"><i class="fas fa-expand"></i> Focus</span>
                  </div>
                </div>
              </div>

              <!-- Intelligence Analysis Summary Card -->
              <div class="rsm-intel-card">
                <div class="rsm-intel-hdr">
                  <div class="rsm-intel-hdr-left">
                    <i class="fas fa-cloud-sun-rain"></i>
                    <span>Intelligence Analysis &amp; Nowcast Diagnostics</span>
                  </div>
                  <div class="rsm-intel-stats">
                    <span>Total Scans Today: <b id="rsmIntelTotal">--</b></span>
                    <span>Convective Weather: <b id="rsmIntelWeather" style="color:#ef4444;">--</b></span>
                    <span>Clear Skies: <b id="rsmIntelClear" style="color:#22c55e;">--</b></span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Meteorological Color Scales Legend -->
            <div class="rsm-legend-bar" id="rsmLegendBar">
              <div class="rsm-legend-title" id="rsmLegendTitle">Reflectivity Scale (dBZ)</div>
              <div class="rsm-legend-gradient" id="rsmLegendGrad"></div>
              <div class="rsm-legend-labels" id="rsmLegendLabels">
                <span>0 dBZ</span>
                <span>15 (Light Rain)</span>
                <span>30 (Moderate)</span>
                <span>45 (Heavy Convective)</span>
                <span>55 (Hail / Severe)</span>
                <span>65+ dBZ</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    return el;
  }

  let _studioZoom = 1;
  let _studio3DZoom = 1;

  function setStudioLayout(mode) {
    state.studioLayout = mode; // 'single', '3d', 'dashboard'

    // Update layout buttons
    const btnSingle = document.getElementById('rsmBtnLayoutSingle');
    const btn3D = document.getElementById('rsmBtnLayout3D');
    const btnDash = document.getElementById('rsmBtnLayoutDash');

    if (btnSingle) btnSingle.classList.toggle('active', mode === 'single');
    if (btn3D) btn3D.classList.toggle('active', mode === '3d');
    if (btnDash) btnDash.classList.toggle('active', mode === 'dashboard');

    const stage2D = document.getElementById('rsmImgStage');
    const stage3D = document.getElementById('rsm3DStage');
    const stageDash = document.getElementById('rsmDashStage');
    const legendBar = document.getElementById('rsmLegendBar');

    if (mode === '3d') {
      if (stage2D) stage2D.style.display = 'none';
      if (stageDash) stageDash.style.display = 'none';
      if (stage3D) stage3D.style.display = 'flex';
      if (legendBar) legendBar.style.display = 'flex';
      state.activeProduct = 'ISOSURFACE_3D';
      loadStudio3DView();
    } else if (mode === 'dashboard') {
      if (stage2D) stage2D.style.display = 'none';
      if (stage3D) stage3D.style.display = 'none';
      if (stageDash) stageDash.style.display = 'flex';
      if (legendBar) legendBar.style.display = 'none';
      state.activeProduct = 'DASHBOARD_3COL';
      loadStudioDashboard();
    } else {
      if (stage3D) stage3D.style.display = 'none';
      if (stageDash) stageDash.style.display = 'none';
      if (stage2D) stage2D.style.display = 'flex';
      if (legendBar) legendBar.style.display = 'flex';
      if (state.activeProduct === 'ISOSURFACE_3D' || state.activeProduct === 'DASHBOARD_3COL') {
        state.activeProduct = 'MAXZ';
      }
      updateStudioContent();
    }
  }

  function loadStudio3DView() {
    const st = STATIONS[state.activeStation] || STATIONS.patna;
    const img3D = document.getElementById('rsm3DImage');
    const title3D = document.getElementById('rsm3DStationTitle');
    const meta3D = document.getElementById('rsm3DFooterStats');
    const dlBtn = document.getElementById('rsmDownloadBtn');
    const spinner = document.getElementById('rsm3DSpinner');
    const frame3D = document.getElementById('rsm3DFrame');
    const fallbackBox = document.getElementById('rsm3DFallbackBox');

    if (title3D) {
      title3D.textContent = `${st.name} — 3D ISOSURFACE VIEW`;
    }

    const cb = Date.now();
    const url = `api/get_radar_3d_isosurface.php?action=image&type=3d&station=${state.activeStation}&t=${cb}`;

    if (fallbackBox) fallbackBox.style.display = 'none';
    if (spinner) spinner.style.display = 'flex';
    if (img3D) {
      if (!frame3D || frame3D.style.display === 'none') {
        img3D.style.display = 'block';
      }
      img3D.style.opacity = '0.35';
      img3D.src = url;
    }
    if (frame3D && frame3D.style.display !== 'none') {
      frame3D.src = `api/get_radar_3d_isosurface.php?action=3d_html&station=${state.activeStation}&t=${cb}`;
    }
    if (dlBtn) {
      dlBtn.href = url;
      dlBtn.download = `3d_isosurface_${state.activeStation}.png`;
    }

    if (meta3D) {
      meta3D.innerHTML = `Radar: ${st.name} (${st.lat.toFixed(4)}°N, ${st.lon.toFixed(4)}°E) &bull; Band: ${st.band}-Band &bull; Range: ${st.range || 250} km &bull; Height: 0–14 km &bull; Dynamic Volumetric Cores`;
    }

    const prod = PRODUCTS.ISOSURFACE_3D;
    const labelEl = document.getElementById('rsmActiveLabel');
    if (labelEl) {
      labelEl.innerHTML = `<b>${prod.title}</b> <span class="rsm-type-tag">${prod.type}</span>`;
    }
    updateStudioLegend(prod);
  }

  function toggleFullscreen() {
    const modal = document.getElementById('imdRadarStudioModal');
    if (!modal) return;
    const isFs = modal.classList.toggle('rsm-fullscreen');
    state.isFullscreen = isFs;

    const btn = document.getElementById('rsmFullscreenBtn');
    if (btn) {
      btn.innerHTML = isFs
        ? `<i class="fas fa-compress"></i> <span class="rsm-btn-text">Exit Fullscreen</span>`
        : `<i class="fas fa-expand"></i> <span class="rsm-btn-text">Fullscreen</span>`;
    }

    if (isFs) {
      if (modal.requestFullscreen) {
        modal.requestFullscreen().catch(() => {});
      } else if (document.documentElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } else {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  }

  function toggleSidebar() {
    const win = document.querySelector('.rsm-window');
    if (!win) return;
    const isCollapsed = win.classList.toggle('rsm-sidebar-collapsed');
    state.isSidebarCollapsed = isCollapsed;

    const toggleBtn = document.getElementById('rsmSidebarToggleBtn');
    const toggleText = document.getElementById('rsmSidebarToggleText');
    if (toggleBtn) {
      toggleBtn.classList.toggle('active', isCollapsed);
      if (toggleText) toggleText.textContent = isCollapsed ? 'Show Sidebar' : 'Hide Sidebar';
      const icon = toggleBtn.querySelector('i');
      if (icon) icon.className = isCollapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
    }

    const floatBtn = document.getElementById('rsmFloatingSidebarBtn');
    if (floatBtn) {
      floatBtn.style.display = isCollapsed ? 'flex' : 'none';
    }
  }

  function setProductMode(mode) {
    state.productMode = mode;
    const btnStatic = document.getElementById('rsmModeBtnStatic');
    const btnAnim = document.getElementById('rsmModeBtnAnim');
    if (btnStatic) btnStatic.classList.toggle('active', mode === 'static');
    if (btnAnim) btnAnim.classList.toggle('active', mode === 'anim');

    if (mode === 'anim') {
      if (state.activeProduct === 'MAXZ' || state.activeProduct === 'PPI' || state.activeProduct === 'PPZ') {
        state.activeProduct = 'ANIM_MAXZ';
      } else if (state.activeProduct === 'SRI' || state.activeProduct === 'PAC') {
        state.activeProduct = 'ANIM_SRI';
      }
    } else {
      if (state.activeProduct === 'ANIM_MAXZ') {
        state.activeProduct = 'MAXZ';
      } else if (state.activeProduct === 'ANIM_SRI') {
        state.activeProduct = 'SRI';
      }
    }
    updateStudioContent();
  }

  function setDashboardCol1Mode(mode) {
    state.dashCol1Mode = mode;
    loadStudioDashboard();
  }

  function setDashboardCol2Mode(mode) {
    state.dashCol2Mode = mode;
    loadStudioDashboard();
  }

  function openDashboardCol2Focus() {
    let target = 'ANIM_MAXZ';
    if (state.dashCol2Mode === 'anim_sri') target = 'ANIM_SRI';
    else if (state.dashCol2Mode === 'sri_static') target = 'SRI';
    openStudio(target);
  }

  // Handle ESC or native fullscreen change
  document.addEventListener('fullscreenchange', () => {
    const modal = document.getElementById('imdRadarStudioModal');
    if (!modal) return;
    if (!document.fullscreenElement && modal.classList.contains('rsm-fullscreen')) {
      modal.classList.remove('rsm-fullscreen');
      state.isFullscreen = false;
      const btn = document.getElementById('rsmFullscreenBtn');
      if (btn) {
        btn.innerHTML = `<i class="fas fa-expand"></i> <span class="rsm-btn-text">Fullscreen</span>`;
      }
    }
  });

  function loadStudioDashboard() {
    const cb = Date.now();
    const st = STATIONS[state.activeStation] || STATIONS.patna;

    const img2D = document.getElementById('rsmDashImg2D');
    const imgGif = document.getElementById('rsmDashImgGif');
    const img3D = document.getElementById('rsmDashImg3D');
    const title2D = document.getElementById('rsmDashTitle2D');
    const titleGif = document.getElementById('rsmDashTitleGif');
    const title3D = document.getElementById('rsmDashTitle3D');

    // Sync Col 1 Pill Buttons
    const col1BtnStatic = document.getElementById('rsmCol1BtnStatic');
    const col1BtnAnim = document.getElementById('rsmCol1BtnAnim');
    if (col1BtnStatic) col1BtnStatic.classList.toggle('active', state.dashCol1Mode === 'static');
    if (col1BtnAnim) col1BtnAnim.classList.toggle('active', state.dashCol1Mode === 'anim');

    // Sync Col 2 Pill Buttons
    const col2BtnMaxz = document.getElementById('rsmCol2BtnMaxzLoop');
    const col2BtnSriLoop = document.getElementById('rsmCol2BtnSriLoop');
    const col2BtnSriStatic = document.getElementById('rsmCol2BtnSriStatic');
    if (col2BtnMaxz) col2BtnMaxz.classList.toggle('active', state.dashCol2Mode === 'anim_maxz');
    if (col2BtnSriLoop) col2BtnSriLoop.classList.toggle('active', state.dashCol2Mode === 'anim_sri');
    if (col2BtnSriStatic) col2BtnSriStatic.classList.toggle('active', state.dashCol2Mode === 'sri_static');

    // Col 1 Source (Static Reflectivity vs Storm Loop)
    const col1Prod = state.dashCol1Mode === 'anim' ? 'ANIM_MAXZ' : 'MAXZ';
    if (title2D) title2D.textContent = `${st.name} — MAX(Z) ${state.dashCol1Mode === 'anim' ? 'Dynamic Storm Loop' : 'Reflectivity'}`;
    if (img2D) img2D.src = `api/get_imd_radar.php?station=${state.activeStation}&product=${col1Prod}&t=${cb}`;

    // Col 2 Source (Dynamic Storm Loop / Rain Rate)
    let col2Prod = 'ANIM_MAXZ';
    let col2Label = '3-Hour MAX(Z) Storm Loop';
    if (state.dashCol2Mode === 'anim_sri') {
      col2Prod = 'ANIM_SRI';
      col2Label = '3-Hour SRI Rain Rate Loop';
    } else if (state.dashCol2Mode === 'sri_static') {
      col2Prod = 'SRI';
      col2Label = 'Surface Rain Rate (SRI Static)';
    }
    if (titleGif) titleGif.textContent = `${st.name} — ${col2Label}`;
    if (imgGif) imgGif.src = `api/get_imd_radar.php?station=${state.activeStation}&product=${col2Prod}&t=${cb}`;

    // Col 3 Source (3D Isosurface View)
    if (title3D) title3D.textContent = `${st.name} — 3D Isosurface View`;
    if (img3D) img3D.src = `api/get_radar_3d_isosurface.php?action=image&type=3d&station=${state.activeStation}&t=${cb}`;

    // Fetch and display intelligence analysis
    fetch(`api/get_radar_3d_isosurface.php?action=latest&station=${state.activeStation}`)
      .then(res => res.json())
      .then(data => {
        if (!data || data.status !== 'success') return;
        const sum = data.ai_analysis?.daily_summary;
        const totalEl = document.getElementById('rsmIntelTotal');
        const weatherEl = document.getElementById('rsmIntelWeather');
        const clearEl = document.getElementById('rsmIntelClear');

        if (sum) {
          if (totalEl) totalEl.textContent = sum.total_scans ?? '--';
          if (weatherEl) weatherEl.textContent = sum.weather_detected ?? '--';
          if (clearEl) clearEl.textContent = sum.clear_skies ?? '--';
        }
      })
      .catch(e => console.warn('[IMDRadar] Dashboard intelligence fetch failed:', e));

    const prod = PRODUCTS.DASHBOARD_3COL;
    const labelEl = document.getElementById('rsmActiveLabel');
    if (labelEl) {
      labelEl.innerHTML = `<b>${prod.title}</b> <span class="rsm-type-tag">${prod.type}</span>`;
    }
  }

  function onStudio3DLoad() {
    reset3DZoom();
    const spinner = document.getElementById('rsm3DSpinner');
    if (spinner) spinner.style.display = 'none';
    const fallbackBox = document.getElementById('rsm3DFallbackBox');
    if (fallbackBox) fallbackBox.style.display = 'none';
    const img = document.getElementById('rsm3DImage');
    if (img) {
      img.style.display = 'block';
      img.style.opacity = '1';
    }
  }

  function onStudio3DError() {
    const spinner = document.getElementById('rsm3DSpinner');
    if (spinner) spinner.style.display = 'none';
    const img = document.getElementById('rsm3DImage');
    if (img) {
      img.style.display = 'none';
    }
    const fallbackBox = document.getElementById('rsm3DFallbackBox');
    if (fallbackBox) {
      fallbackBox.style.display = 'flex';
    }
  }

  function set3DDisplayMode(mode) {
    const btnPng = document.getElementById('rsmBtn3DModePng');
    const btnOrbit = document.getElementById('rsmBtn3DModeOrbit');
    const img3D = document.getElementById('rsm3DImage');
    const frame3D = document.getElementById('rsm3DFrame');
    const spinner = document.getElementById('rsm3DSpinner');
    const fallbackBox = document.getElementById('rsm3DFallbackBox');

    if (fallbackBox) fallbackBox.style.display = 'none';
    if (mode === 'orbit') {
      if (btnPng) btnPng.classList.remove('active');
      if (btnOrbit) btnOrbit.classList.add('active');
      if (img3D) img3D.style.display = 'none';
      if (frame3D) {
        frame3D.style.display = 'block';
        frame3D.src = `api/get_radar_3d_isosurface.php?action=3d_html&station=${state.activeStation}&t=${Date.now()}`;
      }
      if (spinner) spinner.style.display = 'none';
    } else {
      if (btnOrbit) btnOrbit.classList.remove('active');
      if (btnPng) btnPng.classList.add('active');
      if (frame3D) frame3D.style.display = 'none';
      if (img3D) {
        img3D.style.display = 'block';
        img3D.style.opacity = '1';
      }
    }
  }

  function zoom3DImage(factor) {
    const img = document.getElementById('rsm3DImage');
    if (!img) return;
    _studio3DZoom = Math.max(0.5, Math.min(3.5, _studio3DZoom * factor));
    img.style.transform = `scale(${_studio3DZoom})`;
  }

  function reset3DZoom() {
    _studio3DZoom = 1;
    const img = document.getElementById('rsm3DImage');
    if (img) img.style.transform = 'scale(1)';
  }

  function updateStudioContent() {
    const prod = PRODUCTS[state.activeProduct] || PRODUCTS.MAXZ;
    const st = STATIONS[state.activeStation] || STATIONS.patna;

    // Header station title
    const titleEl = document.getElementById('rsmStationTitle');
    const subtitleEl = document.getElementById('rsmStationSubtitle');
    if (titleEl) titleEl.textContent = `${st.name} — Doppler Weather Radar Studio`;
    if (subtitleEl) subtitleEl.textContent = `Official IMD Weather Surveillance & Convective Nowcasting`;

    // Active label with 1-click flip button
    const labelEl = document.getElementById('rsmActiveLabel');
    const isAnim = (prod.code === 'ANIM_MAXZ' || prod.code === 'ANIM_SRI');
    const flipTarget = isAnim ? (prod.code === 'ANIM_SRI' ? 'SRI' : 'MAXZ') : (prod.code === 'SRI' ? 'ANIM_SRI' : 'ANIM_MAXZ');
    const flipText = isAnim ? '<i class="fas fa-camera"></i> Switch to Static Scan' : '<i class="fas fa-play"></i> Switch to 3-Hr Loop';
    if (labelEl) {
      labelEl.innerHTML = `
        <b>${prod.title}</b>
        <span class="rsm-type-tag">${prod.type}</span>
        <button type="button" class="rsm-flip-pill" onclick="IMDRadar.openStudio('${flipTarget}')" title="Quickly flip between Static Scan and 3-Hour Dynamic Animation">
          ${flipText}
        </button>
      `;
    }

    // Sync Dual Mode Toolbar Pill
    const btnStatic = document.getElementById('rsmModeBtnStatic');
    const btnAnim = document.getElementById('rsmModeBtnAnim');
    if (btnStatic) btnStatic.classList.toggle('active', !isAnim);
    if (btnAnim) btnAnim.classList.toggle('active', isAnim);

    // Sidebar station info card
    const infoSite = document.getElementById('rsmInfoSite');
    const infoCenter = document.getElementById('rsmInfoCenter');
    const infoBand = document.getElementById('rsmInfoBand');
    const infoRange = document.getElementById('rsmInfoRange');
    const portalLink = document.getElementById('rsmPortalLink');
    const portalToolBtn = document.getElementById('rsmPortalToolBtn');

    if (infoSite) infoSite.textContent = st.name;
    if (infoCenter) infoCenter.textContent = `${st.lat.toFixed(3)}°N, ${st.lon.toFixed(3)}°E`;
    if (infoBand) infoBand.textContent = `${st.band}-Band`;
    if (infoRange) infoRange.textContent = `${st.range} km`;

    const portalUrl = `https://mausam.imd.gov.in/${st.imdId.toLowerCase()}/index_radar.php?id=${st.imdId}`;
    if (portalLink) portalLink.href = portalUrl;
    if (portalToolBtn) portalToolBtn.href = portalUrl;

    // Populate Sidebar Lists (Static, Dynamic, 3D/Dashboard)
    const staticContainer = document.getElementById('rsmStaticProdList');
    const animContainer = document.getElementById('rsmAnimProdList');
    const threeDContainer = document.getElementById('rsm3DProdList');

    if (staticContainer && animContainer && threeDContainer) {
      staticContainer.innerHTML = '';
      animContainer.innerHTML = '';
      threeDContainer.innerHTML = '';

      Object.values(PRODUCTS).forEach(p => {
        const item = document.createElement('button');
        item.className = `rsm-prod-item ${p.code === state.activeProduct ? 'active' : ''}`;
        item.onclick = () => {
          state.activeProduct = p.code;
          if (p.is3D) {
            setStudioLayout('3d');
          } else if (p.isDashboard) {
            setStudioLayout('dashboard');
          } else {
            setStudioLayout('single');
          }
        };

        const iconClass = p.is3D ? 'fas fa-cube' : (p.isDashboard ? 'fas fa-columns' : (p.isAnim ? 'fas fa-film' : 'fas fa-satellite-dish'));
        item.innerHTML = `
          <div class="rsm-pi-icon"><i class="${iconClass}"></i></div>
          <div class="rsm-pi-info">
            <div class="rsm-pi-title">${p.shortTitle}</div>
            <div class="rsm-pi-desc">${p.desc}</div>
          </div>
          ${p.code === state.activeProduct ? '<i class="fas fa-check rsm-pi-chk"></i>' : ''}
        `;

        if (p.is3D || p.isDashboard) {
          threeDContainer.appendChild(item);
        } else if (p.isAnim) {
          animContainer.appendChild(item);
        } else {
          staticContainer.appendChild(item);
        }
      });
    }

    if (state.studioLayout === '3d') {
      loadStudio3DView();
      return;
    }
    if (state.studioLayout === 'dashboard') {
      loadStudioDashboard();
      return;
    }

    // Update 2D Image in stage
    const imgEl = document.getElementById('rsmMainImage');
    const spinEl = document.getElementById('rsmSpinner');
    const dlBtn = document.getElementById('rsmDownloadBtn');

    if (imgEl) {
      if (spinEl) spinEl.style.display = 'flex';
      imgEl.style.display = 'none';
      const url = getProductUrl(prod.code, state.activeStation);
      imgEl.src = url;
      if (dlBtn) dlBtn.href = url;
    }

    // Update Legend based on product type
    updateStudioLegend(prod);
  }

  function updateStudioLegend(prod) {
    const titleEl = document.getElementById('rsmLegendTitle');
    const gradEl = document.getElementById('rsmLegendGrad');
    const labelsEl = document.getElementById('rsmLegendLabels');
    if (!gradEl || !titleEl || !labelsEl) return;

    if (prod.unit.includes('dBZ')) {
      titleEl.innerHTML = '<span>Radar Reflectivity (dBZ) — Convective Storm Classification</span> <span style="font-size:10px; color:#38bdf8; margin-left:8px; font-weight:normal;">(Click category to multi-filter 3D storm points)</span>';
      gradEl.style.background = 'linear-gradient(to right, #00ffff, #0080ff, #00ff00, #ffff00, #ff8000, #ff0000, #ff00ff, #ffffff)';
      labelsEl.innerHTML = `
        <span class="dwr-convective-pill active" data-cat="clouds" onclick="window.IMDRadar && window.IMDRadar.toggleStudioConvectiveTier('clouds', this)" style="cursor:pointer; padding:2px 6px; border-radius:4px; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.3);">&lt;10 dBZ (Clouds)</span>
        <span class="dwr-convective-pill active" data-cat="drizzle" onclick="window.IMDRadar && window.IMDRadar.toggleStudioConvectiveTier('drizzle', this)" style="cursor:pointer; padding:2px 6px; border-radius:4px; background:rgba(34,197,94,0.15); border:1px solid rgba(34,197,94,0.3);">20 (Drizzle)</span>
        <span class="dwr-convective-pill active" data-cat="moderate" onclick="window.IMDRadar && window.IMDRadar.toggleStudioConvectiveTier('moderate', this)" style="cursor:pointer; padding:2px 6px; border-radius:4px; background:rgba(234,179,8,0.15); border:1px solid rgba(234,179,8,0.3);">35 (Moderate Rain)</span>
        <span class="dwr-convective-pill active" data-cat="heavy" onclick="window.IMDRadar && window.IMDRadar.toggleStudioConvectiveTier('heavy', this)" style="cursor:pointer; padding:2px 6px; border-radius:4px; background:rgba(249,115,22,0.15); border:1px solid rgba(249,115,22,0.3);">45 (Heavy Storm)</span>
        <span class="dwr-convective-pill active" data-cat="hail" onclick="window.IMDRadar && window.IMDRadar.toggleStudioConvectiveTier('hail', this)" style="cursor:pointer; padding:2px 6px; border-radius:4px; background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.3);">55 (Hail Core)</span>
        <span class="dwr-convective-pill active" data-cat="severe" onclick="window.IMDRadar && window.IMDRadar.toggleStudioConvectiveTier('severe', this)" style="cursor:pointer; padding:2px 6px; border-radius:4px; background:rgba(168,85,247,0.15); border:1px solid rgba(168,85,247,0.3);">65+ dBZ (Severe)</span>
      `;
    } else if (prod.unit.includes('mm/h') || prod.code === 'PAC') {
      titleEl.textContent = 'Surface Rain Intensity & Accumulation (mm/hr)';
      gradEl.style.background = 'linear-gradient(to right, #e0f2fe, #7dd3fc, #38bdf8, #0284c7, #16a34a, #ca8a04, #dc2626, #7f1d1d)';
      labelsEl.innerHTML = `
        <span>0.1 mm/h</span>
        <span>2.5 (Light)</span>
        <span>7.5 (Moderate)</span>
        <span>15 (Heavy)</span>
        <span>35 (Very Heavy)</span>
        <span>60+ mm/h</span>
      `;
    } else if (prod.code === 'PPV') {
      titleEl.textContent = 'Doppler Radial Velocity (Towards / Away from Radar in m/s)';
      gradEl.style.background = 'linear-gradient(to right, #2563eb, #60a5fa, #93c5fd, #ffffff, #fca5a5, #ef4444, #991b1b)';
      labelsEl.innerHTML = `
        <span>-32 m/s (Towards Radar)</span>
        <span>-16 m/s</span>
        <span>0 (Zero Wind)</span>
        <span>+16 m/s</span>
        <span>+32 m/s (Away)</span>
      `;
    } else {
      titleEl.textContent = 'Vertical Wind Profile / Sounding Metric';
      gradEl.style.background = 'linear-gradient(to right, #38bdf8, #22c55e, #eab308, #ef4444)';
      labelsEl.innerHTML = `
        <span>0 km AGL</span>
        <span>3 km (Low Level)</span>
        <span>6 km (Mid Level)</span>
        <span>9 km</span>
        <span>12 km (Tropopause)</span>
      `;
    }
  }

  function toggleStudioConvectiveTier(cat, el) {
    if (!window.activeStudioConvectiveTiers) {
      window.activeStudioConvectiveTiers = new Set(['clouds', 'drizzle', 'moderate', 'heavy', 'hail', 'severe']);
    }
    if (window.activeStudioConvectiveTiers.has(cat)) {
      if (window.activeStudioConvectiveTiers.size > 1) {
        window.activeStudioConvectiveTiers.delete(cat);
        if (el) {
          el.style.opacity = '0.35';
          el.style.textDecoration = 'line-through';
          el.style.background = 'transparent';
        }
      }
    } else {
      window.activeStudioConvectiveTiers.add(cat);
      if (el) {
        el.style.opacity = '1.0';
        el.style.textDecoration = 'none';
        el.style.background = 'rgba(56,189,248,0.2)';
      }
    }

    // Sync with Atmospheric3D if active
    if (window.Atmospheric3D && typeof window.Atmospheric3D.toggleConvectiveTier === 'function') {
      const isChecked = window.activeStudioConvectiveTiers.has(cat);
      const chk = document.getElementById(`chkConvTier_${cat}`);
      if (chk) chk.checked = isChecked;
      window.Atmospheric3D.toggleConvectiveTier(cat, isChecked);
    }
  }

  function onStudioImageLoad() {
    const spinEl = document.getElementById('rsmSpinner');
    const imgEl = document.getElementById('rsmMainImage');
    if (spinEl) spinEl.style.display = 'none';
    if (imgEl) {
      imgEl.style.display = 'block';
      resetStudioZoom();
    }
  }

  function onStudioImageError() {
    const spinEl = document.getElementById('rsmSpinner');
    if (spinEl) {
      spinEl.innerHTML = '⚠️ Image temporarily unavailable. Click Refresh or try another product.';
    }
  }

  function zoomStudioImage(factor) {
    if (state.studioLayout === '3d') {
      zoom3DImage(factor);
      return;
    }
    const imgEl = document.getElementById('rsmMainImage');
    if (!imgEl) return;
    _studioZoom = Math.max(0.5, Math.min(3.5, _studioZoom * factor));
    imgEl.style.transform = `scale(${_studioZoom})`;
  }

  function resetStudioZoom() {
    if (state.studioLayout === '3d') {
      reset3DZoom();
      return;
    }
    _studioZoom = 1;
    const imgEl = document.getElementById('rsmMainImage');
    if (imgEl) imgEl.style.transform = 'scale(1)';
  }

  function applyActiveToMap() {
    closeStudio();
    setProduct(state.activeProduct);
    if (!state.overlayEnabled) {
      toggleOverlay(true);
    }
  }

  function refreshNow() {
    const st = STATIONS[state.activeStation] || STATIONS.patna;
    notify(`🔄 Refreshing latest scan from ${st.name}...`);
    if (state.studioModalOpen) {
      if (state.studioLayout === '3d') {
        loadStudio3DView();
      } else if (state.studioLayout === 'dashboard') {
        loadStudioDashboard();
      } else {
        updateStudioContent();
      }
    }
    if (state.overlayEnabled && state.source === 'imd') {
      renderOverlay();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // UI Synchronizer
  // ═══════════════════════════════════════════════════════════════════════

  function updateUI() {
    const isRadarActive = state.overlayEnabled;

    // Update Quick Radar Buttons across DOM
    const radarBtns = document.querySelectorAll('.quick-radar-btn');
    radarBtns.forEach(btn => {
      const textSpan = btn.querySelector('.btn-text');
      if (isRadarActive) {
        btn.classList.add('active');
        const prod = PRODUCTS[state.activeProduct];
        const srcLabel = state.source === 'imd' ? (prod ? prod.shortTitle : 'IMD') : 'Global';
        if (textSpan) textSpan.textContent = `Radar: ${srcLabel}`;
        btn.setAttribute('title', `📡 Radar Active: ${state.source.toUpperCase()} (${srcLabel}) — Click to Toggle or Configure`);
      } else {
        btn.classList.remove('active');
        if (textSpan) textSpan.textContent = 'Radar';
        btn.setAttribute('title', '📡 Live Doppler Radar (IMD DWR) — Click to Toggle');
      }
    });

    // Update Overlays Checkbox
    document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      const oc = cb.getAttribute('onchange') || '';
      if (oc.includes("'radarOverlay'") && cb.checked !== isRadarActive) {
        cb.checked = isRadarActive;
      }
    });

    // Update Header Mosaic Toggle Switch & Priority Sidebar Cards
    const topMosaicSw = document.getElementById('wlsToggleRainViewerMosaic');
    if (topMosaicSw) topMosaicSw.checked = !!state.globalMosaicEnabled;
    const topMosaicBtn = document.getElementById('wlsBtnRainViewerMosaic');
    if (topMosaicBtn) topMosaicBtn.classList.toggle('active', !!state.globalMosaicEnabled);

    const wlsRadBtn = document.getElementById('wlsBtnOthersRadar');
    const wlsSatBtn = document.getElementById('wlsBtnOthersSat');
    if (wlsRadBtn) {
      const rOn = state.globalMosaicEnabled && state.globalRadarActive;
      wlsRadBtn.classList.toggle('active', rOn);
      const b = wlsRadBtn.querySelector('.rv-sub-status');
      if (b) b.textContent = rOn ? '● Active Mosaic' : 'OFF';
    }
    if (wlsSatBtn) {
      const sOn = state.globalMosaicEnabled && state.globalCloudActive;
      wlsSatBtn.classList.toggle('active', sOn);
      const b = wlsSatBtn.querySelector('.rv-sub-status');
      if (b) b.textContent = sOn ? '● Active Cloud' : 'OFF';
    }

    const wlsTabOthers = document.getElementById('wlsRadTabOthers');
    const wlsTabImd = document.getElementById('wlsRadTabIMD');
    const wlsOthersBox = document.getElementById('wlsOthersGlobalBox');
    const wlsImdBox = document.getElementById('wlsImdBox');
    if (wlsTabOthers && wlsTabImd && wlsOthersBox && wlsImdBox) {
      const isOthers = (state.source === 'others');
      wlsTabOthers.classList.toggle('active', isOthers);
      wlsTabImd.classList.toggle('active', !isOthers);
      wlsOthersBox.style.display = isOthers ? 'block' : 'none';
      wlsImdBox.style.display = isOthers ? 'none' : 'block';
    }

    // Update Dropdown Menu if present
    const imdTab = document.getElementById('radTabIMD');
    const othersTab = document.getElementById('radTabOthers');
    const imdPanel = document.getElementById('radPanelIMD');
    const othersPanel = document.getElementById('radPanelOthers');

    if (imdTab && othersTab && imdPanel && othersPanel) {
      if (state.source === 'imd') {
        imdTab.classList.add('active');
        othersTab.classList.remove('active');
        imdPanel.style.display = 'block';
        othersPanel.style.display = 'none';
      } else {
        imdTab.classList.remove('active');
        othersTab.classList.add('active');
        imdPanel.style.display = 'none';
        othersPanel.style.display = 'block';
      }
    }

    // Update Product Pill selection in dropdown
    document.querySelectorAll('.imd-prod-pill').forEach(pill => {
      const pcode = pill.getAttribute('data-prod');
      if (pcode === state.activeProduct) {
        pill.classList.add('active');
      } else {
        pill.classList.remove('active');
      }
    });

    // Update Range Rings Toggle
    const ringsCb = document.getElementById('radarRangeRingsChk');
    if (ringsCb) ringsCb.checked = state.showRangeRings;

    // Update Master Radar Toggle switch
    const masterToggle = document.getElementById('radarMasterSwitch');
    if (masterToggle) masterToggle.checked = state.overlayEnabled;

    // Update NOVA Launch Card state in dropdown
    const novaCard = document.getElementById('novaLaunchCard');
    const isNovaActive = !!(window.NOVATracking && window.NOVATracking.state && window.NOVATracking.state.active);
    if (novaCard) {
      novaCard.classList.toggle('active', isNovaActive);
    }
  }

  function toggleNovaRadarOverlay() {
    if (window.NOVATracking) {
      const willBeActive = !window.NOVATracking.state.active;
      window.NOVATracking.toggle(willBeActive);
      state.overlayEnabled = willBeActive;
      state.source = 'imd';
      updateUI();
    }
  }
  window.toggleNovaRadarOverlay = toggleNovaRadarOverlay;

  // Window helper routes for Doppler Radar Hub
  window.selectRadarSource = function (src) {
    setSource(src);
  };

  window.activateOthersRadar = function (type) {
    const menu = document.getElementById('radarSourceMenu');
    if (menu) menu.classList.remove('open');
    state.source = 'others';
    if (type === 'sat' || type === 'radar') {
      toggleGlobalSubLayer(type);
    } else {
      setGlobalMosaic(true, true);
    }
    updateUI();
  };

  window.toggleQuickRadar = function (forceState) {
    toggleOverlay(forceState);
  };

  window.updateRadarOpacity = function (val) {
    setOpacity(parseFloat(val) / 100);
  };

  window.selectIMDProduct = function (code) {
    setProduct(code);
  };

  window.toggleRadarMenu = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('radarSourceMenu');
    if (menu) menu.classList.toggle('open');
  };

  window.openPatnaRadarStudio = function (prod) {
    openStudio(prod || 'MAXZ');
  };

  // Close radar dropdown menu on outside click
  document.addEventListener('click', function (e) {
    const menu = document.getElementById('radarSourceMenu');
    const btn = document.getElementById('radarHubBtn');
    if (menu && menu.classList.contains('open')) {
      if (!menu.contains(e.target) && (!btn || !btn.contains(e.target))) {
        menu.classList.remove('open');
      }
    }
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Initialize on Page Load
  // ═══════════════════════════════════════════════════════════════════════

  function bootMosaicWhenMapReady(retries = 25) {
    const m = getMap();
    if (m) {
      if (state.globalMosaicEnabled) {
        if (state.globalCloudActive) renderCloudSatelliteOverlay();
        if (state.globalRadarActive) renderGlobalImergPrecipUnderlay(m);
        if (window.RainViewerPlayer) window.RainViewerPlayer.syncVisibility(true);
      }
      fetchRainViewerMeta().then(() => {
        if (state.globalMosaicEnabled) {
          renderGlobalMosaic();
          if (window.RainViewerPlayer) window.RainViewerPlayer.syncVisibility(true);
        }
      });
    } else if (retries > 0) {
      setTimeout(() => bootMosaicWhenMapReady(retries - 1), 250);
    }
  }

  function init() {
    startAutoRefresh();
    bootMosaicWhenMapReady();
    updateUI();
    console.log('[IMDRadar] Universal IMD + Persistent RainViewer Mosaic Initialized. Source:', state.source);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Export Global API
  window.IMDRadar = {
    PRODUCTS,
    STATIONS,
    PATNA_COORDS,
    BOUNDS_250KM,
    BOUNDS_150KM,
    state,
    setSource,
    setProduct,
    setStation,
    getStations,
    toggleOverlay,
    activate: function () { toggleOverlay(true); },
    deactivate: function () { toggleOverlay(false); },
    setOpacity,
    setCloudOpacity,
    setGlobalMosaic,
    toggleGlobalSubLayer,
    setRvColorScheme,
    renderGlobalMosaic,
    renderRadarFrameByPath,
    prewarmRadarFrame,
    fetchRainViewerMeta,
    getPastFrames: function () { return rvPastFrames; },
    getRvHost: function () { return rvHost; },
    toggleRangeRings,
    openStudio,
    closeStudio,
    toggleFullscreen,
    toggleSidebar,
    setProductMode,
    setDashboardCol1Mode,
    setDashboardCol2Mode,
    openDashboardCol2Focus,
    setStudioLayout,
    loadStudio3DView,
    set3DDisplayMode,
    loadStudioDashboard,
    openStation3DExplorer,
    openStationRawProducts,
    renderAllRadarStations,
    removeAllRadarStations,
    zoomStudioImage,
    resetStudioZoom,
    zoom3DImage,
    reset3DZoom,
    onStudio3DLoad,
    onStudio3DError,
    applyActiveToMap,
    refreshNow,
    updateUI,
    onStudioImageLoad,
    onStudioImageError,
    renderRainViewerOverlay,
    removeRainViewerOverlay,
    toggleStudioConvectiveTier,
    toggleMapEchoLayer
  };

})(window, document);
