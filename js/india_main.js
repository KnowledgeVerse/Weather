/* Extracted core engine from India.html (executed synchronously in document order) */
// ── Configuration & State ──
const STATE = {
  lightningActive: true, // Master toggle: true (Render lightning) | false (Hide lightning, isolate satellite)
  selectedState: null, // null (All India) or specific state name e.g. 'Bihar'
  selectedSource: localStorage.getItem('swfc_lightning_source') || 'all',
  currentTimePreset: '1.5h',
  activeTiers: { red: true, yellow: true, green: true, archived: true },
  soundEnabled: true,
  autoRefreshInterval: 30000,
  refreshTimer: null,
  dotSize: 5,
  pulseAnimation: false,
  markerStyle: 'dots', // 'dots' (Tiny Dots default) | 'icons' | 'ka' | 'both'
  showDots: true,
  showIcons: false,
  showKa: false, // Show Peak Current (kA) badges on strokes
  showMarkers: true,
  allowBlink: false,
  prevMarkerVisible: true,
  fetchWindowMin: 90,
  loadedWindowMin: 90,
  dssMode: 'density', // 'density' (Multi-Pattern Categorised) | 'recency'
  dssGradient: (function() {
    try {
      const saved = JSON.parse(localStorage.getItem('swfc_dss_gradient'));
      if (saved && Array.isArray(saved.colors) && saved.colors.length === 6) {
        return saved;
      }
      if (saved && saved.preset) {
        return {
          preset: saved.preset,
          colors: ['#4f46e5', '#06b6d4', '#22c55e', '#facc15', '#f97316', '#ef4444']
        };
      }
    } catch(e) {}
    return {
      preset: 'imd_radar',
      colors: ['#4f46e5', '#06b6d4', '#22c55e', '#facc15', '#f97316', '#ef4444']
    };
  })(),
  useCluster: true,
  useHeatmap: true,
  showSpotlight: true,
  showIndiaOutline: true,
  showCttRadar: false,
  showLabels: false,
  showStates: true,
  showDistricts: false,
  showSubdistricts: false,
  rawStrokes: [],
  filteredStrokes: [],
  previousIds: new Set(),
  markerColorMode: 'recency', // 'recency' | 'intensity' | 'polarity'
  multiCloudColor: true,  // Color cluster bubbles by count using active DSS preset
  showStormTracks: false,
  stormTrailMode: 'none', // 'none' | '15m' | '30m' | '1h' | '2h' | '3h' | 'swath'
  activeWindowMin: 20,
  physicsFilter: {
    type: 'ALL',      // 'ALL' | 'CG' | 'IC'
    polarity: 'ALL',  // 'ALL' | 'negative' | 'positive'
    intensity: 'ALL'  // 'ALL' | 'LOW' | 'MED' | 'HIGH'
  },
  kaFilter: {
    mode: 'categories', // 'categories' | 'range'
    categories: {
      under_5: true,
      c_5_10: true,
      c_10_15: true,
      c_15_30: true,
      c_30_50: true,
      c_50_75: true,
      c_75_100: true,
      over_100: true
    },
    rangeMin: 0,
    rangeMax: 150
  },
  // Height Filtering State (7 Standard Tiers + Range Slider)
  heightFilter: {
    mode: 'categories', // 'categories' | 'range'
    categories: {
      under_2: true,
      c_2_4: true,
      c_4_6: true,
      c_6_8: true,
      c_8_10: true,
      c_10_12: true,
      over_12: true
    },
    rangeMin: 0,
    rangeMax: 25
  },
  // Discharge Classification Filter (CG Ground vs IC Intra-Cloud vs ILDN)
  dischargeFilter: {
    cg: true,
    ic: true,
    ildn: true
  },
  showMarkerValues: false, // Numerical value display on markers
  // ── Progressive Viewport Loading State ──
  _viewportAbortController: null,     // AbortController for cancelling in-flight fetch requests
  _viewportDebounceTimer: null,       // Debounce timer ID for moveend/zoomend
  _lastViewportKey: '',               // Serialized last-fetched viewport bounds for dedup
  _viewportFetchActive: false,        // Guard against overlapping viewport fetches
  _viewportEnabled: false             // Master toggle for viewport-aware fetching (disabled for complete India dataset stability)
};
window.STATE = STATE;

// ── Audio Synthesizer ──
let audioCtx = null;
function playStrikeChime() {
  if (!STATE.soundEnabled) return;
  try {
    const AudioCtxCtor = window.AudioContext || window['webkitAudioContext'];
    if (!audioCtx && AudioCtxCtor) audioCtx = new AudioCtxCtor();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.25);
  } catch (e) {
    console.warn('Audio play error:', e);
  }
}

function toggleAudioAlert() {
  STATE.soundEnabled = !STATE.soundEnabled;
  const icon = document.getElementById('audioIcon');
  const btn = document.getElementById('audioToggleBtn');
  if (STATE.soundEnabled) {
    icon.className = 'fas fa-volume-up';
    icon.style.color = '#10b981';
    btn.classList.add('active');
    showToast('🔊 Strike Sound Alerts: ON');
    playStrikeChime();
  } else {
    icon.className = 'fas fa-volume-mute';
    icon.style.color = '#94a3b8';
    btn.classList.remove('active');
    showToast('🔇 Strike Sound Alerts: OFF');
  }
}

// ── Map Initialization ──
const map = L.map('map', {
  center: [22.5, 82.5],
  zoom: 5,
  zoomControl: false, // Replaced by EnhancedZoomControl with Auto-Fit & Fine-Zoom
  zoomDelta: 0.5,
  zoomSnap: 0.5,
  wheelPxPerZoomLevel: 120,
  preferCanvas: true
});
window.map = map;

// India Mainland Extent for Auto-Fit
const INDIA_FIT_BOUNDS = [[7.0, 68.0], [37.2, 97.5]];
window.autoFitCurrentMap = function () {
  if (typeof map !== 'undefined') {
    map.fitBounds(INDIA_FIT_BOUNDS, { padding: [25, 25] });
  }
};

// ── Enhanced Leaflet Zoom Controller with Auto-Fit & Fine-Zoom Step (0.5x vs 1.0x) ──
const EnhancedZoomControl = L.Control.extend({
  options: { position: 'topleft' },
  onAdd: function (mapInstance) {
    const container = L.DomUtil.create('div', 'leaflet-bar custom-zoom-control-bar');
    container.style.cssText = 'background: rgba(15,23,42,0.92); border: 1px solid rgba(56,189,248,0.4); border-radius: 8px; overflow: hidden; box-shadow: 0 6px 18px rgba(0,0,0,0.6); display: flex; flex-direction: column; user-select: none;';

    container.innerHTML = `
      <a href="#" id="ezBtnZoomIn" title="Zoom In (+0.5x)" role="button" style="display:flex; align-items:center; justify-content:center; width:30px; height:30px; color:#f8fafc; font-size:16px; font-weight:800; text-decoration:none; border-bottom:1px solid rgba(255,255,255,0.1); background:transparent; transition:background 0.15s;">+</a>
      <a href="#" id="ezBtnZoomOut" title="Zoom Out (−0.5x)" role="button" style="display:flex; align-items:center; justify-content:center; width:30px; height:30px; color:#f8fafc; font-size:16px; font-weight:800; text-decoration:none; border-bottom:1px solid rgba(255,255,255,0.1); background:transparent; transition:background 0.15s;">−</a>
      <a href="#" id="ezBtnAutoFit" title="Auto Fit Entire India Map" role="button" style="display:flex; align-items:center; justify-content:center; width:30px; height:30px; color:#38bdf8; font-size:12px; text-decoration:none; border-bottom:1px solid rgba(255,255,255,0.1); background:transparent; transition:all 0.15s;"><i class="fas fa-compress-arrows-alt"></i></a>
      <a href="#" id="ezBtnZoomStep" title="Click to Toggle Zoom Step: 0.5x (Smooth) vs 1.0x (Fast)" role="button" style="display:flex; align-items:center; justify-content:center; width:30px; height:24px; color:#38bdf8; font-size:9px; font-weight:800; font-family:monospace; text-decoration:none; background:rgba(30,41,59,0.9); transition:all 0.15s;">0.5x</a>
    `;

    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);

    let currentStep = 0.5;

    L.DomEvent.on(container.querySelector('#ezBtnZoomIn'), 'click', function (e) {
      L.DomEvent.preventDefault(e);
      mapInstance.setZoom(mapInstance.getZoom() + currentStep);
    });

    L.DomEvent.on(container.querySelector('#ezBtnZoomOut'), 'click', function (e) {
      L.DomEvent.preventDefault(e);
      mapInstance.setZoom(mapInstance.getZoom() - currentStep);
    });

    L.DomEvent.on(container.querySelector('#ezBtnAutoFit'), 'click', function (e) {
      L.DomEvent.preventDefault(e);
      window.autoFitCurrentMap();
    });

    L.DomEvent.on(container.querySelector('#ezBtnZoomStep'), 'click', function (e) {
      L.DomEvent.preventDefault(e);
      currentStep = (currentStep === 0.5) ? 1.0 : 0.5;
      this.innerText = currentStep + 'x';
      this.style.color = (currentStep === 0.5) ? '#38bdf8' : '#facc15';
      mapInstance.options.zoomDelta = currentStep;
      mapInstance.options.zoomSnap = currentStep;
      if (typeof showToast === 'function') {
        showToast('🔍 Zoom step set to ' + currentStep + 'x ' + (currentStep === 0.5 ? '(Smooth)' : '(Standard)'));
      }
    });

    return container;
  }
});
new EnhancedZoomControl().addTo(map);

// Initial default fit to India extent
setTimeout(function () {
  window.autoFitCurrentMap();
}, 350);

// Custom GIS z-index hierarchy panes for crisp layering
map.createPane('maskPane');
map.getPane('maskPane').style.zIndex = 310;
map.getPane('maskPane').style.pointerEvents = 'none';

map.createPane('cttPane');
map.getPane('cttPane').style.zIndex = 410;
map.getPane('cttPane').style.pointerEvents = 'none';

map.createPane('indiaGlowPane');
map.getPane('indiaGlowPane').style.zIndex = 475;
map.getPane('indiaGlowPane').style.pointerEvents = 'none';

map.createPane('indiaBorderPane');
map.getPane('indiaBorderPane').style.zIndex = 480;
map.getPane('indiaBorderPane').style.pointerEvents = 'none';

// Initialize Himawari-9 & INSAT Satellite Tracking Engine
if (typeof HimawariSatelliteEngine !== 'undefined') {
  HimawariSatelliteEngine.init(map);
}

// Initialize Numerical Weather Prediction (NWP) Model Forecast Engine
if (typeof NumericalModelEngine !== 'undefined') {
  window.map = map;
  NumericalModelEngine.init(map);
}

// Initialize Active Layers Metrics Monitor (Left Auto-Hide Sidebar & Dockable Panels)
if (typeof ActiveLayersMetrics !== 'undefined') {
  ActiveLayersMetrics.init({ isBihar: false });
}

// Initialize Google DeepMind WeatherLab AI Engine
if (typeof DeepMindWeatherLabEngine !== 'undefined') {
  DeepMindWeatherLabEngine.init(map, { isBihar: false });
}

// Initialize IMD NOVA Doppler Weather Radar Engine
if (typeof RadarLayerEngine !== 'undefined') {
  RadarLayerEngine.init(map);
}

// Enforce Default Mode: Lightning ONLY (DeepMind, Satellite, Forecast OFF on boot)
try {
  selectSidebarWeatherMode('lightning');
  const pLt = document.getElementById('lightningTimePanel');
  if (pLt) pLt.classList.remove('collapsed');
  const ltBtn = document.getElementById('ltCollapseBtn');
  if (ltBtn) ltBtn.textContent = '−';
} catch (e) {}

// Auto-activate Model Forecast or DeepMind if present in URL (?deepmind=1 or ?model=1)
try {
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('deepmind') === '1' || urlParams.get('deepmind') === 'true') {
    setTimeout(() => {
      selectSidebarWeatherMode('deepmind');
    }, 500);
  } else if (urlParams.get('model') === '1' || urlParams.get('model') === 'true') {
    setTimeout(() => {
      selectSidebarWeatherMode('model_forecast');
    }, 500);
  }
} catch (e) {}

// ── Progressive Viewport Event Handler (Debounced) ──
function onViewportChanged() {
  if (!map) return;
  if (window.StrikePlayback && window.StrikePlayback.isPlaying) return;

  clearTimeout(STATE._viewportDebounceTimer);
  STATE._viewportDebounceTimer = setTimeout(() => {
    if (typeof renderLightningMarkers === 'function') {
      renderLightningMarkers();
    }
  }, 300);
}

map.on('moveend', onViewportChanged);

map.on('zoomend', () => {
  if (STATE.useHeatmap && layers.heat) {
    layers.heat.setOptions({ radius: getHeatmapRadius() });
  }
  onViewportChanged();
});

// ── Base Layer Definitions (9 Options) ──
const _streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap contributors', maxZoom: 19
});
const _satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles © Esri', maxZoom: 19
});
const _hybridLayer = L.layerGroup([
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles © Esri', maxZoom: 19 }),
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles © Esri', maxZoom: 19 })
]);
const _clearLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ', maxZoom: 16
});
const _darkLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles &copy; Esri Dark Gray Canvas', maxZoom: 16
});
const _positronLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles &copy; Esri Light Gray Canvas', maxZoom: 16
});
const _topoLayer = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
  maxZoom: 17, attribution: 'Map data: © OpenStreetMap, SRTM | Map style: © OpenTopoMap'
});
const _terrainLayer = L.tileLayer('https://{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}', {
  maxZoom: 20, subdomains: ['mt0','mt1','mt2','mt3'], attribution: 'Google Terrain'
});
const _solidLayer = L.layerGroup(); // Empty layer group for Solid/Clear

const baseLayers = {
  'solid': _solidLayer,
  'street': _streetLayer,
  'satellite': _satelliteLayer,
  'hybrid': _hybridLayer,
  'light': _clearLayer,
  'dark': _darkLayer,
  'positron': _positronLayer,
  'topo': _topoLayer,
  'terrain': _terrainLayer
};

// Default: Street layer
let currentBaseKey = 'street';
window.currentBaseKey = 'street';
_streetLayer.addTo(map);

function selectBaseMap(key) {
  Object.values(baseLayers).forEach(l => {
    if (l && map.hasLayer(l)) map.removeLayer(l);
  });
  currentBaseKey = key;
  window.currentBaseKey = key;
  const radio = document.querySelector(`input[name="baseMapOption"][value="${key}"]`);
  if (radio) radio.checked = true;
  document.querySelectorAll('.bmp-item, .bmp-item-solid').forEach(el => el.classList.remove('active'));
  const activeEl = document.querySelector(`[data-bm-item="${key}"]`);
  if (activeEl) activeEl.classList.add('active');
  const mapEl = document.getElementById('map');
  if (key === 'solid') {
    _solidLayer.addTo(map);
    const colorInput = document.getElementById('mapBgColorInput');
    const color = colorInput ? colorInput.value : '#ffffff';
    if (mapEl) mapEl.style.backgroundColor = color;
    showToast('Base Map: Solid / Clear');
  } else {
    if (mapEl) mapEl.style.backgroundColor = '';
    if (baseLayers[key]) baseLayers[key].addTo(map);
    const titles = { street:'Street', satellite:'Satellite', hybrid:'Hybrid', light:'Light Theme', dark:'Dark Matter', positron:'Positron', topo:'OpenTopoMap', terrain:'Google Terrain' };
    showToast('Base Map: ' + (titles[key] || key));
  }
  // Sync Regional Inset Mini-Map basemap to match main map selection
  if (window.NumericalModelEngine && window.NumericalModelEngine.soundingMiniMap) {
    window.NumericalModelEngine.syncMiniMapBasemap();
  }
  if (window.Atmospheric3D && window.Atmospheric3D.miniMap) {
    window.Atmospheric3D.syncMiniMapBasemap(key);
  }
}

function applyCustomBgColor(hex) {
  const mapEl = document.getElementById('map');
  if (mapEl) mapEl.style.backgroundColor = hex;
  const dot = document.getElementById('bgCircleIndicator');
  if (dot) dot.style.backgroundColor = hex;
  const input = document.getElementById('mapBgColorInput');
  if (input) input.value = hex;
  selectBaseMap('solid');
}

function applyPresetBg(hex) {
  applyCustomBgColor(hex);
  showToast('Solid BG: ' + hex);
}

// ── Tab Navigation ──
function switchBaseMapTab(tab) {
  document.querySelectorAll('.bmp-tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.bmp-tab-pane').forEach(p => p.classList.remove('active'));
  const btnMap = { base: 'bmpTabBtnBase', boundary: 'bmpTabBtnBoundary', overlays: 'bmpTabBtnOverlays' };
  const paneMap = { base: 'bmpTabPaneBase', boundary: 'bmpTabPaneBoundary', overlays: 'bmpTabPaneOverlays' };
  const btn = document.getElementById(btnMap[tab]);
  const pane = document.getElementById(paneMap[tab]);
  if (btn) btn.classList.add('active');
  if (pane) pane.classList.add('active');
}

function toggleBaseMapPanel() {
  const p = document.getElementById('baseMapPanel');
  if (p) p.classList.toggle('open');
}

function closeBaseMapPanel() {
  const p = document.getElementById('baseMapPanel');
  if (p) p.classList.remove('open');
}

// Close Base Map Panel on outside click
document.addEventListener('click', (e) => {
  const p = document.getElementById('baseMapPanel');
  const floatBtn = document.getElementById('btnFloatingBaseMap');
  const topBtn = document.getElementById('mtbBaseMapBtn');
  if (p && p.classList.contains('open')) {
    if (!p.contains(e.target) && (!floatBtn || !floatBtn.contains(e.target)) && (!topBtn || !topBtn.contains(e.target))) {
      p.classList.remove('open');
    }
  }
});

// ── Boundary & Glow State Variables ──
let _indiaOutlineGeoData = null;
let _indiaBorderColor = '#f97316';
let _indiaBorderWidth = 3.0;
let _stateBorderColor = '#38bdf8';
let _stateBorderWidth = 1.3;
let _glowColor = '#f97316';
let _glowIntensity = 0.45;
let _spotlightOpacity = 0.35;

// ── BOUNDARY TAB: Outer Dimming / Spotlight (Dims surrounding outside India) ──
function setSpotlightOpacity(val) {
  const pct = parseInt(val);
  const el = document.getElementById('spotlightOpacityVal');
  if (el) el.textContent = pct + '%';
  _spotlightOpacity = pct / 100;
  if (layers.spotlightMask) {
    if (layers.spotlightMask.getLayers().length === 0 && _indiaOutlineGeoData) {
      renderSpotlightMask(_indiaOutlineGeoData);
    } else {
      layers.spotlightMask.eachLayer(l => {
        if (l.setStyle) l.setStyle({ fillOpacity: _spotlightOpacity });
      });
    }
  }
  if (pct === 0) {
    if (map.hasLayer(layers.spotlightMask)) map.removeLayer(layers.spotlightMask);
    STATE.showSpotlight = false;
  } else {
    if (!map.hasLayer(layers.spotlightMask)) map.addLayer(layers.spotlightMask);
    STATE.showSpotlight = true;
  }
  const btn = document.getElementById('btnSpotlight');
  if (btn) {
    btn.classList.toggle('active', STATE.showSpotlight);
    btn.innerHTML = STATE.showSpotlight
      ? '<i class="fas fa-sun" style="color:#facc15;"></i> Spotlight: ON'
      : '<i class="fas fa-moon" style="color:#94a3b8;"></i> Spotlight: OFF';
  }
}

// ── BOUNDARY TAB: Outer Glow (Neon Glow directly along India National Contour) ──
function setOuterGlowIntensity(val) {
  const pct = parseInt(val);
  const el = document.getElementById('glowIntensityVal');
  if (el) el.textContent = pct + '%';
  _glowIntensity = pct / 100;
  const slider = document.getElementById('sliderGlowIntensity');
  if (slider && slider.value != pct) slider.value = pct;
  const mapEl = document.getElementById('map');
  if (mapEl) mapEl.style.boxShadow = 'none'; // Never style the rectangular window
  if (_indiaOutlineGeoData) {
    renderIndiaOutline(_indiaOutlineGeoData);
  }
}
function setBmpGlowColor(hex) {
  _glowColor = hex;
  const tag = document.getElementById('outerGlowColorTag');
  if (tag) { tag.textContent = hex.toUpperCase(); tag.style.background = hex; tag.style.color = isLightColor(hex) ? '#0f172a' : '#fff'; }
  const picker = document.getElementById('outerGlowColorPicker');
  if (picker) picker.value = hex;
  if (_indiaOutlineGeoData) {
    renderIndiaOutline(_indiaOutlineGeoData);
  }
  showToast('Glow Color: ' + hex.toUpperCase());
}

// ── BOUNDARY TAB: India Border Color/Width ──
function setBmpIndiaBorderColor(hex) {
  _indiaBorderColor = hex;
  const tag = document.getElementById('indiaColorTag');
  if (tag) { tag.textContent = hex.toUpperCase(); tag.style.background = hex; tag.style.color = isLightColor(hex) ? '#0f172a' : '#fff'; }
  const picker = document.getElementById('indiaBorderColorPicker');
  if (picker) picker.value = hex;
  if (_indiaOutlineGeoData) {
    renderIndiaOutline(_indiaOutlineGeoData);
  }
  showToast('India Border: ' + hex.toUpperCase());
}
function setBmpIndiaBorderWidth(val) {
  _indiaBorderWidth = parseFloat(val);
  const el = document.getElementById('indiaBorderWidthVal');
  if (el) el.textContent = _indiaBorderWidth + 'px';
  if (_indiaOutlineGeoData) {
    renderIndiaOutline(_indiaOutlineGeoData);
  }
}

// ── BOUNDARY TAB: State Border Color/Width (Internal States) ──
function setBmpStateBorderColor(hex) {
  _stateBorderColor = hex;
  const tag = document.getElementById('stateColorTag');
  if (tag) { tag.textContent = hex.toUpperCase(); tag.style.background = hex; tag.style.color = isLightColor(hex) ? '#0f172a' : '#fff'; }
  const picker = document.getElementById('stateBorderColorPicker');
  if (picker) picker.value = hex;
  if (layers.states) {
    layers.states.eachLayer(l => {
      if (l.setStyle) l.setStyle({ color: hex });
      if (l.eachLayer) l.eachLayer(sub => { if (sub.setStyle) sub.setStyle({ color: hex }); });
    });
  }
  showToast('State Border: ' + hex.toUpperCase());
}
function setBmpStateBorderWidth(val) {
  _stateBorderWidth = parseFloat(val);
  const el = document.getElementById('stateBorderWidthVal');
  if (el) el.textContent = _stateBorderWidth + 'px';
  if (layers.states) {
    layers.states.eachLayer(l => {
      if (l.setStyle) l.setStyle({ weight: _stateBorderWidth });
      if (l.eachLayer) l.eachLayer(sub => { if (sub.setStyle) sub.setStyle({ weight: _stateBorderWidth }); });
    });
  }
}

// ── BOUNDARY TAB: Reset ──
function resetBoundarySettings() {
  setSpotlightOpacity(0); if (document.getElementById('sliderSpotlightOpacity')) document.getElementById('sliderSpotlightOpacity').value = 0;
  setOuterGlowIntensity(0);
  setBmpGlowColor('#f97316');
  setBmpIndiaBorderColor('#f97316'); if (document.getElementById('sliderIndiaBorderWidth')) document.getElementById('sliderIndiaBorderWidth').value = 2.5; setBmpIndiaBorderWidth(2.5);
  setBmpStateBorderColor('#334155'); if (document.getElementById('sliderStateBorderWidth')) document.getElementById('sliderStateBorderWidth').value = 1.0; setBmpStateBorderWidth(1.0);
  showToast('Boundary settings reset to defaults');
}

// ── Helper ──
function isLightColor(hex) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 128;
}

// ── OVERLAYS TAB ──
let _graticuleLayer = null, _graticuleStep = 1.0;
let _hillshadeLayer = null;
let _topLabelsLayer = null;
let _terminatorLayer = null;
let _radarRingsLayer = null;

function toggleGraticule(enabled) {
  if (_graticuleLayer) { map.removeLayer(_graticuleLayer); _graticuleLayer = null; }
  if (!enabled) return;
  _graticuleLayer = L.layerGroup();
  const step = _graticuleStep;
  const lineStyle = { color: '#0284c7', weight: 0.5, opacity: 0.5, dashArray: '4,4', interactive: false };
  for (let lat = -90; lat <= 90; lat += step) {
    L.polyline([[-90, lat * 0 + lat], [90, lat * 0 + lat]], lineStyle); // lat lines
    _graticuleLayer.addLayer(L.polyline([[lat, -180],[lat, 180]], lineStyle));
  }
  for (let lng = -180; lng <= 180; lng += step) {
    _graticuleLayer.addLayer(L.polyline([[-90, lng],[90, lng]], lineStyle));
  }
  _graticuleLayer.addTo(map);
}
function setGraticuleStep(step) {
  _graticuleStep = step;
  document.querySelectorAll('.bmp-grat-pill').forEach(p => {
    p.classList.toggle('active', parseFloat(p.dataset.step) === step);
  });
  const chk = document.getElementById('toggleGraticuleInput');
  if (chk && chk.checked) toggleGraticule(true);
}

function toggleHillshade(enabled) {
  if (_hillshadeLayer) { map.removeLayer(_hillshadeLayer); _hillshadeLayer = null; }
  if (!enabled) return;
  _hillshadeLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Esri Hillshade', maxZoom: 16, opacity: 0.4, interactive: false
  });
  _hillshadeLayer.addTo(map);
}
function setHillshadeOpacity(val) {
  const pct = parseInt(val);
  const el = document.getElementById('hillshadeOpacityVal');
  if (el) el.textContent = pct + '%';
  if (_hillshadeLayer) _hillshadeLayer.setOpacity(pct / 100);
}

function toggleTopLabels(enabled) {
  if (_topLabelsLayer) { map.removeLayer(_topLabelsLayer); _topLabelsLayer = null; }
  if (!enabled) return;
  _topLabelsLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Esri Labels', maxZoom: 19, interactive: false
  });
  _topLabelsLayer.addTo(map);
}

function toggleSolarTerminator(enabled) {
  if (_terminatorLayer) { map.removeLayer(_terminatorLayer); _terminatorLayer = null; }
  if (!enabled) return;
  const now = new Date();
  const jd = now / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L_ = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * Math.PI / 180;
  const lambda = (L_ + 1.915 * Math.sin(g) + 0.02 * Math.sin(2*g)) * Math.PI / 180;
  const eps = 23.439 * Math.PI / 180;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const UTC_h = now.getUTCHours() + now.getUTCMinutes()/60;
  const ha0 = (UTC_h - 12) * 15 * Math.PI / 180;
  const pts = [];
  for (let lng = -180; lng <= 180; lng += 2) {
    const ha = ha0 + lng * Math.PI / 180;
    const lat = Math.atan(-Math.cos(ha) / Math.tan(dec)) * 180 / Math.PI;
    pts.push([lat, lng]);
  }
  _terminatorLayer = L.layerGroup([
    L.polyline(pts, { color: '#f59e0b', weight: 2, opacity: 0.8, dashArray: '6,4', interactive: false })
  ]).addTo(map);
}

function toggleRadarRings(enabled) {
  if (_radarRingsLayer) { map.removeLayer(_radarRingsLayer); _radarRingsLayer = null; }
  if (!enabled) return;
  const patnaLat = 25.5941, patnaLng = 85.1376;
  _radarRingsLayer = L.layerGroup();
  [50, 100, 150, 200, 250].forEach((km, i) => {
    const colors = ['#10b981','#38bdf8','#f59e0b','#f97316','#ef4444'];
    _radarRingsLayer.addLayer(L.circle([patnaLat, patnaLng], {
      radius: km * 1000, color: colors[i], weight: 1, opacity: 0.65, fill: false, dashArray: '5,5', interactive: false
    }));
    _radarRingsLayer.addLayer(L.marker([patnaLat + km/111, patnaLng], {
      icon: L.divIcon({ html: `<span style="font-size:9px;color:${colors[i]};font-weight:700;background:rgba(15,23,42,0.75);padding:1px 4px;border-radius:3px;">${km}km</span>`, className: '', iconAnchor: [10, 0] }), interactive: false
    }));
  });
  _radarRingsLayer.addTo(map);
  showToast('DWR Patna Radar Rings enabled');
}

// Layer Groups
const layers = {
  spotlightMask: L.layerGroup().addTo(map), // Dimmed outside India vignette
  cttRadar: L.layerGroup(),                 // Multi-Sensor Satellite CTT / Radar layer
  indiaGlow: L.layerGroup().addTo(map),     // Neon boundary glow layer (national contour)
  indiaOutline: L.layerGroup().addTo(map),  // India National outer perimeter border
  states: L.layerGroup(), // hidden by default; toggled via Layers dropdown
  stateLabels: L.layerGroup(), // hidden by default
  districts: L.layerGroup(),
  subdistricts: L.layerGroup(),
  stormTrail: L.layerGroup().addTo(map),    // Swath trail of older strikes (SCIT Model)
  stormTracks: L.layerGroup().addTo(map),   // Storm-Cell Trajectory vectors & numbered centroid markers
  markers: L.layerGroup().addTo(map),
  cluster: L.markerClusterGroup({
    maxClusterRadius: function(zoom) {
      const isKa = (STATE.showKa || STATE.markerStyle === 'ka' || STATE.markerColorMode === 'intensity');
      if (isKa) {
        // Badges are wide (~56px). Use larger radius at regional/state zoom so they cleanly club together
        if (zoom <= 5) return 85;
        if (zoom <= 7) return 68;
        if (zoom <= 9) return 52;
        if (zoom <= 11) return 40;
        return 30;
      }
      if (zoom <= 6) return 55;
      return 45;
    },
    spiderfyOnMaxZoom: true,
    showCoverageOnHover: false,
    chunkedLoading: true,
    chunkInterval: 50,
    chunkDelay: 10,
    disableClusteringAtZoom: 18,
    iconCreateFunction: function(cluster) {
      const count = cluster.getChildCount();
      return buildClusterIcon(count, cluster);
    }
  }),
  heat: null
};
window.layers = layers;

// ── Load India GeoJSON Layers Directly from Project Folders ──
async function initGeoJsonLayers() {
  // 0. India National Outer Boundary from data/india_country_outline.json
  try {
    let resOutline = await fetch('data/india_country_outline.json');
    if (!resOutline.ok) {
      resOutline = await fetch('https://biharmausam.com/swfc/Lightning/data/india_country_outline.json');
    }
    if (resOutline && resOutline.ok) {
      const outlineData = await resOutline.json();
      window._indiaOutlineGeoData = outlineData;
      renderIndiaOutline(outlineData);
      renderSpotlightMask(outlineData);
    }
  } catch (err) {
    console.warn('India country outline GeoJSON error:', err);
  }

  // 1. India States from Geojson/India/INDIA-states.geojso.geojson
  try {
    const res = await fetch('Geojson/India/INDIA-states.geojso.geojson');
    if (res.ok) {
      const data = await res.json();
      window.indiaStatesData = data;
      initSpatialStateIndex(data);
      resolveAllRawStrokesState();
      renderStatePolygons(data);
      populateStateDropdown(data);
      if (typeof LightningAnalysisEngine !== 'undefined') {
        LightningAnalysisEngine.setIndiaStatesGeoJSON(data);
      }
      if (STATE.rawStrokes && STATE.rawStrokes.length > 0) {
        applyFiltersAndRender();
        if (window._allStateNames) renderStateDropdownItems(window._allStateNames);
      }
    }
  } catch (err) {
    console.warn('India States GeoJSON error:', err);
  }

  // 2. India Districts from Geojson/India/INDIA_DISTRICTS.geojson
  try {
    const res = await fetch('Geojson/India/INDIA_DISTRICTS.geojson');
    if (res.ok) {
      const data = await res.json();
      window.indiaDistrictsData = data;
      if (STATE.showDistricts) {
        renderDistrictPolygons(data);
      }
      if (typeof LightningAnalysisEngine !== 'undefined') {
        LightningAnalysisEngine.setIndiaDistrictsGeoJSON(data);
      }
    }
  } catch (err) {
    console.warn('India Districts GeoJSON error:', err);
  }

  // 3. India Sub-districts are loaded lazily on-demand when opening Deep Analysis to eliminate lag
  // No massive 7.8MB startup download or SVG rendering
}

// ── India Spotlight / Non-India Vignette Mask (Dims surrounding world outside India) ──
function renderSpotlightMask(indiaGeoData) {
  if (indiaGeoData) _indiaOutlineGeoData = indiaGeoData;
  if (!_indiaOutlineGeoData || !_indiaOutlineGeoData.features) return;
  if (!layers.spotlightMask) return;

  layers.spotlightMask.clearLayers();

  const worldRing = [
    [-85, -180],
    [-85, 180],
    [85, 180],
    [85, -180]
  ];

  const holes = [];
  _indiaOutlineGeoData.features.forEach(f => {
    if (!f.geometry) return;
    const geom = f.geometry;
    if (geom.type === 'Polygon') {
      holes.push(geom.coordinates[0].map(c => [c[1], c[0]]));
    } else if (geom.type === 'MultiPolygon') {
      geom.coordinates.forEach(poly => {
        holes.push(poly[0].map(c => [c[1], c[0]]));
      });
    }
  });

  if (holes.length === 0) return;

  const currentOp = (_spotlightOpacity !== undefined && _spotlightOpacity > 0) ? _spotlightOpacity : 0.35;
  const effectiveOp = (typeof map !== 'undefined' && map && map.getZoom() <= 4.5) ? Math.min(0.14, currentOp) : currentOp;
  const maskPolygon = L.polygon([worldRing, ...holes], {
    pane: 'maskPane',
    fillColor: '#020617',
    fillOpacity: effectiveOp,
    color: 'transparent',
    weight: 0,
    interactive: false
  });

  layers.spotlightMask.addLayer(maskPolygon);
  if (currentOp === 0 && map.hasLayer(layers.spotlightMask)) {
    map.removeLayer(layers.spotlightMask);
  } else if (currentOp > 0 && !map.hasLayer(layers.spotlightMask)) {
    map.addLayer(layers.spotlightMask);
  }
  if (!window._wxGlobalSpotlightBound && typeof map !== 'undefined' && map) {
    window._wxGlobalSpotlightBound = true;
    map.on('zoomend', () => {
      if (!layers.spotlightMask || !STATE.showSpotlight) return;
      const baseOp = (_spotlightOpacity !== undefined && _spotlightOpacity > 0) ? _spotlightOpacity : 0.35;
      const zOp = map.getZoom() <= 4.5 ? Math.min(0.14, baseOp) : baseOp;
      layers.spotlightMask.eachLayer(l => {
        if (typeof l.setStyle === 'function') l.setStyle({ fillOpacity: zOp });
      });
    });
  }
}

function toggleSpotlightMask() {
  STATE.showSpotlight = !STATE.showSpotlight;
  const chk = document.getElementById('chkLayerSpotlight');
  if (chk) chk.checked = STATE.showSpotlight;
  const btn = document.getElementById('btnSpotlight');
  if (btn) {
    btn.classList.toggle('active', STATE.showSpotlight);
    btn.innerHTML = STATE.showSpotlight
      ? '<i class="fas fa-moon" style="color:#facc15;" id="iconSpotlightState"></i>'
      : '<i class="fas fa-sun" style="color:#94a3b8;" id="iconSpotlightState"></i>';
    btn.title = STATE.showSpotlight
      ? 'Spotlight: Dark Mode Vignette (Focus on India)'
      : 'Spotlight: Light Mode (Normal View)';
  }
  if (STATE.showSpotlight) {
    if (_spotlightOpacity === 0) {
      setSpotlightOpacity(35);
      const slider = document.getElementById('sliderSpotlightOpacity');
      if (slider) slider.value = 35;
    } else {
      if (!map.hasLayer(layers.spotlightMask)) map.addLayer(layers.spotlightMask);
    }
  } else {
    if (map.hasLayer(layers.spotlightMask)) map.removeLayer(layers.spotlightMask);
  }
  showToast(STATE.showSpotlight ? 'India Spotlight: ON (Vignette Dimming)' : 'India Spotlight: OFF');
}

// ── Multi-Sensor Satellite Radar / Cloud Top Temperature (CTT) Layer ──
function toggleCttRadar() {
  STATE.showCttRadar = !STATE.showCttRadar;
  const btn = document.getElementById('btnCttRadar');
  const legend = document.getElementById('cttLegendCard');
  if (btn) {
    btn.classList.toggle('active', STATE.showCttRadar);
    btn.innerHTML = STATE.showCttRadar
      ? '<i class="fas fa-bullseye" style="color:#a855f7;"></i>'
      : '<i class="fas fa-bullseye" style="color:#94a3b8;"></i>';
    btn.title = STATE.showCttRadar
      ? 'Radar/CTT: Simulated Satellite IR Cloud Top Temperature (ON)'
      : 'Radar/CTT: Simulated Satellite IR Cloud Top Temperature (OFF)';
  }
  if (legend) legend.style.display = STATE.showCttRadar ? 'block' : 'none';
  if (STATE.showCttRadar) {
    renderCttRadarLayer();
    if (!map.hasLayer(layers.cttRadar)) map.addLayer(layers.cttRadar);
  } else {
    if (map.hasLayer(layers.cttRadar)) map.removeLayer(layers.cttRadar);
  }
  showToast(STATE.showCttRadar ? 'Satellite CTT / Radar Layer: ON' : 'Satellite CTT / Radar Layer: OFF');
}

function renderCttRadarLayer() {
  if (!layers.cttRadar) return;
  layers.cttRadar.clearLayers();
  if (!STATE.showCttRadar) return;

  const strikes = STATE.filteredStrokes || [];
  if (strikes.length === 0) return;

  const cells = [];
  const redStrikes = strikes.filter(s => getStrokeTier(s) === 'red' || getStrokeTier(s) === 'yellow');
  const sample = redStrikes.length > 0 ? redStrikes : strikes.slice(0, 80);

  sample.forEach(s => {
    const lat = Number(s.latitude || s.lat);
    const lng = Number(s.longitude || s.lng);
    if (isNaN(lat) || isNaN(lng)) return;

    let added = false;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const dLat = Math.abs(c.lat - lat);
      const dLng = Math.abs(c.lng - lng);
      if (dLat < 0.45 && dLng < 0.45) {
        c.points.push([lat, lng]);
        c.lat = (c.lat * (c.points.length - 1) + lat) / c.points.length;
        c.lng = (c.lng * (c.points.length - 1) + lng) / c.points.length;
        added = true;
        break;
      }
    }
    if (!added && cells.length < 25) {
      cells.push({ lat, lng, points: [[lat, lng]] });
    }
  });

  cells.forEach(cell => {
    const pCount = cell.points.length;
    const scale = Math.min(1.45, 0.75 + pCount * 0.035);

    // Ring 1: Cirrus Anvil (-30°C to -45°C)
    layers.cttRadar.addLayer(L.circle([cell.lat, cell.lng], {
      radius: 48000 * scale,
      pane: 'cttPane',
      color: '#0284c7',
      weight: 1,
      opacity: 0.35,
      fillColor: '#0284c7',
      fillOpacity: 0.16,
      dashArray: '3, 4',
      interactive: false
    }));

    // Ring 2: Convective Tower (-45°C to -55°C)
    layers.cttRadar.addLayer(L.circle([cell.lat, cell.lng], {
      radius: 30000 * scale,
      pane: 'cttPane',
      color: '#10b981',
      weight: 1.2,
      opacity: 0.5,
      fillColor: '#22c55e',
      fillOpacity: 0.22,
      interactive: false
    }));

    // Ring 3: Severe Updraft (-55°C to -65°C)
    layers.cttRadar.addLayer(L.circle([cell.lat, cell.lng], {
      radius: 18000 * scale,
      pane: 'cttPane',
      color: '#f97316',
      weight: 1.5,
      opacity: 0.7,
      fillColor: '#ea580c',
      fillOpacity: 0.28,
      interactive: false
    }));

    // Ring 4: Overshooting Top (-65°C to -75°C+)
    layers.cttRadar.addLayer(L.circle([cell.lat, cell.lng], {
      radius: 8500 * scale,
      pane: 'cttPane',
      color: '#a855f7',
      weight: 2,
      opacity: 0.9,
      fillColor: '#7c3aed',
      fillOpacity: 0.38,
      interactive: false
    }));
  });
}

// ── Render Outer India National Outline & Multi-Tier Neon Glow (National Boundary Contour) ──
function renderIndiaOutline(indiaGeoData) {
  if (indiaGeoData) _indiaOutlineGeoData = indiaGeoData;
  if (!_indiaOutlineGeoData) return;

  if (layers.indiaOutline) layers.indiaOutline.clearLayers();
  if (layers.indiaGlow) layers.indiaGlow.clearLayers();

  const glowPane = map.getPane('indiaGlowPane');
  // Keep pane container filter strictly none to prevent rectangular window panel glow
  if (glowPane) glowPane.style.filter = 'none';

  // 1. Multi-Tier Boundary Neon Glow (Follows India national perimeter contour only)
  if (_glowIntensity > 0) {
    // Tier 1: Wide ambient halo diffusion
    L.geoJSON(_indiaOutlineGeoData, {
      pane: 'indiaGlowPane',
      style: {
        color: _glowColor,
        weight: _indiaBorderWidth + 20,
        opacity: 0.12 * _glowIntensity,
        fill: false,
        interactive: false,
        lineCap: 'round',
        lineJoin: 'round'
      }
    }).addTo(layers.indiaGlow);

    // Tier 2: Soft outer diffusion
    L.geoJSON(_indiaOutlineGeoData, {
      pane: 'indiaGlowPane',
      style: {
        color: _glowColor,
        weight: _indiaBorderWidth + 12,
        opacity: 0.25 * _glowIntensity,
        fill: false,
        interactive: false,
        lineCap: 'round',
        lineJoin: 'round'
      }
    }).addTo(layers.indiaGlow);

    // Tier 3: Vivid mid glow
    L.geoJSON(_indiaOutlineGeoData, {
      pane: 'indiaGlowPane',
      style: {
        color: _glowColor,
        weight: _indiaBorderWidth + 6,
        opacity: 0.45 * _glowIntensity,
        fill: false,
        interactive: false,
        lineCap: 'round',
        lineJoin: 'round'
      }
    }).addTo(layers.indiaGlow);

    // Tier 4: Intense core neon ring with drop-shadow directly on vector paths
    const coreGlowLayer = L.geoJSON(_indiaOutlineGeoData, {
      pane: 'indiaGlowPane',
      style: {
        color: _glowColor,
        weight: _indiaBorderWidth + 2,
        opacity: 0.85 * _glowIntensity,
        fill: false,
        interactive: false,
        lineCap: 'round',
        lineJoin: 'round'
      },
      onEachFeature: (_feature, layer) => {
        layer.on('add', () => {
          if (layer._path) {
            layer._path.style.filter = `drop-shadow(0 0 ${Math.round(2 + _glowIntensity * 6)}px ${_glowColor})`;
          }
        });
      }
    }).addTo(layers.indiaGlow);

    coreGlowLayer.eachLayer(l => {
      if (l._path) {
        l._path.style.filter = `drop-shadow(0 0 ${Math.round(2 + _glowIntensity * 6)}px ${_glowColor})`;
      }
    });
  }

  // 2. Soft underlying halo stroke for subtle depth
  L.geoJSON(_indiaOutlineGeoData, {
    pane: 'indiaBorderPane',
    style: {
      color: _indiaBorderColor,
      weight: _indiaBorderWidth * 1.5,
      opacity: 0.35,
      fill: false,
      interactive: false,
      lineCap: 'round',
      lineJoin: 'round'
    }
  }).addTo(layers.indiaOutline);

  // 3. Main India outer perimeter border
  L.geoJSON(_indiaOutlineGeoData, {
    pane: 'indiaBorderPane',
    style: {
      color: _indiaBorderColor,
      weight: _indiaBorderWidth,
      opacity: 0.98,
      fill: false,
      interactive: false,
      lineCap: 'round',
      lineJoin: 'round'
    }
  }).addTo(layers.indiaOutline);

  // Ensure both outer boundary and neon glow layers are actively attached to the map
  if (STATE.showIndiaOutline !== false && !map.hasLayer(layers.indiaOutline)) {
    map.addLayer(layers.indiaOutline);
  }
  if (_glowIntensity > 0 && STATE.showIndiaOutline !== false && !map.hasLayer(layers.indiaGlow)) {
    map.addLayer(layers.indiaGlow);
  }
}

// ── Universal State Name Extractor (Supports Old & New GeoJSON Formats) ──
function getStateFeatureName(f) {
  if (!f || !f.properties) return '';
  const p = f.properties;
  return (p.STNAME_SH || p.ST_NAME || p.STNAME || p.st_name || p.NAME || p.state_name || p.STATE || '').trim();
}

// ── Point-in-Polygon & Spatial State Indexing Engine ──
function initSpatialStateIndex(geoData) {
  if (!geoData || !geoData.features) return;
  geoData.features.forEach(f => {
    if (!f.geometry) return;
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    function scan(c) {
      if (!c || c.length === 0) return;
      if (typeof c[0] === 'number') {
        const curLng = c[0], curLat = c[1];
        if (curLat < minLat) minLat = curLat;
        if (curLat > maxLat) maxLat = curLat;
        if (curLng < minLng) minLng = curLng;
        if (curLng > maxLng) maxLng = curLng;
      } else {
        for (let i = 0; i < c.length; i++) scan(c[i]);
      }
    }
    scan(f.geometry.coordinates);
    f._bbox = { minLat, maxLat, minLng, maxLng };
  });
}

function pointInRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > p[1]) !== (yj > p[1])) &&
      (p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function resolveStateForPoint(lat, lng) {
  if (!window.indiaStatesData || !window.indiaStatesData.features) return null;
  const features = window.indiaStatesData.features;
  const pt = [lng, lat];
  for (let i = 0; i < features.length; i++) {
    const f = features[i];
    const bb = f._bbox;
    if (bb && lat >= bb.minLat && lat <= bb.maxLat && lng >= bb.minLng && lng <= bb.maxLng) {
      const geom = f.geometry;
      let inside = false;
      if (geom.type === 'Polygon') {
        inside = pointInRing(pt, geom.coordinates[0]);
      } else if (geom.type === 'MultiPolygon') {
        for (let k = 0; k < geom.coordinates.length; k++) {
          if (pointInRing(pt, geom.coordinates[k][0])) { inside = true; break; }
        }
      }
      if (inside) return getStateFeatureName(f);
    }
  }
  return null;
}

function resolveMaritimeOrState(lat, lng) {
  if (isNaN(lat) || isNaN(lng)) return 'Maritime / Border';
  // 1. Try Indian State resolution
  const state = resolveStateForPoint(lat, lng);
  if (state) return state;

  // 2. Fallback to LightningAnalysisEngine.resolveDistrict or resolveState if loaded
  if (typeof LightningAnalysisEngine !== 'undefined') {
    const md = LightningAnalysisEngine.resolveDistrict(lat, lng);
    if (md && md.state) return md.state;
    const ms = LightningAnalysisEngine.resolveState(lat, lng);
    if (ms) return ms;
  }

  // If states geojson is not loaded yet, don't falsely classify as oceanic maritime
  if (!window.indiaStatesData && (typeof LightningAnalysisEngine === 'undefined' || !LightningAnalysisEngine.stateSpatialIndex)) {
    return 'India';
  }

  // Oceanic & Maritime sectors surrounding India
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
}

function resolveAllRawStrokesState() {
  if (!STATE.rawStrokes || STATE.rawStrokes.length === 0) return;
  STATE.rawStrokes.forEach(s => {
    const lat = Number(s.latitude || s.lat);
    const lng = Number(s.longitude || s.lng);
    if (isNaN(lat) || isNaN(lng)) return;
    const cur = s._resolvedState;
    if (!cur || cur === 'India' || cur === 'India Region' || cur === 'Other' || cur === 'Maritime / Border') {
      const rSt = resolveMaritimeOrState(lat, lng);
      if (rSt && rSt !== 'India') {
        s._resolvedState = rSt;
      }
    }
  });
}

function renderStatePolygons(geoData) {
  if (!geoData) geoData = window.indiaStatesData;
  if (!geoData) return;
  layers.states.clearLayers();
  layers.stateLabels.clearLayers();

  // If a specific state is selected: ONLY render that state! (Hide all other state boundaries completely, exactly like Bihar Lightning)
  let featuresToRender = geoData.features;
  if (STATE.selectedState) {
    const normTarget = normalizeState(STATE.selectedState);
    featuresToRender = geoData.features.filter(f => {
      const sName = getStateFeatureName(f);
      return normalizeState(sName) === normTarget;
    });
  }

  const stGeoLayer = L.geoJSON({ type: 'FeatureCollection', features: featuresToRender }, {
    style: (_feature) => {
      if (STATE.selectedState) {
        return {
          color: '#f97316',
          weight: 3.0,
          opacity: 1.0,
          fillColor: '#f97316',
          fillOpacity: 0.05
        };
      }

      // Default All-India State Boundary Style (Crisp & High Contrast)
      return {
        color: _stateBorderColor || '#38bdf8',
        weight: _stateBorderWidth || 1.3,
        opacity: 0.85,
        fillColor: '#0284c7',
        fillOpacity: 0.02
      };
    },
    onEachFeature: (feature, layer) => {
      const sName = getStateFeatureName(feature);

      layer.on({
        mouseover: (e) => {
          if (!STATE.selectedState) {
            e.target.setStyle({ weight: Math.max(_stateBorderWidth + 1.2, 2.4), color: '#38bdf8', fillOpacity: 0.14 });
          }
        },
        mouseout: (e) => {
          stGeoLayer.resetStyle(e.target);
        },
        click: () => {
          if (window.PointForecastEngine?.pickMode || window.WindyRoutePlanner?.active || window.WindySearchToolsEngine?.activeTool) return;
          selectState(sName);
        }
      });

      // State Label
      try {
        const center = layer.getBounds().getCenter();
        const labelIcon = L.divIcon({
          className: 'state-text-label',
          html: `<div style="color:rgba(255,255,255,0.95);font-size:${STATE.selectedState ? '14px' : '10px'};font-weight:800;text-shadow:0 0 6px #000;white-space:nowrap;pointer-events:none;transform:translate(-50%,-50%);">${sName}</div>`,
          iconSize: [0, 0]
        });
        L.marker(center, { icon: labelIcon, interactive: false }).addTo(layers.stateLabels);
      } catch(e) {}
    }
  });

  stGeoLayer.addTo(layers.states);
  // State layer & labels added to map
  if (STATE.showStates && !map.hasLayer(layers.states)) layers.states.addTo(map);
  if (STATE.showStates && STATE.showLabels && !map.hasLayer(layers.stateLabels)) layers.stateLabels.addTo(map);
}

function renderDistrictPolygons(geoData) {
  layers.districts.clearLayers();
  L.geoJSON(geoData, {
    style: {
      color: '#8e44ad',
      weight: 0.8,
      opacity: 0.65,
      fillColor: '#8e44ad',
      fillOpacity: 0.02
    },
    onEachFeature: (feature, layer) => {
      const props = feature.properties || {};
      const dName = props.district || props.DISTRICT || 'District';
      const sName = props.state || props.STATE || '';
      layer.bindTooltip(`<b>${dName}</b> (${sName})`, { sticky: true, className: 'leaflet-data-pill' });
    }
  }).addTo(layers.districts);
}

// Toggle layer helpers
async function toggleBoundaryLayer(type) {
  if (type === 'indiaOutline') {
    STATE.showIndiaOutline = (STATE.showIndiaOutline === undefined) ? false : !STATE.showIndiaOutline;
    const chk = document.getElementById('chkLayerIndia');
    if (chk) chk.checked = STATE.showIndiaOutline;
    if (STATE.showIndiaOutline) {
      if (!map.hasLayer(layers.indiaOutline)) map.addLayer(layers.indiaOutline);
      if (_glowIntensity > 0 && !map.hasLayer(layers.indiaGlow)) map.addLayer(layers.indiaGlow);
      showToast('India National Boundary: ON');
    } else {
      if (map.hasLayer(layers.indiaOutline)) map.removeLayer(layers.indiaOutline);
      if (map.hasLayer(layers.indiaGlow)) map.removeLayer(layers.indiaGlow);
      showToast('India National Boundary: OFF');
    }
  } else if (type === 'spotlight') {
    toggleSpotlightMask();
  } else if (type === 'states') {
    STATE.showStates = !STATE.showStates;
    const btn = document.getElementById('btnLayerStates');
    if (STATE.showStates) {
      map.addLayer(layers.states);
      if (STATE.showLabels) map.addLayer(layers.stateLabels);
      btn?.classList.add('active');
    } else {
      map.removeLayer(layers.states);
      map.removeLayer(layers.stateLabels);
      btn?.classList.remove('active');
    }
  } else if (type === 'districts') {
    STATE.showDistricts = !STATE.showDistricts;
    const btn = document.getElementById('btnLayerDistricts');
    if (STATE.showDistricts) {
      map.addLayer(layers.districts);
      btn?.classList.add('active');
      showToast('India Districts Layer: ACTIVE');
    } else {
      map.removeLayer(layers.districts);
      btn?.classList.remove('active');
    }
  } else if (type === 'subdistricts') {
    STATE.showSubdistricts = !STATE.showSubdistricts;
    const btn = document.getElementById('btnLayerSubdistricts');
    const chk = document.getElementById('chkLayerSubdistricts');
    if (chk) chk.checked = STATE.showSubdistricts;
    if (STATE.showSubdistricts) {
      btn?.classList.add('active');
      if (STATE.selectedState) {
        renderSelectedStateSubdistricts(STATE.selectedState);
        showToast('Sub-Districts / Blocks Layer: ACTIVE for ' + STATE.selectedState);
      } else {
        showToast('ℹ️ Please select a State to display Block boundaries on the map');
      }
    } else {
      if (layers.subdistricts) {
        layers.subdistricts.clearLayers();
        if (map.hasLayer(layers.subdistricts)) map.removeLayer(layers.subdistricts);
      }
      btn?.classList.remove('active');
      showToast('Sub-Districts Layer: OFF');
    }
  }
}

function toggleStateLabels() {
  STATE.showLabels = !STATE.showLabels;
  const btn = document.getElementById('btnLayerLabels');
  if (STATE.showLabels && STATE.showStates) {
    map.addLayer(layers.stateLabels);
    btn?.classList.add('active');
  } else {
    map.removeLayer(layers.stateLabels);
    btn?.classList.remove('active');
  }
}

function togglePulseAnimation() {
  STATE.pulseAnimation = !STATE.pulseAnimation;
  renderLightningMarkers();
  showToast(STATE.pulseAnimation ? 'Ripple Flash: ON' : 'Ripple Flash: OFF');
}

function toggleBlinkingAnimation() {
  STATE.allowBlink = !STATE.allowBlink;
  const btn = document.getElementById('btnBlinkToggle');
  if (btn) {
    btn.classList.toggle('active', STATE.allowBlink);
    btn.innerHTML = STATE.allowBlink 
      ? '<i class="fas fa-wave-square" style="color:#ef4444;"></i> Blink: ON'
      : '<i class="fas fa-pause" style="color:#94a3b8;"></i> Blink: OFF';
  }
  renderLightningMarkers();
  showToast(STATE.allowBlink ? 'Blinking & Ripple Animation: ON' : 'Blinking & Ripple Animation: STOPPED');
}

function toggleMarkerStyle() {
  STATE.markerStyle = (STATE.markerStyle === 'icons') ? 'dots' : 'icons';
  if (!STATE.showMarkers) {
    STATE.showMarkers = true;
  }
  updateMarkerButtonsUI();
  renderLightningMarkers();
  showToast(STATE.markerStyle === 'dots' ? 'Marker Style: Tiny Categorized Dots' : 'Marker Style: Lightning Icons');
}

function toggleMarkersVisibility() {
  STATE.showMarkers = !STATE.showMarkers;
  if (STATE.showMarkers && !STATE.showDots && !STATE.showIcons && !STATE.showKa) {
    STATE.showDots = true;
  }
  syncMarkerControlsUI();
  updateMarkerButtonsUI();
  renderLightningMarkers();
  showToast(STATE.showMarkers ? 'Strike Markers: VISIBLE' : 'Strike Markers: HIDDEN');
}

function updateMarkerButtonsUI() {
  const btnStyle = document.getElementById('btnMarkerStyle');
  if (btnStyle) {
    if (STATE.markerStyle === 'dots') {
      btnStyle.innerHTML = '<i class="fas fa-circle-dot" style="color:#38bdf8;"></i> Style: Tiny Dots';
      btnStyle.classList.add('active');
    } else {
      btnStyle.innerHTML = '<i class="fas fa-bolt" style="color:#f59e0b;"></i> Style: Icons';
      btnStyle.classList.remove('active');
    }
  }
  const btnVis = document.getElementById('btnToggleMarkers');
  if (btnVis) {
    btnVis.classList.toggle('active', STATE.showMarkers);
    btnVis.innerHTML = STATE.showMarkers
      ? '<i class="fas fa-eye" style="color:#38bdf8;"></i> Markers: ON'
      : '<i class="fas fa-eye-slash" style="color:#94a3b8;"></i> Markers: OFF';
  }
}

function toggleClusterView() {
  STATE.useCluster = !STATE.useCluster;
  document.getElementById('btnLayerCluster').classList.toggle('active', STATE.useCluster);
  renderLightningMarkers();
  showToast(STATE.useCluster ? 'Marker Clustering: ON' : 'Individual Markers: ON');
}

function toggleDSSStormCloud() {
  STATE.useHeatmap = !STATE.useHeatmap;
  const btn = document.getElementById('btnDSSCloud');
  if (btn) btn.classList.toggle('active', STATE.useHeatmap);
  const chk = document.getElementById('chkDSSCloudToggle');
  if (chk) chk.checked = STATE.useHeatmap;
  showToast(STATE.useHeatmap ? 'DSS Storm Cloud: ON' : 'DSS Storm Cloud: OFF');
  renderLightningMarkers();
}

// Backwards compatibility alias
function toggleHeatmapView() {
  toggleDSSStormCloud();
}

// ── DSS Gradient Presets & Color Customization (6 Distinct Meteorological Levels) ──
const DSS_GRADIENT_PRESETS = {
  imd_radar: {
    name: 'IMD DSS Radar',
    colors: ['#4f46e5', '#06b6d4', '#22c55e', '#facc15', '#f97316', '#ef4444'],
    gradient: {
      0.05: '#4f46e5',
      0.22: '#06b6d4',
      0.45: '#22c55e',
      0.65: '#facc15',
      0.82: '#f97316',
      0.98: '#ef4444'
    }
  },
  thermal: {
    name: 'Thermal IR Doppler',
    colors: ['#312e81', '#7c3aed', '#ec4899', '#f43f5e', '#f97316', '#ffffff'],
    gradient: {
      0.05: '#312e81',
      0.22: '#7c3aed',
      0.45: '#ec4899',
      0.65: '#f43f5e',
      0.82: '#f97316',
      0.98: '#ffffff'
    }
  },
  electric: {
    name: 'Neon Electric',
    colors: ['#083344', '#06b6d4', '#10b981', '#84cc16', '#facc15', '#f43f5e'],
    gradient: {
      0.05: '#083344',
      0.22: '#06b6d4',
      0.45: '#10b981',
      0.65: '#84cc16',
      0.82: '#facc15',
      0.98: '#f43f5e'
    }
  },
  volcano: {
    name: 'Volcano Magma',
    colors: ['#1e293b', '#475569', '#ea580c', '#dc2626', '#f97316', '#fef08a'],
    gradient: {
      0.05: '#1e293b',
      0.22: '#475569',
      0.45: '#ea580c',
      0.65: '#dc2626',
      0.82: '#f97316',
      0.98: '#fef08a'
    }
  },
  emerald: {
    name: 'Emerald Storm',
    colors: ['#083344', '#0284c7', '#059669', '#10b981', '#84cc16', '#facc15'],
    gradient: {
      0.05: '#083344',
      0.22: '#0284c7',
      0.45: '#059669',
      0.65: '#10b981',
      0.82: '#84cc16',
      0.98: '#facc15'
    }
  },
  cyber: {
    name: 'Cyber Plasma',
    colors: ['#1e1b4b', '#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#fbbf24'],
    gradient: {
      0.05: '#1e1b4b',
      0.22: '#6366f1',
      0.45: '#a855f7',
      0.65: '#ec4899',
      0.82: '#f43f5e',
      0.98: '#fbbf24'
    }
  },
  monsoon: {
    name: 'Deep Ocean Monsoon',
    colors: ['#0f172a', '#1e40af', '#0284c7', '#06b6d4', '#2dd4bf', '#f0fdf4'],
    gradient: {
      0.05: '#0f172a',
      0.22: '#1e40af',
      0.45: '#0284c7',
      0.65: '#06b6d4',
      0.82: '#2dd4bf',
      0.98: '#f0fdf4'
    }
  },
  hailstorm: {
    name: 'Severe Hailstorm',
    colors: ['#172554', '#3b82f6', '#06b6d4', '#eab308', '#dc2626', '#7f1d1d'],
    gradient: {
      0.05: '#172554',
      0.22: '#3b82f6',
      0.45: '#06b6d4',
      0.65: '#eab308',
      0.82: '#dc2626',
      0.98: '#7f1d1d'
    }
  }
};

function getHeatmapRadius() {
  const z = map.getZoom();
  if (z <= 4) return 32;
  if (z <= 5) return 26;
  if (z <= 6) return 22;
  if (z <= 7) return 18;
  if (z <= 8) return 15;
  if (z <= 10) return 12;
  return 10;
}

function getHeatmapGradient() {
  const g = STATE.dssGradient;
  if (g && g.preset && DSS_GRADIENT_PRESETS[g.preset]) {
    return DSS_GRADIENT_PRESETS[g.preset].gradient;
  }
  const c = (g && Array.isArray(g.colors) && g.colors.length === 6)
    ? g.colors
    : ['#4f46e5', '#06b6d4', '#22c55e', '#facc15', '#f97316', '#ef4444'];
  return {
    0.05: c[0],
    0.22: c[1],
    0.45: c[2],
    0.65: c[3],
    0.82: c[4],
    0.98: c[5]
  };
}

function toggleDSSColorsModal() {
  const m = document.getElementById('dssColorsModal');
  if (!m) return;
  if (m.style.display === 'block') {
    m.style.display = 'none';
  } else {
    m.style.display = 'block';
    syncDssModalUI();
  }
}

function closeDSSColorsModal() {
  const m = document.getElementById('dssColorsModal');
  if (m) m.style.display = 'none';
}

function syncDssModalUI() {
  const g = STATE.dssGradient;
  document.querySelectorAll('.dss-preset-btn').forEach(b => b.classList.remove('active'));
  if (g.preset && document.getElementById('btnPreset_' + g.preset)) {
    document.getElementById('btnPreset_' + g.preset).classList.add('active');
  }
  const c = (g && Array.isArray(g.colors) && g.colors.length === 6)
    ? g.colors
    : ['#4f46e5', '#06b6d4', '#22c55e', '#facc15', '#f97316', '#ef4444'];

  for (let i = 1; i <= 6; i++) {
    const inp = document.getElementById('dssColor' + i);
    if (inp && c[i - 1]) inp.value = c[i - 1];
  }

  const bar = document.getElementById('dssPreviewGradientBar');
  if (bar) {
    bar.style.background = `linear-gradient(to right, ${c[0]} 0%, ${c[1]} 22%, ${c[2]} 45%, ${c[3]} 65%, ${c[4]} 82%, ${c[5]} 100%)`;
  }
}

function updateColorDropdownActive(presetKey) {
  document.querySelectorAll('.color-preset-btn').forEach(b => b.classList.remove('active'));
  const activeBtn = document.getElementById('cpBtn_' + presetKey);
  if (activeBtn) activeBtn.classList.add('active');
}

function applyDssPreset(key) {
  if (!DSS_GRADIENT_PRESETS[key]) return;
  const p = DSS_GRADIENT_PRESETS[key];
  STATE.dssGradient = {
    preset: key,
    colors: [...p.colors]
  };
  localStorage.setItem('swfc_dss_gradient', JSON.stringify(STATE.dssGradient));
  syncDssModalUI();
  updateColorDropdownActive(key);
  if (STATE.useHeatmap) renderLightningMarkers();
  // Refresh cluster icons to reflect new palette when Multi Cloud Color is active
  if (STATE.multiCloudColor && layers.cluster) layers.cluster.refreshClusters();
  showToast('DSS Gradient Preset: ' + p.name);
}

function onCustomColorChange() {
  const colors = [];
  for (let i = 1; i <= 6; i++) {
    const inp = document.getElementById('dssColor' + i);
    colors.push(inp ? inp.value : '#4f46e5');
  }
  STATE.dssGradient = {
    preset: null, // custom
    colors: colors
  };
  localStorage.setItem('swfc_dss_gradient', JSON.stringify(STATE.dssGradient));
  syncDssModalUI();
  if (STATE.useHeatmap) renderLightningMarkers();
}

function resetDssGradient() {
  applyDssPreset('imd_radar');
}

// ── Advanced Lightning Time Filter State & Handlers ──
const LT_FILTER_STATE = {
  mode: 'slots', // 'slots' | 'slider'
  slots: {
    last_5: false,
    last_10: false,
    last_15: false,
    last_30: false,
    last_60: false,
    last_90: false,
    last_180: false,
    all: true  // Default active: All available strikes
  },
  slider: {
    start: 0,
    end: 180
  }
};

// ── Primary Sidebar Weather Mode Switcher (Lightning vs Satellite vs Model Forecast vs DeepMind vs Radar vs AQI) ──
function selectSidebarWeatherMode(mode) {
  const cardLt = document.getElementById('wlsCardLightning');
  const cardSat = document.getElementById('wlsCardSatellite');
  const cardModel = document.getElementById('wlsCardModelForecast');
  const cardDm = document.getElementById('wlsCardDeepMind');
  const cardRadar = document.getElementById('wlsCardRadar');
  const cardAqi = document.getElementById('wlsCardAQI');
  const secLt = document.getElementById('wlsLightningSection');
  const secSat = document.getElementById('wlsSatelliteSection');
  const secModel = document.getElementById('wlsModelForecastSection');
  const secDm = document.getElementById('wlsDeepMindSection');
  const secRadar = document.getElementById('wlsRadarSection');
  const secAqi = document.getElementById('wlsAQISection');
  const secDynamic = document.getElementById('wlsDynamicLayerSection');

  // Hide all configuration sub-sections
  if (secLt) secLt.style.display = 'none';
  if (secSat) secSat.style.display = 'none';
  if (secModel) secModel.style.display = 'none';
  if (secDm) secDm.style.display = 'none';
  if (secRadar) secRadar.style.display = 'none';
  if (secAqi) secAqi.style.display = 'none';
  if (secDynamic) secDynamic.style.display = 'none';

  if (mode === 'deepmind') {
    cardDm?.classList.add('active', 'dm-active');
    const tgDm = document.getElementById('wlsToggleDeepMind');
    if (tgDm) tgDm.checked = true;
    if (secDm) secDm.style.display = 'flex';
    if (window.DeepMindWeatherLabEngine && !window.DeepMindWeatherLabEngine.active) {
      window.DeepMindWeatherLabEngine.toggle(true);
    }
    if (window.WeatherLayerController) window.WeatherLayerController.activeState['deepmind'] = true;
  } else if (mode === 'model_forecast') {
    cardModel?.classList.add('active');
    const tgModel = document.getElementById('wlsToggleModelForecast');
    if (tgModel) tgModel.checked = true;
    if (secModel) secModel.style.display = 'flex';
    if (window.NumericalModelEngine && !window.NumericalModelEngine.active) {
      window.NumericalModelEngine.toggle(true);
    }
    if (window.WeatherLayerController) window.WeatherLayerController.activeState['model_forecast'] = true;
  } else if (mode === 'satellite') {
    cardSat?.classList.add('active');
    const tgSat = document.getElementById('wlsToggleSatellite');
    if (tgSat) tgSat.checked = true;
    if (secSat) secSat.style.display = 'flex';

    // Auto-activate satellite layer on map if currently off
    if (window.HimawariSatelliteEngine && !window.HimawariSatelliteEngine.isActive) {
      window.HimawariSatelliteEngine.toggle(true);
    }
    if (window.HimawariSatelliteEngine) {
      window.HimawariSatelliteEngine.syncUI();
    }
    if (window.WeatherLayerController) window.WeatherLayerController.activeState['satellite'] = true;
  } else if (mode === 'radar') {
    cardRadar?.classList.add('active');
    const tgRadar = document.getElementById('wlsToggleRadar');
    if (tgRadar) tgRadar.checked = true;
    if (secRadar) secRadar.style.display = 'flex';
    if (window.RadarLayerEngine && !window.RadarLayerEngine.isActive) {
      window.RadarLayerEngine.toggle(true);
    }
    if (window.RadarLayerEngine) {
      window.RadarLayerEngine.syncUI();
    }
    if (window.WeatherLayerController) window.WeatherLayerController.activeState['radar'] = true;
  } else if (mode === 'aqi') {
    cardAqi?.classList.add('active');
    const tgAqi = document.getElementById('wlsToggleAQI');
    if (tgAqi) tgAqi.checked = true;
    if (secAqi) secAqi.style.display = 'flex';
    if (window.WeatherXAQIEngine && !window.WeatherXAQIEngine.isActive) {
      window.WeatherXAQIEngine.toggle(true);
    }
    if (window.WeatherXAQIEngine) {
      window.WeatherXAQIEngine.syncUI();
    }
    if (window.WeatherLayerController) window.WeatherLayerController.activeState['aqi'] = true;
  } else if (mode === 'dynamic') {
    if (secDynamic) secDynamic.style.display = 'flex';
  } else {
    // default: lightning mode
    cardLt?.classList.add('active');
    const tgLt = document.getElementById('wlsToggleLightning');
    if (tgLt) tgLt.checked = true;
    if (secLt) secLt.style.display = 'flex';
    if (window.STATE && !window.STATE.lightningActive) {
      if (typeof toggleLightningMaster === 'function') toggleLightningMaster(true);
    }
    if (window.WeatherLayerController) window.WeatherLayerController.activeState['lightning'] = true;
  }

  if (window.WeatherLayerController) {
    window.WeatherLayerController.syncPriorityCheckboxes();
  }
}

function toggleSidebarAQILayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleAQI')?.checked;
  var chk = document.getElementById('wlsToggleAQI');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardAQI');
  if (card) card.classList.toggle('active', isAct);

  if (window.WeatherXAQIEngine) {
    window.WeatherXAQIEngine.toggle(isAct);
  }
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['aqi'] = isAct;
  }
  if (isAct) {
    if (window.WeatherLayerController) {
      WeatherLayerController.onAqiActivated();
    }
    selectSidebarWeatherMode('aqi');
  } else {
    var secAqi = document.getElementById('wlsAQISection');
    if (secAqi) secAqi.style.display = 'none';
    if (window.WeatherLayerController) {
      WeatherLayerController.syncPriorityCheckboxes();
    }
  }
}

function toggleSidebarDeepMindLayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleDeepMind')?.checked;
  var chk = document.getElementById('wlsToggleDeepMind');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardDeepMind');
  if (card) card.classList.toggle('active', isAct);

  if (window.DeepMindWeatherLabEngine) {
    window.DeepMindWeatherLabEngine.toggle(isAct);
  }
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['deepmind'] = isAct;
  }
  if (isAct) {
    selectSidebarWeatherMode('deepmind');
  } else {
    var secDm = document.getElementById('wlsDeepMindSection');
    if (secDm) secDm.style.display = 'none';
    if (window.WeatherLayerController) {
      WeatherLayerController.syncPriorityCheckboxes();
    }
  }
}

function toggleSidebarModelLayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleModelForecast')?.checked;
  var chk = document.getElementById('wlsToggleModelForecast');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardModelForecast');
  if (card) card.classList.toggle('active', isAct);

  if (window.NumericalModelEngine) {
    window.NumericalModelEngine.toggle(isAct);
  }
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['model_forecast'] = isAct;
  }
  if (isAct) {
    selectSidebarWeatherMode('model_forecast');
  } else {
    var secModel = document.getElementById('wlsModelForecastSection');
    if (secModel) secModel.style.display = 'none';
    if (window.WeatherLayerController) {
      WeatherLayerController.syncPriorityCheckboxes();
    }
  }
}

function toggleSidebarLightningLayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleLightning')?.checked;
  var chk = document.getElementById('wlsToggleLightning');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardLightning');
  if (card) card.classList.toggle('active', isAct);

  if (typeof toggleLightningMaster === 'function') {
    toggleLightningMaster(isAct);
  }
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['lightning'] = isAct;
  }
  if (isAct) {
    selectSidebarWeatherMode('lightning');
  } else {
    if (window.WeatherLayerController) {
      WeatherLayerController.syncPriorityCheckboxes();
    }
  }
}

function toggleSidebarSatelliteLayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleSatellite')?.checked;
  var chk = document.getElementById('wlsToggleSatellite');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardSatellite');
  if (card) card.classList.toggle('active', isAct);

  if (window.HimawariSatelliteEngine) {
    window.HimawariSatelliteEngine.toggle(isAct);
  }
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['satellite'] = isAct;
  }
  if (isAct) {
    selectSidebarWeatherMode('satellite');
  } else {
    var secSat = document.getElementById('wlsSatelliteSection');
    if (secSat) secSat.style.display = 'none';
    if (window.WeatherLayerController) {
      WeatherLayerController.syncPriorityCheckboxes();
    }
  }
}

function toggleWeatherLayersSidebar(forceState) {
  const sidebar = document.getElementById('weatherLayersSidebar');
  const btn = document.getElementById('btnToggleWeatherLayers');
  if (!sidebar) return;
  const isCurrentlyCollapsed = sidebar.classList.contains('sidebar-collapsed');
  const shouldCollapse = (typeof forceState === 'boolean') ? !forceState : !isCurrentlyCollapsed;

  if (shouldCollapse) {
    sidebar.classList.add('sidebar-collapsed');
    if (btn) {
      btn.classList.add('panel-closed');
      const badge = btn.querySelector('.toggle-badge');
      if (badge) badge.textContent = 'Hidden';
      btn.setAttribute('title', 'Weather Layers: Hidden (Click to Show)');
    }
  } else {
    sidebar.classList.remove('sidebar-collapsed');
    if (btn) {
      btn.classList.remove('panel-closed');
      const badge = btn.querySelector('.toggle-badge');
      if (badge) badge.textContent = 'Visible';
      btn.setAttribute('title', 'Weather Layers & HUD (Click to Hide)');
    }
  }
}

function toggleLightningTimePanel() {
  const p = document.getElementById('lightningTimePanel');
  const btn = document.getElementById('ltCollapseBtn');
  if (!p) return;
  p.classList.toggle('collapsed');
  if (btn) {
    btn.textContent = p.classList.contains('collapsed') ? '+' : '−';
  }
}

function setLtFilterMode(mode) {
  if (window.LightningFilterEngine && typeof window.LightningFilterEngine.setLtFilterMode === 'function') {
    return window.LightningFilterEngine.setLtFilterMode(mode);
  }
  if (window.LT_FILTER_STATE) window.LT_FILTER_STATE.mode = mode;
  const tabSlots = document.getElementById('tabModeSlots');
  const tabSlider = document.getElementById('tabModeSlider');
  const tabKa = document.getElementById('tabModeKa');
  const tabHeight = document.getElementById('tabModeHeight');
  const tabDischarge = document.getElementById('tabModeDischarge');
  const tabSat = document.getElementById('tabModeSatellite');
  const viewSlots = document.getElementById('ltViewSlots');
  const viewSlider = document.getElementById('ltViewSlider');
  const viewKa = document.getElementById('ltViewKa');
  const viewHeight = document.getElementById('ltViewHeight');
  const viewDischarge = document.getElementById('ltViewDischarge');
  const viewSat = document.getElementById('ltViewSatellite');
  const badge = document.getElementById('ltActiveBadge');

  [tabSlots, tabSlider, tabKa, tabHeight, tabDischarge, tabSat].forEach(t => t?.classList.remove('active'));
  [viewSlots, viewSlider, viewKa, viewHeight, viewDischarge, viewSat].forEach(v => { if (v) v.style.display = 'none'; });

  if (mode === 'slots') {
    tabSlots?.classList.add('active');
    if (viewSlots) viewSlots.style.display = 'block';
    if (badge) badge.textContent = 'Slots';
  } else if (mode === 'slider') {
    tabSlider?.classList.add('active');
    if (viewSlider) viewSlider.style.display = 'block';
    if (badge) badge.textContent = 'Slider';
  } else if (mode === 'ka') {
    tabKa?.classList.add('active');
    if (viewKa) viewKa.style.display = 'block';
    if (badge) badge.textContent = 'Peak kA';
    if (typeof syncKaFilterUI === 'function') syncKaFilterUI();
    if (window.STATE && window.STATE.markerColorMode !== 'intensity' && typeof setMarkerColorMode === 'function') {
      setMarkerColorMode('intensity');
    }
  } else if (mode === 'height') {
    tabHeight?.classList.add('active');
    if (viewHeight) viewHeight.style.display = 'block';
    if (badge) badge.textContent = 'Height';
    if (typeof syncHeightFilterUI === 'function') syncHeightFilterUI();
    if (window.STATE && window.STATE.markerColorMode !== 'height' && typeof setMarkerColorMode === 'function') {
      setMarkerColorMode('height');
    }
  } else if (mode === 'discharge') {
    tabDischarge?.classList.add('active');
    if (viewDischarge) viewDischarge.style.display = 'block';
    if (badge) badge.textContent = 'Discharge';
    if (typeof syncDischargeFilterUI === 'function') syncDischargeFilterUI();
    if (window.STATE && window.STATE.markerColorMode !== 'classification' && typeof setMarkerColorMode === 'function') {
      setMarkerColorMode('classification');
    }
  } else if (mode === 'satellite') {
    selectSidebarWeatherMode('satellite');
    return;
  }
  if (typeof applyFiltersAndRender === 'function') applyFiltersAndRender();
}

// ── Height & Discharge Filter Sub-Modes and Handlers ──
function setHeightSubMode(subMode) {
  if (!STATE.heightFilter) return;
  STATE.heightFilter.mode = subMode;

  const btnCats = document.getElementById('btnHeightSubCats');
  const btnRange = document.getElementById('btnHeightSubRange');
  const viewCats = document.getElementById('ltHeightViewCategories');
  const viewRange = document.getElementById('ltHeightViewRange');
  const quickActs = document.getElementById('heightCatQuickActions');

  if (subMode === 'categories') {
    btnCats?.classList.add('active');
    btnRange?.classList.remove('active');
    if (viewCats) viewCats.style.display = 'block';
    if (viewRange) viewRange.style.display = 'none';
    if (quickActs) quickActs.style.display = 'flex';
  } else {
    btnRange?.classList.add('active');
    btnCats?.classList.remove('active');
    if (viewRange) viewRange.style.display = 'block';
    if (viewCats) viewCats.style.display = 'none';
    if (quickActs) quickActs.style.display = 'none';
  }

  applyFiltersAndRender();
}

function getHeightCategoryKey(altKm) {
  const h = Number(altKm) || 0;
  if (h < 2) return 'under_2';
  if (h < 4) return 'c_2_4';
  if (h < 6) return 'c_4_6';
  if (h < 8) return 'c_6_8';
  if (h < 10) return 'c_8_10';
  if (h < 12) return 'c_10_12';
  return 'over_12';
}

function onHeightCategoryToggle(catKey) {
  if (!STATE.heightFilter || !STATE.heightFilter.categories) return;
  const current = !!STATE.heightFilter.categories[catKey];
  STATE.heightFilter.categories[catKey] = !current;
  syncHeightFilterUI();
  applyFiltersAndRender();
}

function toggleAllHeightCategories(selectAll) {
  if (!STATE.heightFilter || !STATE.heightFilter.categories) return;
  const keys = ['under_2', 'c_2_4', 'c_4_6', 'c_6_8', 'c_8_10', 'c_10_12', 'over_12'];
  keys.forEach(k => {
    STATE.heightFilter.categories[k] = !!selectAll;
  });
  syncHeightFilterUI();
  applyFiltersAndRender();
}

function onHeightSliderInput(val) {
  if (!STATE.heightFilter) return;
  const maxH = parseFloat(val);
  STATE.heightFilter.rangeMax = maxH;
  const disp = document.getElementById('ltHeightSliderValDisplay');
  if (disp) disp.textContent = `0 km — ${maxH} km`;
  applyFiltersAndRender();
}

function setHeightSliderPreset(min, max) {
  if (!STATE.heightFilter) return;
  STATE.heightFilter.rangeMin = min;
  STATE.heightFilter.rangeMax = max;
  STATE.heightFilter.mode = 'range';

  const slider = document.getElementById('ltHeightSliderRange');
  if (slider) slider.value = max;

  const disp = document.getElementById('ltHeightSliderValDisplay');
  if (disp) disp.textContent = `${min} km — ${max >= 25 ? '25+ km' : max + ' km'}`;

  document.querySelectorAll('#ltHeightViewRange .lt-chip').forEach(c => {
    const txt = c.textContent.trim();
    const matches = (min === 0 && max === 2 && txt === '< 2km') ||
                    (min === 2 && max === 6 && txt === '2–6km') ||
                    (min === 6 && max === 10 && txt === '6–10km') ||
                    (min === 10 && max === 25 && txt === '> 10km') ||
                    (min === 0 && max === 25 && txt === 'All');
    c.classList.toggle('active', matches);
  });

  applyFiltersAndRender();
}

function syncHeightFilterUI() {
  if (!STATE.heightFilter) return;
  const cats = STATE.heightFilter.categories || {};
  const keys = ['under_2', 'c_2_4', 'c_4_6', 'c_6_8', 'c_8_10', 'c_10_12', 'over_12'];
  keys.forEach(k => {
    const isChecked = !!cats[k];
    const row = document.getElementById(`h_slot_${k}`);
    if (row) {
      row.classList.toggle('active', isChecked);
      const inp = row.querySelector('input[type="checkbox"]');
      if (inp) inp.checked = isChecked;
    }
  });
}

function onDischargeCheckboxToggle(type) {
  if (!STATE.dischargeFilter) return;
  if (type === 'cg') {
    const chk = document.getElementById('chkDischargeCg');
    STATE.dischargeFilter.cg = chk ? chk.checked : !STATE.dischargeFilter.cg;
  } else if (type === 'ic') {
    const chk = document.getElementById('chkDischargeIc');
    STATE.dischargeFilter.ic = chk ? chk.checked : !STATE.dischargeFilter.ic;
  } else if (type === 'ildn') {
    const chk = document.getElementById('chkDischargeIldn');
    STATE.dischargeFilter.ildn = chk ? chk.checked : !STATE.dischargeFilter.ildn;
  }
  syncDischargeFilterUI();
  applyFiltersAndRender();
}

function toggleAllDischarge(selectBoth) {
  if (!STATE.dischargeFilter) return;
  STATE.dischargeFilter.cg = !!selectBoth;
  STATE.dischargeFilter.ic = !!selectBoth;
  STATE.dischargeFilter.ildn = !!selectBoth;
  syncDischargeFilterUI();
  applyFiltersAndRender();
}

function toggleDischargeInvert() {
  if (!STATE.dischargeFilter) return;
  STATE.dischargeFilter.cg = !STATE.dischargeFilter.cg;
  STATE.dischargeFilter.ic = !STATE.dischargeFilter.ic;
  STATE.dischargeFilter.ildn = !STATE.dischargeFilter.ildn;
  syncDischargeFilterUI();
  applyFiltersAndRender();
}

function syncDischargeFilterUI() {
  if (!STATE.dischargeFilter) return;
  const rowCg = document.getElementById('dis_slot_cg');
  const chkCg = document.getElementById('chkDischargeCg');
  if (rowCg) rowCg.classList.toggle('active', !!STATE.dischargeFilter.cg);
  if (chkCg) chkCg.checked = !!STATE.dischargeFilter.cg;

  const rowIc = document.getElementById('dis_slot_ic');
  const chkIc = document.getElementById('chkDischargeIc');
  if (rowIc) rowIc.classList.toggle('active', !!STATE.dischargeFilter.ic);
  if (chkIc) chkIc.checked = !!STATE.dischargeFilter.ic;

  const rowIldn = document.getElementById('dis_slot_ildn');
  const chkIldn = document.getElementById('chkDischargeIldn');
  if (rowIldn) rowIldn.classList.toggle('active', !!STATE.dischargeFilter.ildn);
  if (chkIldn) chkIldn.checked = !!STATE.dischargeFilter.ildn;
}

window.syncHeightFilterUI = syncHeightFilterUI;
window.syncDischargeFilterUI = syncDischargeFilterUI;
window.setHeightSubMode = setHeightSubMode;
window.onHeightCategoryToggle = onHeightCategoryToggle;
window.toggleAllHeightCategories = toggleAllHeightCategories;
window.onHeightSliderInput = onHeightSliderInput;
window.setHeightSliderPreset = setHeightSliderPreset;
window.onDischargeCheckboxToggle = onDischargeCheckboxToggle;
window.toggleAllDischarge = toggleAllDischarge;
window.toggleDischargeInvert = toggleDischargeInvert;

function checkLightningHeightMatch(s) {
  if (!STATE.heightFilter) return true;
  const hf = STATE.heightFilter;
  const strokeType = (s.stroke_type || s.type || (Number(s.height_km || s.height || s.height_m) > 0 ? 'IC' : 'CG')).toUpperCase();
  const isCg = (strokeType === 'CG' || (!s.stroke_type && Number(s.height_km || s.height || s.height_m) === 0));
  const altKm = Number(s.height_km !== undefined ? s.height_km : (s.height_m ? s.height_m / 1000 : (s.height ? s.height / 1000 : 0))) || (isCg ? 0 : 3.5);

  if (hf.mode === 'range') {
    const maxH = hf.rangeMax !== undefined ? hf.rangeMax : 25;
    return altKm >= 0 && altKm <= maxH;
  } else {
    const catKey = getHeightCategoryKey(altKm);
    return !!hf.categories[catKey];
  }
}

function checkLightningDischargeMatch(s) {
  if (!STATE.dischargeFilter) return true;
  const df = STATE.dischargeFilter;
  const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
  if (isIldn && df.ildn === false) return false;

  const strokeType = (s.stroke_type || s.type || (Number(s.height_km || s.height || s.height_m) > 0 ? 'IC' : 'CG')).toUpperCase();
  const isCg = (strokeType === 'CG' || (!s.stroke_type && Number(s.height_km || s.height || s.height_m) === 0));
  if (isCg && !df.cg) return false;
  if (!isCg && !df.ic) return false;
  return true;
}

function toggleMarkerValuesDisplay() {
  STATE.showMarkerValues = !STATE.showMarkerValues;
  const btn = document.getElementById('btnToggleMarkerValues');
  const lbl = document.getElementById('lblMarkerValuesText');
  const dropLbl = document.getElementById('lblDropValStatus');
  if (btn) btn.classList.toggle('active', STATE.showMarkerValues);
  if (lbl) {
    lbl.textContent = STATE.showMarkerValues ? 'ON' : 'OFF';
    lbl.style.color = STATE.showMarkerValues ? '#38bdf8' : '#94a3b8';
  }
  if (dropLbl) {
    dropLbl.textContent = STATE.showMarkerValues ? 'ON' : 'OFF';
    dropLbl.style.color = STATE.showMarkerValues ? '#38bdf8' : '#94a3b8';
  }
  renderLightningMarkers();
  showToast(STATE.showMarkerValues ? '🏷️ Strike Values: ON' : '🏷️ Strike Values: OFF');
}

function openKaFilterPanel() {
  const p = document.getElementById('lightningTimePanel');
  if (p && p.classList.contains('collapsed')) {
    toggleLightningTimePanel();
  }
  setLtFilterMode('ka');
}

function setKaSubMode(subMode) {
  if (!STATE.kaFilter) return;
  STATE.kaFilter.mode = subMode;

  const btnCats = document.getElementById('btnKaSubCats');
  const btnRange = document.getElementById('btnKaSubRange');
  const viewCats = document.getElementById('ltKaViewCategories');
  const viewRange = document.getElementById('ltKaViewRange');
  const quickActs = document.getElementById('kaCatQuickActions');

  if (subMode === 'categories') {
    btnCats?.classList.add('active');
    btnRange?.classList.remove('active');
    if (viewCats) viewCats.style.display = 'block';
    if (viewRange) viewRange.style.display = 'none';
    if (quickActs) quickActs.style.display = 'flex';
  } else {
    btnRange?.classList.add('active');
    btnCats?.classList.remove('active');
    if (viewRange) viewRange.style.display = 'block';
    if (viewCats) viewCats.style.display = 'none';
    if (quickActs) quickActs.style.display = 'none';
  }

  applyFiltersAndRender();
}

function getKaCategoryKey(ka) {
  const val = Math.abs(Number(ka) || 0);
  if (val < 5) return 'under_5';
  if (val < 10) return 'c_5_10';
  if (val < 15) return 'c_10_15';
  if (val < 30) return 'c_15_30';
  if (val < 50) return 'c_30_50';
  if (val < 75) return 'c_50_75';
  if (val < 100) return 'c_75_100';
  return 'over_100';
}

function syncKaFilterUI() {
  const kf = STATE.kaFilter;
  if (!kf) return;
  const cats = kf.categories || {};

  const allCatKeys = ['under_5', 'c_5_10', 'c_10_15', 'c_15_30', 'c_30_50', 'c_50_75', 'c_75_100', 'over_100'];
  allCatKeys.forEach(k => {
    const isChecked = !!cats[k];

    // 1. Sync Filter panel slot
    const panelSlot = document.getElementById('ka_slot_' + k);
    if (panelSlot) {
      panelSlot.classList.toggle('active', isChecked);
      const cb = panelSlot.querySelector('input[type="checkbox"]');
      if (cb) cb.checked = isChecked;
    }

    // 2. Sync Legend row
    const legRow = document.getElementById('legRow_' + k);
    const legCb = document.getElementById('legCb_' + k);
    if (legRow) {
      legRow.classList.toggle('dimmed', !isChecked);
    }
    if (legCb) {
      legCb.checked = isChecked;
    }
  });
}

function onKaCategoryToggle(catKey) {
  if (!STATE.kaFilter) return;
  STATE.kaFilter.mode = 'categories';
  const cur = STATE.kaFilter.categories[catKey];
  STATE.kaFilter.categories[catKey] = !cur;

  // If all are unchecked, re-check all to avoid blank screen
  const anyChecked = Object.values(STATE.kaFilter.categories).some(v => v);
  if (!anyChecked) {
    STATE.kaFilter.categories[catKey] = true;
  }

  syncKaFilterUI();
  applyFiltersAndRender();
}

function toggleKaCategoryFromLegend(catKey, event) {
  if (event) event.stopPropagation();
  onKaCategoryToggle(catKey);
}

function toggleAllKaCategories(selectAll) {
  if (!STATE.kaFilter) return;
  STATE.kaFilter.mode = 'categories';
  const allCatKeys = ['under_5', 'c_5_10', 'c_10_15', 'c_15_30', 'c_30_50', 'c_50_75', 'c_75_100', 'over_100'];
  allCatKeys.forEach(k => {
    STATE.kaFilter.categories[k] = !!selectAll;
  });
  syncKaFilterUI();
  applyFiltersAndRender();
}

function onKaSliderInput() {
  if (!STATE.kaFilter) return;
  const startInp = document.getElementById('ltKaSliderStart');
  const endInp = document.getElementById('ltKaSliderEnd');
  if (!startInp || !endInp) return;

  let startVal = parseFloat(startInp.value);
  let endVal = parseFloat(endInp.value);

  if (startVal > endVal) {
    endVal = startVal;
    endInp.value = endVal;
  }

  STATE.kaFilter.rangeMin = startVal;
  STATE.kaFilter.rangeMax = endVal;
  STATE.kaFilter.mode = 'range';

  const sTxt = document.getElementById('ltKaStartValTxt');
  const eTxt = document.getElementById('ltKaEndValTxt');
  const dTxt = document.getElementById('ltKaSliderValDisplay');
  if (sTxt) sTxt.textContent = startVal + ' kA';
  if (eTxt) eTxt.textContent = (endVal >= 150 ? '150+ kA' : endVal + ' kA');
  if (dTxt) dTxt.textContent = `${startVal} — ${endVal >= 150 ? '150+' : endVal} kA`;

  document.querySelectorAll('#ltKaViewRange .lt-chip').forEach(c => c.classList.remove('active'));
  applyFiltersAndRender();
}

function setKaSliderPreset(min, max) {
  if (!STATE.kaFilter) return;
  STATE.kaFilter.rangeMin = min;
  STATE.kaFilter.rangeMax = max;
  STATE.kaFilter.mode = 'range';

  const startInp = document.getElementById('ltKaSliderStart');
  const endInp = document.getElementById('ltKaSliderEnd');
  if (startInp) startInp.value = min;
  if (endInp) endInp.value = max;

  const sTxt = document.getElementById('ltKaStartValTxt');
  const eTxt = document.getElementById('ltKaEndValTxt');
  const dTxt = document.getElementById('ltKaSliderValDisplay');
  if (sTxt) sTxt.textContent = min + ' kA';
  if (eTxt) eTxt.textContent = (max >= 150 ? '150+ kA' : max + ' kA');
  if (dTxt) dTxt.textContent = `${min} — ${max >= 150 ? '150+' : max} kA`;

  document.querySelectorAll('#ltKaViewRange .lt-chip').forEach(c => {
    const txt = c.textContent.trim();
    const matches = (min === 0 && max === 5 && txt === '< 5k') ||
                    (min === 0 && max === 15 && txt === '< 15k') ||
                    (min === 5 && max === 15 && txt === '5–15k') ||
                    (min === 15 && max === 50 && txt === '15–50k') ||
                    (min === 50 && max === 150 && txt === '> 50k') ||
                    (min === 0 && max === 150 && txt === 'All kA');
    c.classList.toggle('active', matches);
  });

  applyFiltersAndRender();
}

function checkLightningKaMatch(s) {
  if (!STATE.kaFilter) return true;
  const ka = Math.abs(Number(s.intensity_ka) || 0);
  const kf = STATE.kaFilter;

  if (kf.mode === 'range') {
    const min = (typeof kf.rangeMin === 'number') ? kf.rangeMin : 0;
    const max = (typeof kf.rangeMax === 'number') ? kf.rangeMax : 150;
    if (ka < min) return false;
    if (max < 150 && ka > max) return false;
    return true;
  }

  // Categories mode
  const catKey = getKaCategoryKey(ka);
  if (kf.categories && kf.categories[catKey] === false) {
    return false;
  }
  return true;
}

function onLtFilterChange(changedVal) {
  const checkboxes = document.querySelectorAll('#ltSlotsList input[type="checkbox"]');

  if (changedVal) {
    const targetCb = Array.from(checkboxes).find(cb => cb.value === changedVal);
    if (targetCb && targetCb.checked) {
      // Exclusively select this window so user gets exactly what they clicked
      checkboxes.forEach(cb => {
        if (cb !== targetCb) cb.checked = false;
      });
    }
  }

  // If user unchecked everything, default back to 'all'
  const anyChecked = Array.from(checkboxes).some(cb => cb.checked);
  if (!anyChecked) {
    const allCb = Array.from(checkboxes).find(cb => cb.value === 'all');
    if (allCb) allCb.checked = true;
  }

  checkboxes.forEach(cb => {
    LT_FILTER_STATE.slots[cb.value] = cb.checked;
    const row = cb.closest('.lt-slot-row');
    if (row) {
      row.classList.toggle('active', cb.checked);
    }
  });

  // Sync top bar timeDrop label & active state
  const reverseMap = {
    'last_5': { val: '5m', label: 'Last 5 min (5m)' },
    'last_10': { val: '10m', label: 'Last 10 min (10m)' },
    'last_15': { val: '15m', label: 'Last 15 min (15m)' },
    'last_30': { val: '30m', label: 'Last 30 min (30m)' },
    'last_60': { val: '1h', label: 'Last 1 hr (60m)' },
    'last_90': { val: '1.5h', label: 'Last 1.5 hr (90m)' },
    'last_180': { val: '3h', label: 'Last 3 hr (180m)' },
    'all': { val: 'all', label: 'All Available (180m)' }
  };
  const activeSlotKey = Object.keys(LT_FILTER_STATE.slots).find(k => LT_FILTER_STATE.slots[k]) || 'all';
  if (reverseMap[activeSlotKey]) {
    const item = reverseMap[activeSlotKey];
    STATE.currentTimePreset = item.val;
    const lbl = document.getElementById('timeDropLabel');
    if (lbl) lbl.textContent = item.label;
    document.querySelectorAll('#timeDrop .mtb-dd-item').forEach(b => {
      b.classList.remove('active');
      if (b.getAttribute('onclick') && b.getAttribute('onclick').includes(`'${item.val}'`)) {
        b.classList.add('active');
      }
    });
  }

  // If user selected 3hr or all and current loaded data < 180 min, fetch full 180m
  if ((LT_FILTER_STATE.slots['last_180'] || LT_FILTER_STATE.slots['all']) && STATE.loadedWindowMin < 180) {
    if (typeof fetchLiveStrikes === 'function') {
      fetchLiveStrikes(false, 180);
      return;
    }
  }

  applyFiltersAndRender();
}

function onLtSliderInput() {
  const startInp = document.getElementById('ltSliderStart');
  const endInp = document.getElementById('ltSliderEnd');
  if (!startInp || !endInp) return;

  let startVal = parseInt(startInp.value, 10);
  let endVal = parseInt(endInp.value, 10);

  if (startVal > endVal) {
    endVal = startVal;
    endInp.value = endVal;
  }

  LT_FILTER_STATE.slider.start = startVal;
  LT_FILTER_STATE.slider.end = endVal;

  const sTxt = document.getElementById('ltStartValTxt');
  const eTxt = document.getElementById('ltEndValTxt');
  const dTxt = document.getElementById('ltSliderValDisplay');
  if (sTxt) sTxt.textContent = startVal + ' min ago';
  if (eTxt) eTxt.textContent = endVal + ' min ago';
  if (dTxt) dTxt.textContent = `${startVal}m — ${endVal}m ago`;

  document.querySelectorAll('.lt-chip').forEach(c => c.classList.remove('active'));
  applyFiltersAndRender();
}

function setLtSliderPreset(start, end) {
  LT_FILTER_STATE.slider.start = start;
  LT_FILTER_STATE.slider.end = end;

  const startInp = document.getElementById('ltSliderStart');
  const endInp = document.getElementById('ltSliderEnd');
  if (startInp) startInp.value = start;
  if (endInp) endInp.value = end;

  const sTxt = document.getElementById('ltStartValTxt');
  const eTxt = document.getElementById('ltEndValTxt');
  const dTxt = document.getElementById('ltSliderValDisplay');
  if (sTxt) sTxt.textContent = start + ' min ago';
  if (eTxt) eTxt.textContent = end + ' min ago';
  if (dTxt) dTxt.textContent = `${start}m — ${end}m ago`;

  document.querySelectorAll('.lt-chip').forEach(c => {
    const txt = c.textContent.trim();
    const matches = (start === 0 && end === 5 && txt === '5m') ||
                    (start === 0 && end === 10 && txt === '10m') ||
                    (start === 0 && end === 15 && txt === '15m') ||
                    (start === 0 && end === 30 && txt === '30m') ||
                    (start === 0 && end === 60 && txt === '1h') ||
                    (start === 0 && end === 90 && txt === '1.5h') ||
                    (start === 0 && end === 180 && (txt === '3h' || txt === 'All'));
    c.classList.toggle('active', matches);
  });

  const presetMap = {
    5: { val: '5m', label: 'Last 5 min (5m)' },
    10: { val: '10m', label: 'Last 10 min (10m)' },
    15: { val: '15m', label: 'Last 15 min (15m)' },
    30: { val: '30m', label: 'Last 30 min (30m)' },
    60: { val: '1h', label: 'Last 1 hr (60m)' },
    90: { val: '1.5h', label: 'Last 1.5 hr (90m)' },
    180: { val: 'all', label: 'All Available (180m)' }
  };
  if (start === 0 && presetMap[end]) {
    const item = presetMap[end];
    STATE.currentTimePreset = item.val;
    const lbl = document.getElementById('timeDropLabel');
    if (lbl) lbl.textContent = item.label;
    document.querySelectorAll('#timeDrop .mtb-dd-item').forEach(b => {
      b.classList.remove('active');
      if (b.getAttribute('onclick') && b.getAttribute('onclick').includes(`'${item.val}'`)) {
        b.classList.add('active');
      }
    });
  }

  applyFiltersAndRender();
}

// Universal timestamp parser across IITM, ILDN, and Combined feeds
function parseStrokeTimestampMs(s) {
  if (!s) return 0;
  if (s.timestamp) {
    let ts = String(s.timestamp).trim();
    if (!ts.includes('+') && !ts.includes('Z') && !ts.includes('-0') && !ts.includes('+0')) {
      ts += '+05:30';
    }
    const t = new Date(ts).getTime();
    if (!isNaN(t)) return t;
  }
  const timeStr = s.stroke_time || s.time || s.datetime;
  if (timeStr) {
    let isoStr = String(timeStr).trim().replace(' ', 'T');
    if (!isoStr.includes('+') && !isoStr.includes('Z') && !isoStr.includes('-0') && !isoStr.includes('+0')) {
      isoStr += '+05:30';
    }
    const t = new Date(isoStr).getTime();
    if (!isNaN(t)) return t;
  }
  if (typeof s.age_minutes === 'number') {
    return Date.now() - (s.age_minutes * 60000);
  }
  return 0;
}

// Universal age calculator in minutes (relative to real-time or virtual playback time)
function getStrokeAgeMins(s, refTimeMs = null) {
  if (window.StrikePlayback && window.StrikePlayback.isPlaying && window.StrikePlayback.currentVirtualTime) {
    const t = parseStrokeTimestampMs(s);
    if (t > 0) return Math.max(0, (window.StrikePlayback.currentVirtualTime - t) / 60000);
  }
  if (refTimeMs) {
    const t = parseStrokeTimestampMs(s);
    if (t > 0) return Math.max(0, (refTimeMs - t) / 60000);
  }

  // 1. If record already has server-computed age_minutes (e.g. from IMD NOVA), use it directly!
  if (typeof s.age_minutes === 'number' && !isNaN(s.age_minutes) && s.age_minutes >= 0 && s.age_minutes <= 720) {
    return s.age_minutes;
  }

  // 2. Otherwise calculate age from timestamp relative to current time or feed anchor
  const strikeTimeMs = parseStrokeTimestampMs(s);
  if (strikeTimeMs > 0) {
    const now = Date.now();
    // If newest strike is >20 min older than now (stale snapshot/offline feed), anchor to newest record
    let anchor = now;
    if (STATE.maxStrikeTimeMs && (now - STATE.maxStrikeTimeMs > 20 * 60 * 1000)) {
      anchor = STATE.maxStrikeTimeMs;
    }
    return Math.max(0, (anchor - strikeTimeMs) / 60000);
  }

  return 0;
}

function checkLightningTimeMatch(ageMins) {
  if (LT_FILTER_STATE.mode === 'slider') {
    return ageMins >= LT_FILTER_STATE.slider.start && ageMins <= LT_FILTER_STATE.slider.end;
  }

  const sl = LT_FILTER_STATE.slots;

  // If 'all' is selected or no slot selected, allow all
  if (sl['all']) return true;
  const anyActive = Object.values(sl).some(v => v);
  if (!anyActive) return true;

  if (sl['last_5'] && ageMins <= 5) return true;
  if (sl['last_10'] && ageMins <= 10) return true;
  if (sl['last_15'] && ageMins <= 15) return true;
  if (sl['last_30'] && ageMins <= 30) return true;
  if (sl['last_60'] && ageMins <= 60) return true;
  if (sl['last_90'] && ageMins <= 90) return true;
  if (sl['last_180'] && ageMins <= 180) return true;

  return false;
}

function updateLtSlotCounts() {
  const counts = {
    last_5: 0,
    last_10: 0,
    last_15: 0,
    last_30: 0,
    last_60: 0,
    last_90: 0,
    last_180: 0,
    all: 0,
    sliderMatch: 0
  };

  const start = LT_FILTER_STATE.slider.start;
  const end = LT_FILTER_STATE.slider.end;

  STATE.rawStrokes.forEach(s => {
    const age = getStrokeAgeMins(s);
    if (age <= 5) counts.last_5++;
    if (age <= 10) counts.last_10++;
    if (age <= 15) counts.last_15++;
    if (age <= 30) counts.last_30++;
    if (age <= 60) counts.last_60++;
    if (age <= 90) counts.last_90++;
    if (age <= 180) counts.last_180++;
    counts.all++;
    if (age >= start && age <= end) counts.sliderMatch++;
  });

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = Number(val).toLocaleString();
  };

  setVal('cnt_last_5', counts.last_5);
  setVal('cnt_last_10', counts.last_10);
  setVal('cnt_last_15', counts.last_15);
  setVal('cnt_last_30', counts.last_30);
  setVal('cnt_last_60', counts.last_60);
  setVal('cnt_last_90', counts.last_90);
  setVal('cnt_last_180', counts.last_180);
  setVal('cnt_all', counts.all);
  setVal('ltSliderMatchCount', counts.sliderMatch);

  // Peak Current (kA) categories & range counts
  const kaCounts = {
    under_5: 0,
    c_5_10: 0,
    c_10_15: 0,
    c_15_30: 0,
    c_30_50: 0,
    c_50_75: 0,
    c_75_100: 0,
    over_100: 0,
    rangeMatch: 0
  };

  const kMin = (STATE.kaFilter && typeof STATE.kaFilter.rangeMin === 'number') ? STATE.kaFilter.rangeMin : 0;
  const kMax = (STATE.kaFilter && typeof STATE.kaFilter.rangeMax === 'number') ? STATE.kaFilter.rangeMax : 150;

  STATE.rawStrokes.forEach(s => {
    const ka = (typeof resolveStrokeKa === 'function') ? resolveStrokeKa(s).ka : Math.abs(Number(s.intensity_ka) || 0);
    if (ka < 5) kaCounts.under_5++;
    else if (ka < 10) kaCounts.c_5_10++;
    else if (ka < 15) kaCounts.c_10_15++;
    else if (ka < 30) kaCounts.c_15_30++;
    else if (ka < 50) kaCounts.c_30_50++;
    else if (ka < 75) kaCounts.c_50_75++;
    else if (ka < 100) kaCounts.c_75_100++;
    else kaCounts.over_100++;

    if (ka >= kMin && (kMax >= 150 || ka <= kMax)) {
      kaCounts.rangeMatch++;
    }
  });

  setVal('cnt_ka_under_5', kaCounts.under_5);
  setVal('cnt_ka_c_5_10', kaCounts.c_5_10);
  setVal('cnt_ka_c_10_15', kaCounts.c_10_15);
  setVal('cnt_ka_c_15_30', kaCounts.c_15_30);
  setVal('cnt_ka_c_30_50', kaCounts.c_30_50);
  setVal('cnt_ka_c_50_75', kaCounts.c_50_75);
  setVal('cnt_ka_c_75_100', kaCounts.c_75_100);
  setVal('cnt_ka_over_100', kaCounts.over_100);
  setVal('ltKaSliderMatchCount', kaCounts.rangeMatch);

  // Height (Altitude) Categories counts (7 Tiers matching 3D Explorer)
  const hCounts = {
    under_2: 0,
    c_2_4: 0,
    c_4_6: 0,
    c_6_8: 0,
    c_8_10: 0,
    c_10_12: 0,
    over_12: 0
  };

  // Discharge (Classification) counts
  const disCounts = {
    cg: 0,
    ic: 0,
    ildn: 0
  };

  STATE.rawStrokes.forEach(s => {
    const strokeType = (s.stroke_type || s.type || (Number(s.height_km || s.height || s.height_m) > 0 ? 'IC' : 'CG')).toUpperCase();
    const isCg = (strokeType === 'CG' || (!s.stroke_type && Number(s.height_km || s.height || s.height_m) === 0));
    const altKm = Number(s.height_km !== undefined ? s.height_km : (s.height_m ? s.height_m / 1000 : (s.height ? s.height / 1000 : 0))) || (isCg ? 0 : 3.5);
    const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));

    if (altKm < 2) hCounts.under_2++;
    else if (altKm < 4) hCounts.c_2_4++;
    else if (altKm < 6) hCounts.c_4_6++;
    else if (altKm < 8) hCounts.c_6_8++;
    else if (altKm < 10) hCounts.c_8_10++;
    else if (altKm < 12) hCounts.c_10_12++;
    else hCounts.over_12++;

    if (isCg) disCounts.cg++;
    else disCounts.ic++;
    if (isIldn) disCounts.ildn++;
  });

  setVal('cnt_h_under_2', hCounts.under_2);
  setVal('cnt_h_c_2_4', hCounts.c_2_4);
  setVal('cnt_h_c_4_6', hCounts.c_4_6);
  setVal('cnt_h_c_6_8', hCounts.c_6_8);
  setVal('cnt_h_c_8_10', hCounts.c_8_10);
  setVal('cnt_h_c_10_12', hCounts.c_10_12);
  setVal('cnt_h_over_12', hCounts.over_12);

  setVal('cnt_dis_cg', disCounts.cg);
  setVal('cnt_dis_ic', disCounts.ic);
  setVal('cnt_dis_ildn', disCounts.ildn);
}

// ── Helper: Build viewport bounding box query string ──
function _getViewportBBoxParams() {
  if (!STATE._viewportEnabled || !map) return '';
  try {
    const b = map.getBounds();
    const z = map.getZoom();
    const sw = b.getSouthWest();
    const ne = b.getNorthEast();
    return `&west=${sw.lng.toFixed(4)}&south=${sw.lat.toFixed(4)}&east=${ne.lng.toFixed(4)}&north=${ne.lat.toFixed(4)}&zoom=${Math.round(z)}`;
  } catch (e) {
    return '';
  }
}

// ── Helper: Get viewport key for dedup (rounded to 0.5° grid) ──
function _getViewportKey() {
  if (!map) return '';
  try {
    const b = map.getBounds();
    const z = map.getZoom();
    const round = (v) => (Math.round(v * 2) / 2).toFixed(1);
    return `${round(b.getSouthWest().lat)},${round(b.getSouthWest().lng)},${round(b.getNorthEast().lat)},${round(b.getNorthEast().lng)},z${Math.round(z)}`;
  } catch (e) {
    return '';
  }
}

// ── Helper: Client-side viewport filter (Disabled to keep nationwide strike dataset stable in memory) ──
function _filterByViewport(records, _paddingFactor = 0.15) {
  return records;
}

// ── Helper: Get zoom-based limit ──
function _getZoomBasedLimit(windowMin) {
  return windowMin > 180 ? 15000 : (windowMin > 90 ? 10000 : 7000);
}

// ── Fetch Lightning Data (Progressive Loading with Nationwide Cache Protection) ──
async function fetchLiveStrikes(isManual = false, targetWindowMin = null) {
  const spin = document.getElementById('refreshSpinIcon');
  if (spin) spin.classList.add('fa-spin');

  const windowMin = targetWindowMin || STATE.fetchWindowMin || 90;
  STATE.loadedWindowMin = windowMin;
  const ildnHours = (windowMin / 60).toFixed(1);
  const limit = _getZoomBasedLimit(windowMin);

  try {
    const curSrc = (STATE.selectedSource || 'all').toLowerCase();
    let records = [];

    const forceParam = isManual ? '&force=1' : '';
    const cb = Date.now();
    const maxFallbackAge = Math.max(windowMin, 180);
    const filterFreshFallback = (list) => (list || []).filter(s => getStrokeAgeMins(s) <= maxFallbackAge);

    if (curSrc === 'all') {
      // Fetch BOTH IITM and ILDN live APIs FIRST in parallel!
      const [resIitm, resIldn] = await Promise.allSettled([
        fetch(`fetch_nova_lightning.php?source=IITM&window_min=${windowMin}&limit=${limit}${forceParam}&_cb=${cb}`).then(r => r.ok ? r.json() : Promise.reject(r.status)),
        fetch(`api/records.php?source=ildn&hours=${ildnHours}&limit=${limit}&_cb=${cb}`).then(r => r.ok ? r.json() : Promise.reject(r.status))
      ]);

      let iitmList = [];
      if (resIitm.status === 'fulfilled' && resIitm.value && resIitm.value.status !== 'error') {
        iitmList = resIitm.value.records || resIitm.value.strokes || (Array.isArray(resIitm.value) ? resIitm.value : []);
        iitmList = filterFreshFallback(iitmList);
        iitmList.forEach(s => { s.source = 'IITM'; });
      } else {
        try {
          const fbIitm = await fetch(`data/live_lightning_iitm.json?_cb=${cb}`).then(r => r.ok ? r.json() : null);
          if (fbIitm) {
            iitmList = filterFreshFallback(fbIitm.records || fbIitm.strokes || (Array.isArray(fbIitm) ? fbIitm : []));
            iitmList.forEach(s => { s.source = 'IITM'; });
          }
        } catch (e) {}
      }

      let ildnList = [];
      if (resIldn.status === 'fulfilled' && resIldn.value && resIldn.value.status !== 'error') {
        ildnList = resIldn.value.records || resIldn.value.strokes || (Array.isArray(resIldn.value) ? resIldn.value : []);
        ildnList = filterFreshFallback(ildnList);
      } else {
        try {
          const fb = await fetch(`data/live_lightning_ildn.json?_cb=${cb}`).then(r => r.ok ? r.json() : null).catch(() => null);
          if (fb) {
            ildnList = filterFreshFallback(fb.records || fb.strokes || (Array.isArray(fb) ? fb : []));
          }
        } catch (e) {}
      }
      ildnList.forEach((s, idx) => {
        s.source = 'ILDN';
        if (!s.id) s.id = `ILDN_${s.timestamp || ''}_${idx}`;
      });
      records = [...iitmList, ...ildnList];
    } else if (curSrc === 'iitm') {
      let liveOk = false;
      let res = await fetch(`fetch_nova_lightning.php?source=IITM&window_min=${windowMin}&limit=${limit}${forceParam}&_cb=${cb}`).catch(() => null);
      if (res && res.ok) {
        liveOk = true;
      } else {
        res = await fetch(`data/live_lightning_iitm.json?_cb=${cb}`).catch(() => null);
      }
      if (res && res.ok) {
        try {
          const data = await res.json();
          const rawList = data.records || (Array.isArray(data) ? data : (data.strokes || []));
          records = filterFreshFallback(rawList);
          records.forEach(s => { s.source = 'IITM'; });
        } catch(e) { records = []; }
      }
      // Only if live IITM check failed or had 0 strokes in active window, check live ILDN API
      const freshIitm = records.filter(s => getStrokeAgeMins(s) <= windowMin);
      if (freshIitm.length === 0 && !liveOk) {
        try {
          let fbRes = await fetch(`api/records.php?source=ildn&hours=${ildnHours}&limit=${limit}&_cb=${cb}`).catch(() => null);
          let fbData = fbRes && fbRes.ok ? await fbRes.json() : null;
          let fbList = fbData && (fbData.records || fbData.strokes) ? (fbData.records || fbData.strokes) : [];
          fbList = filterFreshFallback(fbList);
          if (fbList.length > 0) {
            fbList.forEach((s, idx) => {
              s.source = 'ILDN';
              if (!s.id) s.id = `ILDN_${s.timestamp || ''}_${idx}`;
            });
            records = fbList;
          }
        } catch (e) {}
      }
    } else {
      // ILDN
      let res = await fetch(`api/records.php?source=ildn&hours=${ildnHours}&limit=${limit}&_cb=${cb}`).catch(() => null);
      let data = res && res.ok ? await res.json() : null;
      if (data && (data.records || data.strokes)) {
        records = filterFreshFallback(data.records || data.strokes);
      } else {
        const fb = await fetch(`data/live_lightning_ildn.json?_cb=${cb}`).then(r => r.ok ? r.json() : null).catch(() => null);
        records = fb ? filterFreshFallback(fb.records || fb.strokes || (Array.isArray(fb) ? fb : [])) : [];
      }
      records.forEach((s, idx) => {
        s.source = 'ILDN';
        if (!s.id) s.id = `ILDN_${s.timestamp || ''}_${idx}`;
      });
    }

    // Detect new strikes
    let newStrikeDetected = false;
    records.forEach(r => {
      if (!STATE.previousIds.has(r.id)) {
        newStrikeDetected = true;
        STATE.previousIds.add(r.id);
      }
    });

    if (newStrikeDetected && STATE.previousIds.size > records.length && isManual === false) {
      playStrikeChime();
      showToast(`⚡ New ${curSrc.toUpperCase()} strokes detected across India!`);
    }

    let maxTime = 0;
    records.forEach(s => {
      const t = parseStrokeTimestampMs(s);
      if (t > maxTime) maxTime = t;
    });
    STATE.maxStrikeTimeMs = maxTime;
    STATE.rawStrokes = records;
    STATE._lastViewportKey = _getViewportKey();

    // 1. Instantly render markers and update counts on the map
    applyFiltersAndRender();

    // 2. Resolve states and dropdown asynchronously without blocking the UI
    setTimeout(() => {
      resolveAllRawStrokesState();
      if (window._allStateNames) {
        renderStateDropdownItems(window._allStateNames);
      }
    }, 15);

    if (typeof StrikePlayback !== 'undefined' && StrikePlayback.updateDataStatusUI) {
      StrikePlayback.updateDataStatusUI();
    }

    const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const srcLabel = curSrc === 'iitm' ? 'IITM (IMD NOVA)' : (curSrc === 'ildn' ? 'ILDN' : 'All Networks (Combined)');
    document.getElementById('legendLastUpdated').textContent = `Updated ${nowStr} (${srcLabel}) [${windowMin}m]`;
    if (isManual) showToast(`⚡ ${srcLabel} Data Refreshed: ${records.length} strikes (${windowMin}m window)`);
  } catch (err) {
    if (err.name === 'AbortError') {
      // Silently ignore aborted requests (user panned/zoomed before fetch completed)
      return;
    }
    console.error('Error fetching lightning strokes:', err);
  } finally {
    if (spin) setTimeout(() => spin.classList.remove('fa-spin'), 600);
    STATE._viewportFetchActive = false;
  }
}

// ── Relative Age & Tier Resolver (Red <30m, Yellow 30-60m, Green 60-90m, White >90m) ──
function getStrokeTier(s) {
  if (s._playbackTier) return s._playbackTier;
  if (s.tier && s.tier !== 'blue') return s.tier;
  if (s.tier === 'blue') return 'archived';
  if (s.age_category && s.age_category !== 'blue') return s.age_category;
  if (s.age_category === 'blue') return 'archived';
  const ageMins = getStrokeAgeMins(s);
  if (ageMins < 30) return 'red';
  if (ageMins < 60) return 'yellow';
  if (ageMins < 90) return 'green';
  return 'archived';
}

// ── Filter and Render ──
function applyFiltersAndRender() {
  STATE.filteredStrokes = STATE.rawStrokes.filter(s => {
    const tier = getStrokeTier(s);
    if (!STATE.activeTiers[tier]) return false;

    const ageMins = getStrokeAgeMins(s);
    if (!checkLightningTimeMatch(ageMins)) return false;

    if (!checkLightningPhysicsMatch(s)) return false;

    if (!checkLightningKaMatch(s)) return false;

    if (!checkLightningHeightMatch(s)) return false;

    if (!checkLightningDischargeMatch(s)) return false;

    // Individual State Filter
    if (STATE.selectedState) {
      const normSel = normalizeState(STATE.selectedState);
      let sState = normalizeState(s._resolvedState || s.state);

      let match = (sState === normSel);
      if (!match && (!s._resolvedState || s._resolvedState === 'India' || s._resolvedState === 'Other')) {
        const rSt = resolveMaritimeOrState(Number(s.latitude || s.lat), Number(s.longitude || s.lng));
        if (rSt) {
          s._resolvedState = rSt;
          if (normalizeState(rSt) === normSel) match = true;
        }
      }
      if (!match) return false;
    }

    return true;
  });

  updateLtSlotCounts();
  updatePhysicsFilterStats();

  renderLightningMarkers();
  updateStatistics();

  if (typeof LightningAnalysisEngine !== 'undefined') {
    setTimeout(() => {
      if (typeof LightningAnalysisEngine !== 'undefined') {
        const analysis = LightningAnalysisEngine.analyze(STATE.filteredStrokes);
        LightningAnalysisEngine.renderOnMap(map, analysis);
      }
    }, 25);
  }

  if (STATE.showCttRadar) {
    renderCttRadarLayer();
  }
}

// Physics Filter Matcher (Classification, Polarity, Peak Current)
function checkLightningPhysicsMatch(s) {
  if (!STATE.physicsFilter) return true;
  const pf = STATE.physicsFilter;
  // 1. Classification (CG vs IC)
  if (pf.type && pf.type !== 'ALL') {
    const strokeType = (s.stroke_type || 'CG').toUpperCase();
    if (strokeType !== pf.type) return false;
  }
  // 2. Polarity (negative vs positive)
  if (pf.polarity && pf.polarity !== 'ALL') {
    const pol = (s.polarity || 'negative').toLowerCase();
    if (pol !== pf.polarity.toLowerCase()) return false;
  }
  // 3. Peak Current (kA)
  if (pf.intensity && pf.intensity !== 'ALL') {
    const ka = (typeof resolveStrokeKa === 'function') ? resolveStrokeKa(s).ka : Math.abs(Number(s.intensity_ka) || 0);
    if (pf.intensity === 'LOW' && ka >= 15) return false;
    if (pf.intensity === 'MED' && (ka < 15 || ka > 50)) return false;
    if (pf.intensity === 'HIGH' && ka <= 50) return false;
  }
  return true;
}

function setStrokeTypeFilter(type) {
  STATE.physicsFilter.type = type;
  ['All', 'CG', 'IC'].forEach(t => {
    const btn = document.getElementById('btnPfType' + t);
    if (btn) btn.classList.toggle('active', t.toUpperCase() === type.toUpperCase());
  });
  updatePhysicsBadge();
  applyFiltersAndRender();
}

function setPolarityFilter(pol) {
  STATE.physicsFilter.polarity = pol;
  ['All', 'Neg', 'Pos'].forEach(p => {
    const btn = document.getElementById('btnPfPol' + p);
    const match = (p === 'All' && pol === 'ALL') || 
                  (p === 'Neg' && pol === 'negative') || 
                  (p === 'Pos' && pol === 'positive');
    if (btn) btn.classList.toggle('active', match);
  });
  updatePhysicsBadge();
  applyFiltersAndRender();
}

function setIntensityFilter(range) {
  STATE.physicsFilter.intensity = range;
  ['All', 'Low', 'Med', 'High'].forEach(r => {
    const btn = document.getElementById('btnPfKa' + r);
    if (btn) btn.classList.toggle('active', r.toUpperCase() === range.toUpperCase());
  });
  updatePhysicsBadge();
  applyFiltersAndRender();
}

function resetPhysicsFilter() {
  STATE.physicsFilter = { type: 'ALL', polarity: 'ALL', intensity: 'ALL' };
  setStrokeTypeFilter('ALL');
  setPolarityFilter('ALL');
  setIntensityFilter('ALL');
}

function updatePhysicsBadge() {
  const badge = document.getElementById('lblActivePhysicsBadge');
  if (!badge) return;
  const pf = STATE.physicsFilter;
  const isFiltered = (pf.type !== 'ALL' || pf.polarity !== 'ALL' || pf.intensity !== 'ALL');
  if (isFiltered) {
    const parts = [];
    if (pf.type !== 'ALL') parts.push(pf.type);
    if (pf.polarity !== 'ALL') parts.push(pf.polarity === 'positive' ? '(+)' : '(-)');
    if (pf.intensity !== 'ALL') parts.push(pf.intensity);
    badge.textContent = parts.join('·');
    badge.style.background = 'rgba(245,158,11,0.3)';
    badge.style.color = '#facc15';
  } else {
    badge.textContent = 'ALL';
    badge.style.background = 'rgba(56,189,248,0.25)';
    badge.style.color = '#38bdf8';
  }
}

function updatePhysicsFilterStats() {
  let cg = 0, ic = 0, neg = 0, pos = 0, maxKa = 0;
  (STATE.rawStrokes || []).forEach(s => {
    const t = (s.stroke_type || 'CG').toUpperCase();
    if (t === 'IC') ic++; else cg++;
    const p = (s.polarity || 'negative').toLowerCase();
    if (p === 'positive') pos++; else neg++;
    const ka = (typeof resolveStrokeKa === 'function') ? resolveStrokeKa(s).ka : Math.abs(Number(s.intensity_ka) || 0);
    if (ka > maxKa) maxKa = ka;
  });
  const lblCgIc = document.getElementById('lblCgIcStats');
  if (lblCgIc) lblCgIc.textContent = `CG: ${cg} | IC: ${ic}`;
  const lblPol = document.getElementById('lblPolarityStats');
  if (lblPol) lblPol.textContent = `(-) ${neg} | (+) ${pos}`;
  const lblKa = document.getElementById('lblMaxKaStat');
  if (lblKa) lblKa.textContent = `Max: ${maxKa.toFixed(1)} kA`;
}

function getIntensityGradientColor(ka) {
  const val = Math.abs(Number(ka) || 0);
  if (val < 5) return '#38bdf8';   // Sky Blue (< 5 kA - Ultra Low)
  if (val < 10) return '#06b6d4';  // Vibrant Cyan (5–10 kA - Low)
  if (val < 15) return '#10b981';  // Emerald Green (10–15 kA - Moderate Low)
  if (val < 30) return '#facc15';  // Golden Yellow (15–30 kA - Mild)
  if (val < 50) return '#f97316';  // Amber Orange (30–50 kA - Moderate)
  if (val < 75) return '#ea580c';  // Flame Deep Orange (50–75 kA - High)
  if (val < 100) return '#ef4444'; // Crimson Red (75–100 kA - Severe)
  return '#d946ef';                // Electric Magenta / Neon Violet (> 100 kA - Superbolt)
}

// ── IMD NOVA 6-Level Height Guide Palette ──
function getHeightGuideColor(heightKm) {
  const h = Number(heightKm) || 0;
  if (h >= 12) return '#0284c7'; // Sky Blue (≥ 12 km)
  if (h >= 10) return '#dc2626'; // Red (10 – 12 km)
  if (h >= 8)  return '#16a34a'; // Green (8 – 10 km)
  if (h >= 6)  return '#4f46e5'; // Indigo / Deep Purple (6 – 8 km)
  if (h >= 4)  return '#64748b'; // Slate Grey (4 – 6 km)
  if (h >= 2)  return '#06b6d4'; // Cyan (2 – 4 km)
  return '#06b6d4';              // Base Cyan (< 2 km / Ground Plane 0 km)
}

function filterByHeightLevel(minH) {
  setMarkerColorMode('height');
  if (typeof showToast === 'function') {
    showToast(`📏 Filtered height layer: ≥ ${minH} km`);
  }
}

function setMarkerColorMode(mode) {
  if (!['recency', 'intensity', 'polarity', 'height', 'classification'].includes(mode)) mode = 'recency';
  STATE.markerColorMode = mode;

  // Update Physics-dropdown buttons
  const btnR = document.getElementById('btnColorModeRecency');
  const btnI = document.getElementById('btnColorModeIntensity');
  const btnP = document.getElementById('btnColorModePolarity');
  const btnH = document.getElementById('btnColorModeHeight');
  const btnC = document.getElementById('btnColorModeClass');
  if (btnR) btnR.classList.toggle('active', mode === 'recency');
  if (btnI) btnI.classList.toggle('active', mode === 'intensity');
  if (btnP) btnP.classList.toggle('active', mode === 'polarity');
  if (btnH) btnH.classList.toggle('active', mode === 'height');
  if (btnC) btnC.classList.toggle('active', mode === 'classification');

  // Update quick-bar Color dropdown buttons
  const bT = document.getElementById('btnColorPickTime');
  const bK = document.getElementById('btnColorPickKa');
  const bPol = document.getElementById('btnColorPickPolarity');
  const bH = document.getElementById('btnColorPickHeight');
  const bC = document.getElementById('btnColorPickClass');
  if (bT) bT.classList.toggle('active', mode === 'recency');
  if (bK) bK.classList.toggle('active', mode === 'intensity');
  if (bPol) bPol.classList.toggle('active', mode === 'polarity');
  if (bH) bH.classList.toggle('active', mode === 'height');
  if (bC) bC.classList.toggle('active', mode === 'classification');

  // Update quick bar button text
  const lbl = document.getElementById('lblQuickColorModeText');
  if (lbl) {
    if (mode === 'intensity') lbl.textContent = 'kA';
    else if (mode === 'polarity') lbl.textContent = 'Polarity';
    else if (mode === 'height') lbl.textContent = 'Height';
    else if (mode === 'classification') lbl.textContent = 'Discharge';
    else lbl.textContent = 'Time';
  }

  // If user selected kA intensity mode, ensure kA badges or intensity markers are visible
  if (mode === 'intensity') {
    STATE.showKa = true;
    STATE.showDots = false;
    STATE.showMarkers = true;
    STATE.useCluster = true; // Auto-enable clustering so badges club cleanly
    syncMarkerControlsUI();
  } else if (mode === 'recency') {
    if (STATE.showKa) {
      STATE.showKa = false;
      STATE.showDots = true;
      syncMarkerControlsUI();
    }
  }

  // Switch Floating Legend layout
  const legTiers = document.getElementById('legendTierRows');
  const legKa = document.getElementById('legendKaGradient');
  const legHeight = document.getElementById('legendHeightGuide');
  const legClass = document.getElementById('legendClassification');
  const legTitle = document.querySelector('#lightningLegend .ll-title span:first-child');

  if (mode === 'intensity') {
    if (legTiers) legTiers.style.display = 'none';
    if (legKa) legKa.style.display = 'flex';
    if (legHeight) legHeight.style.display = 'none';
    if (legClass) legClass.style.display = 'none';
    if (legTitle) legTitle.innerHTML = '<i class="fas fa-bolt" style="color:#facc15;"></i> Peak Current (kA)';
  } else if (mode === 'height') {
    if (legTiers) legTiers.style.display = 'none';
    if (legKa) legKa.style.display = 'none';
    if (legHeight) legHeight.style.display = 'flex';
    if (legClass) legClass.style.display = 'none';
    if (legTitle) legTitle.innerHTML = '<i class="fas fa-ruler-vertical" style="color:#0284c7;"></i> Height · Source Alt';
  } else if (mode === 'classification') {
    if (legTiers) legTiers.style.display = 'none';
    if (legKa) legKa.style.display = 'none';
    if (legHeight) legHeight.style.display = 'none';
    if (legClass) legClass.style.display = 'flex';
    if (legTitle) legTitle.innerHTML = '<i class="fas fa-bolt" style="color:#ef4444;"></i> Discharge (IC / CG)';
  } else {
    if (legTiers) legTiers.style.display = 'block';
    if (legKa) legKa.style.display = 'none';
    if (legHeight) legHeight.style.display = 'none';
    if (legClass) legClass.style.display = 'none';
    if (legTitle) legTitle.innerHTML = '<i class="fas fa-bolt"></i> Alert Tiers';
  }

  renderLightningMarkers();
  updateStatistics();
}

function cycleMarkerColorMode() {
  const modes = ['recency', 'intensity', 'polarity', 'height', 'classification'];
  const curIdx = modes.indexOf(STATE.markerColorMode || 'recency');
  const next = modes[(curIdx + 1) % modes.length];
  setMarkerColorMode(next);
}

// ── Universal WCAG Relative Luminance & Adaptive Contrast Engine for Clusters ──
function getClusterTextContrast(hexColor) {
  let hex = (hexColor || '#3b82f6').replace('#', '').trim();
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const r = parseInt(hex.substring(0, 2), 16) || 0;
  const g = parseInt(hex.substring(2, 4), 16) || 0;
  const b = parseInt(hex.substring(4, 6), 16) || 0;
  // Perceived relative luminance (ITU-R BT.709 standard)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b);

  if (luminance > 165) {
    // Light / White Background: Use Deep Jet Black (#0f172a) with crisp white protective halo
    return {
      textColor: '#0f172a',
      textShadow: '0 0 2px #ffffff, 0 1px 2px rgba(255, 255, 255, 0.95)',
      ringFallback: '#0f172a',
      isLight: true
    };
  }
  // Dark / Vibrant Background: Use Pure White (#ffffff) with deep dark protective halo
  return {
    textColor: '#ffffff',
    textShadow: '0 0 3px rgba(0, 0, 0, 0.9), 0 1px 2px rgba(0, 0, 0, 0.95)',
    ringFallback: 'rgba(255, 255, 255, 0.85)',
    isLight: false
  };
}

// ── Multi Cloud Color & Max kA: cluster bubble color based on count, with single max kA badge ──
function buildClusterIcon(count, cluster) {
  let maxKa = 0;
  let hasFreshStrike = false;
  if (cluster && typeof cluster.getAllChildMarkers === 'function') {
    const markers = cluster.getAllChildMarkers();
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const k = (m && m._ka !== undefined) ? m._ka : (m && m._stroke && m._stroke.intensity_ka ? Math.abs(Number(m._stroke.intensity_ka)) : 0);
      if (k > maxKa) maxKa = k;
      if (m && m._stroke) {
        const tier = getStrokeTier(m._stroke);
        if (tier === 'red') hasFreshStrike = true;
      }
    }
  }

  // ── When in kA Mode (or Color = kA): Render sleek single Max kA pill badge matching 2nd image ──
  const isKaMode = (STATE.showKa || STATE.markerColorMode === 'intensity' || STATE.markerStyle === 'ka');
  if (isKaMode) {
    const maxKaColor = getIntensityGradientColor(maxKa);
    const isSuperbolt = (maxKa >= 50);
    const maxKaFormatted = maxKa >= 100 ? Math.round(maxKa) : (maxKa % 1 === 0 ? maxKa.toFixed(0) : maxKa.toFixed(1));
    const superboltClass = isSuperbolt ? ' superbolt-active' : '';
    const rippleHtml = (hasFreshStrike && STATE.allowBlink && STATE.pulseAnimation)
      ? `<div class="lightning-ka-ripple shape-circle" style="border-color:${maxKaColor}; background:${maxKaColor}33;"></div>`
      : '';

    const countBadge = count > 1
      ? `<span class="ka-cluster-pill" style="margin-left:3.5px; padding:0.5px 4.5px; background:rgba(15,23,42,0.88); border:1px solid rgba(255,255,255,0.45); border-radius:10px; font-size:8px; font-weight:800; color:#ffffff; line-height:1; letter-spacing:-0.2px;" title="${count} strikes clubbed">${count}</span>`
      : '';

    const kaHtml = `
      <div class="lightning-ka-wrap lightning-ka-cluster-wrap${superboltClass}" title="⚡ Storm Cluster: ${count} strikes | Peak Current: ${maxKa.toFixed(1)} kA (Click to zoom & reveal individual strikes)">
        ${rippleHtml}
        <div class="lightning-ka-badge cluster-ka-badge" style="background:${maxKaColor} !important; border-color:#ffffff !important; box-shadow:0 0 12px ${maxKaColor}, 0 2px 7px rgba(0,0,0,0.6) !important;">
          <span class="ka-superbolt-icon">⚡</span><span class="ka-val">${maxKaFormatted}</span><span class="ka-unit">kA</span>${countBadge}
        </div>
        <div class="lightning-ka-pin" style="background:${maxKaColor};"></div>
      </div>
    `;

    const badgeW = count > 1 ? (count > 99 ? 66 : 58) : 48;
    return L.divIcon({
      className: 'custom-lightning-marker custom-ka-marker custom-ka-cluster-marker',
      html: kaHtml,
      iconSize: [badgeW, 24],
      iconAnchor: [Math.round(badgeW / 2), 23],
      popupAnchor: [0, -22]
    });
  }

  const useMulti = STATE.multiCloudColor;
  const g = STATE.dssGradient;
  let colors;
  if (useMulti && g && g.preset && DSS_GRADIENT_PRESETS[g.preset]) {
    colors = DSS_GRADIENT_PRESETS[g.preset].colors; // array of 6 colors (low → high)
  } else if (useMulti && g && Array.isArray(g.colors)) {
    colors = g.colors;
  } else {
    colors = ['#4f46e5','#06b6d4','#22c55e','#facc15','#f97316','#ef4444'];
  }
  // Map count to one of 6 color stops
  let idx;
  if (count < 5)       idx = 0;
  else if (count < 15) idx = 1;
  else if (count < 40) idx = 2;
  else if (count < 100)idx = 3;
  else if (count < 250)idx = 4;
  else                 idx = 5;
  const clr = useMulti ? (colors[idx] || colors[colors.length - 1]) : '#3b82f6';

  const maxKaColor = getIntensityGradientColor(maxKa);
  const isSuperbolt = (maxKa >= 50);
  const maxKaFormatted = maxKa >= 100 ? Math.round(maxKa) : (maxKa % 1 === 0 ? maxKa.toFixed(0) : maxKa.toFixed(1));

  const hasKaBadge = (maxKa > 0);
  const size = count < 10 ? (hasKaBadge ? 44 : 34) : count < 50 ? (hasKaBadge ? 50 : 40) : count < 200 ? (hasKaBadge ? 56 : 48) : (hasKaBadge ? 62 : 56);
  const contrast = getClusterTextContrast(clr);
  const ring = count < 10 ? 2.5 : count < 50 ? 3 : 3.5;
  const ringColor = hasKaBadge ? maxKaColor : contrast.ringFallback;
  const shadowGlow = hasKaBadge
    ? `0 0 14px ${maxKaColor}aa, 0 3px 8px rgba(0,0,0,0.5)`
    : (contrast.isLight
        ? `0 0 14px rgba(0,0,0,0.35), 0 3px 8px rgba(0,0,0,0.4)`
        : `0 0 ${size/2}px ${clr}88`);

  const kaBadgeHtml = hasKaBadge ? `
    <div style="display:inline-flex;align-items:center;justify-content:center;gap:1px;background:rgba(15,23,42,0.92);border:1px solid ${maxKaColor};color:${maxKaColor};border-radius:10px;padding:0.5px 4.5px;font-size:8.5px;font-weight:800;line-height:1.15;box-shadow:0 1px 4px rgba(0,0,0,0.6);margin-top:1.5px;white-space:nowrap;letter-spacing:-0.2px;">
      <span style="font-size:7.5px;">⚡</span>${maxKaFormatted}<span style="font-size:7px;opacity:0.85;margin-left:0.5px;">kA</span>
    </div>
  ` : '';

  const countHtml = `<div style="font-size:${count > 99 ? 11 : (hasKaBadge ? 12.5 : 13.5)}px;font-weight:900;color:${contrast.textColor};text-shadow:${contrast.textShadow};line-height:1;letter-spacing:-0.3px;user-select:none;">${count}</div>`;

  const pulseRingHtml = isSuperbolt ? `
    <div style="position:absolute;top:-4px;left:-4px;right:-4px;bottom:-4px;border-radius:50%;border:2px solid ${maxKaColor};animation:kaRippleAnim 1.5s infinite ease-out;pointer-events:none;"></div>
  ` : '';

  return L.divIcon({
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;border-radius:50%;background:${clr};opacity:0.95;border:${ring}px solid ${ringColor};box-shadow:${shadowGlow};display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Inter',system-ui,sans-serif;user-select:none;cursor:pointer;" title="${count} Strikes | Peak Current: ${maxKa.toFixed(1)} kA">
        ${pulseRingHtml}
        ${countHtml}
        ${kaBadgeHtml}
      </div>
    `,
    className: 'mcc-icon',
    iconSize: [size, size],
    iconAnchor: [size/2, size/2]
  });
}

function toggleMultiCloudColor(enabled) {
  STATE.multiCloudColor = !!enabled;
  // Rebuild cluster layer to apply new icon style
  if (layers.cluster) {
    layers.cluster.refreshClusters();
  }
  showToast(enabled ? '☁️ Multi Cloud Color: ON' : '☁️ Multi Cloud Color: OFF');
}

function openAtmospheric3DViewer() {
  if (window.Atmospheric3D) {
    window.Atmospheric3D.open(STATE.filteredStrokes, window.indiaDistrictsData);
  } else {
    console.warn('Atmospheric3D module not ready yet.');
  }
}

function toggleStormTracks(forcedState) {
  if (typeof forcedState === 'boolean') {
    STATE.showStormTracks = forcedState;
  } else {
    STATE.showStormTracks = !STATE.showStormTracks;
  }

  // Update checkboxes & status indicators
  const chk = document.getElementById('chkPbStormTracks');
  if (chk) chk.checked = STATE.showStormTracks;

  const stat = document.getElementById('lblPbStormTracksStatus');
  if (stat) {
    stat.textContent = STATE.showStormTracks ? 'ON' : 'OFF';
    stat.style.color = STATE.showStormTracks ? '#10b981' : '#94a3b8';
  }

  ['btnStormTracks', 'btnPbStormTracks', 'btnHudStormTracks'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.classList.toggle('active', STATE.showStormTracks);
  });
  const tracksText = STATE.showStormTracks ? 'Tracks: ON' : 'Tracks: OFF';
  ['lblStormTracksText', 'lblPbStormTracksText', 'lblHudStormTracksText'].forEach(id => {
    const lbl = document.getElementById(id);
    if (lbl) lbl.textContent = tracksText;
  });

  const hud = document.getElementById('stormTracksHud');
  if (hud) hud.style.display = STATE.showStormTracks ? 'block' : 'none';

  if (!STATE.showStormTracks && layers.stormTracks) {
    layers.stormTracks.clearLayers();
  } else {
    renderLightningMarkers();
  }
}

function toggleStormTrailFromCheckbox(isChecked) {
  if (isChecked) {
    const sel = document.getElementById('selPbTrailTiming');
    const chosen = (sel && sel.value) ? sel.value : '1h';
    setStormTrailMode(chosen);
  } else {
    setStormTrailMode('none');
  }
}

function onTrailTimingChange(val) {
  const chk = document.getElementById('chkPbStormTrail');
  if (chk) chk.checked = true;
  setStormTrailMode(val);
}

function cycleStormTrailMode() {
  const modes = ['none', '15m', '30m', '1h', '2h', '3h', 'swath'];
  const curIdx = modes.indexOf(STATE.stormTrailMode || 'none');
  const next = modes[(curIdx + 1) % modes.length];
  setStormTrailMode(next);
}

function setStormTrailMode(mode) {
  STATE.stormTrailMode = mode;
  const isActive = mode !== 'none';

  // Update Checkbox
  const chk = document.getElementById('chkPbStormTrail');
  if (chk) chk.checked = isActive;

  // Update Select Dropdown if not 'none'
  const sel = document.getElementById('selPbTrailTiming');
  if (sel && mode !== 'none') {
    sel.value = mode;
  }

  // Update Status text
  const stat = document.getElementById('lblPbStormTrailStatus');
  if (stat) {
    stat.textContent = isActive ? (mode === 'swath' ? 'Swath' : mode) : 'OFF';
    stat.style.color = isActive ? '#f59e0b' : '#94a3b8';
  }

  const labels = {
    '15m': 'Trail: 15m',
    '30m': 'Trail: 30m',
    '1h': 'Trail: 1h',
    '2h': 'Trail: 2h',
    '3h': 'Trail: 3h',
    'swath': 'Trail: Full Swath',
    'none': 'Trail: OFF'
  };
  const trailText = labels[mode] || 'Trail: OFF';

  ['btnStormTrail', 'btnPbStormTrail', 'btnHudStormTrail'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.classList.toggle('active', isActive);
  });
  ['lblStormTrailText', 'lblPbStormTrailText', 'lblHudStormTrailText'].forEach(id => {
    const lbl = document.getElementById(id);
    if (lbl) lbl.textContent = trailText;
  });

  if (mode === 'none' && layers.stormTrail) {
    layers.stormTrail.clearLayers();
  } else {
    renderLightningMarkers();
  }
}

function updateStormTracksTelemetryHud(telem) {
  if (!telem) return;
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('stHudCgTotal', Number(telem.cgTotal || 0).toLocaleString());
  setTxt('stHudIcTotal', Number(telem.icTotal || 0).toLocaleString());
  setTxt('stHudCgActive', Number(telem.cgActive || 0).toLocaleString());
  setTxt('stHudIcActive', Number(telem.icActive || 0).toLocaleString());
  setTxt('stHudCells', `${telem.activeCells || 0} / ${telem.totalCells || 0}`);
}

function buildStrikePopupContent(s, lat, lng) {
  if (!s) return '';
  const tier = getStrokeTier(s);
  const relTime = getRelativeTime(s.stroke_time || s.timestamp);
  const tierLabel = tier === 'red' ? '< 30 MIN (HIGH ALERT)'
                  : (tier === 'yellow' ? '30–60 MIN (MODERATE)'
                  : (tier === 'green' ? '60–90 MIN (CLEARING)' : '> 90 MIN (PAST)'));

  const kaInfo = (typeof resolveStrokeKa === 'function') ? resolveStrokeKa(s) : { ka: Math.abs(Number(s.intensity_ka) || 25), isEstimated: false };
  const ka = kaInfo.ka;
  const isPositive = ((s.polarity || 'negative').toLowerCase() === 'positive');
  const strokeType = (s.stroke_type || 'CG').toUpperCase();
  const isIC = (strokeType === 'IC');
  const isSuperbolt = (ka >= 50);

  const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
  const sourceBadgeHtml = isIldn
    ? `<span style="font-weight:700; color:#f59e0b;"><i class="fas fa-diamond" style="font-size:10px;"></i> ILDN Network</span>`
    : `<span style="font-weight:700; color:#38bdf8;"><i class="fas fa-circle" style="font-size:10px;"></i> IITM (IMD NOVA)</span>`;

  const heightM = (s.height_m !== undefined && s.height_m !== null) ? Number(s.height_m) : null;
  const heightKm = (s.height_km !== undefined && s.height_km !== null) ? Number(s.height_km) : (heightM !== null ? Number((heightM / 1000).toFixed(2)) : null);

  let altitudeDisplayHtml = '';
  if (heightKm !== null && heightKm > 0) {
    altitudeDisplayHtml = `<span style="font-weight:700; color:#38bdf8;">☁️ ${heightKm.toFixed(1)} km <span style="font-size:10px; color:#94a3b8;">(${Math.round(heightM).toLocaleString()} m AGL)</span></span>`;
  } else if (isIC) {
    altitudeDisplayHtml = `<span style="font-weight:600; color:#c084fc;">☁️ Upper Atmosphere / Cloud Layer</span>`;
  } else {
    altitudeDisplayHtml = `<span style="font-weight:600; color:#f59e0b;">⚡ Ground Surface Strike (0 m)</span>`;
  }

  const sensorRow = (s.num_sensors !== undefined && s.num_sensors !== null && Number(s.num_sensors) > 0) ? `
    <div class="pop-row">
      <span>Sensors Detected:</span>
      <span style="font-weight:700; color:#10b981;"><i class="fas fa-tower-broadcast" style="font-size:10px; margin-right:3px;"></i>${s.num_sensors} Stations (Multilateration)</span>
    </div>
  ` : '';

  let energyCategory = 'Standard Convective Strike';
  let energyBadgeColor = '#38bdf8';
  if (ka >= 100) {
    energyCategory = 'Mega-Superbolt (>100 kA)';
    energyBadgeColor = '#d946ef';
  } else if (ka >= 50) {
    energyCategory = 'Superbolt Discharge (50–100 kA)';
    energyBadgeColor = '#ef4444';
  } else if (ka >= 30) {
    energyCategory = 'Severe Discharge (30–50 kA)';
    energyBadgeColor = '#f97316';
  } else if (ka >= 15) {
    energyCategory = 'Moderate Discharge (15–30 kA)';
    energyBadgeColor = '#facc15';
  } else {
    energyCategory = 'Minor / Low Discharge (<15 kA)';
    energyBadgeColor = '#38bdf8';
  }

  return `
    <div class="pop-hdr">
      <span><i class="fas fa-bolt"></i> Lightning Strike</span>
      <span class="pop-badge ${tier}">${tierLabel}</span>
    </div>
    <div class="pop-row"><span>Network:</span>${sourceBadgeHtml}</div>
    <div class="pop-row"><span>Marker Shape:</span><span style="font-weight:700; color:${isIldn?'#f59e0b':'#38bdf8'};">${isIldn ? '◆ Diamond / Square (ILDN)' : '● Glowing Circle (IITM)'}</span></div>
    <div class="pop-row"><span>Classification:</span><span style="font-weight:700; color:${isIC ? '#c084fc' : '#38bdf8'};">${isIC ? '☁️ Intra-Cloud (IC)' : '⚡ Cloud-to-Ground (CG)'}</span></div>
    <div class="pop-row"><span>Discharge Altitude:</span>${altitudeDisplayHtml}</div>
    <div class="pop-row"><span>Peak Current:</span><span style="font-weight:700; color:#facc15;">${ka.toFixed(1)} kA ${kaInfo.isEstimated ? '<span style="font-size:9.5px; opacity:0.8; font-weight:600; color:#cbd5e1; margin-left:3px;" title="Deterministic Atmospheric Estimate (ILDN feed does not provide amplitude)">(Modeled)</span>' : '<span style="font-size:9.5px; opacity:0.8; font-weight:600; color:#34d399; margin-left:3px;">(Sensor)</span>'} ${isSuperbolt ? '<span style="font-size:9px; background:#ef4444; color:#fff; padding:1px 4px; border-radius:3px; margin-left:4px;">SUPERBOLT</span>' : ''}</span></div>
    <div class="pop-row"><span>Energy Class:</span><span style="font-size:10.5px; font-weight:700; color:${energyBadgeColor};">${energyCategory}</span></div>
    <div class="pop-row"><span>Polarity:</span><span style="font-weight:700; color:${isPositive ? '#ef4444' : '#38bdf8'};">${isPositive ? '(+) Positive (High Risk)' : '(-) Negative'}</span></div>
    ${sensorRow}
    <div class="pop-row"><span>State / Region:</span><span>${s.state || 'India'}</span></div>
    <div class="pop-row"><span>District:</span><span>${s.district || 'India Region'}</span></div>
    ${s.block ? `<div class="pop-row"><span>Block:</span><span>${s.block}</span></div>` : ''}
    <div class="pop-row"><span>Time (IST):</span><span>${s.stroke_time || s.timestamp || 'N/A'}</span></div>
    <div class="pop-row"><span>Age:</span><span style="color:#fbbf24;">${relTime}</span></div>
    <div class="pop-row"><span>Coordinates:</span><span>${Number(lat).toFixed(4)}°N, ${Number(lng).toFixed(4)}°E</span></div>
  `;
}

function renderLightningMarkers() {
  layers.markers.clearLayers();
  layers.cluster.clearLayers();
  if (layers.heat) { map.removeLayer(layers.heat); layers.heat = null; }
  if (layers.stormTrail) layers.stormTrail.clearLayers();
  if (layers.stormTracks) layers.stormTracks.clearLayers();
  if (typeof LightningAnalysisEngine !== 'undefined' && LightningAnalysisEngine.clearAllLayers) {
    LightningAnalysisEngine.clearAllLayers(map);
  }

  if (!STATE.lightningActive) {
    const liveCounter = document.getElementById('liveStrikeCount');
    if (liveCounter) {
      liveCounter.textContent = (window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.isActive) ? '🛰️ SATELLITE' : 'OFF';
    }
    return;
  }

  // Update Live Counter
  document.getElementById('liveStrikeCount').textContent = STATE.filteredStrokes.length;

  // ── Storm-Cell Identification, Tracking & Swath Trail Engine (SCIT Model) ──
  // High-performance optimization: Run DBSCAN analysis ONLY when Tracks or Trails are actually turned ON
  const needsStormAnalysis = window.StormCellTracker && (STATE.showStormTracks || (STATE.stormTrailMode && STATE.stormTrailMode !== 'none'));
  if (needsStormAnalysis) {
    let trailWin = 0;
    if (STATE.stormTrailMode === 'none') {
      trailWin = 0;
    } else if (STATE.stormTrailMode === '15m') {
      trailWin = 15;
    } else if (STATE.stormTrailMode === '30m') {
      trailWin = 30;
    } else if (STATE.stormTrailMode === '1h') {
      trailWin = 60;
    } else if (STATE.stormTrailMode === '2h') {
      trailWin = 120;
    } else if (STATE.stormTrailMode === '3h') {
      trailWin = 180;
    } else if (STATE.stormTrailMode === 'swath') {
      trailWin = -1;
    } else {
      trailWin = 60;
    }
    const activeWin = STATE.activeWindowMin || 20;
    const refTime = (window.StrikePlayback && window.StrikePlayback.isPlaying && window.StrikePlayback.currentVirtualTime)
      ? window.StrikePlayback.currentVirtualTime
      : Date.now();

    // Run asynchronously so UI pan/zoom thread stays 100% fluid
    setTimeout(() => {
      if (!window.StormCellTracker) return;
      const analysis = window.StormCellTracker.analyze(STATE.filteredStrokes, refTime, {
        activeWindowMin: activeWin,
        trailWindowMin: trailWin
      });

      window.StormCellTracker.renderToLeaflet(map, {
        trailGroup: layers.stormTrail,
        tracksGroup: layers.stormTracks
      }, analysis, {
        showTracks: STATE.showStormTracks,
        trailMode: STATE.stormTrailMode,
        activeCutoffMs: refTime - (activeWin * 60 * 1000)
      });

      updateStormTracksTelemetryHud(analysis.telemetry);
    }, 15);
  }

  // DSS Storm Cloud Heatmap Layer
  if (STATE.useHeatmap) {
    const { heatPoints, counts } = calculateStrikeDensities(STATE.filteredStrokes);
    layers.heat = L.heatLayer(heatPoints, {
      pane: 'heatPane',
      minOpacity: 0.45,
      max: 0.85,
      radius: getHeatmapRadius(),
      blur: 16,
      maxZoom: 12,
      gradient: getHeatmapGradient()
    }).addTo(map);
    updateDssCloudLegend(counts);
  } else {
    updateDssCloudLegend(null);
  }

  if (!STATE.showMarkers || (!STATE.showDots && !STATE.showIcons && !STATE.showKa)) {
    map.removeLayer(layers.markers);
    map.removeLayer(layers.cluster);
    return;
  }

  // Auto-enable clustering when in kA mode so nearby strokes club cleanly and display highest kA
  if (STATE.showKa || STATE.markerColorMode === 'intensity' || STATE.markerStyle === 'ka') {
    STATE.useCluster = true;
  }

  // Viewport clipping: compute padded map bounds to skip offscreen DOM markers
  let minLat = -90, maxLat = 90, minLng = -180, maxLng = 180;
  if (map && map.getBounds) {
    try {
      const b = map.getBounds();
      const pad = 0.25; // 25% viewport margin prevents pop-in
      const latSpan = b.getNorth() - b.getSouth();
      const lngSpan = b.getEast() - b.getWest();
      minLat = b.getSouth() - (latSpan * pad);
      maxLat = b.getNorth() + (latSpan * pad);
      minLng = b.getWest() - (lngSpan * pad);
      maxLng = b.getEast() + (lngSpan * pad);
    } catch(e) {}
  }

  // Performance Optimization: Throttle CSS animated ripples to top 12 freshest strikes
  let freshRippleCount = 0;
  const markerBatch = [];
  const canvasRenderer = L.canvas();

  STATE.filteredStrokes.forEach(s => {
    const lat = Number(s.latitude || s.lat);
    const lng = Number(s.longitude || s.lng);
    if (isNaN(lat) || isNaN(lng)) return;
    if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) return;

    const tier = getStrokeTier(s);
    const isFresh = (tier === 'red');
    const allowBlink = STATE.allowBlink && STATE.pulseAnimation && (isFresh && freshRippleCount < 12);
    if (isFresh && allowBlink) freshRippleCount++;

    // Physical attributes extraction
    const strokeType = (s.stroke_type || 'CG').toUpperCase();
    const polarity = (s.polarity || 'negative').toLowerCase();
    const ka = (typeof resolveStrokeKa === 'function') ? resolveStrokeKa(s).ka : Math.abs(Number(s.intensity_ka) || 25);
    const isPositive = (polarity === 'positive');
    const isIC = (strokeType === 'IC');
    const isSuperbolt = (ka >= 50);

    // Height & Classification attributes
    const altKm = Number(s.height_km !== undefined ? s.height_km : (s.height_m ? s.height_m / 1000 : (s.height ? s.height / 1000 : 0))) || 0;
    const heightColor = getHeightGuideColor(altKm);
    const classColor = isIC ? '#f59e0b' : '#ef4444';

    // Dynamic Gradient Spectrum, Polarity, Height & Classification calculations
    const kaColor = getIntensityGradientColor(ka);
    const polColor = isPositive ? '#ef4444' : '#38bdf8';

    let dynamicCoreStyle = '';
    let dynamicRippleStyle = '';
    if (STATE.markerColorMode === 'intensity') {
      dynamicCoreStyle = `background:${kaColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${kaColor} !important;`;
      dynamicRippleStyle = `border-color:${kaColor} !important; background:${kaColor}33 !important;`;
    } else if (STATE.markerColorMode === 'polarity') {
      dynamicCoreStyle = `background:${polColor} !important; border-color:#ffffff !important; box-shadow:0 0 8px ${polColor} !important;`;
      dynamicRippleStyle = `border-color:${polColor} !important; background:${polColor}33 !important;`;
    } else if (STATE.markerColorMode === 'height') {
      dynamicCoreStyle = `background:${heightColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${heightColor} !important;`;
      dynamicRippleStyle = `border-color:${heightColor} !important; background:${heightColor}33 !important;`;
    } else if (STATE.markerColorMode === 'classification') {
      dynamicCoreStyle = `background:${classColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${classColor} !important;`;
      dynamicRippleStyle = `border-color:${classColor} !important; background:${classColor}33 !important;`;
    }

    // Physical styling classes: ▲ IC Amber Triangle, ● CG Ground Circle
    const physShapeClass = isIC ? 'phys-ic-triangle' : 'phys-cg-ground';
    const polClass = isPositive ? 'pol-positive' : 'pol-negative';
    const superboltClass = isSuperbolt ? ' superbolt-active' : '';

    // Shape distinction: IITM = Circle (●), ILDN = Diamond (◆)
    const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
    const shapeClass = isIldn ? 'shape-diamond' : 'shape-circle';
    const sourceLabel = isIldn ? 'ILDN (Tripura)' : 'IITM (IMD NOVA)';

    const dSize = STATE.dotSize || 5;
    const dHalf = Math.round(dSize / 2);
    const isLead = (s._isStormLead === true);
    const leadClass = isLead ? ' lightning-storm-lead' : '';

    let marker;

    // Resolve active badge background based on active color mode
    let activeBadgeColor = kaColor;
    if (STATE.markerColorMode === 'height') activeBadgeColor = heightColor;
    else if (STATE.markerColorMode === 'classification') activeBadgeColor = classColor;
    else if (STATE.markerColorMode === 'polarity') activeBadgeColor = polColor;
    else if (STATE.markerColorMode === 'recency') {
      if (tier === 'yellow') activeBadgeColor = '#f59e0b';
      else if (tier === 'green') activeBadgeColor = '#10b981';
      else if (tier === 'archived' || tier === 'blue') activeBadgeColor = '#64748b';
      else activeBadgeColor = '#ef4444';
    }

    const valPillHtml = STATE.showMarkerValues
      ? `<span class="marker-val-pill" style="background:${activeBadgeColor} !important;">${isPositive ? '+' : ''}${Math.round(ka)}kA</span>` : '';

    if (STATE.showKa) {
      // Peak Current (kA) Badge Mode: Shows peak current value directly on strokes!
      const rippleHtml = (isFresh && allowBlink)
        ? `<div class="lightning-ka-ripple ${shapeClass} ${tier}" style="${dynamicRippleStyle}"></div>` : '';
      const kaValFormatted = ka >= 100 ? Math.round(ka) : (ka % 1 === 0 ? ka.toFixed(0) : ka.toFixed(1));
      const kaPrefix = isPositive ? '+' : '';
      const kaHtml = `
        <div class="lightning-ka-wrap ${allowBlink ? '' : 'no-blink'}${leadClass}${superboltClass}" title="${isPositive ? '+' : '-'}${ka.toFixed(1)} kA (${strokeType} ${sourceLabel})">
          ${rippleHtml}
          <div class="lightning-ka-badge ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="background:${activeBadgeColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${activeBadgeColor} !important;">
            ${isSuperbolt ? '<span class="ka-superbolt-icon">⚡</span>' : ''}<span class="ka-val">${kaPrefix}${kaValFormatted}</span><span class="ka-unit">kA</span>
          </div>
          <div class="lightning-ka-pin" style="background:${activeBadgeColor};"></div>
        </div>
      `;
      const markerIcon = L.divIcon({
        className: 'custom-lightning-marker custom-ka-marker',
        html: kaHtml,
        iconSize: [48, 24],
        iconAnchor: [24, 23],
        popupAnchor: [0, -22]
      });
      marker = L.marker([lat, lng], { icon: markerIcon });
    } else if (STATE.showDots && STATE.showIcons) {
      // Both active: Compact lightning pin with glowing dot center
      const rippleHtml = (isFresh && allowBlink)
        ? `<div class="lightning-ripple ${shapeClass} ${tier}" style="${dynamicRippleStyle}"></div>` : '';
      const hybridHtml = `
        <div class="lightning-pin-wrap ${allowBlink ? '' : 'no-blink'}${leadClass}${superboltClass}">
          ${valPillHtml}
          ${rippleHtml}
          <div class="lightning-pin-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="${dynamicCoreStyle}">
            <i class="fas fa-bolt" style="font-size:8px;"></i>
          </div>
        </div>
      `;
      const markerIcon = L.divIcon({
        className: 'custom-lightning-marker',
        html: hybridHtml,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        popupAnchor: [0, -11]
      });
      marker = L.marker([lat, lng], { icon: markerIcon });
    } else if (STATE.showIcons) {
      // Icons (Pins with Lightning Bolt)
      const rippleHtml = (isFresh && allowBlink)
        ? `<div class="lightning-ripple ${shapeClass} ${tier}" style="${dynamicRippleStyle}"></div>` : '';
      const iconHtml = `
        <div class="lightning-pin-wrap ${allowBlink ? '' : 'no-blink'}${leadClass}${superboltClass}">
          ${valPillHtml}
          ${rippleHtml}
          <div class="lightning-pin-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="${dynamicCoreStyle}">
            <i class="fas fa-bolt"></i>
          </div>
        </div>
      `;
      const markerIcon = L.divIcon({
        className: 'custom-lightning-marker',
        html: iconHtml,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        popupAnchor: [0, -11]
      });
      marker = L.marker([lat, lng], { icon: markerIcon });
    } else {
      // Tiny Dots Mode:
      // If this strike is in the freshest active ripple window (capped to 12), use animated HTML marker
      if (isFresh && allowBlink) {
        const rippleHtml = `<div class="lightning-dot-ripple ${shapeClass} ${tier}" style="width:${dSize+10}px;height:${dSize+10}px;${dynamicRippleStyle}"></div>`;
        const dotHtml = `
          <div class="lightning-dot-wrap ${leadClass}${superboltClass}" style="width:${dSize+6}px;height:${dSize+6}px;position:relative;">
            ${valPillHtml}
            ${rippleHtml}
            <div class="lightning-dot-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="width:${dSize}px;height:${dSize}px;${dynamicCoreStyle}"></div>
          </div>
        `;
        const markerIcon = L.divIcon({
          className: 'custom-lightning-marker',
          html: dotHtml,
          iconSize: [dSize + 6, dSize + 6],
          iconAnchor: [dHalf + 3, dHalf + 3],
          popupAnchor: [0, -(dHalf + 3)]
        });
        marker = L.marker([lat, lng], { icon: markerIcon });
      } else if (STATE.showMarkerValues) {
        // When user requested values on markers:
        const dotHtml = `
          <div class="lightning-dot-wrap ${leadClass}${superboltClass}" style="width:${dSize+6}px;height:${dSize+6}px;position:relative;">
            ${valPillHtml}
            <div class="lightning-dot-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="width:${dSize}px;height:${dSize}px;${dynamicCoreStyle}"></div>
          </div>
        `;
        const markerIcon = L.divIcon({
          className: 'custom-lightning-marker',
          html: dotHtml,
          iconSize: [dSize + 6, dSize + 6],
          iconAnchor: [dHalf + 3, dHalf + 3],
          popupAnchor: [0, -(dHalf + 3)]
        });
        marker = L.marker([lat, lng], { icon: markerIcon });
      } else {
        // Ultra High-Performance Hardware-Accelerated Canvas Dot Marker:
        // Renders 10,000 strikes in <16ms via GPU Canvas (Zero DOM overhead)
        let dotColor = activeBadgeColor;

        marker = L.circleMarker([lat, lng], {
          radius: Math.max(3, Math.round(dSize / 2)),
          fillColor: dotColor,
          fillOpacity: 0.88,
          color: isSuperbolt ? '#ffffff' : (isPositive ? '#fee2e2' : '#ffffff'),
          weight: isSuperbolt ? 1.5 : 0.75,
          renderer: canvasRenderer
        });
      }
    }

    marker._ka = ka;
    marker._stroke = s;
    marker._polarity = polarity;
    marker.on('click', function() {
      if (!this.getPopup()) {
        this.bindPopup(buildStrikePopupContent(this._stroke, lat, lng)).openPopup();
      }
    });

    markerBatch.push(marker);
  });

  // ── Bulk 50x Faster MarkerCluster / Group Insertion ──
  if (STATE.useCluster) {
    if (map.hasLayer(layers.markers)) map.removeLayer(layers.markers);
    layers.cluster.addLayers(markerBatch);
    if (!map.hasLayer(layers.cluster)) map.addLayer(layers.cluster);
  } else {
    if (map.hasLayer(layers.cluster)) map.removeLayer(layers.cluster);
    if (layers.markers.addLayers) {
      layers.markers.addLayers(markerBatch);
    } else {
      for (let i = 0; i < markerBatch.length; i++) {
        layers.markers.addLayer(markerBatch[i]);
      }
    }
    if (!map.hasLayer(layers.markers)) map.addLayer(layers.markers);
  }
}

function updateStatistics() {
  let r = 0, y = 0, g = 0, a = 0;
  let kaUnder5 = 0, ka5to10 = 0, ka10to15 = 0, ka15to30 = 0, ka30to50 = 0, ka50to75 = 0, ka75to100 = 0, kaOver100 = 0;
  let minKa = Infinity, maxKa = -Infinity;
  let h12 = 0, h10 = 0, h8 = 0, h6 = 0, h4 = 0, h2 = 0, h0 = 0;
  let cntIc = 0, cntCg = 0, cntIldn = 0;
  const stateMap = {};

  STATE.filteredStrokes.forEach(s => {
    const tier = getStrokeTier(s);
    if (tier === 'red') r++;
    else if (tier === 'yellow') y++;
    else if (tier === 'green') g++;
    else a++;

    const ka = Math.abs(Number(s.intensity_ka) || 0);
    if (ka > 0) {
      if (ka < minKa) minKa = ka;
      if (ka > maxKa) maxKa = ka;
    }

    if (ka < 5) kaUnder5++;
    else if (ka < 10) ka5to10++;
    else if (ka < 15) ka10to15++;
    else if (ka < 30) ka15to30++;
    else if (ka < 50) ka30to50++;
    else if (ka < 75) ka50to75++;
    else if (ka < 100) ka75to100++;
    else kaOver100++;

    // Height & Discharge classification counts
    const strokeType = (s.stroke_type || 'CG').toUpperCase();
    if (strokeType === 'IC') cntIc++; else cntCg++;

    const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
    if (isIldn) cntIldn++;

    const h = Number(s.height_km !== undefined ? s.height_km : (s.height_m ? s.height_m / 1000 : (s.height ? s.height / 1000 : 0))) || 0;
    if (h >= 12) h12++;
    else if (h >= 10) h10++;
    else if (h >= 8) h8++;
    else if (h >= 6) h6++;
    else if (h >= 4) h4++;
    else if (h >= 2) h2++;
    else h0++;

    let st = s._resolvedState || s.state || 'Other';
    if (!st || st === 'India' || st === 'India Region' || st === 'Other' || st === 'Maritime / Border') {
      const rSt = resolveMaritimeOrState(Number(s.latitude || s.lat), Number(s.longitude || s.lng));
      if (rSt && rSt !== 'India') {
        st = rSt;
        s._resolvedState = st;
      }
    }
    stateMap[st] = (stateMap[st] || 0) + 1;
  });

  document.getElementById('countTierRed').textContent = '(' + r + ')';
  document.getElementById('countTierYellow').textContent = '(' + y + ')';
  document.getElementById('countTierGreen').textContent = '(' + g + ')';
  document.getElementById('countTierArchived').textContent = '(' + a + ')';

  // Height Guide Legend Counts
  const elH12 = document.getElementById('cntHeight12'); if (elH12) elH12.textContent = `(${h12})`;
  const elH10 = document.getElementById('cntHeight10'); if (elH10) elH10.textContent = `(${h10})`;
  const elH8  = document.getElementById('cntHeight8');  if (elH8)  elH8.textContent = `(${h8})`;
  const elH6  = document.getElementById('cntHeight6');  if (elH6)  elH6.textContent = `(${h6})`;
  const elH4  = document.getElementById('cntHeight4');  if (elH4)  elH4.textContent = `(${h4})`;
  const elH2  = document.getElementById('cntHeight2');  if (elH2)  elH2.textContent = `(${h2})`;
  const elH0  = document.getElementById('cntHeight0');  if (elH0)  elH0.textContent = `(${h0})`;

  // Classification Legend Counts
  const elIc = document.getElementById('cntClassIc'); if (elIc) elIc.textContent = `(${cntIc})`;
  const elCg = document.getElementById('cntClassCg'); if (elCg) elCg.textContent = `(${cntCg})`;

  // Height Filter Panel Slots Counts
  const setElTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setElTxt('cnt_h_under_2', h0);
  setElTxt('cnt_h_c_2_4', h2);
  setElTxt('cnt_h_c_4_6', h4);
  setElTxt('cnt_h_c_6_8', h6);
  setElTxt('cnt_h_c_8_10', h8);
  setElTxt('cnt_h_c_10_12', h10);
  setElTxt('cnt_h_over_12', h12);

  // Discharge Filter Panel Slots Counts
  setElTxt('cnt_dis_cg', cntCg);
  setElTxt('cnt_dis_ic', cntIc);
  setElTxt('cnt_dis_ildn', cntIldn);

  // Peak Current Gradient Counts in Floating Legend & Filter Panel
  if (typeof updateKaSlotAndLegendCounts === 'function') {
    updateKaSlotAndLegendCounts(STATE.rawStrokes, STATE.filteredStrokes);
  }

  // When Lightning is OFF: Check if Satellite Detailing should be rendered
  if (!STATE.lightningActive) {
    const lb = document.getElementById('stateLeaderboardList');
    const spHdrTitle = document.getElementById('spHdrTitle');
    const spTotal = document.getElementById('spTotalStates');
    const liveCounter = document.getElementById('liveStrikeCount');
    const pillStrikes = document.getElementById('activeStatePillStrikes');

    if (window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.isActive) {
      if (liveCounter) liveCounter.textContent = '🛰️ SATELLITE';
      if (pillStrikes) pillStrikes.textContent = '🛰️ Himawari-9';
      window.HimawariSatelliteEngine.renderSatelliteDetailing(lb, spHdrTitle, spTotal);
    } else {
      if (liveCounter) liveCounter.textContent = 'OFF';
      if (pillStrikes) pillStrikes.textContent = 'OFF ⚡';
      if (spHdrTitle) spHdrTitle.innerHTML = '<i class="fas fa-bolt" style="color:#ef4444;"></i> Lightning Paused';
      if (spTotal) spTotal.textContent = 'OFF';
      if (lb) {
        lb.innerHTML = '<div style="text-align:center; padding:18px 12px; color:#94a3b8; font-size:11px; line-height:1.4;"><i class="fas fa-power-off" style="color:#ef4444; font-size:18px; margin-bottom:8px; display:block;"></i>Lightning Layer is turned <b>OFF</b>.<br>Enable <b>🛰️ Satellite</b> to inspect Subcontinent Cloud Intelligence.</div>';
      }
    }
    return;
  }

  // Update top live strike counters
  const liveCounter = document.getElementById('liveStrikeCount');
  if (liveCounter) {
    liveCounter.textContent = STATE.filteredStrokes ? STATE.filteredStrokes.length : 0;
  }
  const pillStrikes = document.getElementById('activeStatePillStrikes');
  if (pillStrikes) {
    pillStrikes.textContent = (STATE.filteredStrokes ? STATE.filteredStrokes.length : 0) + ' ⚡';
  }

  // Leaderboard: Dynamic States or District Breakdown of Selected State
  const lb = document.getElementById('stateLeaderboardList');
  if (lb) {
    lb.innerHTML = '';
    if (!STATE.selectedState) {
      // All India Mode: States Leaderboard
      const spHdrTitle = document.getElementById('spHdrTitle');
      if (spHdrTitle) spHdrTitle.innerHTML = '<i class="fas fa-flag"></i> Active States / Zones';

      const sortedStates = Object.entries(stateMap).sort((a,b) => b[1] - a[1]);
      const spTotal = document.getElementById('spTotalStates');
      if (spTotal) spTotal.textContent = sortedStates.length + ' States/UTs';

      if (sortedStates.length === 0) {
        lb.innerHTML = '<div style="text-align:center; padding:10px; color:#64748b;">No active strikes</div>';
      } else {
        sortedStates.slice(0, 10).forEach(([sName, count], idx) => {
          const item = document.createElement('div');
          item.className = 'sp-item';
          item.innerHTML = `
            <span><b>#${idx + 1}</b> ${sName}</span>
            <span class="sp-count">${count} ⚡</span>
          `;
          item.onclick = () => selectState(sName);
          lb.appendChild(item);
        });
      }
    } else {
      // State Selected Mode: Show Districts Leaderboard of this state!
      const spHdrTitle = document.getElementById('spHdrTitle');
      if (spHdrTitle) {
        spHdrTitle.innerHTML = `<i class="fas fa-sitemap" style="color:#f59e0b;"></i> ${STATE.selectedState} Districts`;
      }

      const distMap = {};
      STATE.filteredStrokes.forEach(s => {
        const d = (s.district && s.district !== 'Other' && s.district !== 'India Region') ? s.district : 'Unassigned';
        distMap[d] = (distMap[d] || 0) + 1;
      });

      const sortedDists = Object.entries(distMap).sort((a,b) => b[1] - a[1]);
      const spTotal = document.getElementById('spTotalStates');
      if (spTotal) {
        spTotal.innerHTML = `
          <span>${sortedDists.length} Dist</span>
          <button onclick="selectState(null)" style="margin-left:6px; font-size:9.5px; background:rgba(239,68,68,0.25); border:1px solid #ef4444; border-radius:4px; color:#fca5a5; cursor:pointer; padding:1px 5px;" title="Reset to All States">✕ All</button>
        `;
      }

      if (sortedDists.length === 0) {
        lb.innerHTML = '<div style="text-align:center; padding:10px; color:#64748b;">No active strikes in this state</div>';
      } else {
        sortedDists.slice(0, 12).forEach(([dName, count], idx) => {
          const item = document.createElement('div');
          item.className = 'sp-item';
          item.innerHTML = `
            <span><b>#${idx + 1}</b> ${dName}</span>
            <span class="sp-count" style="color:#f59e0b;">${count} ⚡</span>
          `;
          item.onclick = () => {
            const distStrikes = STATE.filteredStrokes.filter(s => (s.district || '').toUpperCase() === dName.toUpperCase());
            if (distStrikes.length > 0) {
              const group = L.featureGroup(distStrikes.map(s => L.marker([Number(s.latitude || s.lat), Number(s.longitude || s.lng)])));
              map.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 11 });
            }
            showToast('Focusing District: ' + dName);
          };
          lb.appendChild(item);
        });
      }

      // Deep Analysis quick action inside floating panel
      const deepBtn = document.createElement('button');
      deepBtn.type = 'button';
      deepBtn.style.cssText = 'width:100%; margin-top:6px; padding:5px 8px; font-size:11px; font-weight:700; background:linear-gradient(135deg, rgba(245,158,11,0.3), rgba(217,119,6,0.3)); border:1px solid #f59e0b; border-radius:6px; color:#fef08a; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;';
      deepBtn.innerHTML = '<i class="fas fa-chart-pie" style="color:#f59e0b;"></i> Analysis (जिला व ब्लॉक)';
      deepBtn.onclick = () => openDeepAnalysisModal();
      lb.appendChild(deepBtn);
    }
  }

  // Update Left Metrics Sidebar telemetry
  if (typeof ActiveLayersMetrics !== 'undefined') {
    ActiveLayersMetrics.updateAllLayers();
  }
}

// ── State Selector & Isolation Functions ──
const STATE_ALIASES = {
  'ORISSA': 'ODISHA',
  'PONDICHERRY': 'PUDUCHERRY',
  'CHATTISGARH': 'CHHATTISGARH',
  'JAMMU AND KASHMIR': 'JAMMU & KASHMIR',
  'ANDAMAN AND NICOBAR ISLANDS': 'ANDAMAN & NICOBAR',
  'NCT OF DELHI': 'DELHI',
  'DADRA AND NAGAR HAVELI': 'DADRA & NAGAR HAVELI',
  'DADAR & NAGAR HAVELI': 'DADRA & NAGAR HAVELI',
  'TAMILNADU': 'TAMIL NADU',
  'UTTARANCHAL': 'UTTARAKHAND'
};

function normalizeState(name) {
  if (!name) return '';
  let clean = name.trim().toUpperCase().replace(/\s+/g, ' ');
  if (STATE_ALIASES[clean]) return STATE_ALIASES[clean];
  clean = clean.replace(/ AND /g, ' & ');
  if (STATE_ALIASES[clean]) return STATE_ALIASES[clean];
  return clean;
}

function populateStateDropdown(statesGeoData) {
  const container = document.getElementById('stateDropdownList');
  if (!container || !statesGeoData || !statesGeoData.features) return;

  const stateNames = statesGeoData.features
    .map(f => getStateFeatureName(f))
    .filter(Boolean)
    .sort((a,b) => a.localeCompare(b));

  window._allStateNames = stateNames;
  renderStateDropdownItems(stateNames);
}

function renderStateDropdownItems(stateNames) {
  const container = document.getElementById('stateDropdownList');
  if (!container) return;
  container.innerHTML = '';

  // 1. All India Option
  const allItem = document.createElement('button');
  allItem.type = 'button';
  allItem.className = 'st-dd-item ' + (!STATE.selectedState ? 'active' : '');
  allItem.innerHTML = `
    <span style="display:flex; align-items:center; gap:7px;">
      <i class="fas fa-globe-asia" style="color:#38bdf8;"></i>
      <b>All India (सम्पूर्ण भारत)</b>
    </span>
    <span class="st-dd-badge" style="background:rgba(56,189,248,0.2); color:#38bdf8;">ALL</span>
  `;
  allItem.onclick = () => {
    selectState(null);
    toggleMtbDropdown('stateSelectDrop');
  };
  container.appendChild(allItem);

  // Compute strike counts per state
  const stateCounts = {};
  if (STATE.rawStrokes) {
    STATE.rawStrokes.forEach(s => {
      const st = normalizeState(s._resolvedState || s.state);
      if (st) stateCounts[st] = (stateCounts[st] || 0) + 1;
    });
  }

  stateNames.forEach(sName => {
    const norm = normalizeState(sName);
    const count = stateCounts[norm] || 0;
    const isSelected = STATE.selectedState && (normalizeState(STATE.selectedState) === norm);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'st-dd-item ' + (isSelected ? 'active' : '');
    btn.setAttribute('data-name', sName.toLowerCase());
    btn.innerHTML = `
      <span style="display:flex; align-items:center; gap:7px;">
        <i class="fas fa-map-marker-alt" style="color:${count > 0 ? '#f59e0b' : '#64748b'}; font-size:11px;"></i>
        <span>${sName}</span>
      </span>
      <span class="st-dd-badge ${count > 0 ? 'has-strikes' : ''}">
        ${count > 0 ? `${count} ⚡` : '0'}
      </span>
    `;
    btn.onclick = () => {
      selectState(sName);
      toggleMtbDropdown('stateSelectDrop');
    };
    container.appendChild(btn);
  });

  // Also append Oceanic & Maritime zones surrounding India
  const maritimeZones = [
    'Maritime / Border',
    'Bay of Bengal (समुद्र)',
    'Arabian Sea (अरब सागर)',
    'Indian Ocean (हिंद महासागर)',
    'Andaman Sea (अंडमान सागर)'
  ];

  maritimeZones.forEach(mZone => {
    const norm = normalizeState(mZone);
    const count = stateCounts[norm] || 0;
    const isSelected = STATE.selectedState && (normalizeState(STATE.selectedState) === norm);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'st-dd-item ' + (isSelected ? 'active' : '');
    btn.style.cssText = 'border-left: 3px solid #06b6d4; background: rgba(6, 182, 212, 0.08);';
    btn.setAttribute('data-name', mZone.toLowerCase());
    btn.innerHTML = `
      <span style="display:flex; align-items:center; gap:7px;">
        <i class="fas fa-water" style="color:#06b6d4; font-size:11px;"></i>
        <span style="color:#22d3ee; font-weight:700;">${mZone}</span>
      </span>
      <span class="st-dd-badge ${count > 0 ? 'has-strikes' : ''}" style="${count > 0 ? 'background:rgba(6,182,212,0.25); border-color:#06b6d4; color:#67e8f9;' : ''}">
        ${count > 0 ? `${count} ⚡` : '0'}
      </span>
    `;
    btn.onclick = () => {
      selectState(mZone);
      toggleMtbDropdown('stateSelectDrop');
    };
    container.appendChild(btn);
  });
}

function filterStateDropdownList(query) {
  const q = (query || '').toLowerCase().trim();
  const items = document.querySelectorAll('#stateDropdownList .st-dd-item');
  items.forEach((item, idx) => {
    if (idx === 0) return; // Keep "All India" always visible
    const name = item.getAttribute('data-name') || '';
    item.style.display = name.includes(q) ? 'flex' : 'none';
  });
}

function selectState(stateName) {
  if (!stateName || stateName === 'All India' || stateName === 'ALL') {
    STATE.selectedState = null;
    const lbl = document.getElementById('stateSelectDropLabel');
    if (lbl) lbl.textContent = 'State: All India';
    const btn = document.getElementById('stateSelectDropBtn');
    if (btn) {
      btn.style.borderColor = 'rgba(249, 115, 22, 0.55)';
      btn.style.color = '#fdba74';
      btn.style.background = 'rgba(249, 115, 22, 0.16)';
    }

    const pill = document.getElementById('activeStatePill');
    if (pill) pill.style.display = 'none';

    // Restore Spotlight Mask to full India
    if (_indiaOutlineGeoData) {
      renderSpotlightMask(_indiaOutlineGeoData);
    } else if (layers.spotlightMask) {
      layers.spotlightMask.clearLayers();
    }

    // Restore Map view to entire India
    map.flyToBounds([[7.0, 68.0], [37.5, 97.5]], { padding: [20, 20], duration: 1.2 });

    // Restore District boundaries (only if user enabled districts layer)
    if (!STATE.showDistricts) {
      map.removeLayer(layers.districts);
    } else if (window.indiaDistrictsData) {
      renderDistrictPolygons(window.indiaDistrictsData);
    }

    // Ensure subdistricts/blocks are cleared from map (no lag)
    if (layers.subdistricts) {
      layers.subdistricts.clearLayers();
      if (map.hasLayer(layers.subdistricts)) map.removeLayer(layers.subdistricts);
    }

    // Restore All India State Boundaries
    renderStatePolygons();

    applyFiltersAndRender();
    if (window._allStateNames) renderStateDropdownItems(window._allStateNames);
    showToast('Viewing: All India (सम्पूर्ण भारत)');
    return;
  }

  // Specific State is selected
  STATE.selectedState = stateName;
  const lbl = document.getElementById('stateSelectDropLabel');
  if (lbl) lbl.textContent = 'State: ' + stateName;
  const btn = document.getElementById('stateSelectDropBtn');
  if (btn) {
    btn.style.borderColor = '#10b981';
    btn.style.color = '#6ee7b7';
    btn.style.background = 'rgba(16, 185, 129, 0.2)';
  }

  // 1. Find state feature in indiaStatesData
  let stateFeature = null;
  if (window.indiaStatesData && window.indiaStatesData.features) {
    stateFeature = window.indiaStatesData.features.find(f => {
      const s = getStateFeatureName(f);
      return normalizeState(s) === normalizeState(stateName);
    });
  }

  // 2. Zoom smoothly to state/zone bounds
  if (stateFeature) {
    const geoLayer = L.geoJSON(stateFeature);
    const bounds = geoLayer.getBounds();
    map.flyToBounds(bounds, { padding: [40, 40], duration: 1.2 });

    // 3. Render Spotlight Mask isolated to this state!
    renderStateSpotlightMask(stateFeature);
  } else {
    // Oceanic / Maritime zone selected (Bay of Bengal, Arabian Sea, etc.)
    if (layers.spotlightMask) layers.spotlightMask.clearLayers();
    const normTarget = normalizeState(stateName);
    const zoneStrikes = (STATE.rawStrokes || []).filter(s => normalizeState(s._resolvedState || s.state) === normTarget);
    if (zoneStrikes.length > 0) {
      const lats = zoneStrikes.map(s => Number(s.latitude || s.lat));
      const lngs = zoneStrikes.map(s => Number(s.longitude || s.lng));
      const minLat = Math.min(...lats), maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
      map.flyToBounds([[minLat - 0.2, minLng - 0.2], [maxLat + 0.2, maxLng + 0.2]], { padding: [40, 40], duration: 1.2 });
    }
  }

  // 4. Update State Layer styling (selected state glows, others dim)
  renderStatePolygons();

  // 5. Render Districts of this selected state (Clean outline + tooltips, exactly like Bihar Lightning)
  renderSelectedStateDistricts(stateName);

  // 6. Manage subdistrict boundaries on map (only render if user toggled it on, avoiding lag)
  if (STATE.showSubdistricts) {
    renderSelectedStateSubdistricts(stateName);
  } else if (layers.subdistricts) {
    layers.subdistricts.clearLayers();
    if (map.hasLayer(layers.subdistricts)) map.removeLayer(layers.subdistricts);
  }

  // 7. Filter strikes & update stats
  applyFiltersAndRender();

  // 8. Update Active State Floating Pill
  const pill = document.getElementById('activeStatePill');
  if (pill) {
    pill.style.display = 'inline-flex';
    const pName = document.getElementById('activeStatePillName');
    if (pName) pName.textContent = stateName;
    const pStrikes = document.getElementById('activeStatePillStrikes');
    if (pStrikes) pStrikes.textContent = (STATE.filteredStrokes ? STATE.filteredStrokes.length : 0) + ' ⚡';
  }

  if (window._allStateNames) renderStateDropdownItems(window._allStateNames);
  showToast('State: ' + stateName + ' • State View Active');
}

function renderStateSpotlightMask(stateFeature) {
  if (!layers.spotlightMask) return;
  layers.spotlightMask.clearLayers();

  const worldRing = [
    [-85, -180],
    [-85, 180],
    [85, 180],
    [85, -180]
  ];

  const holes = [];
  const geom = stateFeature.geometry;
  if (geom.type === 'Polygon') {
    holes.push(geom.coordinates[0].map(c => [c[1], c[0]]));
  } else if (geom.type === 'MultiPolygon') {
    geom.coordinates.forEach(poly => {
      holes.push(poly[0].map(c => [c[1], c[0]]));
    });
  }

  if (holes.length === 0) return;

  const currentOp = 0.48;
  const maskPolygon = L.polygon([worldRing, ...holes], {
    pane: 'maskPane',
    fillColor: '#020617',
    fillOpacity: currentOp,
    color: '#f97316',
    weight: 2,
    opacity: 0.9,
    interactive: false
  });

  layers.spotlightMask.addLayer(maskPolygon);
  if (!map.hasLayer(layers.spotlightMask)) {
    map.addLayer(layers.spotlightMask);
  }
}

async function renderSelectedStateDistricts(stateName) {
  if (!window.indiaDistrictsData) {
    try {
      const res = await fetch('Geojson/India/INDIA_DISTRICTS.geojson');
      if (res.ok) {
        window.indiaDistrictsData = await res.json();
        if (typeof LightningAnalysisEngine !== 'undefined') {
          LightningAnalysisEngine.setIndiaDistrictsGeoJSON(window.indiaDistrictsData);
        }
      }
    } catch (e) {
      console.warn('Districts load error:', e);
    }
  }
  if (!window.indiaDistrictsData) return;
  layers.districts.clearLayers();

  const normTarget = normalizeState(stateName);
  const filteredFeatures = window.indiaDistrictsData.features.filter(f => {
    const s = (f.properties && (f.properties.state || f.properties.STATE || f.properties.stname)) || '';
    return normalizeState(s) === normTarget;
  });

  if (filteredFeatures.length === 0) return;

  L.geoJSON({ type: 'FeatureCollection', features: filteredFeatures }, {
    style: {
      color: '#38bdf8',
      weight: 1.2,
      opacity: 0.8,
      fillColor: '#0284c7',
      fillOpacity: 0.02
    },
    onEachFeature: (feature, layer) => {
      const props = feature.properties || {};
      const dName = props.district || props.DISTRICT || 'District';
      layer.bindTooltip(`<b>${dName}</b> (${stateName})`, { sticky: true, className: 'leaflet-data-pill' });
      layer.on('click', () => {
        if (window.PointForecastEngine?.pickMode || window.WindyRoutePlanner?.active || window.WindySearchToolsEngine?.activeTool) return;
        map.fitBounds(layer.getBounds(), { padding: [35, 35] });
        showToast('District: ' + dName);
      });
    }
  }).addTo(layers.districts);

  if (!map.hasLayer(layers.districts)) {
    map.addLayer(layers.districts);
  }
}

async function renderSelectedStateSubdistricts(stateName) {
  if (!window.indiaSubdistrictsData) {
    try {
      const res = await fetch('Geojson/India/INDIAN_SUB_DISTRICTS.geojson');
      if (res.ok) {
        window.indiaSubdistrictsData = await res.json();
        if (typeof LightningAnalysisEngine !== 'undefined') {
          LightningAnalysisEngine.setIndiaSubdistrictsGeoJSON(window.indiaSubdistrictsData);
        }
      }
    } catch(e) {
      console.warn('Subdistricts load error:', e);
      return;
    }
  }

  if (!window.indiaSubdistrictsData) return;
  layers.subdistricts.clearLayers();

  const normTarget = normalizeState(stateName);
  const filteredFeatures = window.indiaSubdistrictsData.features.filter(f => {
    const s = (f.properties && (f.properties.stname || f.properties.STATE)) || '';
    return normalizeState(s) === normTarget;
  });

  if (filteredFeatures.length === 0) return;

  L.geoJSON({ type: 'FeatureCollection', features: filteredFeatures }, {
    style: {
      color: '#38bdf8',
      weight: 0.8,
      opacity: 0.7,
      fillColor: '#0284c7',
      fillOpacity: 0.02
    },
    onEachFeature: (feature, layer) => {
      const props = feature.properties || {};
      const sdt = props.sdtname || props.SUB_DISTRICT || 'Block';
      const dt = props.dtname || props.DISTRICT || '';
      layer.bindTooltip(`<b>${sdt}</b> (${dt})`, { sticky: true, className: 'leaflet-data-pill' });
    }
  }).addTo(layers.subdistricts);

  if (!map.hasLayer(layers.subdistricts)) {
    map.addLayer(layers.subdistricts);
  }
}

function filterByState(stateName) {
  selectState(stateName);
}

function getRelativeTime(timeStr) {
  if (!timeStr) return 'Just now';
  const then = new Date(timeStr.replace(' ', 'T')).getTime();
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (isNaN(diffSec) || diffSec < 60) return 'Just now';
  if (diffSec < 3600) return Math.floor(diffSec / 60) + 'm ago';
  return Math.floor(diffSec / 3600) + 'h ago';
}

// ── Dropdown & Viewport Clamping Helpers ──
function positionFixedDropdown(dropdownEl, triggerEl) {
  if (!dropdownEl || !triggerEl) return;
  // Portal to document.body so parent backdrop-filter or overflow-y never clips it
  if (dropdownEl.parentElement !== document.body) {
    document.body.appendChild(dropdownEl);
  }
  const rect = triggerEl.getBoundingClientRect();
  const vpWidth = window.innerWidth;
  const vpHeight = window.innerHeight;

  // Vertical position below trigger button
  dropdownEl.style.top = (rect.bottom + 6) + 'px';

  if (vpWidth <= 520) {
    dropdownEl.style.left = '8px';
    dropdownEl.style.right = '8px';
    dropdownEl.style.width = 'auto';
    dropdownEl.style.maxWidth = 'calc(100vw - 16px)';
  } else {
    dropdownEl.style.right = 'auto';
    dropdownEl.style.width = '';
    dropdownEl.style.maxWidth = 'min(440px, calc(100vw - 20px))';
    const dropWidth = dropdownEl.offsetWidth || 280;
    let left = rect.left;
    if (left + dropWidth > vpWidth - 10) {
      left = Math.max(8, vpWidth - dropWidth - 10);
    }
    dropdownEl.style.left = Math.max(8, left) + 'px';
  }

  const maxH = Math.max(180, vpHeight - (rect.bottom + 16));
  dropdownEl.style.maxHeight = maxH + 'px';
}

function toggleMtbDropdown(id, e) {
  if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
  const target = document.getElementById(id);
  if (!target) return;
  const triggerEl = (e && e.currentTarget) ? e.currentTarget : (document.getElementById(id + 'Btn') || target.parentElement);
  const willOpen = !target.classList.contains('open');

  document.querySelectorAll('.mtb-dropdown, .mtb-dropdown-menu').forEach(d => d.classList.remove('open'));
  document.querySelectorAll('.gjb-dropdown').forEach(d => d.classList.remove('active'));

  if (willOpen) {
    target.classList.add('open');
    positionFixedDropdown(target, triggerEl);
    if (id === 'stateSelectDrop') {
      const inp = document.getElementById('stateSearchInput');
      if (inp) setTimeout(() => inp.focus(), 80);
    }
  }
}

window.addEventListener('click', function(e) {
  if (!e.target.closest('.mtb-dropdown-wrap') && !e.target.closest('.gjb-dropdown-wrap') && !e.target.closest('.mtb-dropdown') && !e.target.closest('.mtb-dropdown-menu') && !e.target.closest('.gjb-dropdown')) {
    document.querySelectorAll('.mtb-dropdown, .mtb-dropdown-menu').forEach(d => d.classList.remove('open'));
    document.querySelectorAll('.gjb-dropdown').forEach(d => d.classList.remove('active'));
  }
});

function setLightningSource(val, label) {
  STATE.selectedSource = val;
  localStorage.setItem('swfc_lightning_source', val);
  const lbl = document.getElementById('sourceDropLabel');
  if (lbl) lbl.textContent = label;
  document.getElementById('sourceDrop')?.classList.remove('open');

  ['srcOptIITM', 'srcOptILDN', 'srcOptALL'].forEach(id => {
    document.getElementById(id)?.classList.remove('active');
  });
  if (val === 'iitm') document.getElementById('srcOptIITM')?.classList.add('active');
  else if (val === 'ildn') document.getElementById('srcOptILDN')?.classList.add('active');
  else document.getElementById('srcOptALL')?.classList.add('active');

  const srcName = val === 'iitm' ? 'IITM (IMD NOVA)' : (val === 'ildn' ? 'ILDN (Tripura)' : 'All Combined');
  showToast(`⚡ Switched to ${srcName} Feed`);
  fetchLiveStrikes(true);
}

function setTimePreset(val, label) {
  STATE.currentTimePreset = val;
  const lbl = document.getElementById('timeDropLabel');
  if (lbl) lbl.textContent = label;
  document.getElementById('timeDrop')?.classList.remove('open');

  // Update active highlight in timeDrop
  document.querySelectorAll('#timeDrop .mtb-dd-item').forEach(b => {
    b.classList.remove('active');
    if (b.getAttribute('onclick') && b.getAttribute('onclick').includes(`'${val}'`)) {
      b.classList.add('active');
    }
  });

  const slotMap = {
    '5m': 'last_5',
    '10m': 'last_10',
    '15m': 'last_15',
    '30m': 'last_30',
    '1h': 'last_60',
    '1.5h': 'last_90',
    '3h': 'last_180',
    'all': 'all'
  };
  const targetSlot = slotMap[val] || 'all';

  // Synchronize slots
  const checkboxes = document.querySelectorAll('#ltSlotsList input[type="checkbox"]');
  checkboxes.forEach(cb => {
    cb.checked = (cb.value === targetSlot);
    LT_FILTER_STATE.slots[cb.value] = cb.checked;
    const row = cb.closest('.lt-slot-row');
    if (row) row.classList.toggle('active', cb.checked);
  });

  // Synchronize slider presets
  const minMap = { '5m': 5, '10m': 10, '15m': 15, '30m': 30, '1h': 60, '1.5h': 90, '3h': 180, 'all': 180 };
  const endMin = minMap[val] || 180;
  LT_FILTER_STATE.slider.start = 0;
  LT_FILTER_STATE.slider.end = endMin;
  const startInp = document.getElementById('ltSliderStart');
  const endInp = document.getElementById('ltSliderEnd');
  if (startInp) startInp.value = 0;
  if (endInp) endInp.value = endMin;
  const sTxt = document.getElementById('ltStartValTxt');
  const eTxt = document.getElementById('ltEndValTxt');
  const dTxt = document.getElementById('ltSliderValDisplay');
  if (sTxt) sTxt.textContent = '0 min ago';
  if (eTxt) eTxt.textContent = endMin + ' min ago';
  if (dTxt) dTxt.textContent = `0m — ${endMin}m ago`;

  document.querySelectorAll('.lt-chip').forEach(c => {
    const txt = c.textContent.trim();
    const matches = (val === '5m' && txt === '5m') ||
                    (val === '10m' && txt === '10m') ||
                    (val === '15m' && txt === '15m') ||
                    (val === '30m' && txt === '30m') ||
                    (val === '1h' && txt === '1h') ||
                    (val === '1.5h' && txt === '1.5h') ||
                    ((val === '3h' || val === 'all') && (txt === '3h' || txt === 'All'));
    c.classList.toggle('active', matches);
  });

  if ((val === '3h' || val === 'all') && (STATE.loadedWindowMin || 90) < 180) {
    if (typeof fetchLiveStrikes === 'function') {
      fetchLiveStrikes(false, 180);
      return;
    }
  }

  applyFiltersAndRender();
  showToast(`Filter: ${label}`);
}

function onTierFilterChange() {
  STATE.activeTiers.red = document.getElementById('tierRedChk').checked;
  STATE.activeTiers.yellow = document.getElementById('tierYellowChk').checked;
  STATE.activeTiers.green = document.getElementById('tierGreenChk').checked;
  STATE.activeTiers.archived = document.getElementById('tierArchivedChk').checked;
  applyFiltersAndRender();
}

function showToast(msg) {
  const t = document.getElementById('liveToast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

// ── Deep Analysis & Storm Layer Handlers ──
async function openDeepAnalysisModal() {
  if (typeof LightningAnalysisEngine === 'undefined') return;

  // Share or load geojson if LightningAnalysisEngine doesn't have it yet
  if (!window.indiaStatesData) {
    try {
      const res = await fetch('Geojson/India/INDIA-states.geojso.geojson');
      if (res.ok) {
        window.indiaStatesData = await res.json();
        initSpatialStateIndex(window.indiaStatesData);
      }
    } catch (e) {}
  }
  if (window.indiaStatesData && !LightningAnalysisEngine.indiaStatesGeoJSON) {
    LightningAnalysisEngine.setIndiaStatesGeoJSON(window.indiaStatesData);
  }

  if (!window.indiaDistrictsData) {
    try {
      const res = await fetch('Geojson/India/INDIA_DISTRICTS.geojson');
      if (res.ok) {
        window.indiaDistrictsData = await res.json();
      }
    } catch (e) {}
  }
  if (window.indiaDistrictsData && !LightningAnalysisEngine.indiaDistrictsGeoJSON) {
    LightningAnalysisEngine.setIndiaDistrictsGeoJSON(window.indiaDistrictsData);
  }

  // Re-resolve stroke states with loaded geojson
  if (typeof resolveAllRawStrokesState === 'function') {
    resolveAllRawStrokesState();
  }

  // 1. Ensure subdistricts data is loaded and spatial index built (zero startup lag)
  if (!LightningAnalysisEngine.indiaSubdistrictsGeoJSON) {
    showToast('⚡ Preparing State, District & Block Analysis Data...');
    if (typeof LightningAnalysisEngine.ensureIndiaSubdistrictsLoaded === 'function') {
      await LightningAnalysisEngine.ensureIndiaSubdistrictsLoaded();
    } else {
      try {
        const res = await fetch('Geojson/India/INDIAN_SUB_DISTRICTS.geojson');
        if (res.ok) {
          const data = await res.json();
          LightningAnalysisEngine.setIndiaSubdistrictsGeoJSON(data);
        }
      } catch (e) {
        console.warn('Subdistricts load error for analysis:', e);
      }
    }
  }

  // 2. Select strikes to analyze:
  // If a state is selected in the UI, prioritize that state's filtered strikes so that
  // the Deep Analysis opens directly with that state's districts and blocks (just like Bihar map).
  // Otherwise, analyze all active filtered strikes across India.
  let targetStrokes = STATE.filteredStrokes || [];
  if (STATE.selectedState && (!targetStrokes || targetStrokes.length === 0)) {
    const normSel = normalizeState(STATE.selectedState);
    targetStrokes = (STATE.rawStrokes || []).filter(s => {
      const st = normalizeState(s._resolvedState || s.state);
      return st === normSel;
    });
  }
  if (!targetStrokes || targetStrokes.length === 0) {
    targetStrokes = STATE.rawStrokes || [];
  }

  // 3. Compute fresh analysis with block resolution active
  const freshAnalysis = LightningAnalysisEngine.analyze(targetStrokes);

  // 4. Open modal with fresh analysis data
  LightningAnalysisEngine.openModal(freshAnalysis);
}

function toggleStormPolygonLayer() {
  if (typeof LightningAnalysisEngine !== 'undefined') {
    const isActive = LightningAnalysisEngine.toggleClusters();
    document.getElementById('btnLayerStormPoly')?.classList.toggle('active', isActive);
    const chk = document.getElementById('chkStormPolyToggle');
    if (chk) chk.checked = isActive;
    showToast(isActive ? 'Storm Polygons: ON' : 'Storm Polygons: OFF');
  }
}

function toggleStormVectorLayer() {
  if (typeof LightningAnalysisEngine !== 'undefined') {
    const isActive = LightningAnalysisEngine.toggleMovement();
    document.getElementById('btnLayerStormVector')?.classList.toggle('active', isActive);
    const chk = document.getElementById('chkStormVectorToggle');
    if (chk) chk.checked = isActive;
    showToast(isActive ? 'Storm Movement Vector: ON' : 'Storm Movement Vector: OFF');
  }
}

// ── GJB Compact Toolbar & Settings Dropdown Handlers ──
function toggleGjbDropdown(id, e) {
  if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
  const target = document.getElementById(id);
  if (!target) return;
  const triggerEl = (e && e.currentTarget) ? e.currentTarget : (document.querySelector(`[onclick*="${id}"]`) || target.parentElement);
  const isVis = target.classList.contains('active');

  document.querySelectorAll('.gjb-dropdown').forEach(d => d.classList.remove('active'));
  document.querySelectorAll('.mtb-dropdown').forEach(d => d.classList.remove('open'));

  if (!isVis) {
    target.classList.add('active');
    positionFixedDropdown(target, triggerEl);
    if (id === 'playbackDrop' && typeof StrikePlayback !== 'undefined' && StrikePlayback.initDateTimeInputs) {
      StrikePlayback.initDateTimeInputs();
    }
  }
}

// ── All Controls (सभी ऑप्शंस) Bottom Sheet / Modal Logic ──
function openAllControlsModal() {
  const m = document.getElementById('allControlsModal');
  if (m) {
    m.classList.add('active');
    syncAllControlsUI();
  }
}

function closeAllControlsModal() {
  const m = document.getElementById('allControlsModal');
  if (m) m.classList.remove('active');
}

function syncAllControlsUI() {
  // 1. Feeds
  const src = (STATE.selectedSource || 'all').toLowerCase();
  const badge = document.getElementById('acCurrentFeedBadge');
  if (badge) {
    badge.textContent = src === 'iitm' ? 'IITM (LIVE)' : (src === 'ildn' ? 'ILDN' : 'All Combined');
  }
  ['acBtnFeedIITM', 'acBtnFeedILDN', 'acBtnFeedAll'].forEach(id => {
    document.getElementById(id)?.classList.remove('active');
  });
  if (src === 'iitm') document.getElementById('acBtnFeedIITM')?.classList.add('active');
  else if (src === 'ildn') document.getElementById('acBtnFeedILDN')?.classList.add('active');
  else document.getElementById('acBtnFeedAll')?.classList.add('active');

  const sIcon = document.getElementById('acSoundIcon');
  if (sIcon) sIcon.style.color = STATE.soundEnabled ? '#10b981' : '#94a3b8';

  // 2. Time
  const timeLbl = document.getElementById('acCurrentTimeBadge');
  if (timeLbl) timeLbl.textContent = STATE.currentTimePreset || 'All (180m)';

  // 3. Markers
  const chkDots = document.getElementById('acChkDots');
  const chkIcons = document.getElementById('acChkIcons');
  const chkKa = document.getElementById('acChkKa');
  const chkBlink = document.getElementById('acChkBlink');
  const chkCluster = document.getElementById('acChkCluster');
  if (chkDots) chkDots.checked = !!STATE.showDots;
  if (chkIcons) chkIcons.checked = !!STATE.showIcons;
  if (chkKa) chkKa.checked = !!STATE.showKa;
  if (chkBlink) chkBlink.checked = !!STATE.allowBlink;
  if (chkCluster) chkCluster.checked = !!STATE.useCluster;

  const mode = STATE.markerColorMode || 'recency';
  ['acBtnColorTime', 'acBtnColorKa', 'acBtnColorPol'].forEach(id => {
    document.getElementById(id)?.classList.remove('active');
  });
  if (mode === 'recency') document.getElementById('acBtnColorTime')?.classList.add('active');
  else if (mode === 'intensity') document.getElementById('acBtnColorKa')?.classList.add('active');
  else if (mode === 'polarity') document.getElementById('acBtnColorPol')?.classList.add('active');

  // 4. Storm Overlays
  const chkDss = document.getElementById('acChkDssCloud');
  const chkTracks = document.getElementById('acChkStormTracks');
  const chkPoly = document.getElementById('acChkStormPoly');
  const chkVec = document.getElementById('acChkStormVector');
  const selTrail = document.getElementById('acSelTrail');
  if (chkDss) chkDss.checked = !!STATE.useHeatmap;
  if (chkTracks) chkTracks.checked = !!STATE.showStormTracks;
  if (chkPoly) chkPoly.checked = !!(LightningAnalysisEngine && LightningAnalysisEngine.showClusters);
  if (chkVec) chkVec.checked = !!(LightningAnalysisEngine && LightningAnalysisEngine.showMovement);
  if (selTrail) selTrail.value = STATE.stormTrailMode || '1h';

  // 5. Boundary Layers
  const chkStates = document.getElementById('acChkStates');
  const chkDist = document.getElementById('acChkDistricts');
  const chkLabels = document.getElementById('acChkLabels');
  if (chkStates) chkStates.checked = !!STATE.showStates;
  if (chkDist) chkDist.checked = !!STATE.showDistricts;
  if (chkLabels) chkLabels.checked = !!STATE.showLabels;
}

// Auto-update floating dropdown positions on resize or toolbar scroll
function repositionOpenedDropdowns() {
  document.querySelectorAll('.gjb-dropdown.active').forEach(target => {
    const trigger = document.querySelector(`[onclick*="${target.id}"]`) || target.parentElement;
    if (trigger) positionFixedDropdown(target, trigger);
  });
  document.querySelectorAll('.mtb-dropdown.open').forEach(target => {
    const trigger = document.getElementById(target.id + 'Btn') || document.querySelector(`[onclick*="${target.id}"]`) || target.parentElement;
    if (trigger) positionFixedDropdown(target, trigger);
  });
}
window.addEventListener('resize', repositionOpenedDropdowns);
document.getElementById('mapsTopBar')?.addEventListener('scroll', repositionOpenedDropdowns);
document.getElementById('geojsonQuickBar')?.addEventListener('scroll', repositionOpenedDropdowns);

document.addEventListener('click', function(e) {
  if (!e.target.closest('.gjb-dropdown-wrap') && !e.target.closest('.mtb-dropdown-wrap') && !e.target.closest('#dssColorsModal')) {
    document.querySelectorAll('.gjb-dropdown').forEach(d => d.classList.remove('active'));
  }
});

// Make sure interactions inside dropdowns never trigger outside-click close
function setupGjbDropdownInteractions() {
  document.querySelectorAll('.gjb-dropdown').forEach(dd => {
    dd.addEventListener('click', function(e) {
      e.stopPropagation();
    });
  });
  if (typeof StrikePlayback !== 'undefined' && StrikePlayback.initDateTimeInputs) {
    StrikePlayback.initDateTimeInputs();
  }
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupGjbDropdownInteractions);
} else {
  setupGjbDropdownInteractions();
}

function syncMarkerControlsUI() {
  const chkDots = document.getElementById('chkTopShowDots');
  const chkIcons = document.getElementById('chkTopShowIcons');
  const chkKa = document.getElementById('chkTopShowKa');
  const chkMain = document.getElementById('chkShowMarkers');

  if (chkDots) chkDots.checked = !!STATE.showDots;
  if (chkIcons) chkIcons.checked = !!STATE.showIcons;
  if (chkKa) chkKa.checked = !!STATE.showKa;
  if (chkMain) chkMain.checked = !!STATE.showMarkers;

  const btnDots = document.getElementById('btnStyleOptDots');
  const btnIcons = document.getElementById('btnStyleOptIcons');
  if (btnDots) btnDots.classList.toggle('active', !!STATE.showDots);
  if (btnIcons) btnIcons.classList.toggle('active', !!STATE.showIcons);

  // Keep clustering button UI in sync
  const btnCluster = document.getElementById('btnLayerCluster');
  if (btnCluster) btnCluster.classList.toggle('active', !!STATE.useCluster);
}

function toggleShowKaMarkers(forceVal) {
  if (typeof forceVal === 'boolean') {
    STATE.showKa = forceVal;
  } else {
    STATE.showKa = !STATE.showKa;
  }

  if (STATE.showKa) {
    STATE.showDots = false; // "dots ki jagah pe mai agar unki jagah pe mai uske kA ko show kar sakoon"
    STATE.markerStyle = 'ka';
    STATE.showMarkers = true;
    // Turn clustering ON by default when kA is chosen to prevent clutter
    STATE.useCluster = true;
  } else {
    STATE.showDots = true;
    STATE.markerStyle = 'dots';
    STATE.showMarkers = true;
  }

  syncMarkerControlsUI();
  renderLightningMarkers();
  showToast(STATE.showKa ? '⚡ Peak Current (kA) Badges Active (Clustering ON)' : '⚪ Dot Markers Active');
}

function onQuickMarkerToggle(type, isChecked) {
  if (type === 'dots') {
    STATE.showDots = isChecked;
    if (isChecked) STATE.showKa = false;
  }
  if (type === 'icons') {
    STATE.showIcons = isChecked;
  }
  if (type === 'ka') {
    STATE.showKa = isChecked;
    if (isChecked) {
      STATE.showDots = false;
      // Auto-enable clustering by default when kA is selected to avoid map overload
      STATE.useCluster = true;
    }
  }

  STATE.showMarkers = (STATE.showDots || STATE.showIcons || STATE.showKa);

  if (STATE.showKa) {
    STATE.markerStyle = 'ka';
  } else if (STATE.showDots && !STATE.showIcons) {
    STATE.markerStyle = 'dots';
  } else if (STATE.showIcons && !STATE.showDots) {
    STATE.markerStyle = 'icons';
  } else if (STATE.showDots && STATE.showIcons) {
    STATE.markerStyle = 'both';
  }

  syncMarkerControlsUI();
  renderLightningMarkers();
  showToast(
    !STATE.showMarkers ? 'Markers Hidden' :
    (STATE.showKa ? '⚡ Peak Current (kA) Active (Clustering ON)' :
    (STATE.showDots && STATE.showIcons ? 'Markers: Dots + Icons Active' :
    (STATE.showDots ? 'Markers: Tiny Dots Active' : 'Markers: Lightning Icons Active')))
  );
}

function setMarkerStyleMode(mode) {
  STATE.markerStyle = mode;
  STATE.showMarkers = true;
  if (mode === 'dots') {
    STATE.showDots = true;
    STATE.showIcons = false;
    STATE.showKa = false;
  } else if (mode === 'icons') {
    STATE.showDots = false;
    STATE.showIcons = true;
    STATE.showKa = false;
  } else if (mode === 'ka') {
    STATE.showDots = false;
    STATE.showIcons = false;
    STATE.showKa = true;
    STATE.useCluster = true;
  } else if (mode === 'both') {
    STATE.showDots = true;
    STATE.showIcons = true;
    STATE.showKa = false;
  }

  syncMarkerControlsUI();
  renderLightningMarkers();
  showToast(
    mode === 'ka' ? 'Marker Style: Peak Current (kA) [Clustering ON]' :
    (mode === 'dots' ? 'Marker Style: Tiny Dots' :
    (mode === 'icons' ? 'Marker Style: Lightning Icons' : 'Marker Style: Dots + Icons'))
  );
}

function setDssClassificationMode(mode) {
  STATE.dssMode = mode;
  const btnDen = document.getElementById('btnDssModeDensity');
  const btnRec = document.getElementById('btnDssModeRecency');
  if (btnDen) btnDen.classList.toggle('active', mode === 'density');
  if (btnRec) btnRec.classList.toggle('active', mode === 'recency');

  const mDen = document.getElementById('modalDssModeDensity');
  const mRec = document.getElementById('modalDssModeRecency');
  if (mDen) mDen.classList.toggle('active', mode === 'density');
  if (mRec) mRec.classList.toggle('active', mode === 'recency');

  showToast(mode === 'density' ? 'DSS Cloud: Multi-Severity Density Patterns' : 'DSS Cloud: Recency Time Mode');
  if (STATE.useHeatmap) renderLightningMarkers();
}

function calculateStrikeDensities(strokes) {
  const cellSize = 0.20; // ~22 km cell kernel
  const grid = new Map();
  strokes.forEach(s => {
    const lat = Number(s.latitude || s.lat);
    const lng = Number(s.longitude || s.lng);
    if (isNaN(lat) || isNaN(lng)) return;
    const gx = Math.floor(lat / cellSize);
    const gy = Math.floor(lng / cellSize);
    const key = gx + '_' + gy;
    grid.set(key, (grid.get(key) || 0) + 1);
  });

  const counts = { low: 0, moderate: 0, severe: 0, extreme: 0 };
  const heatPoints = strokes.map(s => {
    const lat = Number(s.latitude || s.lat);
    const lng = Number(s.longitude || s.lng);
    if (isNaN(lat) || isNaN(lng)) return null;

    if (STATE.dssMode === 'recency') {
      const tier = getStrokeTier(s);
      if (tier === 'red') counts.extreme++;
      else if (tier === 'yellow') counts.severe++;
      else if (tier === 'green') counts.moderate++;
      else counts.low++;

      return [
        lat,
        lng,
        tier === 'red' ? 1.0 : (tier === 'yellow' ? 0.75 : (tier === 'green' ? 0.5 : 0.28))
      ];
    }

    // Categorised Multi-Pattern Density Mode
    const gx = Math.floor(lat / cellSize);
    const gy = Math.floor(lng / cellSize);
    const cellCount = grid.get(gx + '_' + gy) || 1;

    let intensity = 0.18;
    if (cellCount <= 10) {
      intensity = 0.18;
      counts.low++;
    } else if (cellCount <= 30) {
      intensity = 0.48;
      counts.moderate++;
    } else if (cellCount <= 70) {
      intensity = 0.75;
      counts.severe++;
    } else {
      intensity = 1.00;
      counts.extreme++;
    }
    return [lat, lng, intensity];
  }).filter(Boolean);

  return { heatPoints, counts };
}

function updateDssCloudLegend(counts) {
  const leg = document.getElementById('dssCloudLegend');
  if (!leg) return;
  if (!STATE.useHeatmap) {
    leg.style.display = 'none';
    return;
  }
  leg.style.display = 'flex';

  const g = STATE.dssGradient;
  const c = (g && Array.isArray(g.colors) && g.colors.length === 6)
    ? g.colors
    : ['#4f46e5', '#06b6d4', '#22c55e', '#facc15', '#f97316', '#ef4444'];

  const bar = document.getElementById('dssLegBar');
  if (bar) {
    bar.style.background = `linear-gradient(to right, ${c[0]} 0%, ${c[1]} 22%, ${c[2]} 45%, ${c[3]} 65%, ${c[4]} 82%, ${c[5]} 100%)`;
  }

  const presetName = g && g.preset && DSS_GRADIENT_PRESETS[g.preset]
    ? DSS_GRADIENT_PRESETS[g.preset].name : 'Custom Gradient';
  const lblName = document.getElementById('dssLegPresetName');
  if (lblName) lblName.textContent = presetName;

  const modeLbl = document.getElementById('dssLegModeLabel');
  if (modeLbl) modeLbl.textContent = STATE.dssMode === 'density' ? 'Multi-Pattern' : 'Recency Time';

  const dotLow = document.getElementById('dssDotLow');
  const dotMod = document.getElementById('dssDotMod');
  const dotSev = document.getElementById('dssDotSev');
  const dotExt = document.getElementById('dssDotExt');
  if (dotLow) dotLow.style.background = c[1] || '#06b6d4';
  if (dotMod) dotMod.style.background = c[2] || '#22c55e';
  if (dotSev) dotSev.style.background = c[4] || '#f97316';
  if (dotExt) dotExt.style.background = c[5] || '#ef4444';

  if (counts) {
    const cLow = document.getElementById('dssCountLow');
    const cMod = document.getElementById('dssCountMod');
    const cSev = document.getElementById('dssCountSev');
    const cExt = document.getElementById('dssCountExt');
    if (cLow) cLow.textContent = counts.low || 0;
    if (cMod) cMod.textContent = counts.moderate || 0;
    if (cSev) cSev.textContent = counts.severe || 0;
    if (cExt) cExt.textContent = counts.extreme || 0;
  }
}

function onMarkerSizeChange(val) {
  STATE.dotSize = parseInt(val, 10);
  const lbl = document.getElementById('lblDotSize');
  if (lbl) lbl.textContent = val + 'px';
  const rng = document.getElementById('rngDotSize');
  if (rng) rng.value = val;
  document.querySelectorAll('#styleDrop .gjb-dd-presets button').forEach(b => {
    b.classList.remove('active');
    if (b.textContent.includes(val + 'px')) b.classList.add('active');
  });
  renderLightningMarkers();
}

// Helper to safely parse stroke timestamp into milliseconds across all date/time formats
function parseStrokeTimeMs(s) {
  if (s._timeMs && !isNaN(s._timeMs)) return s._timeMs;
  const t = s.stroke_time || s.timestamp || s.time || s.datetime;
  if (!t) {
    s._timeMs = Date.now();
    return s._timeMs;
  }
  let ms = new Date(typeof t === 'string' ? t.replace(' ', 'T') : t).getTime();
  if (isNaN(ms) && typeof t === 'string') {
    const parts = t.split(/[- :]/);
    if (parts.length >= 6) {
      ms = new Date(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5]).getTime();
    }
  }
  s._timeMs = isNaN(ms) ? Date.now() : ms;
  return s._timeMs;
}

// ── Strike Chronological Radar Playback Animation Engine (Options 1–10) ──
const StrikePlayback = {
  isPlaying: false,
  isPlaybackActive: false,
  timer: null,
  speed: 5,               // 1x, 2x, 5x, 10x, 25x, 50x (Option 8)
  periodMin: 90,          // 15, 30, 60, 90, 180, 360 min
  slidingWindow: false,   // Option 2: hide strikes older than periodMin relative to T
  loopEnabled: true,      // Option 10: auto-loop playback
  syncHeatmap: true,      // Option 7: sync DSS heatmap with playback

  dataMinTime: 0,
  dataMaxTime: 0,
  currentVirtualTime: 0,
  sortedStrokes: [],

  initPlaybackData() {
    let strokes = (STATE.rawStrokes || []).map(s => {
      s._timeMs = parseStrokeTimeMs(s);
      return s;
    }).filter(s => !isNaN(s._timeMs) && s._timeMs > 0);

    if (strokes.length === 0) return false;

    // Sort chronologically (oldest to newest)
    strokes.sort((a, b) => a._timeMs - b._timeMs);
    this.sortedStrokes = strokes;

    const earliest = strokes[0]._timeMs;
    const latest = strokes[strokes.length - 1]._timeMs;

    // Calculate window bounds
    this.dataMaxTime = latest;
    const windowSpanMs = this.periodMin * 60000;

    // If dataset has more history than periodMin, anchor start to latest - windowSpanMs
    if (STATE.isHistoricalCustomRange && STATE.customRangeStartMs && STATE.customRangeEndMs) {
      this.dataMinTime = STATE.customRangeStartMs;
      this.dataMaxTime = STATE.customRangeEndMs;
    } else if (STATE.loadedWindowMin > this.periodMin && (latest - earliest) > windowSpanMs) {
      this.dataMinTime = Math.max(earliest, latest - windowSpanMs);
    } else {
      this.dataMinTime = earliest;
    }

    // Avoid degenerate single-point range
    if (this.dataMaxTime - this.dataMinTime < 60000) {
      this.dataMinTime = this.dataMaxTime - (this.periodMin * 60000);
    }

    if (!this.currentVirtualTime || this.currentVirtualTime < this.dataMinTime || this.currentVirtualTime >= this.dataMaxTime) {
      this.currentVirtualTime = this.dataMinTime;
    }

    this.updateTimelineUI();
    return true;
  },

  async play() {
    if (!this.initPlaybackData()) {
      showToast('⚠️ No strike data available to play. Please refresh or load a date.');
      return;
    }

    // If user wants a longer window than what is loaded in memory, fetch it!
    if (this.periodMin > (STATE.loadedWindowMin || 90)) {
      showToast(`⚡ Loading ${this.periodMin / 60}h historical storm data from server...`);
      await this.requestExtendedFetch(this.periodMin);
      this.initPlaybackData();
    }

    this.isPlaying = true;
    this.isPlaybackActive = true;

    if (this.currentVirtualTime >= this.dataMaxTime) {
      this.currentVirtualTime = this.dataMinTime;
    }

    this.updatePlayStateUI(true);
    this.showFloatingHud(true);
    this.step();
  },

  step() {
    if (!this.isPlaying) return;

    // Step delta in milliseconds scaled by speed
    // At 5x speed, dt ≈ 20s per tick
    const dt = Math.max(15000, Math.round((this.speed * 4000)));

    this.currentVirtualTime += dt;

    if (this.currentVirtualTime >= this.dataMaxTime) {
      this.currentVirtualTime = this.dataMaxTime;
      this.applyFrameAtTime(this.currentVirtualTime);
      this.updateTimelineUI();

      if (this.loopEnabled) {
        this.pause(false);
        this.setHudStatus('LOOPING', '#38bdf8');
        showToast('↺ Auto-Loop: Pausing 1.2s then restarting from start...');
        setTimeout(() => {
          if (this.isPlaybackActive) {
            this.currentVirtualTime = this.dataMinTime;
            this.play();
          }
        }, 1200);
        return;
      } else {
        this.pause();
        showToast('⚡ Playback Completed: Full storm evolution displayed!');
        return;
      }
    }

    this.applyFrameAtTime(this.currentVirtualTime);
    this.updateTimelineUI();

    // 35ms - 65ms frame delay for silky smooth animation
    const delay = Math.max(30, Math.min(65, Math.round(180 / Math.max(1, Math.min(25, this.speed)))));
    this.timer = setTimeout(() => this.step(), delay);
  },

  applyFrameAtTime(T) {
    const visible = [];
    const leadThresholdMs = 3.5 * 60 * 1000; // Newest 3.5 min strikes tagged as leading edge
    const windowCutoffMs = this.slidingWindow ? (T - (this.periodMin * 60000)) : 0;

    let r = 0, y = 0, g = 0, a = 0;

    for (let i = 0; i < this.sortedStrokes.length; i++) {
      const s = this.sortedStrokes[i];
      const t = s._timeMs;

      // Strike occurs after playhead T -> future strike, hidden (Option 1)
      if (t > T) continue;

      // If sliding window mode enabled, discard strikes older than window (Option 2)
      if (this.slidingWindow && t < windowCutoffMs) continue;

      // Relative age at virtual playhead time T (Option 1)
      const relAgeMins = (T - t) / 60000;

      // Dynamic recency tier coloring (Option 1 & 4)
      if (relAgeMins < 30) {
        s._playbackTier = 'red';       // 🔴 High Alert (<30m)
        r++;
      } else if (relAgeMins < 60) {
        s._playbackTier = 'yellow';    // 🟡 Moderate (30-60m)
        y++;
      } else if (relAgeMins < 90) {
        s._playbackTier = 'green';     // 🟢 Clearing (60-90m)
        g++;
      } else {
        s._playbackTier = 'archived';  // ⚪ Archived (>90m, crisp white #ffffff)
        a++;
      }

      // Storm Front Wave: pulses newest strikes (Option 4)
      s._isStormLead = (T - t <= leadThresholdMs);

      visible.push(s);
    }

    STATE.filteredStrokes = visible;
    renderLightningMarkers();

    // Update Legend Counters in real-time
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setTxt('countTierRed', '(' + r + ')');
    setTxt('countTierYellow', '(' + y + ')');
    setTxt('countTierGreen', '(' + g + ')');
    setTxt('countTierArchived', '(' + a + ')');
    setTxt('liveStrikeCount', visible.length);

    // Update Floating HUD metrics (Option 9)
    setTxt('pbHudActiveStrikes', visible.length);
    setTxt('pbHudRedStrikes', r);

    if (typeof LightningAnalysisEngine !== 'undefined') {
      const analysis = LightningAnalysisEngine.analyze(visible);
      LightningAnalysisEngine.renderOnMap(map, analysis);
    }

    if (STATE.showCttRadar) {
      renderCttRadarLayer();
    }
  },

  step5Min(deltaMinutes) {
    if (!this.initPlaybackData()) return;
    if (this.isPlaying) this.pause(false);

    const deltaMs = deltaMinutes * 60 * 1000;
    this.currentVirtualTime = Math.max(this.dataMinTime, Math.min(this.dataMaxTime, this.currentVirtualTime + deltaMs));
    this.applyFrameAtTime(this.currentVirtualTime);
    this.updateTimelineUI();
    this.showFloatingHud(true);
    showToast(`Step: ${deltaMinutes > 0 ? '+' : ''}${deltaMinutes}m (${this.formatTimeOnly(this.currentVirtualTime)})`);
  },

  seek(percent) {
    if (!this.initPlaybackData()) return;
    const p = Math.max(0, Math.min(100, parseFloat(percent)));
    this.currentVirtualTime = this.dataMinTime + (p / 100) * (this.dataMaxTime - this.dataMinTime);
    this.applyFrameAtTime(this.currentVirtualTime);
    this.updateTimelineUI();
    this.showFloatingHud(true);
  },

  pause(showToastMsg = true) {
    this.isPlaying = false;
    if (this.timer) clearTimeout(this.timer);
    this.updatePlayStateUI(false);
    this.setHudStatus('PAUSED', '#f59e0b');
    if (showToastMsg) showToast('Playback Paused');
  },

  stop() {
    this.isPlaying = false;
    this.isPlaybackActive = false;
    if (this.timer) clearTimeout(this.timer);
    this.currentVirtualTime = this.dataMinTime;

    // Clear dynamic playback tags
    (STATE.rawStrokes || []).forEach(s => {
      delete s._playbackTier;
      delete s._isStormLead;
    });

    this.updatePlayStateUI(false);
    this.showFloatingHud(false);

    const scrubber = document.getElementById('pbScrubber');
    if (scrubber) scrubber.value = 0;

    onTierFilterChange();
    showToast('Playback Stopped - Live View Restored');
  },

  togglePlayPause() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  },

  setSpeed(spd, _btn) {
    this.speed = spd;
    this.updateSpeedUI(spd);
    const lblHud = document.getElementById('pbHudSpeedLabel');
    if (lblHud) lblHud.textContent = spd + 'x';
    showToast(`Playback Speed: ${spd}x`);
  },

  updateSpeedUI(spd) {
    document.querySelectorAll('#playbackDrop .gjb-dd-mini-btn').forEach(b => {
      if (b.id && b.id.startsWith('pbSpd')) {
        b.classList.toggle('active', b.id === 'pbSpd' + spd);
      }
    });
  },

  async setPeriod(min) {
    this.periodMin = min;
    document.querySelectorAll('#playbackDrop .gjb-dd-mini-btn').forEach(b => {
      if (b.getAttribute('onclick') && b.getAttribute('onclick').includes('setPeriod')) {
        b.classList.toggle('active', b.getAttribute('onclick').includes(`setPeriod(${min})`));
      }
    });

    this.updateDataStatusUI();

    if (min > (STATE.loadedWindowMin || 90)) {
      showToast(`⚡ Selected ${min >= 60 ? (min/60)+'h' : min+'m'}. Click "Fetch Data" or Play to load history.`);
    } else {
      showToast(`Playback Window: ${min >= 60 ? (min/60)+'h' : min+'m'}`);
    }

    if (this.isPlaying) {
      this.pause(false);
      this.initPlaybackData();
      this.play();
    } else if (this.isPlaybackActive) {
      this.initPlaybackData();
      this.applyFrameAtTime(this.currentVirtualTime);
      this.updateTimelineUI();
    }
  },

  toggleSlidingWindow(checked) {
    this.slidingWindow = checked;
    showToast(checked ? 'Sliding Window Mode: ON (hiding older strikes)' : 'Accumulation Mode: ON (showing storm trail)');
    if (this.isPlaybackActive) {
      this.applyFrameAtTime(this.currentVirtualTime);
    }
  },

  toggleLoop(checked) {
    this.loopEnabled = checked;
    const btnHud = document.getElementById('btnHudLoop');
    if (btnHud) btnHud.style.color = checked ? '#10b981' : '#94a3b8';
    showToast(`Auto-Loop: ${checked ? 'ON' : 'OFF'}`);
  },

  toggleLoopFromHud() {
    this.loopEnabled = !this.loopEnabled;
    const chk = document.getElementById('chkPbLoop');
    if (chk) chk.checked = this.loopEnabled;
    const btnHud = document.getElementById('btnHudLoop');
    if (btnHud) btnHud.style.color = this.loopEnabled ? '#10b981' : '#94a3b8';
    showToast(`Auto-Loop: ${this.loopEnabled ? 'ON' : 'OFF'}`);
  },

  toggleSyncHeatmap(checked) {
    this.syncHeatmap = checked;
    showToast(checked ? 'Heatmap Sync: ON' : 'Heatmap Sync: OFF');
  },

  initDateTimeInputs() {
    const inpDate = document.getElementById('pbCustomDateInput');
    const inpStart = document.getElementById('pbStartTimeInput');
    const inpEnd = document.getElementById('pbEndTimeInput');
    if (!inpDate) return;

    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;

    if (!inpDate.value) inpDate.value = todayStr;

    const curH = String(now.getHours()).padStart(2, '0');
    const curM = String(now.getMinutes()).padStart(2, '0');
    if (!inpEnd.value) inpEnd.value = `${curH}:${curM}`;

    // Default: 6 hours earlier
    const startT = new Date(now.getTime() - 6 * 3600 * 1000);
    const sH = String(startT.getHours()).padStart(2, '0');
    const sM = String(startT.getMinutes()).padStart(2, '0');
    if (!inpStart.value) inpStart.value = `${sH}:${sM}`;

    this.onDateOrTimeChange();
  },

  applyQuickWindow(preset) {
    const inpDate = document.getElementById('pbCustomDateInput');
    const inpStart = document.getElementById('pbStartTimeInput');
    const inpEnd = document.getElementById('pbEndTimeInput');
    if (!inpDate) return;

    const now = new Date();
    const curH = String(now.getHours()).padStart(2, '0');
    const curM = String(now.getMinutes()).padStart(2, '0');

    let hours = 6;
    if (preset === '1h') hours = 1;
    else if (preset === '3h') hours = 3;
    else if (preset === '6h') hours = 6;
    else if (preset === '12h') hours = 12;
    else if (preset === '24h') hours = 24;

    if (preset === '24h') {
      inpStart.value = '00:00';
      inpEnd.value = '23:59';
    } else {
      inpEnd.value = `${curH}:${curM}`;
      const startT = new Date(now.getTime() - hours * 3600 * 1000);
      const sH = String(startT.getHours()).padStart(2, '0');
      const sM = String(startT.getMinutes()).padStart(2, '0');
      inpStart.value = `${sH}:${sM}`;
    }

    // Highlight preset button
    ['1h', '3h', '6h', '12h', '24h'].forEach(p => {
      const btn = document.getElementById(`btnPbWin${p}`);
      if (btn) btn.classList.toggle('active', p === preset);
    });

    this.onDateOrTimeChange();
    showToast(`⚡ Set query window to ${preset}`);
  },

  setToNow() {
    const inpEnd = document.getElementById('pbEndTimeInput');
    if (inpEnd) {
      const now = new Date();
      const curH = String(now.getHours()).padStart(2, '0');
      const curM = String(now.getMinutes()).padStart(2, '0');
      inpEnd.value = `${curH}:${curM}`;
      this.onDateOrTimeChange();
      showToast(`⚡ Set To Time to current live time (${curH}:${curM})`);
    }
  },

  resetToCurrentTimeWindow() {
    const inpDate = document.getElementById('pbCustomDateInput');
    if (!inpDate) return;
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    inpDate.value = `${yyyy}-${mm}-${dd}`;
    this.applyQuickWindow('6h');
    showToast('⚡ Reset to Live Today (Past 6 Hours)');
  },

  onDateOrTimeChange() {
    const inpDate = document.getElementById('pbCustomDateInput');
    const inpStart = document.getElementById('pbStartTimeInput');
    const inpEnd = document.getElementById('pbEndTimeInput');
    const txt = document.getElementById('pbQueryWindowText');
    if (!txt || !inpDate) return;

    const d = inpDate.value || 'Today';
    const s = inpStart.value || '00:00';
    const e = inpEnd.value || '23:59';
    txt.innerHTML = `<i class="fas fa-clock"></i> <b>${d}</b> [${s} → ${e}]`;
  },

  async fetchCustomDate() {
    const inpDate = document.getElementById('pbCustomDateInput');
    const inpStart = document.getElementById('pbStartTimeInput');
    const inpEnd = document.getElementById('pbEndTimeInput');

    const now = new Date();
    const curH = String(now.getHours()).padStart(2, '0');
    const curM = String(now.getMinutes()).padStart(2, '0');
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;

    const chosenDate = (inpDate && inpDate.value) ? inpDate.value : todayStr;
    if (inpDate && !inpDate.value) inpDate.value = chosenDate;

    // Interactive default for times
    let startTime = (inpStart && inpStart.value) ? inpStart.value : '06:00';
    let endTime = (inpEnd && inpEnd.value) ? inpEnd.value : `${curH}:${curM}`;

    if (inpStart && !inpStart.value) inpStart.value = startTime;
    if (inpEnd && !inpEnd.value) inpEnd.value = endTime;

    const dateFrom = `${chosenDate} ${startTime}:00`;
    const dateTo = `${chosenDate} ${endTime}:59`;

    if (this.isPlaying) this.stop();

    const btnLoad = document.getElementById('btnLoadHistoricalRange');
    if (btnLoad) {
      btnLoad.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Fetching...';
      btnLoad.disabled = true;
    }

    showToast(`⚡ Querying historical strokes from ${startTime} to ${endTime} (${chosenDate})...`);
    try {
      const url = `api/records.php?date_from=${encodeURIComponent(dateFrom)}&date_to=${encodeURIComponent(dateTo)}&nosync=1&limit=15000&_cb=${Date.now()}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('API query failed');
      const data = await res.json();
      const recs = data.records || (Array.isArray(data) ? data : (data.strokes || []));

      if (!recs || recs.length === 0) {
        showToast(`⚠️ No strike records found between ${startTime} and ${endTime} on ${chosenDate}`);
        return;
      }

      recs.forEach((s, idx) => {
        if (!s.id) s.id = `HIST_${chosenDate}_${idx}`;
      });

      STATE.rawStrokes = recs;
      // Enable clustering by default so strike numbers are visible & performance is ultra-fast
      STATE.useCluster = true;
      const btnCluster = document.getElementById('btnLayerCluster');
      if (btnCluster) btnCluster.classList.add('active');

      const btnRestore = document.getElementById('btnRestoreLiveNowcast');
      if (btnRestore) btnRestore.style.display = 'inline-flex';

      const lblLoaded = document.getElementById('pbLoadedRange');
      if (lblLoaded) lblLoaded.textContent = `${chosenDate} [${startTime}-${endTime}] (${recs.length} strikes)`;

      showToast(`✅ ${recs.length} strikes loaded! Starting smooth window playback...`);

      const fromMs = new Date(dateFrom.replace(' ', 'T')).getTime();
      const toMs = new Date(dateTo.replace(' ', 'T')).getTime();
      const spanMin = Math.max(15, Math.round((toMs - fromMs) / 60000));
      this.periodMin = Math.min(360, spanMin);
      this.slidingWindow = true; // Sliding window for silky smooth performance
      const chkSliding = document.getElementById('chkPbSlidingWindow');
      if (chkSliding) chkSliding.checked = true;

      STATE.isHistoricalCustomRange = true;
      STATE.customRangeStartMs = fromMs;
      STATE.customRangeEndMs = toMs;

      this.currentVirtualTime = fromMs;
      this.play();
    } catch (err) {
      console.error(err);
      showToast('❌ Failed to fetch historical data from server');
    } finally {
      if (btnLoad) {
        btnLoad.innerHTML = '<i class="fas fa-play"></i> Fetch & Stream Play';
        btnLoad.disabled = false;
      }
    }
  },

  async requestExtendedFetch(targetMin = null) {
    const min = targetMin || this.periodMin;
    const btn = document.getElementById('btnFetchExtendedData');
    if (btn) {
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Fetching...';
      btn.disabled = true;
    }

    try {
      showToast(`⚡ Fetching ${min >= 60 ? (min/60)+'h' : min+'m'} historical strokes from IMD / ILDN...`);
      await fetchLiveStrikes(true, min);
      showToast(`✅ ${min >= 60 ? (min/60)+'h' : min+'m'} History Loaded: ${STATE.rawStrokes.length} strikes available for playback!`);
    } catch (e) {
      console.error(e);
      showToast('Failed to fetch extended data');
    } finally {
      if (btn) {
        btn.innerHTML = `<i class="fas fa-cloud-arrow-down"></i> Fetch ${min >= 60 ? (min/60)+'h' : min+'m'} Data`;
        btn.disabled = false;
      }
      this.updateDataStatusUI();
    }
  },

  async restoreLiveNowcast() {
    if (this.isPlaying) this.stop();
    showToast('⚡ Returning to Live 90-minute Nowcast Feed...');
    await fetchLiveStrikes(true, 90);
    this.periodMin = 90;
    this.setPeriod(90);
    const btnRestore = document.getElementById('btnRestoreLiveNowcast');
    if (btnRestore) btnRestore.style.display = 'none';
    showToast('✅ Restored to lightweight 90m Live Feed');
  },

  updateTimelineUI() {
    const tStart = document.getElementById('pbTimeStart');
    const tEnd = document.getElementById('pbTimeEnd');
    const tCurrent = document.getElementById('pbTimeCurrent');
    const scrubber = document.getElementById('pbScrubber');

    if (tStart && this.dataMinTime) tStart.textContent = this.formatTimeOnly(this.dataMinTime);
    if (tEnd && this.dataMaxTime) tEnd.textContent = this.formatTimeOnly(this.dataMaxTime);
    if (tCurrent && this.currentVirtualTime) tCurrent.textContent = this.formatTimeWithSeconds(this.currentVirtualTime);

    if (scrubber && this.dataMaxTime > this.dataMinTime) {
      const pct = ((this.currentVirtualTime - this.dataMinTime) / (this.dataMaxTime - this.dataMinTime)) * 100;
      scrubber.value = Math.max(0, Math.min(100, pct)).toFixed(1);
    }

    // Floating HUD Clock UI (Option 9)
    const clkTime = document.getElementById('pbHudClockTime');
    const clkDate = document.getElementById('pbHudClockDate');
    if (clkTime && this.currentVirtualTime) {
      clkTime.textContent = this.formatTimeWithSeconds(this.currentVirtualTime);
    }
    if (clkDate && this.currentVirtualTime) {
      clkDate.textContent = new Date(this.currentVirtualTime).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }
  },

  updatePlayStateUI(isPlaying) {
    const btnPb = document.getElementById('btnPlayback');
    const icon = document.getElementById('iconPlaybackMain');
    const hudBtn = document.getElementById('btnHudPlayPause');
    const hudIcon = document.getElementById('iconHudPlayPause');

    if (btnPb) btnPb.classList.toggle('active', isPlaying);
    if (icon) icon.className = isPlaying ? 'fas fa-spinner fa-spin' : 'fas fa-play';
    if (hudBtn) hudBtn.classList.toggle('active', isPlaying);
    if (hudIcon) hudIcon.className = isPlaying ? 'fas fa-pause' : 'fas fa-play';

    if (isPlaying) {
      this.setHudStatus('RADAR PLAY', '#10b981');
    }
  },

  showFloatingHud(show) {
    const hud = document.getElementById('pbFloatingHud');
    if (hud) hud.classList.toggle('active', show);
  },

  setHudStatus(text, color) {
    const lbl = document.getElementById('pbHudStatusText');
    const dot = document.getElementById('pbHudPulseDot');
    if (lbl) {
      lbl.textContent = text;
      lbl.style.color = color;
    }
    if (dot) {
      dot.style.background = color;
      dot.style.boxShadow = `0 0 10px ${color}`;
    }
  },

  formatTimeOnly(ms) {
    return new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  },

  formatTimeWithSeconds(ms) {
    return new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) + ' IST';
  },

  updateDataStatusUI() {
    const loadedMin = STATE.loadedWindowMin || 90;
    const total = (STATE.rawStrokes || []).length;
    const lblLoaded = document.getElementById('pbLoadedRange');
    if (lblLoaded) {
      lblLoaded.textContent = `${loadedMin >= 60 ? (loadedMin/60)+'h' : loadedMin+'m'} (${total} strikes)`;
    }

    const btnFetch = document.getElementById('btnFetchExtendedData');
    const lblTarget = document.getElementById('lblFetchTarget');
    if (btnFetch) {
      if (this.periodMin > loadedMin) {
        btnFetch.style.display = 'inline-flex';
        if (lblTarget) lblTarget.textContent = (this.periodMin >= 60 ? (this.periodMin/60)+'h' : this.periodMin+'m');
      } else {
        btnFetch.style.display = 'none';
      }
    }

    const btnRestore = document.getElementById('btnRestoreLiveNowcast');
    if (btnRestore) {
      btnRestore.style.display = (loadedMin > 90) ? 'inline-flex' : 'none';
    }
  }
};

// Global StrikePlayback binding & helper aliases
window.StrikePlayback = StrikePlayback;
window['setTimeFilterPreset'] = setTimePreset;
window.setLtPhysicsType = setStrokeTypeFilter;
window.resetPhysicsFilter = resetPhysicsFilter;

// Master Lightning Layer Controller (ON / OFF)
function toggleLightningMaster(forceState = null) {
  STATE.lightningActive = (forceState !== null) ? Boolean(forceState) : !STATE.lightningActive;

  const btnTop = document.getElementById('btnToggleLightningMaster');
  const lblTop = document.getElementById('lblLightningMaster');
  const btnPanel = document.getElementById('btnLtPanelMasterToggle');
  const lblPanel = document.getElementById('lblLtPanelMaster');
  const ltBadge = document.getElementById('ltActiveBadge');
  const timePanel = document.getElementById('lightningTimePanel');
  const wlsLt = document.getElementById('wlsToggleLightning');
  if (wlsLt) wlsLt.checked = STATE.lightningActive;

  if (STATE.lightningActive) {
    if (btnTop) { btnTop.classList.add('active'); }
    if (lblTop) { lblTop.textContent = '⚡ Lightning: ON'; }
    if (btnPanel) { btnPanel.classList.add('active'); }
    if (lblPanel) { lblPanel.textContent = 'ON'; }
    if (ltBadge) {
      ltBadge.textContent = 'Active';
      ltBadge.style.background = 'rgba(56, 189, 248, 0.2)';
      ltBadge.style.color = '#7dd3fc';
      ltBadge.style.borderColor = 'rgba(56, 189, 248, 0.4)';
    }
    if (timePanel) { timePanel.classList.remove('lightning-dimmed'); }

    showToast('⚡ Lightning Strikes Layer: ON');
    applyFiltersAndRender();
  } else {
    if (btnTop) { btnTop.classList.remove('active'); }
    if (lblTop) { lblTop.textContent = '⚡ Lightning: OFF'; }
    if (btnPanel) { btnPanel.classList.remove('active'); }
    if (lblPanel) { lblPanel.textContent = 'OFF'; }
    if (ltBadge) {
      ltBadge.textContent = 'PAUSED';
      ltBadge.style.background = 'rgba(239, 68, 68, 0.2)';
      ltBadge.style.color = '#fca5a5';
      ltBadge.style.borderColor = 'rgba(239, 68, 68, 0.4)';
    }
    if (timePanel) { timePanel.classList.add('lightning-dimmed'); }

    // Remove/clear lightning visual layers
    if (layers.markers) layers.markers.clearLayers();
    if (layers.cluster) layers.cluster.clearLayers();
    if (layers.heat && map.hasLayer(layers.heat)) map.removeLayer(layers.heat);
    if (layers.arrows) layers.arrows.clearLayers();
    if (layers.stormTrail) layers.stormTrail.clearLayers();
    if (layers.stormTracks) layers.stormTracks.clearLayers();
    if (typeof LightningAnalysisEngine !== 'undefined' && LightningAnalysisEngine.clearAllLayers) {
      LightningAnalysisEngine.clearAllLayers(map);
    }

    showToast('⚡ Lightning Layer: OFF (Paused)');
    updateStatistics();
  }
}
window.toggleLightningMaster = toggleLightningMaster;

function toggleTheaterMode() {
  document.body.classList.toggle('theater-mode');
  const isTheater = document.body.classList.contains('theater-mode');
  const btn = document.getElementById('btnHudTheater');
  if (btn) btn.classList.toggle('active', isTheater);
  if (map) {
    setTimeout(() => map.invalidateSize(), 250);
  }
  showToast(isTheater ? '🖥️ Radar Theater Mode: Fullscreen Active' : '🖥️ Standard View Restored');
}

// ── Storm Polygon GeoJSON Exporter & Style Customizer ──
function downloadStormPolygonGeoJSON() {
  if (typeof LightningAnalysisEngine === 'undefined') {
    showToast('Analysis Engine not loaded');
    return;
  }
  const geojson = LightningAnalysisEngine.exportPolygonsAsGeoJSON();
  if (!geojson || !geojson.features || geojson.features.length === 0) {
    showToast('No active storm polygons to export');
    return;
  }
  const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const nowStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
  a.download = `IMD_Storm_Polygons_${nowStr}.geojson`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Exported ${geojson.features.length} storm polygons to GeoJSON`);
}

function updateStormPolyStyle() {
  const opacity = parseFloat(document.getElementById('rngPolyOpacity').value);
  const weight = parseInt(document.getElementById('rngPolyWeight').value, 10);
  document.getElementById('lblPolyOpacity').textContent = opacity;
  document.getElementById('lblPolyWeight').textContent = weight + 'px';

  if (LightningAnalysisEngine && LightningAnalysisEngine.clusterLayerGroup) {
    LightningAnalysisEngine.clusterLayerGroup.eachLayer(layer => {
      if (layer.setStyle) {
        layer.setStyle({
          fillOpacity: opacity,
          weight: weight
        });
      }
    });
  }
}

function setMovementTimeWindow(min, btn) {
  if (btn) {
    btn.parentElement.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  if (typeof LightningAnalysisEngine !== 'undefined') {
    LightningAnalysisEngine.movementWindowMin = min;
    if (STATE.filteredStrokes && STATE.filteredStrokes.length > 0) {
      LightningAnalysisEngine.analyze(STATE.filteredStrokes);
    }
  }
  showToast(`Movement Window: ${min}m`);
}

// Clock
function updateClock() {
  const now = new Date();
  const istStr = now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false }) + ' IST';
  document.getElementById('liveClock').textContent = istStr;
}
setInterval(updateClock, 1000);
updateClock();

// ── Mouse Coordinate Tracker (Matching User Screenshot Image 4) ──
map.on('mousemove', function(e) {
  const box = document.getElementById('mapCoordBox');
  if (box && e.latlng) {
    box.textContent = e.latlng.lat.toFixed(5) + ' : ' + e.latlng.lng.toFixed(5);
  }
});

// ── Lifecycle Start ──
onLtFilterChange(); // Sync initial checked state

// Sync source selector UI with stored state
(function syncSourceUI() {
  const src = (STATE.selectedSource || 'all').toLowerCase();
  const lbl = document.getElementById('sourceDropLabel');
  if (lbl) {
    lbl.textContent = src === 'iitm' ? 'Source: IITM' : (src === 'ildn' ? 'Source: ILDN' : 'Source: All');
  }
  ['srcOptIITM', 'srcOptILDN', 'srcOptALL'].forEach(id => {
    document.getElementById(id)?.classList.remove('active');
  });
  if (src === 'iitm') document.getElementById('srcOptIITM')?.classList.add('active');
  else if (src === 'ildn') document.getElementById('srcOptILDN')?.classList.add('active');
  else document.getElementById('srcOptALL')?.classList.add('active');
})();

const dateInput = document.getElementById('pbCustomDateInput');
if (dateInput) {
  dateInput.value = new Date().toISOString().slice(0, 10);
}

// Lightning Fast Parallel Boot with Zero Race Conditions & Instant Display
(async function bootIndiaLightning() {
  try {
    syncMarkerControlsUI();
    initGeoJsonLayers(); // Parity with Bihar: explicit immediate boot of India boundary, glow & spotlight layers

    // 0. Live-First Architecture: Do NOT pre-load stale static JSON before live check.
    // loadLightningData() runs immediately below and purges any expired/old strikes.

    fetch('data/india_country_outline.json')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) { renderIndiaOutline(d); renderSpotlightMask(d); } })
      .catch(e => console.warn(e));

    const pStates = fetch('Geojson/India/INDIA-states.geojso.geojson')
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) {
          window.indiaStatesData = d;
          initSpatialStateIndex(d);
          renderStatePolygons(d);
          populateStateDropdown(d);
          if (typeof LightningAnalysisEngine !== 'undefined') {
            LightningAnalysisEngine.setIndiaStatesGeoJSON(d);
          }
        }
      })
      .catch(e => console.warn(e));

    const pStrikes = fetchLiveStrikes();

    // When both states and strikes are ready, execute non-blocking state resolution
    await Promise.allSettled([pStates, pStrikes]);
    setTimeout(() => {
      resolveAllRawStrokesState();
      if (window._allStateNames) renderStateDropdownItems(window._allStateNames);
    }, 20);

    // Lazy non-blocking background fetch of 3MB districts
    fetch('Geojson/India/INDIA_DISTRICTS.geojson')
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) {
          window.indiaDistrictsData = d;
          if (typeof LightningAnalysisEngine !== 'undefined') {
            LightningAnalysisEngine.setIndiaDistrictsGeoJSON(d);
          }
        }
      })
      .catch(() => {});
  } catch (err) {
    console.error('Boot error:', err);
  }

  // Check URL deep linking for Radar & Weather X Tools
  const params = new URLSearchParams(window.location.search);
  const lat = parseFloat(params.get('lat'));
  const lng = parseFloat(params.get('lng'));
  const dist = params.get('dist');

  if (!isNaN(lat) && !isNaN(lng)) {
    setTimeout(() => {
      map.setView([lat, lng], 8);
      const targetCircle = L.circleMarker([lat, lng], {
        radius: 18,
        color: '#ef4444',
        weight: 3,
        fillColor: '#f59e0b',
        fillOpacity: 0.5
      }).addTo(map);
      targetCircle.bindPopup(`<b>⚡ Targeted Strike Point</b><br>${dist ? 'District: ' + dist : ''}<br>Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`).openPopup();
      showToast(`Focused on coordinates ${lat.toFixed(3)}, ${lng.toFixed(3)}`);
    }, 500);
  }

  if (params.get('radar') === '1' || params.get('radar') === 'true') {
    setTimeout(() => {
      if (typeof toggleCttRadar === 'function' && !STATE.showCttRadar) {
        toggleCttRadar();
      }
    }, 800);
  }

  if (params.get('viewer3d') === '1' || params.get('viewer3d') === 'true') {
    setTimeout(() => {
      if (typeof openAtmospheric3DViewer === 'function') {
        openAtmospheric3DViewer();
      }
    }, 700);
  }

  if (params.get('analysis') === '1' || params.get('analysis') === 'true') {
    setTimeout(() => {
      if (typeof openDeepAnalysisModal === 'function') {
        openDeepAnalysisModal();
      }
    }, 700);
  }

  if (params.get('sat') === '1' || params.get('sat') === 'true') {
    setTimeout(() => {
      if (typeof toggleCttRadar === 'function' && !STATE.showCttRadar) {
        toggleCttRadar();
      }
    }, 800);
  }

  STATE.refreshTimer = setInterval(() => fetchLiveStrikes(false), STATE.autoRefreshInterval);
})();

function toggle3DExploreDrawer(forceState) {
  var drawer = document.getElementById('wls3dExploreDrawer');
  var card = document.getElementById('wlsCard3DExplore');
  var chevron = document.getElementById('wls3dChevron');
  if (!drawer) return;
  var shouldOpen = (typeof forceState === 'boolean') ? forceState : !drawer.classList.contains('open');
  if (shouldOpen) {
    drawer.classList.add('open');
    if (card) card.classList.add('active');
    if (chevron) chevron.style.transform = 'rotate(180deg)';
  } else {
    drawer.classList.remove('open');
    if (card) card.classList.remove('active');
    if (chevron) chevron.style.transform = 'rotate(0deg)';
  }
}

// ── IMD NOVA Layer Toggle Helpers ──
function toggleSidebarTitanLayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleTitan')?.checked;
  var chk = document.getElementById('wlsToggleTitan');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardTitan');
  if (card) { if (isAct) card.classList.add('active'); else card.classList.remove('active'); }
  if (window.RadarLayerEngine) window.RadarLayerEngine.toggleTitan(isAct);
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['titan'] = isAct;
    window.WeatherLayerController.syncPriorityCheckboxes();
  }
}

function toggleSidebarRainfallLayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleRainfall')?.checked;
  var chk = document.getElementById('wlsToggleRainfall');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardRainfall');
  if (card) { if (isAct) card.classList.add('active'); else card.classList.remove('active'); }
  if (window.RadarLayerEngine) window.RadarLayerEngine.toggleRainfall(isAct);
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['rainfall'] = isAct;
    window.WeatherLayerController.syncPriorityCheckboxes();
  }
}

function toggleSidebarHailLayer(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleHail')?.checked;
  var chk = document.getElementById('wlsToggleHail');
  if (chk) chk.checked = isAct;
  var card = document.getElementById('wlsCardHail');
  if (card) { if (isAct) card.classList.add('active'); else card.classList.remove('active'); }
  if (window.RadarLayerEngine) window.RadarLayerEngine.toggleHail(isAct);
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['hail'] = isAct;
    window.WeatherLayerController.syncPriorityCheckboxes();
  }
}

// ── Universal Doppler Radar & Studio Controls ──
function toggleSidebarRadarLayer(checkedOrEvent) {
  var isAct;
  if (typeof checkedOrEvent === 'boolean') {
    isAct = checkedOrEvent;
  } else {
    var chk = document.getElementById('wlsToggleRadar');
    if (chk) { chk.checked = !chk.checked; isAct = chk.checked; }
    else isAct = false;
  }
  var card = document.getElementById('wlsCardRadar');
  if (card) { card.classList.toggle('active', isAct); }
  var chk2 = document.getElementById('wlsToggleRadar');
  if (chk2) chk2.checked = isAct;

  if (window.IMDRadar) {
    if (isAct) window.IMDRadar.activate();
    else window.IMDRadar.deactivate();
  }
  if (window.RadarLayerEngine) {
    window.RadarLayerEngine.toggle(isAct);
  }
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['radar'] = isAct;
  }
  if (isAct) {
    if (typeof selectSidebarWeatherMode === 'function') {
      selectSidebarWeatherMode('radar');
    }
  } else {
    var secRadar = document.getElementById('wlsRadarSection');
    if (secRadar) secRadar.style.display = 'none';
    if (window.WeatherLayerController) {
      window.WeatherLayerController.syncPriorityCheckboxes();
    }
  }
}

function toggleSidebarRadarCoverage(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleRadarCoverage')?.checked;
  var chk = document.getElementById('wlsToggleRadarCoverage');
  if (chk) chk.checked = isAct;
  if (window.RadarLayerEngine && typeof window.RadarLayerEngine.toggleRangeRings === 'function') {
    window.RadarLayerEngine.toggleRangeRings(isAct);
  }
  if (window.IMDRadar && typeof window.IMDRadar.toggleRangeRings === 'function') {
    window.IMDRadar.toggleRangeRings(isAct);
  }
}

function toggleSidebarDistrictWarnings(checked) {
  var isAct = (typeof checked === 'boolean') ? checked : !document.getElementById('wlsToggleDistrictWarnings')?.checked;
  var card = document.getElementById('wlsCardDistrictWarnings');
  if (card) card.classList.toggle('active', isAct);
  var chk = document.getElementById('wlsToggleDistrictWarnings');
  if (chk) chk.checked = isAct;
  if (window.DistrictWarningsEngine) {
    if (!window.DistrictWarningsEngine.map && window.map) {
      window.DistrictWarningsEngine.init(window.map);
    }
    window.DistrictWarningsEngine.toggle(isAct);
  }
  if (window.WeatherLayerController) {
    window.WeatherLayerController.activeState['district_warnings'] = isAct;
    window.WeatherLayerController.syncPriorityCheckboxes();
  }
}
