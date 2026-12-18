/**
 * js/numericalModelForecastEngine.js
 * Numerical Weather Prediction (NWP) Model Forecast Layer & Synoptic Visualizer
 * Fully Unified in SWFC Sidebar with:
 * - Direct Sidebar integration (Display Presentation at top, Local Timing, Play Loop, Speed, 4-Col Grid)
 * - Calibrated, Transparent-Canvas Leaflet Map Overlay (removes white margins & background)
 * - Map Outer Boundary Toggle (Show or remove India/state outline over forecast overlay)
 * - Watermark Removal (Erases TROPICALTIDBITS.COM while preserving all titles, dates, MSLP & hours)
 * - Resizable High-Resolution Synoptic Chart Window (S/M/L/Full + drag resizer + zoom/pan)
 * - Anti-403 cached relay across India subcontinent (NOAA GFS, ECMWF, DWD ICON)
 * 
 * Part of SWFC Lightning & Severe Weather Portal
 * Meteorological Centre, Patna / IMD
 */

(function (window, document) {
  'use strict';

  // Calibrated geographic bounds for the inner plotting domain of Tropical Tidbits India region
  // Inner plot box: [x: 34 to 970 (width 936px), y: 45 to 681 (height 636px)]
  // Latitude: 0.0°N (Equator) to 37.0°N (Verified exact tick spacing: 17.2px / degree lat)
  // Longitude: 50.0°E (Arabian Sea / Horn of Africa) to 107.0°E (Bay of Bengal / SE Asia)
  const CROPPED_MODEL_BOUNDS = [
    [0.0, 50.0],   // Southwest corner (Equator, 50°E)
    [37.0, 107.0]  // Northeast corner (37.0°N, 107°E)
  ];

  // Default timesteps (multiples of 6 up to 384h for GFS)
  const DEFAULT_GFS_TIMESTEPS = [];
  for (let h = 6; h <= 384; h += 6) {
    DEFAULT_GFS_TIMESTEPS.push(h);
  }

  const NumericalModelEngine = {
    map: null,
    initialized: false,
    active: false,
    viewMode: 'hud', // 'hud' (Floating Synoptic HUD) or 'overlay' (Leaflet ImageOverlay on map)

    // Model State
    model: 'gfs',
    pkg: 'mslp_pcpn',
    runtime: '',
    runtimes: [],
    packages: [],
    currentFh: 6,
    timesteps: DEFAULT_GFS_TIMESTEPS,

    // Playback Engine
    isPlaying: false,
    playInterval: null,
    fps: 2, // 2 fps = 500ms
    opacity: 0.85,

    // Sizing & Presentation State
    hudSize: 'M', // 'S' | 'M' | 'L' | 'FULL'
    hudSidebarVisible: true,
    gridExpanded: false,
    showBoundary: true,
    currentZoom: 1,

    // Image & Canvas Preload Cache
    imageCache: {},
    overlayCanvasCache: {},
    hudCleanCache: {},

    // Leaflet Layer
    overlayLayer: null,

    // DOM Elements
    hudContainer: null,
    hudImage: null,
    hudSpinner: null,

    // Sounding Probe State & Modal Elements
    soundingActive: false,
    soundingState: {
      model: 'gfs',
      runtime: '',
      fh: 6,
      lat: 20.50,
      lon: 85.00,
      domain: '',
      isArea: false,
      currentImgUrl: '',
      directImageUrl: ''
    },
    soundingModal: null,
    soundingDragBox: null,
    soundingMouseHud: null,
    isDraggingSounding: false,
    dragStartLatLng: null,
    dragStartPoint: null,
    soundingMapHighlightLayer: null,
    soundingMiniMap: null,
    soundingMiniMapLayer: null,
    soundingMiniMapExpanded: false,
    soundingMiniMapCollapsed: false,
    soundingMiniMapBaseTile: null,
    soundingMiniMapOverlayTile: null,
    soundingMiniMapForecastLayer: null,
    miniMapDisplayMode: 'forecast',
    cleanedSoundingDataUrl: '',
    isMiniMapDragging: false,
    miniMapDragOffset: { x: 0, y: 0 },
    soundingMapDragCanvas: null,
    soundingDrawAnimFrame: null,
    soundingCrosshairDot: null,
    miniMapIsDragging: false,
    miniMapDragStart: null,
    miniMapDragEnd: null,
    miniMapDrawCanvas: null,
    miniMapSoundingActive: false,
    _lastMiniMouseX: 0,
    _lastMiniMouseY: 0,

    /**
     * Initialize Engine
     */
    init: function (leafletMap) {
      if (this.initialized) return;
      this.map = leafletMap || window.map;

      // Restore user preferred size if previously stored
      try {
        const savedSize = localStorage.getItem('swfc_nwp_hud_preferred_size');
        if (savedSize && ['S', 'M', 'L', 'FULL'].indexOf(savedSize) !== -1) {
          this.hudSize = savedSize;
        }
      } catch (e) {}

      this.injectStyles();
      this.buildFloatingHud();
      this.buildSoundingModal();
      this.setupSoundingMapInteraction();
      this.fetchMeta();
      this.initialized = true;
      console.log('✅ NumericalModelEngine: NWP Forecast Engine initialized.');
    },

    /**
     * Inject HUD & Controls CSS
     */
    injectStyles: function () {
      if (document.getElementById('nwpModelStyles')) return;
      const style = document.createElement('style');
      style.id = 'nwpModelStyles';
      style.textContent = `
        /* ══════════════════════════════════════════════════════════
           FLOATING SYNOPTIC HUD WINDOW (SPACIOUS & RESIZABLE)
        ══════════════════════════════════════════════════════════ */
        .nwp-hud-container {
          position: fixed;
          bottom: 24px;
          right: 24px;
          width: 960px;
          max-width: calc(100vw - 32px);
          background: rgba(15, 23, 42, 0.95);
          border: 1px solid rgba(56, 189, 248, 0.4);
          border-radius: 16px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(56, 189, 248, 0.18);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          z-index: 1500;
          overflow: hidden;
          display: none;
          flex-direction: column;
          transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.25s ease;
          user-select: none;
          box-sizing: border-box;
        }
        .nwp-hud-container.active {
          display: flex;
          animation: nwpPopIn 0.28s cubic-bezier(0.16, 1, 0.3, 1);
        }
        @keyframes nwpPopIn {
          from { opacity: 0; transform: scale(0.96) translateY(12px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }

        /* HUD Header */
        .nwp-hud-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: linear-gradient(135deg, rgba(30, 41, 59, 0.98), rgba(15, 23, 42, 0.98));
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          cursor: grab;
          gap: 10px;
        }
        .nwp-hud-header:active {
          cursor: grabbing;
        }
        .nwp-hud-title {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 800;
          font-size: 13px;
          color: #f8fafc;
          letter-spacing: 0.2px;
          white-space: nowrap;
        }
        .nwp-hud-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        /* Buttons & Pills */
        .nwp-btn-pill {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #cbd5e1;
          border-radius: 6px;
          padding: 4px 9px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          line-height: 1;
        }
        .nwp-btn-pill:hover {
          background: rgba(56, 189, 248, 0.25);
          border-color: #38bdf8;
          color: #38bdf8;
          transform: translateY(-1px);
        }
        .nwp-btn-pill.active {
          background: rgba(56, 189, 248, 0.3);
          border-color: #38bdf8;
          color: #38bdf8;
          box-shadow: 0 0 10px rgba(56, 189, 248, 0.4);
        }

        /* Size Preset Control Group */
        .nwp-size-group {
          display: inline-flex;
          align-items: center;
          background: rgba(15, 23, 42, 0.7);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 7px;
          padding: 2px;
          gap: 2px;
        }
        .nwp-size-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 11px;
          font-weight: 700;
          padding: 3px 7px;
          border-radius: 5px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .nwp-size-btn:hover {
          color: #f8fafc;
          background: rgba(255, 255, 255, 0.1);
        }
        .nwp-size-btn.active {
          background: #0284c7;
          color: #ffffff;
          box-shadow: 0 0 8px rgba(56, 189, 248, 0.5);
        }

        /* HUD Split Layout */
        .nwp-hud-content-split {
          display: flex;
          flex-direction: row;
          width: 100%;
          position: relative;
          min-height: 0;
          overflow: hidden;
          flex: 1;
        }

        /* Chart Body */
        .nwp-hud-body {
          position: relative;
          flex: 1;
          height: 560px;
          min-height: 380px;
          background: #020617;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .nwp-hud-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          transition: transform 0.15s ease, opacity 0.15s ease;
          transform-origin: center center;
          user-select: none;
        }

        /* Zoom Toolbar on Chart */
        .nwp-zoom-controls {
          position: absolute;
          top: 10px;
          left: 10px;
          display: flex;
          align-items: center;
          gap: 3px;
          background: rgba(15, 23, 42, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 6px;
          padding: 2px;
          backdrop-filter: blur(8px);
          z-index: 10;
        }
        .nwp-zoom-btn {
          background: none;
          border: none;
          color: #cbd5e1;
          font-size: 12px;
          font-weight: 700;
          width: 24px;
          height: 24px;
          border-radius: 4px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s;
        }
        .nwp-zoom-btn:hover {
          background: rgba(56, 189, 248, 0.25);
          color: #38bdf8;
        }

        /* Right Column inside HUD - Stretches 100% vertically */
        .nwp-hud-side-column {
          width: 260px;
          min-width: 250px;
          background: rgba(15, 23, 42, 0.96);
          border-left: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          flex-direction: column;
          padding: 10px;
          gap: 8px;
          height: 100%;
          box-sizing: border-box;
          overflow: hidden;
        }
        .nwp-hud-side-column.hidden {
          display: none;
        }

        /* Modern Glassmorphic Display Mode Buttons (Window vs Map Overlay) */
        .nwp-mode-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          background: rgba(30, 41, 59, 0.85);
          border: 1px solid rgba(56, 189, 248, 0.3);
          color: #94a3b8;
          font-size: 11px;
          font-weight: 700;
          padding: 7px 12px;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          text-decoration: none;
          user-select: none;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
        }
        .nwp-mode-btn:hover {
          background: rgba(56, 189, 248, 0.18);
          border-color: #38bdf8;
          color: #f8fafc;
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(56, 189, 248, 0.25);
        }
        .nwp-mode-btn.active {
          background: linear-gradient(135deg, rgba(14, 165, 233, 0.45), rgba(2, 132, 199, 0.75));
          border-color: #38bdf8;
          color: #ffffff;
          box-shadow: 0 0 14px rgba(56, 189, 248, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25);
        }
        .nwp-mode-btn i {
          font-size: 13px;
          transition: transform 0.2s ease, color 0.2s ease;
        }
        .nwp-mode-btn.active i {
          color: #38bdf8;
          filter: drop-shadow(0 0 5px #38bdf8);
        }

        /* Dark Glassmorphic Playback Step & Icon Buttons */
        .nwp-ctrl-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(30, 41, 59, 0.9);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #38bdf8;
          font-size: 11px;
          padding: 6px 10px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s ease;
          user-select: none;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
        }
        .nwp-ctrl-btn:hover {
          background: rgba(56, 189, 248, 0.25);
          border-color: #38bdf8;
          color: #ffffff;
          transform: translateY(-1px);
          box-shadow: 0 0 10px rgba(56, 189, 248, 0.4);
        }
        .nwp-ctrl-btn:active {
          transform: translateY(0);
          background: rgba(14, 165, 233, 0.4);
        }

        /* Corner Resizer Handle */
        .nwp-hud-resizer {
          position: absolute;
          right: 3px;
          bottom: 3px;
          width: 18px;
          height: 18px;
          cursor: nwse-resize;
          display: flex;
          align-items: center;
          justify-content: center;
          color: rgba(56, 189, 248, 0.5);
          z-index: 20;
          transition: color 0.15s, transform 0.15s;
        }
        .nwp-hud-resizer:hover {
          color: #38bdf8;
          transform: scale(1.2);
        }

        /* HUD Footer */
        .nwp-hud-footer {
          padding: 10px 14px;
          background: rgba(15, 23, 42, 0.98);
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .nwp-timeline-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .nwp-slider {
          flex: 1;
          -webkit-appearance: none;
          appearance: none;
          height: 6px;
          border-radius: 3px;
          background: rgba(255, 255, 255, 0.18);
          outline: none;
          transition: background 0.2s;
        }
        .nwp-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: #38bdf8;
          cursor: pointer;
          box-shadow: 0 0 10px rgba(56, 189, 248, 0.9);
          transition: transform 0.15s ease;
        }
        .nwp-slider::-webkit-slider-thumb:hover {
          transform: scale(1.3);
        }

        /* Quick Select Dropdowns */
        .nwp-select-mini {
          background: rgba(30, 41, 59, 0.9);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #f1f5f9;
          font-size: 11px;
          font-weight: 600;
          border-radius: 6px;
          padding: 4px 8px;
          outline: none;
          cursor: pointer;
          transition: border-color 0.15s;
        }
        .nwp-select-mini:focus {
          border-color: #38bdf8;
        }

        /* ══════════════════════════════════════════════════════════
           TROPICAL TIDBITS STYLE TIME CARD & 4-COLUMN HOUR GRID
        ══════════════════════════════════════════════════════════ */
        .nwp-time-card {
          background: linear-gradient(135deg, rgba(30, 41, 59, 0.8), rgba(15, 23, 42, 0.9));
          border: 1px solid rgba(56, 189, 248, 0.25);
          border-radius: 8px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .nwp-time-lbl {
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.5px;
          color: #94a3b8;
          text-transform: uppercase;
        }
        .nwp-time-main {
          display: flex;
          align-items: baseline;
          gap: 6px;
          flex-wrap: wrap;
        }
        .nwp-time-offset {
          font-size: 13.5px;
          font-weight: 800;
          color: #38bdf8;
          font-family: 'JetBrains Mono', 'Inter', monospace;
        }
        .nwp-time-date {
          font-size: 12.5px;
          font-weight: 700;
          color: #f8fafc;
        }
        .nwp-time-sub {
          font-size: 9.5px;
          color: #64748b;
          font-weight: 600;
        }

        /* Legend Row (Loaded / Not Loaded / Active) */
        .nwp-legend-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 4px;
          padding: 2px 0;
        }
        .nwp-legend-pill {
          font-size: 9.5px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 4px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .pill-loaded {
          background: rgba(99, 102, 241, 0.25);
          border: 1px solid rgba(129, 140, 248, 0.45);
          color: #c7d2fe;
        }
        .pill-notloaded {
          background: rgba(30, 58, 138, 0.35);
          border: 1px solid rgba(59, 130, 246, 0.3);
          color: #93c5fd;
        }
        .pill-active {
          background: rgba(56, 189, 248, 0.25);
          border: 1px solid #38bdf8;
          color: #38bdf8;
        }

        /* 4-Column Hours Grid */
        .nwp-hours-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 5px;
          padding: 4px 2px;
          scrollbar-width: thin;
          scrollbar-color: rgba(56, 189, 248, 0.3) rgba(15, 23, 42, 0.5);
          transition: max-height 0.25s ease;
        }
        .nwp-hours-grid::-webkit-scrollbar {
          width: 5px;
        }
        .nwp-hours-grid::-webkit-scrollbar-thumb {
          background: rgba(56, 189, 248, 0.35);
          border-radius: 3px;
        }

        .nwp-hour-btn {
          height: 25px;
          border-radius: 5px;
          font-family: 'JetBrains Mono', 'Inter', monospace;
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
          border: 1px solid transparent;
          display: flex;
          align-items: center;
          justify-content: center;
          line-height: 1;
          user-select: none;
        }
        /* Not Loaded */
        .nwp-hour-btn.not-loaded {
          background: rgba(30, 58, 138, 0.4);
          border-color: rgba(59, 130, 246, 0.25);
          color: #93c5fd;
        }
        .nwp-hour-btn.not-loaded:hover {
          background: rgba(59, 130, 246, 0.35);
          border-color: rgba(59, 130, 246, 0.6);
          color: #ffffff;
          transform: translateY(-1px);
        }
        /* Loaded / Cached in Memory */
        .nwp-hour-btn.loaded {
          background: rgba(99, 102, 241, 0.35);
          border-color: rgba(129, 140, 248, 0.45);
          color: #e0e7ff;
          box-shadow: inset 0 0 6px rgba(99, 102, 241, 0.25);
        }
        .nwp-hour-btn.loaded:hover {
          background: rgba(99, 102, 241, 0.55);
          border-color: #818cf8;
          color: #ffffff;
          transform: translateY(-1px);
        }
        /* Active Selected Hour */
        .nwp-hour-btn.active {
          background: rgba(56, 189, 248, 0.38) !important;
          border: 1.5px solid #38bdf8 !important;
          color: #ffffff !important;
          box-shadow: 0 0 12px rgba(56, 189, 248, 0.7) !important;
          font-weight: 800 !important;
        }

        /* Playback Action Buttons */
        .nwp-play-btn {
          background: #0284c7;
          border: 1px solid #38bdf8;
          color: #fff;
          font-weight: 700;
          font-size: 11.5px;
          border-radius: 7px;
          padding: 6px 12px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s;
        }
        .nwp-play-btn:hover {
          background: #0369a1;
          box-shadow: 0 0 12px rgba(56, 189, 248, 0.5);
        }
        .nwp-play-btn.playing {
          background: #e11d48 !important;
          border-color: #fda4af !important;
          animation: nwpPulsePlay 1.2s infinite;
        }
        @keyframes nwpPulsePlay {
          0% { box-shadow: 0 0 0 0 rgba(225, 29, 72, 0.7); }
          70% { box-shadow: 0 0 0 8px rgba(225, 29, 72, 0); }
          100% { box-shadow: 0 0 0 0 rgba(225, 29, 72, 0); }
        }

        .nwp-speed-pills {
          display: inline-flex;
          background: rgba(15, 23, 42, 0.7);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 6px;
          padding: 2px;
          gap: 2px;
        }
        .nwp-speed-pill {
          background: none;
          border: none;
          color: #94a3b8;
          font-size: 10px;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: 4px;
          cursor: pointer;
        }
        .nwp-speed-pill.active {
          background: rgba(56, 189, 248, 0.25);
          color: #38bdf8;
        }

        /* ══════════════════════════════════════════════════════════
           MODEL SOUNDING VIEWER & INTERACTIVE SKEW-T STYLES
        ══════════════════════════════════════════════════════════ */
        .nwp-crosshair-active,
        .nwp-crosshair-active .leaflet-container,
        .nwp-crosshair-active .leaflet-grab,
        .nwp-crosshair-active #nwpBodyContainer,
        .nwp-crosshair-active #nwpModelImage,
        .nwp-sounding-minimap-map.nwp-minimap-crosshair,
        .nwp-sounding-minimap-map.nwp-minimap-crosshair .leaflet-container,
        .nwp-sounding-minimap-map.nwp-minimap-crosshair .leaflet-grab {
          cursor: crosshair !important;
        }

        /* Precision Crosshair Cursor Marker */
        #nwpCrosshairDot {
          position: fixed;
          width: 20px;
          height: 20px;
          pointer-events: none;
          z-index: 999998;
          display: none;
          transform: translate(-50%, -50%);
        }
        #nwpCrosshairDot::before {
          content: '';
          position: absolute;
          width: 20px;
          height: 1.5px;
          background: #ef4444;
          top: 50%;
          left: 0;
          transform: translateY(-50%);
          box-shadow: 0 0 5px rgba(239, 68, 68, 0.9);
        }
        #nwpCrosshairDot::after {
          content: '';
          position: absolute;
          height: 20px;
          width: 1.5px;
          background: #ef4444;
          left: 50%;
          top: 0;
          transform: translateX(-50%);
          box-shadow: 0 0 5px rgba(239, 68, 68, 0.9);
        }

        /* Red Selection Bounding Box (Matching Tropical Tidbits <div id="drag-sounding-box">) */
        .nwp-sounding-drag-box {
          position: fixed !important;
          border: 1.8px dashed #ef4444;
          background: rgba(239, 68, 68, 0.16);
          box-shadow: 0 0 16px rgba(239, 68, 68, 0.65), inset 0 0 14px rgba(239, 68, 68, 0.22);
          pointer-events: none !important;
          z-index: 999999 !important;
          display: none;
          border-radius: 3px;
        }

        /* Pulsing Map Selection Highlight */
        @keyframes nwpPulseBox {
          0% { stroke-opacity: 0.95; stroke-width: 2.5px; }
          50% { stroke-opacity: 0.35; stroke-width: 3.5px; }
          100% { stroke-opacity: 0.95; stroke-width: 2.5px; }
        }
        .nwp-sounding-map-box-pulse {
          animation: nwpPulseBox 1.6s infinite ease-in-out;
        }
        .nwp-sounding-map-marker-pulse {
          animation: nwpPulseBox 1.4s infinite ease-in-out;
        }

        /* Mouse Coordinates Follower Pill */
        .nwp-sounding-mouse-hud {
          position: fixed;
          background: rgba(15, 23, 42, 0.94);
          border: 1px solid rgba(56, 189, 248, 0.55);
          color: #38bdf8;
          font-size: 11px;
          font-weight: 700;
          font-family: 'JetBrains Mono', Consolas, monospace;
          padding: 3px 9px;
          border-radius: 6px;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.65);
          pointer-events: none;
          z-index: 3000;
          display: none;
          white-space: nowrap;
          transform: translate(14px, 14px);
        }

        /* Model Sounding Viewer Modal Dialog */
        .nwp-sounding-modal-wrap {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          z-index: 99999;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          user-select: none;
        }
        .nwp-sounding-backdrop {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.78);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
        }
        .nwp-sounding-window {
          position: relative;
          width: 1060px;
          max-width: 96vw;
          max-height: 94vh;
          background: #0f172a;
          border: 1px solid rgba(56, 189, 248, 0.35);
          border-radius: 14px;
          box-shadow: 0 25px 70px rgba(0, 0, 0, 0.9), 0 0 40px rgba(56, 189, 248, 0.2);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          z-index: 10;
          animation: nwpPopIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .nwp-sounding-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 16px;
          background: linear-gradient(135deg, rgba(30, 41, 59, 0.98), rgba(15, 23, 42, 0.98));
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .nwp-sounding-title {
          font-size: 15px;
          font-weight: 800;
          color: #f8fafc;
          letter-spacing: 0.2px;
          margin-left: 8px;
        }
        .nwp-sounding-badge {
          font-size: 11px;
          font-weight: 700;
          color: #38bdf8;
          background: rgba(56, 189, 248, 0.15);
          border: 1px solid rgba(56, 189, 248, 0.35);
          border-radius: 5px;
          padding: 2px 7px;
          margin-left: 10px;
        }
        .nwp-sounding-subbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 16px;
          background: rgba(15, 23, 42, 0.98);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          font-size: 11.5px;
          color: #cbd5e1;
        }
        .nwp-sounding-subbar b {
          color: #38bdf8;
        }
        .nwp-sounding-body {
          position: relative;
          flex: 1;
          min-height: 480px;
          max-height: calc(94vh - 140px);
          display: flex;
          align-items: center;
          justify-content: center;
          background: #020617;
          overflow: auto;
        }
        .nwp-sounding-img {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
          user-select: none;
          transition: transform 0.15s ease;
        }
        .nwp-sounding-spinner {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          color: #e2e8f0;
          font-size: 12px;
          font-weight: 600;
        }
        .nwp-sounding-error {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
          color: #f87171;
          font-size: 13px;
          font-weight: 600;
          text-align: center;
          padding: 20px;
        }
        .nwp-sounding-toolbar {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 16px;
          background: rgba(15, 23, 42, 0.98);
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          flex-wrap: wrap;
        }
        .nwp-st-group {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .nwp-st-group label {
          font-size: 11px;
          font-weight: 700;
          color: #94a3b8;
        }
        .nwp-st-select, .nwp-st-input {
          background: #1e293b;
          border: 1px solid rgba(255, 255, 255, 0.18);
          color: #f8fafc;
          border-radius: 6px;
          padding: 4px 8px;
          font-size: 11.5px;
          font-weight: 600;
          outline: none;
        }
        .nwp-st-select:focus, .nwp-st-input:focus {
          border-color: #38bdf8;
        }
        .nwp-st-step-btn {
          background: #1e293b;
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #38bdf8;
          border-radius: 6px;
          padding: 4px 9px;
          cursor: pointer;
          font-weight: 700;
          transition: all 0.15s;
        }
        .nwp-st-step-btn:hover {
          background: #0284c7;
          color: #fff;
        }
        .nwp-st-submit-btn {
          background: #0284c7;
          border: 1px solid #38bdf8;
          color: #fff;
          border-radius: 6px;
          padding: 5px 14px;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .nwp-st-submit-btn:hover {
          background: #0369a1;
        }
        .nwp-sounding-head-btn {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #cbd5e1;
          border-radius: 6px;
          padding: 4px 10px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.15s;
        }
        .nwp-sounding-head-btn:hover {
          background: rgba(56, 189, 248, 0.25);
          color: #38bdf8;
          border-color: #38bdf8;
        }
        .nwp-sounding-close-btn {
          background: none;
          border: none;
          color: #94a3b8;
          cursor: pointer;
          font-size: 20px;
          line-height: 1;
          padding: 0 4px;
          margin-left: 6px;
          transition: color 0.15s;
        }
        .nwp-sounding-close-btn:hover {
          color: #ef4444;
        }

        /* Interactive Inset Mini-Map Locator inside Sounding Viewer */
        .nwp-sounding-minimap-card {
          position: absolute;
          top: 14px;
          right: 14px;
          width: 280px;
          height: 195px;
          background: rgba(15, 23, 42, 0.94);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(56, 189, 248, 0.4);
          border-radius: 10px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.8), 0 0 15px rgba(56, 189, 248, 0.2);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          z-index: 50;
          transition: width 0.22s ease, height 0.22s ease;
        }
        .nwp-sounding-minimap-card.expanded {
          width: 360px;
          height: 260px;
        }
        .nwp-sounding-minimap-card.collapsed {
          width: 170px !important;
          height: 32px !important;
          overflow: visible !important;
        }
        .nwp-sounding-minimap-card.collapsed .nwp-sounding-minimap-body {
          display: none !important;
        }
        .nwp-sounding-minimap-card.collapsed .nwp-minimap-mode-group {
          display: none !important;
        }
        .nwp-sounding-minimap-card.collapsed .nwp-minimap-sounding-toggle-btn {
          display: none !important;
        }
        .nwp-sounding-minimap-card.collapsed #btnNwpMiniMapExpand {
          display: none !important;
        }
        .nwp-minimap-restore-tab {
          display: none;
          position: absolute;
          bottom: -22px;
          left: 0;
          right: 0;
          height: 20px;
          background: rgba(14, 165, 233, 0.25);
          border: 1px solid rgba(56, 189, 248, 0.6);
          border-top: none;
          border-radius: 0 0 6px 6px;
          font-size: 10px;
          font-weight: 700;
          color: #38bdf8;
          text-align: center;
          line-height: 20px;
          cursor: pointer;
          letter-spacing: 0.5px;
          transition: all 0.15s ease;
          user-select: none;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.5);
          z-index: 60;
        }
        .nwp-minimap-restore-tab:hover {
          background: rgba(14, 165, 233, 0.55);
          color: #ffffff;
          box-shadow: 0 0 12px rgba(56, 189, 248, 0.6);
        }
        .nwp-sounding-minimap-card.collapsed .nwp-minimap-restore-tab {
          display: block;
        }
        .nwp-sounding-minimap-hdr {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 5px 8px;
          background: linear-gradient(135deg, rgba(30, 41, 59, 0.98), rgba(15, 23, 42, 0.98));
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          user-select: none;
        }
        .nwp-sounding-minimap-title {
          font-size: 11px;
          font-weight: 700;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .nwp-minimap-mode-group {
          display: flex;
          align-items: center;
          background: rgba(15, 23, 42, 0.7);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 4px;
          padding: 1px;
          margin-right: 4px;
        }
        .nwp-minimap-mode-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 9px;
          font-weight: 600;
          padding: 2px 6px;
          border-radius: 3px;
          cursor: pointer;
          transition: all 0.15s ease;
          line-height: 1.2;
        }
        .nwp-minimap-mode-btn:hover {
          color: #f1f5f9;
        }
        .nwp-minimap-mode-btn.active {
          background: rgba(56, 189, 248, 0.25);
          color: #38bdf8;
          box-shadow: 0 0 6px rgba(56, 189, 248, 0.3);
        }
        .nwp-minimap-sounding-toggle-btn {
          background: rgba(15, 23, 42, 0.7);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #94a3b8;
          font-size: 9px;
          font-weight: 600;
          padding: 2px 7px;
          border-radius: 4px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 4px;
          transition: all 0.15s ease;
          margin-right: 4px;
          user-select: none;
        }
        .nwp-minimap-sounding-toggle-btn:hover {
          color: #f1f5f9;
          border-color: rgba(56, 189, 248, 0.4);
        }
        .nwp-minimap-sounding-toggle-btn.active {
          background: rgba(239, 68, 68, 0.25);
          border-color: #ef4444;
          color: #fecaca;
          box-shadow: 0 0 8px rgba(239, 68, 68, 0.5);
        }
        .nwp-minimap-sounding-toggle-btn.active i {
          color: #ef4444;
        }
        .nwp-sounding-minimap-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .nwp-sounding-minimap-btn {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #cbd5e1;
          border-radius: 4px;
          width: 20px;
          height: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          font-size: 10px;
          line-height: 1;
          transition: all 0.15s;
        }
        .nwp-sounding-minimap-btn:hover {
          background: rgba(56, 189, 248, 0.25);
          color: #38bdf8;
          border-color: #38bdf8;
        }
        .nwp-sounding-minimap-body {
          position: relative;
          flex: 1;
          width: 100%;
          height: 100%;
          min-height: 0;
          background: #020617;
        }
        .nwp-sounding-minimap-map {
          width: 100%;
          height: 100%;
          background: #090d16;
        }
        .nwp-sounding-minimap-pill {
          position: absolute;
          bottom: 5px;
          left: 5px;
          background: rgba(15, 23, 42, 0.88);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #e2e8f0;
          font-size: 9px;
          font-family: 'JetBrains Mono', Consolas, monospace;
          padding: 1px 6px;
          border-radius: 4px;
          pointer-events: none;
          z-index: 1000;
        }

        /* Model Portals & External Sources Dropdown */
        .nwp-sounding-portals-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(56, 189, 248, 0.12);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #38bdf8;
          font-size: 11px;
          font-weight: 600;
          padding: 3px 9px;
          border-radius: 5px;
          cursor: pointer;
          transition: all 0.18s ease;
        }
        .nwp-sounding-portals-btn:hover {
          background: rgba(56, 189, 248, 0.24);
          border-color: #38bdf8;
          color: #e0f2fe;
          box-shadow: 0 0 10px rgba(56, 189, 248, 0.25);
        }
        .nwp-sounding-portals-menu {
          position: absolute;
          top: 100%;
          left: 0;
          margin-top: 6px;
          width: 275px;
          background: rgba(15, 23, 42, 0.96);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(56, 189, 248, 0.35);
          border-radius: 8px;
          box-shadow: 0 14px 35px rgba(0, 0, 0, 0.8), 0 0 15px rgba(56, 189, 248, 0.15);
          padding: 6px;
          z-index: 1000;
          animation: nwpFadeInDown 0.18s ease;
        }
        @keyframes nwpFadeInDown {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .nwp-sounding-portals-hdr {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          color: #94a3b8;
          letter-spacing: 0.5px;
          padding: 4px 8px 6px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          margin-bottom: 4px;
        }
        .nwp-sounding-portal-item {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 8px;
          border-radius: 6px;
          color: #e2e8f0;
          text-decoration: none;
          transition: background 0.15s ease;
        }
        .nwp-sounding-portal-item:hover {
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
        }
        .nwp-portal-icon-box {
          width: 26px;
          height: 26px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          flex-shrink: 0;
        }
        .nwp-portal-meta {
          flex: 1;
          min-width: 0;
        }
        .nwp-portal-name {
          font-size: 11px;
          font-weight: 600;
          line-height: 1.2;
          color: #f1f5f9;
        }
        .nwp-portal-desc {
          font-size: 9.5px;
          color: #94a3b8;
          line-height: 1.2;
          margin-top: 1px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .nwp-portal-ext {
          font-size: 10px;
          color: #64748b;
          margin-left: auto;
        }
        .nwp-sounding-portal-divider {
          height: 1px;
          background: rgba(255, 255, 255, 0.08);
          margin: 4px 0;
        }
      `;
      document.head.appendChild(style);
    },

    /**
     * Fetch Metadata from Relay
     */
    fetchMeta: function (onSuccess) {
      const self = this;
      fetch('api/model_forecast_relay.php?action=meta&model=' + this.model)
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (data && data.success) {
            self.runtime = data.latest_runtime;
            self.runtimes = data.runtimes || [];
            self.packages = data.packages || [];
            if (data.timesteps && data.timesteps.length > 0) {
              self.timesteps = data.timesteps;
            }
            self.populateControls(data);
            self.updateSliderMax();
            self.renderHourButtons();
            if (self.active) {
              self.updateFrame();
            }
            if (typeof onSuccess === 'function') onSuccess(data);
          }
        })
        .catch(function (err) {
          console.warn('⚠️ NumericalModelEngine: metadata fetch failed, using defaults:', err);
        });
    },

    /**
     * Build Floating HUD Modal
     */
    buildFloatingHud: function () {
      if (document.getElementById('nwpModelFloatingHud')) return;

      const hud = document.createElement('div');
      hud.id = 'nwpModelFloatingHud';
      hud.className = 'nwp-hud-container';

      hud.innerHTML = `
        <div class="nwp-hud-header" id="nwpDraggableHeader">
          <div class="nwp-hud-title">
            <i class="fas fa-wind" style="color:#38bdf8;"></i>
            <span id="nwpHudTitleText">NOAA GFS Synoptic Forecast</span>
          </div>

          <div class="nwp-hud-actions">
            <!-- Valid Forecast Hour Badge -->
            <span id="nwpValidBadge" style="font-size:11px; font-weight:700; color:#38bdf8; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.3); padding:2px 8px; border-radius:6px;">+006h</span>

            <!-- Local Forecast Time in Header -->
            <span id="nwpHeaderLocalTime" style="font-size:11px; font-weight:700; color:#e2e8f0; background:rgba(30,41,59,0.7); border:1px solid rgba(255,255,255,0.12); padding:2px 8px; border-radius:6px;">--</span>

            <!-- Window Size Controls (S / M / L / Full) -->
            <div class="nwp-size-group" title="Adjust Window Size">
              <button type="button" class="nwp-size-btn" data-size="S" onclick="NumericalModelEngine.setSize('S')" title="Compact View (720px)">S</button>
              <button type="button" class="nwp-size-btn active" data-size="M" onclick="NumericalModelEngine.setSize('M')" title="Standard View (960px)">M</button>
              <button type="button" class="nwp-size-btn" data-size="L" onclick="NumericalModelEngine.setSize('L')" title="Wide View (1180px)">L</button>
              <button type="button" class="nwp-size-btn" data-size="FULL" onclick="NumericalModelEngine.setSize('FULL')" title="Screen-Fit / Fullscreen"><i class="fas fa-expand"></i></button>
            </div>

            <!-- Toggle Right Side Hours Grid Column inside HUD -->
            <button type="button" class="nwp-btn-pill active" id="nwpBtnToggleHudSidebar" onclick="NumericalModelEngine.toggleHudSidebar()" title="Toggle Tropical Tidbits Hour Grid Column">
              <i class="fas fa-columns"></i> <span id="nwpSidebarToggleText">Grid</span>
            </button>

            <!-- Toggle Presentation (Floating HUD vs Leaflet Map Overlay) -->
            <button type="button" class="nwp-btn-pill" id="nwpBtnToggleMode" onclick="NumericalModelEngine.setViewMode(NumericalModelEngine.viewMode === 'hud' ? 'overlay' : 'hud')" title="Toggle Map Overlay Blending vs Floating Chart">
              <i class="fas fa-layer-group"></i> <span id="nwpModeText">HUD</span>
            </button>

            <!-- Sounding Probe (+) Toggle -->
            <button type="button" class="nwp-btn-pill active" id="nwpHudBtnSounding" onclick="NumericalModelEngine.toggleSoundingMode()" title="Sounding Probe (+) • Click or Drag on Chart or Map for Skew-T Sounding">
              <i class="fa-solid fa-crosshairs" style="color:#ef4444;"></i> <span id="nwpSoundingBtnText">Sounding (+)</span>
            </button>

            <!-- Close Window -->
            <button type="button" onclick="NumericalModelEngine.closeHudWindow()" style="background:none; border:none; color:#94a3b8; cursor:pointer; font-size:18px; line-height:1; padding:0 4px; margin-left:4px;" title="Minimize Chart Window">&times;</button>
          </div>
        </div>

        <!-- Split Layout: Left Chart Viewport + Right Tropical Tidbits Column -->
        <div class="nwp-hud-content-split" id="nwpContentSplit">
          <!-- Main Image Area -->
          <div class="nwp-hud-body" id="nwpBodyContainer">
            <img id="nwpModelImage" class="nwp-hud-img" src="" alt="Numerical Model Chart" draggable="false" />

            <!-- Floating Zoom Controls -->
            <div class="nwp-zoom-controls">
              <button type="button" class="nwp-zoom-btn" onclick="NumericalModelEngine.zoom(-0.25)" title="Zoom Out">−</button>
              <button type="button" class="nwp-zoom-btn" onclick="NumericalModelEngine.zoomReset()" title="Reset Zoom (Fit)">Fit</button>
              <button type="button" class="nwp-zoom-btn" onclick="NumericalModelEngine.zoom(0.25)" title="Zoom In">+</button>
            </div>

            <!-- Loading Spinner -->
            <div id="nwpLoadingSpinner" style="display:none; position:absolute; flex-direction:column; align-items:center; gap:8px; color:#38bdf8; background:rgba(15,23,42,0.8); padding:16px 20px; border-radius:12px; backdrop-filter:blur(6px); border:1px solid rgba(56,189,248,0.3);">
              <i class="fas fa-spinner fa-spin fa-2x"></i>
              <span style="font-size:11px; font-weight:600; color:#e2e8f0;">Loading synoptic frame...</span>
            </div>
          </div>

          <!-- Right Column inside HUD (Tropical Tidbits hours grid & timing) -->
          <div class="nwp-hud-side-column" id="nwpInsideSideColumn">
            <!-- Local Forecast Time Card -->
            <div class="nwp-time-card">
              <div class="nwp-time-lbl">FORECAST TIME (LOCAL):</div>
              <div class="nwp-time-main">
                <span class="nwp-time-offset" id="nwpInsideLocalOffset">(+6 hr)</span>
                <span class="nwp-time-date" id="nwpInsideLocalDate">--</span>
              </div>
              <div class="nwp-time-sub" id="nwpInsideTimeSub">Run: --</div>
            </div>

            <!-- Play / Loop + Speed Controls -->
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
              <button type="button" class="nwp-play-btn" id="nwpInsidePlayBtn" onclick="NumericalModelEngine.togglePlay()" style="flex:1; justify-content:center;">
                <i class="fas fa-play"></i> Play
              </button>
              <div class="nwp-speed-pills">
                <button type="button" class="nwp-speed-pill active" onclick="NumericalModelEngine.setSpeed(2, this)" title="Normal Speed (2 fps)">1x</button>
                <button type="button" class="nwp-speed-pill" onclick="NumericalModelEngine.setSpeed(4, this)" title="Fast Speed (4 fps)">2x</button>
                <button type="button" class="nwp-speed-pill" onclick="NumericalModelEngine.setSpeed(7, this)" title="Ultra Speed (7 fps)">3x</button>
              </div>
            </div>

            <!-- Legend Pills matching Image 3 -->
            <div class="nwp-legend-row">
              <span class="nwp-legend-pill pill-loaded">Loaded</span>
              <span class="nwp-legend-pill pill-notloaded">Not Loaded</span>
              <span class="nwp-legend-pill pill-active">Active</span>
            </div>

            <!-- 4-Column Hours Grid - Stretches dynamically to bottom -->
            <div class="nwp-hours-grid" id="nwpInsideHoursGrid" style="flex:1; min-height:100px; max-height:none !important; overflow-y:auto;">
              <!-- Populated dynamically -->
            </div>
          </div>
        </div>

        <!-- Corner Drag Resize Handle -->
        <div class="nwp-hud-resizer" id="nwpCornerResizer" title="Drag to Resize Window Size">
          <i class="fas fa-grip-lines-vertical" style="transform:rotate(-45deg); font-size:12px;"></i>
        </div>

        <!-- HUD Footer (Quick Select & Timeline Slider) -->
        <div class="nwp-hud-footer">
          <!-- Model, Package & Runtime Row -->
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:6px;">
              <select class="nwp-select-mini" id="nwpQuickModel" onchange="NumericalModelEngine.setModel(this.value)">
                <option value="gfs" selected>🌀 NOAA GFS (0.25° Global)</option>
                <option value="ecmwf">🇪🇺 ECMWF Euro</option>
                <option value="icon">🇩🇪 DWD ICON</option>
              </select>
              <select class="nwp-select-mini" id="nwpQuickPkg" onchange="NumericalModelEngine.setPackage(this.value)">
                <option value="mslp_pcpn" selected>🌧️ Rain &amp; MSLP</option>
                <option value="apcpn">💧 Total Rain</option>
                <option value="mslp_wind">💨 Wind &amp; Pressure</option>
                <option value="cape">⚡ SBCAPE Instability</option>
                <option value="T2m">🌡️ 2m Temperature</option>
                <option value="midRH">☁️ 700-300mb RH</option>
                <option value="ir">🛰️ Simulated IR</option>
              </select>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <span id="nwpRuntimeBadge" style="font-size:11px; color:#94a3b8; font-weight:600;">Run: --</span>
              <span id="nwpPreloadStatusBadge" style="font-size:10px; color:#38bdf8; font-weight:600;">⚡ Caching...</span>
            </div>
          </div>

          <!-- Timeline Slider & Play Controls -->
          <div class="nwp-timeline-row">
            <button type="button" class="nwp-btn-pill" onclick="NumericalModelEngine.jumpToFh(NumericalModelEngine.timesteps[0])" title="First Frame">
              <i class="fas fa-fast-backward"></i>
            </button>
            <button type="button" class="nwp-btn-pill" onclick="NumericalModelEngine.stepFrame(-1)" title="Step Backward 6h">
              <i class="fas fa-step-backward"></i>
            </button>
            <button type="button" class="nwp-play-btn" id="nwpPlayBtn" onclick="NumericalModelEngine.togglePlay()" title="Play / Pause Loop">
              <i class="fas fa-play"></i> Play
            </button>
            <button type="button" class="nwp-btn-pill" onclick="NumericalModelEngine.stepFrame(1)" title="Step Forward 6h">
              <i class="fas fa-step-forward"></i>
            </button>
            <button type="button" class="nwp-btn-pill" onclick="NumericalModelEngine.jumpToFh(NumericalModelEngine.timesteps[NumericalModelEngine.timesteps.length - 1])" title="Latest Frame">
              <i class="fas fa-fast-forward"></i>
            </button>
            <input type="range" id="nwpSlider" class="nwp-slider" min="0" max="63" value="0" oninput="NumericalModelEngine.onSliderChange(this.value)" />
            <span id="nwpFhLabel" style="font-size:12px; font-weight:700; color:#38bdf8; min-width:54px; text-align:right;">+006h</span>
          </div>
        </div>
      `;

      document.body.appendChild(hud);
      this.hudContainer = hud;
      this.hudImage = document.getElementById('nwpModelImage');
      this.hudSpinner = document.getElementById('nwpLoadingSpinner');

      this.makeDraggable(hud, document.getElementById('nwpDraggableHeader'));
      this.initResizer(hud, document.getElementById('nwpCornerResizer'));
      this.initImagePan(this.hudImage, document.getElementById('nwpBodyContainer'));

      // Apply initial size
      this.setSize(this.hudSize);
    },

    /**
     * Mouse Drag Resizer for Floating Window
     */
    initResizer: function (hud, resizerEl) {
      if (!resizerEl) return;
      let isResizing = false;
      let startX, startY, startW, startH;

      resizerEl.addEventListener('mousedown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        isResizing = true;
        startX = e.clientX;
        startY = e.clientY;
        startW = hud.offsetWidth;
        startH = hud.offsetHeight;
        document.body.style.cursor = 'nwse-resize';

        function onMouseMove(ev) {
          if (!isResizing) return;
          const newW = Math.max(520, Math.min(window.innerWidth - 30, startW + (ev.clientX - startX)));
          const newH = Math.max(380, Math.min(window.innerHeight - 30, startH + (ev.clientY - startY)));
          hud.style.width = newW + 'px';

          const headerEl = hud.querySelector('.nwp-hud-header');
          const footerEl = hud.querySelector('.nwp-hud-footer');
          const headerH = headerEl ? headerEl.offsetHeight : 42;
          const footerH = footerEl ? footerEl.offsetHeight : 110;
          const bodyEl = document.getElementById('nwpBodyContainer');
          if (bodyEl) {
            bodyEl.style.height = (newH - headerH - footerH) + 'px';
          }
        }

        function onMouseUp() {
          if (isResizing) {
            isResizing = false;
            document.body.style.cursor = '';
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            document.querySelectorAll('.nwp-size-btn').forEach(function (b) {
              b.classList.remove('active');
            });
          }
        }

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      });
    },

    /**
     * Pan functionality when chart is zoomed in
     */
    initImagePan: function (imageEl, containerEl) {
      if (!imageEl || !containerEl) return;
      const self = this;
      let isPanning = false;
      let startX, startY, curX = 0, curY = 0;

      containerEl.addEventListener('mousedown', function (e) {
        if (self.currentZoom <= 1) return;
        isPanning = true;
        startX = e.clientX - curX;
        startY = e.clientY - curY;
        containerEl.style.cursor = 'grab';
      });

      window.addEventListener('mousemove', function (e) {
        if (!isPanning || self.currentZoom <= 1) return;
        curX = e.clientX - startX;
        curY = e.clientY - startY;
        imageEl.style.transform = `scale(${self.currentZoom}) translate(${curX / self.currentZoom}px, ${curY / self.currentZoom}px)`;
      });

      window.addEventListener('mouseup', function () {
        if (isPanning) {
          isPanning = false;
          containerEl.style.cursor = '';
        }
      });
    },

    /**
     * Set Window Size Preset (S, M, L, FULL)
     */
    setSize: function (sizeKey) {
      this.hudSize = sizeKey;
      const hud = this.hudContainer;
      const body = document.getElementById('nwpBodyContainer');
      if (!hud || !body) return;

      // Update preset buttons
      document.querySelectorAll('.nwp-size-btn').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.size === sizeKey);
      });

      const screenW = window.innerWidth;
      const screenH = window.innerHeight;

      if (sizeKey === 'S') {
        hud.style.width = Math.min(720, screenW - 32) + 'px';
        body.style.height = '420px';
        hud.style.top = 'auto';
        hud.style.bottom = '24px';
        hud.style.left = 'auto';
        hud.style.right = '24px';
      } else if (sizeKey === 'L') {
        hud.style.width = Math.min(1180, screenW - 32) + 'px';
        body.style.height = '660px';
        hud.style.top = 'auto';
        hud.style.bottom = '24px';
        hud.style.left = 'auto';
        hud.style.right = '24px';
      } else if (sizeKey === 'FULL') {
        hud.style.width = (screenW - 32) + 'px';
        hud.style.top = '16px';
        hud.style.left = '16px';
        hud.style.right = '16px';
        hud.style.bottom = '16px';
        const headerEl = hud.querySelector('.nwp-hud-header');
        const footerEl = hud.querySelector('.nwp-hud-footer');
        const headerH = headerEl ? headerEl.offsetHeight : 42;
        const footerH = footerEl ? footerEl.offsetHeight : 110;
        body.style.height = (screenH - 32 - headerH - footerH) + 'px';
      } else {
        // Default: 'M' (Standard Spacious 960px)
        hud.style.width = Math.min(960, screenW - 32) + 'px';
        body.style.height = '560px';
        hud.style.top = 'auto';
        hud.style.bottom = '24px';
        hud.style.left = 'auto';
        hud.style.right = '24px';
      }

      try {
        localStorage.setItem('swfc_nwp_hud_preferred_size', sizeKey);
      } catch (e) {}
    },

    /**
     * Toggle Tropical Tidbits sidebar inside the HUD
     */
    toggleHudSidebar: function () {
      this.hudSidebarVisible = !this.hudSidebarVisible;
      const col = document.getElementById('nwpInsideSideColumn');
      const btn = document.getElementById('nwpBtnToggleHudSidebar');
      if (col) col.classList.toggle('hidden', !this.hudSidebarVisible);
      if (btn) btn.classList.toggle('active', this.hudSidebarVisible);
    },

    /**
     * Toggle Hours Grid Expanded Height (Show More Hours in Sidebar)
     */
    toggleGridExpand: function () {
      this.gridExpanded = !this.gridExpanded;
      const grid = document.getElementById('nwpSidebarHoursGrid');
      const text = document.getElementById('nwpGridExpandText');
      if (grid) {
        grid.style.maxHeight = this.gridExpanded ? '560px' : '380px';
      }
      if (text) {
        text.innerText = this.gridExpanded ? 'Compact' : 'More Hours';
      }
    },

    /**
     * Toggle Map Outer Boundary (India, State, District Outlines, Masks)
     * When unchecked (show=false), removes ALL vector boundaries from the map so that
     * only the numerical model's map is visible without any double-lines!
     */
    toggleMapBoundary: function (show) {
      this.showBoundary = (show !== undefined) ? !!show : !this.showBoundary;
      const toggle = document.getElementById('nwpToggleBoundary');
      if (toggle) toggle.checked = this.showBoundary;

      const targetLayers = window.layers || (typeof layers !== 'undefined' ? layers : null);
      if (!targetLayers || !this.map) return;

      const map = this.map;
      if (!this._hiddenBoundaryLayers) {
        this._hiddenBoundaryLayers = new Set();
      }

      // Comprehensive list of all vector boundary/mask layers across India & Bihar maps
      const boundaryKeys = [
        'indiaOutline', 'indiaGlow', 'states', 'stateLabels',
        'districts', 'districtLabels', 'subdistricts', 'spotlightMask',
        'stateOutline', 'stateGlow'
      ];

      if (!this.showBoundary) {
        // Remove ALL vector boundaries from the map
        boundaryKeys.forEach(k => {
          const l = targetLayers[k];
          if (l && map.hasLayer(l)) {
            this._hiddenBoundaryLayers.add(k);
            map.removeLayer(l);
          }
        });
      } else {
        // Restore boundaries
        boundaryKeys.forEach(k => {
          const l = targetLayers[k];
          if (l && (this._hiddenBoundaryLayers.has(k) || k === 'indiaOutline' || k === 'indiaGlow' || k === 'stateOutline' || k === 'stateGlow')) {
            if (!map.hasLayer(l)) {
              map.addLayer(l);
            }
          }
        });
        this._hiddenBoundaryLayers.clear();
      }
    },

    /**
     * Zoom In / Out / Reset for Chart in HUD
     */
    zoom: function (delta) {
      this.currentZoom = Math.min(3.0, Math.max(1.0, this.currentZoom + delta));
      if (this.hudImage) {
        this.hudImage.style.transform = `scale(${this.currentZoom})`;
      }
    },

    zoomReset: function () {
      this.currentZoom = 1;
      if (this.hudImage) {
        this.hudImage.style.transform = 'scale(1) translate(0px, 0px)';
      }
    },

    /**
     * Focus or Re-open Floating HUD
     */
    focusFloatingHud: function () {
      this.setViewMode('hud');
      const hud = document.getElementById('nwpModelFloatingHud');
      if (hud) {
        hud.style.display = 'flex';
        hud.classList.add('active');
      }
    },

    /**
     * Close HUD Window
     */
    closeHudWindow: function () {
      const hud = document.getElementById('nwpModelFloatingHud');
      if (hud) {
        hud.style.display = 'none';
        hud.classList.remove('active');
      }
    },

    /**
     * Draggable Handle Mechanics
     */
    makeDraggable: function (element, handle) {
      if (!handle || !element) return;
      let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
      handle.onmousedown = function (e) {
        if (e.target.tagName === 'BUTTON' || e.target.tagName === 'SELECT' || e.target.tagName === 'I' || e.target.tagName === 'INPUT') return;
        e.preventDefault();
        pos3 = e.clientX;
        pos4 = e.clientY;
        document.onmouseup = function () {
          document.onmouseup = null;
          document.onmousemove = null;
        };
        document.onmousemove = function (ev) {
          ev.preventDefault();
          pos1 = pos3 - ev.clientX;
          pos2 = pos4 - ev.clientY;
          pos3 = ev.clientX;
          pos4 = ev.clientY;
          element.style.top = (element.offsetTop - pos2) + 'px';
          element.style.left = (element.offsetLeft - pos1) + 'px';
          element.style.bottom = 'auto';
          element.style.right = 'auto';
        };
      };
    },

    /**
     * Master Layer Toggle
     */
    toggle: function (enable) {
      this.active = (enable !== undefined) ? !!enable : !this.active;

      const hud = document.getElementById('nwpModelFloatingHud');
      if (hud) {
        if (this.active && this.viewMode === 'hud') {
          hud.style.display = 'flex';
          hud.classList.add('active');
        } else {
          hud.style.display = 'none';
          hud.classList.remove('active');
        }
      }

      // Synchronize with sidebar switch cards
      const sidebarCard = document.getElementById('wlsCardModelForecast');
      const sidebarToggle = document.getElementById('wlsToggleModelForecast');
      if (sidebarCard) sidebarCard.classList.toggle('active', this.active);
      if (sidebarToggle) sidebarToggle.checked = this.active;

      // Synchronize top toolbar button if present
      const topBtn = document.getElementById('btnTopModelForecast');
      if (topBtn) topBtn.classList.toggle('active', this.active);

      if (this.active) {
        this.updateFrame();
        this.preloadUpcomingFrames();
        this.toggleSoundingMode(true);
      } else {
        this.pause();
        if (this.overlayLayer && this.map) {
          this.map.removeLayer(this.overlayLayer);
          this.overlayLayer = null;
        }
        if (this._hiddenBoundaryLayers && this._hiddenBoundaryLayers.size > 0) {
          this.toggleMapBoundary(true);
        }
        this.toggleSoundingMode(false);
      }
    },

    /**
     * Format Local Time from Model Runtime & Forecast Hour (Matching Image 3)
     */
    formatLocalForecastTime: function (runtimeStr, fh) {
      const hPad = String(fh).padStart(3, '0');
      if (!runtimeStr || runtimeStr.length < 10) {
        return {
          offset: `(+${fh} hr)`,
          badge: `+${hPad}h`,
          dateStr: '',
          sub: `FH +${hPad}h`
        };
      }

      const year = parseInt(runtimeStr.substring(0, 4), 10);
      const month = parseInt(runtimeStr.substring(4, 6), 10) - 1;
      const day = parseInt(runtimeStr.substring(6, 8), 10);
      const hour = parseInt(runtimeStr.substring(8, 10), 10);

      // Target UTC ms = model runtime UTC + forecast hour
      const targetUtcMs = Date.UTC(year, month, day, hour + fh, 0, 0);
      const targetDate = new Date(targetUtcMs);

      // Format in Local Time (IST in India)
      let hours = targetDate.getHours();
      const minutes = targetDate.getMinutes();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      const minStr = minutes < 10 ? '0' + minutes : minutes;

      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthStr = months[targetDate.getMonth()];
      const dayNum = targetDate.getDate();

      // Output format: (+6 hr) 11:30AM Oct 28
      return {
        offset: `(+${fh} hr)`,
        badge: `+${hPad}h`,
        dateStr: `${hours}:${minStr}${ampm} ${monthStr} ${dayNum}`,
        sub: `Init: ${runtimeStr.slice(0, 8)} ${runtimeStr.slice(8, 10)}z · Valid: ${String((hour + fh) % 24).padStart(2, '0')}z ${dayNum} ${monthStr}`
      };
    },

    /**
     * Get Relay Image URL for forecast hour
     */
    getImageUrl: function (fh) {
      const targetFh = (fh !== undefined) ? fh : this.currentFh;
      return `api/model_forecast_relay.php?action=image&model=${this.model}&runtime=${this.runtime}&pkg=${this.pkg}&region=india&fh=${targetFh}`;
    },

    /**
     * Check if a frame is loaded in browser memory
     */
    isFrameLoaded: function (fh) {
      const url = this.getImageUrl(fh);
      const cached = this.imageCache[url];
      return !!(cached && cached.complete && cached.naturalWidth > 0);
    },

    /**
     * Clean Watermark: Erases 'TROPICALTIDBITS.COM' from top-right header
     * Preserves all meteorological information: times, MSLP, thickness, and forecast hour.
     */
    cleanWatermarkFromChart: function (imgUrl, callback) {
      if (this.hudCleanCache[imgUrl]) {
        callback(this.hudCleanCache[imgUrl]);
        return;
      }

      const img = new Image();
      const self = this;
      img.onload = function () {
        try {
          const canvas = document.createElement('canvas');
          const w = img.naturalWidth || 1024;
          const h = img.naturalHeight || 701;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);

          // Overwrite the TROPICALTIDBITS.COM text in the top-right header with clean white background
          // Watermark is at x: 690 to 970, y: 5 to 43 px
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(688, 5, 282, 38);

          const cleanedUrl = canvas.toDataURL('image/png');
          self.hudCleanCache[imgUrl] = cleanedUrl;
          callback(cleanedUrl);
        } catch (e) {
          callback(imgUrl);
        }
      };
      img.onerror = function () {
        callback(imgUrl);
      };
      img.src = imgUrl;
    },

    /**
     * Process Model Image for Leaflet Map Overlay:
     * Crops out the outer title bar, axis labels and right colorbar (x:34, y:45, w:936, h:636)
     * and converts white background pixels to transparent, leaving ONLY rainfall contours and isobars!
     */
    /**
     * Process Model Image for Leaflet Map Overlay:
     * 1. Crops out outer title bar, coordinate labels, and right scale bar (x:34, y:45, w:936, h:636).
     * 2. Reprojects image from Equidistant Cylindrical / Plate Carrée (EPSG:4326) to Web Mercator (EPSG:3857)
     *    using sub-pixel slicing so that latitude coordinates match Leaflet's non-linear vertical scale.
     * 3. Chroma-keys white paper background to 100% transparency.
     */
    processOverlayImage: function (imgUrl, callback) {
      if (this.overlayCanvasCache[imgUrl]) {
        callback(this.overlayCanvasCache[imgUrl]);
        return;
      }

      const img = new Image();
      const self = this;
      img.onload = function () {
        try {
          const cropX = 34; // Left border of map
          const cropY = 45; // Top border of map (below title)
          const cropW = 936; // Width of pure map area
          const cropH = 636; // Height of pure map area

          // 1. Source canvas with cropped Plate Carrée image
          const srcCanvas = document.createElement('canvas');
          srcCanvas.width = cropW;
          srcCanvas.height = cropH;
          const sCtx = srcCanvas.getContext('2d');
          sCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

          // 2. Destination canvas with Web Mercator reprojection
          const dstCanvas = document.createElement('canvas');
          dstCanvas.width = cropW;
          dstCanvas.height = cropH;
          const dCtx = dstCanvas.getContext('2d');

          // Mercator Reprojection Slicing (Plate Carrée linear lat -> Web Mercator)
          // Domain bounds: 0.0°N to 37.0°N (Exact Tropical Tidbits India grid)
          const latMaxRad = (37.0 * Math.PI) / 180;
          const mercYMax = Math.log(Math.tan(Math.PI / 4 + latMaxRad / 2));
          const stripH = 2; // 2px strips for ultra-crisp reprojection

          for (let yOut = 0; yOut < cropH; yOut += stripH) {
            // tMerc: 1.0 at top (37.0°N), 0.0 at bottom (0°N)
            const tMerc = 1.0 - (yOut + stripH / 2) / cropH;
            const mercY = tMerc * mercYMax;
            const latRad = 2 * (Math.atan(Math.exp(mercY)) - Math.PI / 4);
            const latDeg = (latRad * 180) / Math.PI;

            // In Plate Carrée, latDeg is linear from 0.0 to 37.0
            const tSrc = Math.max(0, Math.min(1, latDeg / 37.0));
            const ySrc = (1.0 - tSrc) * cropH - stripH / 2;

            dCtx.drawImage(
              srcCanvas,
              0, Math.max(0, Math.min(cropH - stripH, ySrc)), cropW, stripH,
              0, yOut, cropW, stripH
            );
          }

          // 3. Make near-white paper background completely transparent
          const imgData = dCtx.getImageData(0, 0, cropW, cropH);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) {
              d[i + 3] = 0; // Transparent
            }
          }
          dCtx.putImageData(imgData, 0, 0);

          const dataUrl = dstCanvas.toDataURL('image/png');
          self.overlayCanvasCache[imgUrl] = dataUrl;
          callback(dataUrl);
        } catch (e) {
          console.warn('⚠️ NumericalModelEngine: Canvas warp fallback due to:', e);
          callback(imgUrl);
        }
      };
      img.onerror = function () {
        callback(imgUrl);
      };
      img.src = imgUrl;
    },

    /**
     * Update Currently Displayed Frame
     */
    updateFrame: function () {
      if (!this.active) return;
      const url = this.getImageUrl(this.currentFh);
      const timeInfo = this.formatLocalForecastTime(this.runtime, this.currentFh);
      const self = this;

      // 1. Update Image in Floating HUD Window (with watermark removed!)
      if (this.hudImage) {
        if (this.hudSpinner) this.hudSpinner.style.display = 'flex';
        this.cleanWatermarkFromChart(url, function (cleanedUrl) {
          if (self.hudImage) {
            self.hudImage.src = cleanedUrl;
            self.hudImage.style.opacity = '1';
          }
          if (self.hudSpinner) self.hudSpinner.style.display = 'none';
          self.imageCache[url] = { complete: true, naturalWidth: 1024 };
          self.updateHourGridStatus();
        });
      }

      // 2. Update Time Displays across Sidebar & HUD
      const validBadge = document.getElementById('nwpValidBadge');
      const headerLocal = document.getElementById('nwpHeaderLocalTime');
      const insideOffset = document.getElementById('nwpInsideLocalOffset');
      const insideDate = document.getElementById('nwpInsideLocalDate');
      const insideSub = document.getElementById('nwpInsideTimeSub');
      const sideOffset = document.getElementById('nwpSidebarLocalOffset');
      const sideDate = document.getElementById('nwpSidebarLocalDate');
      const sideSub = document.getElementById('nwpSidebarTimeSub');
      const fhLabel = document.getElementById('nwpFhLabel');
      const sideFhBadge = document.getElementById('nwpSidebarFhBadge');

      if (validBadge) validBadge.innerText = timeInfo.badge;
      if (headerLocal) headerLocal.innerText = timeInfo.dateStr;
      if (insideOffset) insideOffset.innerText = timeInfo.offset;
      if (insideDate) insideDate.innerText = timeInfo.dateStr;
      if (insideSub) insideSub.innerText = timeInfo.sub;
      if (sideOffset) sideOffset.innerText = timeInfo.offset;
      if (sideDate) sideDate.innerText = timeInfo.dateStr;
      if (sideSub) sideSub.innerText = timeInfo.sub;
      if (fhLabel) fhLabel.innerText = timeInfo.badge;
      if (sideFhBadge) sideFhBadge.innerText = timeInfo.badge;

      // 3. Update Sliders
      const idx = this.timesteps.indexOf(this.currentFh);
      const slider = document.getElementById('nwpSlider');
      const sideSlider = document.getElementById('nwpSidebarSlider');
      if (slider && idx !== -1) slider.value = idx;
      if (sideSlider && idx !== -1) sideSlider.value = idx;

      // 4. Update 4-Column Hours Grid Status
      this.updateHourGridStatus();

      // 5. Leaflet Map Overlay Blending with Cropped Transparent Canvas
      if (this.viewMode === 'overlay' && this.map) {
        this.processOverlayImage(url, function (processedUrl) {
          if (self.viewMode !== 'overlay' || !self.active || !self.map) return;
          if (!self.overlayLayer) {
            self.overlayLayer = L.imageOverlay(processedUrl, CROPPED_MODEL_BOUNDS, {
              opacity: self.opacity,
              interactive: false
            }).addTo(self.map);
          } else {
            self.overlayLayer.setUrl(processedUrl);
            self.overlayLayer.setBounds(CROPPED_MODEL_BOUNDS);
            self.overlayLayer.setOpacity(self.opacity);
          }
        });
      }

      this.preloadUpcomingFrames();
    },

    /**
     * Render the 4-Column Hour Grid buttons (006, 012, 018...)
     */
    renderHourButtons: function () {
      const grids = [
        document.getElementById('nwpSidebarHoursGrid'),
        document.getElementById('nwpInsideHoursGrid')
      ];

      const html = this.timesteps.map(function (fh) {
        const hPad = String(fh).padStart(3, '0');
        return `<button type="button" class="nwp-hour-btn not-loaded" data-fh="${fh}" onclick="NumericalModelEngine.jumpToFh(${fh})" title="+${hPad}h synoptic forecast">${hPad}</button>`;
      }).join('');

      grids.forEach(function (grid) {
        if (grid) grid.innerHTML = html;
      });

      this.updateHourGridStatus();
    },

    /**
     * Refresh Loaded / Active states in the 4-Column Hour Grid
     */
    updateHourGridStatus: function () {
      const self = this;
      const btns = document.querySelectorAll('.nwp-hour-btn');

      btns.forEach(function (btn) {
        const fh = parseInt(btn.dataset.fh, 10);
        const isActive = (fh === self.currentFh);
        const isLoaded = self.isFrameLoaded(fh);

        btn.classList.toggle('active', isActive);
        btn.classList.toggle('loaded', !isActive && isLoaded);
        btn.classList.toggle('not-loaded', !isActive && !isLoaded);
      });
    },

    /**
     * Preload Upcoming Frames for Silky Smooth Animation
     */
    preloadUpcomingFrames: function () {
      const idx = this.timesteps.indexOf(this.currentFh);
      if (idx === -1) return;
      const self = this;

      // Preload next 6 frames ahead
      for (let i = 1; i <= 6; i++) {
        const nextIdx = (idx + i) % this.timesteps.length;
        const nextFh = this.timesteps[nextIdx];
        const nextUrl = this.getImageUrl(nextFh);

        if (!this.imageCache[nextUrl]) {
          const preImg = new Image();
          preImg.onload = function () {
            self.imageCache[nextUrl] = preImg;
            self.updateHourGridStatus();
          };
          preImg.src = nextUrl;
          this.imageCache[nextUrl] = preImg;
        }
      }
    },

    /**
     * Slider Input Handler
     */
    onSliderChange: function (index) {
      const idx = parseInt(index, 10);
      if (this.timesteps[idx] !== undefined) {
        this.currentFh = this.timesteps[idx];
        this.updateFrame();
      }
    },

    /**
     * Step Frame Forward or Backward
     */
    stepFrame: function (dir) {
      let idx = this.timesteps.indexOf(this.currentFh);
      if (idx === -1) idx = 0;
      idx = (idx + dir + this.timesteps.length) % this.timesteps.length;
      this.currentFh = this.timesteps[idx];
      this.updateFrame();
    },

    /**
     * Jump Directly to Specific Forecast Hour
     */
    jumpToFh: function (fh) {
      this.currentFh = parseInt(fh, 10);
      this.updateFrame();
    },

    /**
     * Toggle Play / Pause Animation Loop
     */
    togglePlay: function () {
      if (this.isPlaying) {
        this.pause();
      } else {
        this.play();
      }
    },

    play: function () {
      this.isPlaying = true;
      const playBtns = [
        document.getElementById('nwpPlayBtn'),
        document.getElementById('nwpInsidePlayBtn'),
        document.getElementById('nwpSidebarPlayBtn')
      ];

      playBtns.forEach(function (btn) {
        if (btn) {
          btn.innerHTML = '<i class="fas fa-pause"></i> Pause';
          btn.classList.add('playing');
        }
      });

      const self = this;
      if (this.playInterval) clearInterval(this.playInterval);
      this.playInterval = setInterval(function () {
        self.stepFrame(1);
      }, 1000 / this.fps);
    },

    pause: function () {
      this.isPlaying = false;
      const playBtns = [
        document.getElementById('nwpPlayBtn'),
        document.getElementById('nwpInsidePlayBtn'),
        document.getElementById('nwpSidebarPlayBtn')
      ];

      playBtns.forEach(function (btn) {
        if (btn) {
          btn.innerHTML = '<i class="fas fa-play"></i> Play';
          btn.classList.remove('playing');
        }
      });

      if (this.playInterval) {
        clearInterval(this.playInterval);
        this.playInterval = null;
      }
    },

    /**
     * Set Playback Speed (FPS)
     */
    setSpeed: function (fps, btnEl) {
      this.fps = fps;
      document.querySelectorAll('.nwp-speed-pill').forEach(function (p) {
        p.classList.remove('active');
      });
      if (btnEl) btnEl.classList.add('active');

      if (this.isPlaying) {
        this.pause();
        this.play();
      }
    },

    /**
     * Change Product Package
     */
    setPackage: function (pkgId) {
      this.pkg = pkgId;
      const ids = ['nwpQuickPkg', 'nwpSelectPackage'];
      ids.forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.value = pkgId;
      });
      this.updateTitle();
      this.overlayCanvasCache = {}; // Invalidate canvas cache for new product
      this.hudCleanCache = {};
      this.updateFrame();
    },

    /**
     * Change Model (GFS, ECMWF, ICON)
     */
    setModel: function (modelId) {
      this.model = modelId;
      const ids = ['nwpQuickModel', 'nwpSelectModel'];
      ids.forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.value = modelId;
      });
      this.updateTitle();
      this.overlayCanvasCache = {};
      this.hudCleanCache = {};
      this.fetchMeta();
    },

    /**
     * Update HUD Title
     */
    updateTitle: function () {
      const titleEl = document.getElementById('nwpHudTitleText');
      if (!titleEl) return;
      const modelNames = { gfs: 'NOAA GFS 0.25°', ecmwf: 'ECMWF Euro 0.1°', icon: 'DWD ICON' };
      const mName = modelNames[this.model] || this.model.toUpperCase();
      titleEl.innerText = `${mName} Synoptic Forecast`;
    },

    /**
     * Set View Mode ('hud' | 'overlay')
     */
    setViewMode: function (mode) {
      this.viewMode = mode;
      const hud = document.getElementById('nwpModelFloatingHud');
      const btnHud = document.getElementById('btnNwpModeHud');
      const btnOverlay = document.getElementById('btnNwpModeOverlay');
      const modeLabel = document.getElementById('nwpDisplayModeLabel');
      const overlayControls = document.getElementById('nwpOverlayControlsCard');

      if (btnHud) btnHud.classList.toggle('active', mode === 'hud');
      if (btnOverlay) btnOverlay.classList.toggle('active', mode === 'overlay');
      if (modeLabel) modeLabel.innerText = (mode === 'overlay') ? 'Map Overlay' : 'Chart Window';
      if (overlayControls) overlayControls.style.display = (mode === 'overlay') ? 'flex' : 'none';

      if (mode === 'hud') {
        if (hud) {
          hud.style.display = 'flex';
          hud.classList.add('active');
        }
        if (this.overlayLayer && this.map) {
          this.map.removeLayer(this.overlayLayer);
          this.overlayLayer = null;
        }
        // Restore base map boundaries when returning to Window mode
        if (this._hiddenBoundaryLayers && this._hiddenBoundaryLayers.size > 0) {
          this.toggleMapBoundary(true);
        }
      } else {
        // Map Overlay mode
        if (hud) {
          hud.style.display = 'none';
          hud.classList.remove('active');
        }
        // Auto-fit to Indian subcontinent model domain bounds
        if (this.map) {
          this.map.fitBounds(CROPPED_MODEL_BOUNDS, { padding: [15, 15] });
        }
        // Sync boundary toggle state
        if (this.showBoundary === false) {
          this.toggleMapBoundary(false);
        }
        this.updateFrame();
      }
    },

    /**
     * Set Opacity for Map Overlay
     */
    setOpacity: function (val) {
      this.opacity = parseFloat(val);
      if (this.overlayLayer) {
        this.overlayLayer.setOpacity(this.opacity);
      }
    },

    /**
     * Populate Sidebar and HUD dropdowns
     */
    populateControls: function (meta) {
      const runtimeBadge = document.getElementById('nwpRuntimeBadge');
      if (runtimeBadge && meta.latest_runtime) {
        const rt = meta.latest_runtime;
        runtimeBadge.innerText = 'Run: ' + rt.slice(0, 4) + '-' + rt.slice(4, 6) + '-' + rt.slice(6, 8) + ' ' + rt.slice(8, 10) + 'z';
      }

      // Update sidebar package dropdown if present
      const sidePkg = document.getElementById('nwpSelectPackage');
      if (sidePkg && meta.packages) {
        sidePkg.innerHTML = meta.packages.map(function (p) {
          return `<option value="${p.id}">${p.name}</option>`;
        }).join('');
        sidePkg.value = this.pkg;
      }
    },

    /**
     * Adjust slider max value based on timesteps
     */
    updateSliderMax: function () {
      const sliders = [
        document.getElementById('nwpSlider'),
        document.getElementById('nwpSidebarSlider')
      ];
      const maxVal = this.timesteps.length ? this.timesteps.length - 1 : 0;
      sliders.forEach(function (slider) {
        if (slider) slider.max = maxVal;
      });
    },

    /** ═════════════════════════════════════════════════════════════════════
     *  MODEL SOUNDING VIEWER & INTERACTIVE SKEW-T PROBE IMPLEMENTATION
     *  ═════════════════════════════════════════════════════════════════════ */

    /**
     * Build Model Sounding Viewer Modal & Helper Overlays
     */
    buildSoundingModal: function () {
      if (document.getElementById('modelSoundingModal')) return;

      // 1. Mouse Hud Coordinate Follower Pill
      const mouseHud = document.createElement('div');
      mouseHud.id = 'nwpSoundingMouseHud';
      mouseHud.className = 'nwp-sounding-mouse-hud';
      mouseHud.innerHTML = '<i class="fa-solid fa-crosshairs" style="color:#ef4444;"></i> <span id="nwpSoundingMouseHudText">Lat: --, Lon: --</span> <span style="opacity:0.75; font-size:10px;">• Click or Drag Box for Sounding</span>';
      document.body.appendChild(mouseHud);
      this.soundingMouseHud = mouseHud;

      // 1b. Precision Crosshair Dot Follower
      const crosshairDot = document.createElement('div');
      crosshairDot.id = 'nwpCrosshairDot';
      document.body.appendChild(crosshairDot);
      this.soundingCrosshairDot = crosshairDot;

      // 2. Drag Box overlay for Leaflet Map / Screen (fallback div)
      const dragBox = document.createElement('div');
      dragBox.id = 'nwpSoundingDragBox';
      dragBox.className = 'nwp-sounding-drag-box';
      dragBox.style.display = 'none';
      document.body.appendChild(dragBox);
      this.soundingDragBox = dragBox;

      // 2b. Fullscreen Canvas Overlay for Smooth Marching Ants Drawing
      const dragCanvas = document.createElement('canvas');
      dragCanvas.id = 'nwpMapDragCanvas';
      dragCanvas.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;pointer-events:none;z-index:999998;display:none;';
      document.body.appendChild(dragCanvas);
      this.soundingMapDragCanvas = dragCanvas;

      // 3. Model Sounding Viewer Modal Container
      const modal = document.createElement('div');
      modal.id = 'modelSoundingModal';
      modal.className = 'nwp-sounding-modal-wrap';
      modal.style.display = 'none';

      modal.innerHTML = `
        <div class="nwp-sounding-backdrop" onclick="NumericalModelEngine.closeSoundingModal()"></div>
        <div class="nwp-sounding-window">
          <!-- Modal Header -->
          <div class="nwp-sounding-header">
            <div style="display:flex; align-items:center;">
              <i class="fa-solid fa-chart-line" style="color:#38bdf8; font-size:16px;"></i>
              <span class="nwp-sounding-title">Model Sounding Viewer</span>
              <span id="nwpSoundingLocBadge" class="nwp-sounding-badge">Point Sounding</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <button type="button" class="nwp-sounding-head-btn" onclick="NumericalModelEngine.downloadSoundingImage()" title="Save / Download Sounding PNG">
                <i class="fa-solid fa-download"></i> Save/Download Image
              </button>
              <button type="button" class="nwp-sounding-close-btn" onclick="NumericalModelEngine.closeSoundingModal()" title="Close Sounding Viewer">&times;</button>
            </div>
          </div>

          <!-- Sounding Subbar Information -->
          <div class="nwp-sounding-subbar">
            <div style="display:flex; align-items:center; flex-wrap:wrap; gap:8px;">
              <!-- Interactive Model Portals & External Sources Dropdown Button -->
              <div style="position:relative; display:inline-block;">
                <button type="button" class="nwp-sounding-portals-btn" id="btnNwpSoundingPortals" onclick="NumericalModelEngine.toggleSoundingPortalsMenu(event)" title="Open in Weather Portals or Copy Link">
                  <i class="fa-solid fa-arrow-up-right-from-square" style="color:#38bdf8;"></i>
                  <span>Model Portals & Links</span>
                  <i class="fa-solid fa-chevron-down" style="font-size:9px; opacity:0.8;"></i>
                </button>

                <!-- Glassmorphic Dropdown Menu -->
                <div id="nwpSoundingPortalsMenu" class="nwp-sounding-portals-menu" style="display:none;" onclick="event.stopPropagation()">
                  <div class="nwp-sounding-portals-hdr">
                    <i class="fa-solid fa-globe"></i> Weather Portals & Sources
                  </div>

                  <a href="#" target="_blank" id="nwpPortalTidbitsLink" class="nwp-sounding-portal-item">
                    <div class="nwp-portal-icon-box" style="background:rgba(56,189,248,0.15); color:#38bdf8;">
                      <i class="fa-solid fa-chart-line"></i>
                    </div>
                    <div class="nwp-portal-meta">
                      <div class="nwp-portal-name">Tropical Tidbits</div>
                      <div class="nwp-portal-desc">View interactive skew-t and parameters</div>
                    </div>
                    <i class="fa-solid fa-arrow-up-right-from-square nwp-portal-ext"></i>
                  </a>

                  <a href="#" target="_blank" id="nwpPortalWindyLink" class="nwp-sounding-portal-item">
                    <div class="nwp-portal-icon-box" style="background:rgba(6,182,212,0.15); color:#06b6d4;">
                      <i class="fa-solid fa-wind"></i>
                    </div>
                    <div class="nwp-portal-meta">
                      <div class="nwp-portal-name">Windy.com</div>
                      <div class="nwp-portal-desc">Sounding & upper air wind profile</div>
                    </div>
                    <i class="fa-solid fa-arrow-up-right-from-square nwp-portal-ext"></i>
                  </a>

                  <a href="#" target="_blank" id="nwpPortalOpenMeteoLink" class="nwp-sounding-portal-item">
                    <div class="nwp-portal-icon-box" style="background:rgba(168,85,247,0.15); color:#a855f7;">
                      <i class="fa-solid fa-cloud-bolt"></i>
                    </div>
                    <div class="nwp-portal-meta">
                      <div class="nwp-portal-name">Open-Meteo Ensemble</div>
                      <div class="nwp-portal-desc">Atmospheric layers & lapse rates</div>
                    </div>
                    <i class="fa-solid fa-arrow-up-right-from-square nwp-portal-ext"></i>
                  </a>

                  <a href="https://nwp.imd.gov.in/" target="_blank" id="nwpPortalImdLink" class="nwp-sounding-portal-item">
                    <div class="nwp-portal-icon-box" style="background:rgba(34,197,94,0.15); color:#22c55e;">
                      <i class="fa-solid fa-satellite-dish"></i>
                    </div>
                    <div class="nwp-portal-meta">
                      <div class="nwp-portal-name">IMD NWP Division</div>
                      <div class="nwp-portal-desc">India Meteorological Dept numerical models</div>
                    </div>
                    <i class="fa-solid fa-arrow-up-right-from-square nwp-portal-ext"></i>
                  </a>

                  <div class="nwp-sounding-portal-divider"></div>

                  <button type="button" class="nwp-sounding-portal-item" onclick="NumericalModelEngine.copySoundingDirectLink()" style="width:100%; text-align:left; background:none; border:none; cursor:pointer;">
                    <div class="nwp-portal-icon-box" style="background:rgba(245,158,11,0.15); color:#f59e0b;">
                      <i class="fa-solid fa-copy" id="nwpPortalCopyIcon"></i>
                    </div>
                    <div class="nwp-portal-meta">
                      <div class="nwp-portal-name" id="nwpPortalCopyTitle">Copy Direct Sounding Link</div>
                      <div class="nwp-portal-desc" id="nwpPortalCopyDesc">Copy URL to clipboard</div>
                    </div>
                  </button>
                </div>
              </div>

              <span style="color:#64748b;">|</span>
              <span style="opacity:0.85;">Model: <b id="nwpSoundingInfoModel" style="color:#38bdf8;">GFS</b></span>
              <span style="opacity:0.85;">Run: <b id="nwpSoundingInfoRun">--</b></span>
              <span style="opacity:0.85;">Valid: <b id="nwpSoundingInfoValid">--</b></span>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <div id="nwpSoundingCoordSummary" style="font-size:11px; font-weight:700; color:#38bdf8; background:rgba(15,23,42,0.8); border:1px solid rgba(56,189,248,0.35); padding:2px 8px; border-radius:5px; font-family:'JetBrains Mono', Consolas, monospace; display:flex; align-items:center; gap:5px;">
                <i class="fa-solid fa-crosshairs" style="color:#ef4444; font-size:10px;"></i>
                <span id="nwpSoundingCoordSummaryText">--</span>
              </div>
              <div style="display:flex; align-items:center; gap:4px; margin-left:6px;">
                <button type="button" class="nwp-sounding-head-btn" style="padding:2px 7px; font-size:11px;" onclick="NumericalModelEngine.zoomSounding(-0.2)" title="Zoom Out Diagram"><i class="fas fa-minus"></i></button>
                <button type="button" class="nwp-sounding-head-btn" style="padding:2px 7px; font-size:11px;" onclick="NumericalModelEngine.resetSoundingZoom()" title="Reset / Fit Zoom"><i class="fas fa-expand"></i> Fit</button>
                <button type="button" class="nwp-sounding-head-btn" style="padding:2px 7px; font-size:11px;" onclick="NumericalModelEngine.zoomSounding(0.2)" title="Zoom In Diagram"><i class="fas fa-plus"></i></button>
              </div>
            </div>
          </div>

          <!-- Sounding Body Viewport -->
          <div class="nwp-sounding-body" id="nwpSoundingBody">
            <div id="nwpSoundingSpinner" class="nwp-sounding-spinner">
              <i class="fas fa-spinner fa-spin fa-2x" style="color:#38bdf8; margin-bottom:8px;"></i>
              <span>Generating Atmospheric Sounding (Skew-T Log-P & Hodograph)...</span>
              <span style="font-size:11px; color:#94a3b8; margin-top:4px;">Retrieving high-resolution model level profiles</span>
            </div>

            <div id="nwpSoundingError" class="nwp-sounding-error" style="display:none;">
              <i class="fas fa-triangle-exclamation fa-2x" style="color:#f59e0b; margin-bottom:10px;"></i>
              <div id="nwpSoundingErrorMsg" style="font-size:13px; color:#f87171; max-width:540px; margin-bottom:12px;"></div>
              <button type="button" class="nwp-sounding-submit-btn" onclick="NumericalModelEngine.fetchAndRenderSounding()" style="padding:6px 16px;">
                <i class="fas fa-rotate-right"></i> Retry Sounding
              </button>
            </div>

            <img id="nwpSoundingImage" class="nwp-sounding-img" src="" alt="Model Sounding Diagram" style="display:none;" />

            <!-- Interactive Regional Inset Mini-Map Floating Card -->
            <div id="nwpSoundingMiniMapCard" class="nwp-sounding-minimap-card">
              <div class="nwp-sounding-minimap-hdr" id="nwpSoundingMiniMapHdr">
                <div class="nwp-sounding-minimap-title" id="nwpSoundingMiniMapDragHandle" style="cursor:grab;">
                  <i class="fa-solid fa-grip-vertical" style="opacity:0.5; margin-right:2px;"></i>
                  <i class="fa-solid fa-map-location-dot"></i>
                  <span>Regional Inset</span>
                </div>

                <!-- Mode Toggle Buttons: Forecast vs Basemap -->
                <div class="nwp-minimap-mode-group">
                  <button type="button" class="nwp-minimap-mode-btn active" id="btnNwpMiniMapModeForecast" onclick="NumericalModelEngine.setMiniMapMode('forecast')" title="Show Forecast Weather Map (Tropical Tidbits Mode)">
                    🌦️ Forecast
                  </button>
                  <button type="button" class="nwp-minimap-mode-btn" id="btnNwpMiniMapModeBase" onclick="NumericalModelEngine.setMiniMapMode('base')" title="Show Basemap (from MAP CUSTOMIZATION)">
                    🗺️ Map
                  </button>
                </div>

                <!-- Sounding Probe On/Off Toggle Button for Inset Map -->
                <button type="button" class="nwp-minimap-sounding-toggle-btn" id="btnNwpMiniMapSoundingToggle" onclick="NumericalModelEngine.toggleMiniMapSounding()" title="Toggle Sounding Probe on Inset Map">
                  <i class="fa-solid fa-crosshairs" style="font-size:10px;"></i>
                  <span id="lblNwpMiniMapSounding">Probe OFF</span>
                </button>

                <div class="nwp-sounding-minimap-actions">
                  <button type="button" class="nwp-sounding-minimap-btn" id="btnNwpMiniMapExpand" onclick="NumericalModelEngine.toggleSoundingMiniMapExpand()" title="Expand / Shrink Inset Map">
                    <i class="fas fa-up-right-and-down-left-from-center" style="font-size:9px;"></i>
                  </button>
                  <button type="button" class="nwp-sounding-minimap-btn" id="btnNwpMiniMapCollapse" onclick="NumericalModelEngine.toggleSoundingMiniMapCollapse()" title="Minimize / Expand Inset Map">
                    <i class="fas fa-minus" id="nwpMiniMapCollapseIcon" style="font-size:9px;"></i>
                  </button>
                </div>
              </div>
              <div class="nwp-sounding-minimap-body" id="nwpSoundingMiniMapBody" style="position:relative;">
                <div id="nwpSoundingMiniMap" class="nwp-sounding-minimap-map"></div>
                <div id="nwpSoundingMiniMapPill" class="nwp-sounding-minimap-pill">India Domain</div>
                <canvas id="nwpMiniMapDrawCanvas" style="position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:800;border-radius:0 0 8px 8px;"></canvas>
              </div>
              <div class="nwp-minimap-restore-tab" id="nwpMiniMapRestoreTab" onclick="NumericalModelEngine.toggleSoundingMiniMapCollapse()" title="Click to expand Regional Inset Map">
                ▲ EXPAND MAP
              </div>
            </div>
          </div>

          <!-- Tropical Tidbits Style Bottom Control Bar -->
          <div class="nwp-sounding-toolbar">
            <!-- Model Selection -->
            <select id="nwpSoundingSelectModel" class="nwp-sounding-select" onchange="NumericalModelEngine.onSoundingModelSelectChange()" title="Select Forecast Model">
              <option value="gfs">GFS</option>
              <option value="ecmwf">ECMWF</option>
              <option value="icon">ICON</option>
              <option value="gem">CMC (GEM)</option>
            </select>

            <!-- Run Selection -->
            <select id="nwpSoundingSelectRun" class="nwp-sounding-select" onchange="NumericalModelEngine.onSoundingParamChange()" title="Select Model Run Cycle">
            </select>

            <!-- Forecast Hour Stepper (◀ F06 ▶) -->
            <button type="button" class="nwp-sounding-step-btn" onclick="NumericalModelEngine.stepSoundingFh(-1)" title="Previous Forecast Hour (◀)">
              <i class="fas fa-arrow-left"></i>
            </button>
            <select id="nwpSoundingSelectFh" class="nwp-sounding-select" onchange="NumericalModelEngine.onSoundingParamChange()" title="Select Forecast Hour">
            </select>
            <button type="button" class="nwp-sounding-step-btn" onclick="NumericalModelEngine.stepSoundingFh(1)" title="Next Forecast Hour (▶)">
              <i class="fas fa-arrow-right"></i>
            </button>

            <!-- Domain / Coordinate Box Input -->
            <span class="nwp-sounding-label">Domain [lon1, lon2, lat1, lat2]:</span>
            <input type="text" id="nwpSoundingCoordInput" class="nwp-sounding-input" placeholder="e.g. 83.97, 86.40, 19.29, 21.61 or 20.50, 85.00" title="Domain bounding box or Point lat, lon" />

            <!-- METAR or Buoy ID -->
            <span class="nwp-sounding-label">METAR or Buoy ID:</span>
            <input type="text" id="nwpSoundingStationInput" class="nwp-sounding-input" style="width:75px;" placeholder="e.g. VEBS" title="Station ID (Optional)" />

            <!-- Submit Button -->
            <button type="button" class="nwp-sounding-submit-btn" onclick="NumericalModelEngine.submitSoundingForm()" title="Query Sounding with Updated Parameters">
              Submit
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      this.soundingModal = modal;
      this.initSoundingMiniMap();
    },

    /**
     * Draw live animated rubberband rectangle with transparency & marching ants
     */
    _drawDragCanvas: function (left, top, w, h) {
      const canvas = this.soundingMapDragCanvas;
      if (!canvas) {
        if (this.soundingDragBox) {
          this.soundingDragBox.style.left = left + 'px';
          this.soundingDragBox.style.top = top + 'px';
          this.soundingDragBox.style.width = w + 'px';
          this.soundingDragBox.style.height = h + 'px';
          this.soundingDragBox.style.display = 'block';
        }
        return;
      }

      if (canvas.style.display !== 'block') {
        canvas.style.display = 'block';
      }
      if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (w < 3 && h < 3) return;

      // 1. Semi-transparent red fill (16% opacity)
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.fillRect(left, top, w, h);

      // 2. Animated marching ants dashed border
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -(Date.now() / 45) % 10;
      ctx.strokeRect(left, top, w, h);

      // 3. Corner square handles for high-tech precision look
      ctx.setLineDash([]);
      ctx.fillStyle = '#ef4444';
      const corners = [
        [left, top],
        [left + w, top],
        [left, top + h],
        [left + w, top + h]
      ];
      corners.forEach(function (c) {
        ctx.fillRect(c[0] - 3.5, c[1] - 3.5, 7, 7);
      });
    },

    _clearDragCanvas: function () {
      if (this.soundingMapDragCanvas) {
        this.soundingMapDragCanvas.style.display = 'none';
        const ctx = this.soundingMapDragCanvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, this.soundingMapDragCanvas.width, this.soundingMapDragCanvas.height);
      }
      if (this.soundingDragBox) {
        this.soundingDragBox.style.display = 'none';
      }
    },

    /**
     * Setup Interactive Crosshair Sounding Interaction on Leaflet Map and HUD Image
     */
    setupSoundingMapInteraction: function () {
      const self = this;

      // 1. Interaction on Leaflet Map
      if (this.map) {
        const mapContainer = this.map.getContainer();

        // Capture-phase native mousedown: intercepts event before Leaflet's Draggable can ever receive it!
        mapContainer.addEventListener('mousedown', function (e) {
          if (!self.soundingActive || e.button !== 0) return;
          // Ignore if clicked on UI controls, popups, or sidebars
          const target = e.target;
          if (target && target.closest && (
            target.closest('.leaflet-control') ||
            target.closest('.wls-sidebar') ||
            target.closest('.nwp-hud-container') ||
            target.closest('.nwp-sounding-modal-wrap')
          )) {
            return;
          }

          // Crucial: prevent native browser drag and stop propagation so Leaflet's Draggable never moves the map!
          e.preventDefault();
          e.stopPropagation();

          self.isDraggingSounding = true;
          self.dragStartPoint = { x: e.clientX, y: e.clientY };
          self.dragStartLatLng = self.map.mouseEventToLatLng ? self.map.mouseEventToLatLng(e) : null;

          if (self.map.dragging && self.map.dragging.enabled()) {
            self.map.dragging.disable();
          }
        }, true); // true = capture phase

        // Global mousemove for drag box rendering across window
        window.addEventListener('mousemove', function (e) {
          if (!self.soundingActive) return;

          // Crosshair dot follower (DO NOT display if hovering over Sounding Modal or if Modal is open)
          const isOverModal = e.target && e.target.closest && e.target.closest('.nwp-sounding-modal-wrap');
          if (self.soundingCrosshairDot) {
            if (isOverModal || (self.soundingModal && self.soundingModal.style.display !== 'none')) {
              self.soundingCrosshairDot.style.display = 'none';
            } else {
              self.soundingCrosshairDot.style.left = e.clientX + 'px';
              self.soundingCrosshairDot.style.top = e.clientY + 'px';
              self.soundingCrosshairDot.style.display = 'block';
            }
          }

          if (self.isDraggingSounding && self.dragStartPoint) {
            const left = Math.min(self.dragStartPoint.x, e.clientX);
            const top = Math.min(self.dragStartPoint.y, e.clientY);
            const w = Math.abs(e.clientX - self.dragStartPoint.x);
            const h = Math.abs(e.clientY - self.dragStartPoint.y);

            self._drawDragCanvas(left, top, w, h);

            if (self.soundingMouseHud && self.map) {
              const curLatLng = self.map.mouseEventToLatLng ? self.map.mouseEventToLatLng(e) : null;
              self.soundingMouseHud.style.left = (e.clientX + 16) + 'px';
              self.soundingMouseHud.style.top = (e.clientY + 16) + 'px';
              self.soundingMouseHud.style.display = 'flex';
              const hudText = document.getElementById('nwpSoundingMouseHudText');
              if (hudText && curLatLng && self.dragStartLatLng) {
                const minLat = Math.min(self.dragStartLatLng.lat, curLatLng.lat).toFixed(2);
                const maxLat = Math.max(self.dragStartLatLng.lat, curLatLng.lat).toFixed(2);
                const minLon = Math.min(self.dragStartLatLng.lng, curLatLng.lng).toFixed(2);
                const maxLon = Math.max(self.dragStartLatLng.lng, curLatLng.lng).toFixed(2);
                hudText.innerText = `Area: [${minLon}°E, ${maxLon}°E, ${minLat}°N, ${maxLat}°N]`;
              }
            }
          }
        });

        // Map mousemove when not dragging (for coordinate tooltip)
        this.map.on('mousemove', function (e) {
          if (!self.soundingActive || self.isDraggingSounding) return;

          if (self.soundingMouseHud) {
            self.soundingMouseHud.style.left = (e.originalEvent.clientX + 16) + 'px';
            self.soundingMouseHud.style.top = (e.originalEvent.clientY + 16) + 'px';
            self.soundingMouseHud.style.display = 'flex';
            const hudText = document.getElementById('nwpSoundingMouseHudText');
            if (hudText) {
              hudText.innerText = `Lat: ${e.latlng.lat.toFixed(2)}°N, Lon: ${e.latlng.lng.toFixed(2)}°E`;
            }
          }
        });

        // Global mouseup to guarantee drag release capture anywhere
        window.addEventListener('mouseup', function (e) {
          if (!self.isDraggingSounding) return;
          self.isDraggingSounding = false;

          self._clearDragCanvas();

          const dist = self.dragStartPoint ? Math.hypot(e.clientX - self.dragStartPoint.x, e.clientY - self.dragStartPoint.y) : 0;
          if (dist < 8) {
            // Point click
            if (self.dragStartLatLng) {
              self.openPointSounding(self.dragStartLatLng.lat, self.dragStartLatLng.lng);
            }
          } else if (self.dragStartLatLng && self.map) {
            // Box drag selection
            const endLatLng = self.map.mouseEventToLatLng ? self.map.mouseEventToLatLng(e) : (self.map.containerPointToLatLng ? self.map.containerPointToLatLng(self.map.mouseEventToContainerPoint(e)) : null);
            if (endLatLng) {
              const lon1 = Math.min(self.dragStartLatLng.lng, endLatLng.lng);
              const lon2 = Math.max(self.dragStartLatLng.lng, endLatLng.lng);
              const lat1 = Math.min(self.dragStartLatLng.lat, endLatLng.lat);
              const lat2 = Math.max(self.dragStartLatLng.lat, endLatLng.lat);
              self.openAreaSounding([lon1, lon2, lat1, lat2]);
            }
          }
        });

        // Hide mouse follower when leaving map container
        if (mapContainer) {
          mapContainer.addEventListener('mouseleave', function () {
            if (!self.isDraggingSounding && self.soundingMouseHud) {
              self.soundingMouseHud.style.display = 'none';
            }
            if (!self.isDraggingSounding && self.soundingCrosshairDot) {
              self.soundingCrosshairDot.style.display = 'none';
            }
          });
        }
      }

      // 2. Interaction on Floating Synoptic HUD Chart Image (#nwpModelImage)
      const hudImg = document.getElementById('nwpModelImage');
      if (hudImg) {
        let imgDrag = false;
        let imgStartPt = null;
        let imgStartLatLon = null;

        const calcLatLonFromImg = function (clientX, clientY) {
          const rect = hudImg.getBoundingClientRect();
          const natW = hudImg.naturalWidth || 1024;
          const natH = hudImg.naturalHeight || 700;

          // Calibrated crop box inside Tropical Tidbits India domain chart
          // (Matching processOverlayImage: x:34, y:45, w:936, h:636)
          const cropX = 34;
          const cropY = 45;
          const cropW = 936;
          const cropH = 636;

          const scaleX = rect.width / natW;
          const scaleY = rect.height / natH;
          const mapLeft = rect.left + cropX * scaleX;
          const mapTop  = rect.top + cropY * scaleY;
          const mapW    = cropW * scaleX;
          const mapH    = cropH * scaleY;

          const pctX = Math.max(0, Math.min(1, (clientX - mapLeft) / (mapW || 1)));
          const pctY = Math.max(0, Math.min(1, (clientY - mapTop) / (mapH || 1)));

          const lon = 50.0 + pctX * (107.0 - 50.0);
          const lat = 37.0 - pctY * (37.0 - 0.0);
          return { lat, lon };
        };

        hudImg.addEventListener('mousemove', function (e) {
          if (!self.soundingActive) return;

          // Crosshair dot follower on HUD image (hide if modal is open)
          if (self.soundingCrosshairDot) {
            if (self.soundingModal && self.soundingModal.style.display !== 'none') {
              self.soundingCrosshairDot.style.display = 'none';
            } else {
              self.soundingCrosshairDot.style.left = e.clientX + 'px';
              self.soundingCrosshairDot.style.top = e.clientY + 'px';
              self.soundingCrosshairDot.style.display = 'block';
            }
          }

          const coords = calcLatLonFromImg(e.clientX, e.clientY);

          if (imgDrag && imgStartPt) {
            const left = Math.min(imgStartPt.x, e.clientX);
            const top = Math.min(imgStartPt.y, e.clientY);
            const w = Math.abs(e.clientX - imgStartPt.x);
            const h = Math.abs(e.clientY - imgStartPt.y);

            self._drawDragCanvas(left, top, w, h);

            if (self.soundingMouseHud) {
              self.soundingMouseHud.style.left = (e.clientX + 16) + 'px';
              self.soundingMouseHud.style.top = (e.clientY + 16) + 'px';
              self.soundingMouseHud.style.display = 'flex';
              const hudText = document.getElementById('nwpSoundingMouseHudText');
              if (hudText && imgStartLatLon) {
                const minLat = Math.min(imgStartLatLon.lat, coords.lat).toFixed(2);
                const maxLat = Math.max(imgStartLatLon.lat, coords.lat).toFixed(2);
                const minLon = Math.min(imgStartLatLon.lon, coords.lon).toFixed(2);
                const maxLon = Math.max(imgStartLatLon.lon, coords.lon).toFixed(2);
                hudText.innerText = `Area: [${minLon}°E, ${maxLon}°E, ${minLat}°N, ${maxLat}°N]`;
              }
            }
          } else if (self.soundingMouseHud) {
            self.soundingMouseHud.style.left = (e.clientX + 16) + 'px';
            self.soundingMouseHud.style.top = (e.clientY + 16) + 'px';
            self.soundingMouseHud.style.display = 'flex';
            const hudText = document.getElementById('nwpSoundingMouseHudText');
            if (hudText) {
              hudText.innerText = `Lat: ${coords.lat.toFixed(2)}°N, Lon: ${coords.lon.toFixed(2)}°E`;
            }
          }
        });

        hudImg.addEventListener('mouseleave', function () {
          if (!imgDrag && self.soundingMouseHud) {
            self.soundingMouseHud.style.display = 'none';
          }
          if (!imgDrag && self.soundingCrosshairDot) {
            self.soundingCrosshairDot.style.display = 'none';
          }
        });

        hudImg.addEventListener('mousedown', function (e) {
          if (!self.soundingActive || e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          imgDrag = true;
          imgStartPt = { x: e.clientX, y: e.clientY };
          imgStartLatLon = calcLatLonFromImg(e.clientX, e.clientY);
        });

        window.addEventListener('mouseup', function (e) {
          if (!imgDrag) return;
          imgDrag = false;
          self._clearDragCanvas();

          const dist = imgStartPt ? Math.hypot(e.clientX - imgStartPt.x, e.clientY - imgStartPt.y) : 0;
          const endLatLon = calcLatLonFromImg(e.clientX, e.clientY);

          if (dist < 8) {
            if (imgStartLatLon) {
              self.openPointSounding(imgStartLatLon.lat, imgStartLatLon.lon);
            }
          } else if (imgStartLatLon) {
            const lon1 = Math.min(imgStartLatLon.lon, endLatLon.lon);
            const lon2 = Math.max(imgStartLatLon.lon, endLatLon.lon);
            const lat1 = Math.min(imgStartLatLon.lat, endLatLon.lat);
            const lat2 = Math.max(imgStartLatLon.lat, endLatLon.lat);
            self.openAreaSounding([lon1, lon2, lat1, lat2]);
          }
        });
      }
    },

    /**
     * Update Highlighting Indicator on the Main Leaflet Map
     */
    updateMapHighlight: function (type, coords) {
      if (!this.map) return;

      // Remove existing highlight layer
      if (this.soundingMapHighlightLayer) {
        this.map.removeLayer(this.soundingMapHighlightLayer);
        this.soundingMapHighlightLayer = null;
      }

      if (type === 'point' && coords && coords.lat !== undefined && coords.lon !== undefined) {
        this.soundingMapHighlightLayer = L.circleMarker([coords.lat, coords.lon], {
          radius: 9,
          color: '#ef4444',
          weight: 2.5,
          fillColor: '#ef4444',
          fillOpacity: 0.45,
          className: 'nwp-sounding-map-marker-pulse'
        }).addTo(this.map);
      } else if (type === 'area' && Array.isArray(coords) && coords.length >= 4) {
        // coords: [lon1, lon2, lat1, lat2]
        const bounds = [
          [coords[2], coords[0]],
          [coords[3], coords[1]]
        ];
        this.soundingMapHighlightLayer = L.rectangle(bounds, {
          color: '#ef4444',
          weight: 2.5,
          dashArray: '6, 5',
          fillColor: '#ef4444',
          fillOpacity: 0.2,
          className: 'nwp-sounding-map-box-pulse'
        }).addTo(this.map);
      }
    },

    /**
     * Toggle Sounding Crosshair Mode On / Off
     */
    toggleSoundingMode: function (force) {
      this.soundingActive = (typeof force === 'boolean') ? force : !this.soundingActive;

      // Lock Leaflet map dragging while sounding mode is active (prevents accidental panning during selection)
      if (this.map && this.map.dragging) {
        if (this.soundingActive) {
          this.map.dragging.disable();
        } else {
          this.map.dragging.enable();
        }
      }

      // Toggle crosshair cursor on Leaflet map container
      const mapEl = document.getElementById('map');
      if (mapEl) {
        if (this.soundingActive) mapEl.classList.add('nwp-crosshair-active');
        else mapEl.classList.remove('nwp-crosshair-active');
      }

      // Toggle crosshair cursor on Floating HUD image
      const imgEl = document.getElementById('nwpModelImage');
      if (imgEl) {
        if (this.soundingActive) imgEl.classList.add('nwp-crosshair-active');
        else imgEl.classList.remove('nwp-crosshair-active');
      }

      // Update button in sidebar if present
      const sideBtn = document.getElementById('btnNwpSoundingProbe');
      if (sideBtn) {
        if (this.soundingActive) {
          sideBtn.classList.add('active');
          sideBtn.style.background = 'rgba(239, 68, 68, 0.25)';
          sideBtn.style.borderColor = '#ef4444';
          sideBtn.style.color = '#fecaca';
          sideBtn.innerHTML = '<i class="fa-solid fa-crosshairs" style="color:#ef4444; margin-right:4px;"></i> Sounding ON (+)';
        } else {
          sideBtn.classList.remove('active');
          sideBtn.style.background = 'rgba(255, 255, 255, 0.05)';
          sideBtn.style.borderColor = 'rgba(255, 255, 255, 0.15)';
          sideBtn.style.color = '#94a3b8';
          sideBtn.innerHTML = '<i class="fa-solid fa-crosshairs" style="color:#ef4444; margin-right:4px;"></i> Sounding (+)';
        }
      }

      // Update button in HUD header if present
      const hudBtn = document.getElementById('nwpHudBtnSounding');
      if (hudBtn) {
        if (this.soundingActive) {
          hudBtn.classList.add('active');
          hudBtn.style.background = 'rgba(239, 68, 68, 0.28)';
          hudBtn.style.borderColor = '#ef4444';
          hudBtn.style.color = '#fecaca';
        } else {
          hudBtn.classList.remove('active');
          hudBtn.style.background = '';
          hudBtn.style.borderColor = '';
          hudBtn.style.color = '';
        }
      }

      if (!this.soundingActive) {
        if (this.soundingMouseHud) this.soundingMouseHud.style.display = 'none';
        if (this.soundingCrosshairDot) this.soundingCrosshairDot.style.display = 'none';
        this._clearDragCanvas();
        this.updateMapHighlight(null);
      }
    },

    /**
     * Open Sounding Viewer Modal Window
     */
    openSoundingModal: function () {
      this.buildSoundingModal();
      if (this.soundingModal) {
        this.soundingModal.style.display = 'flex';
      }

      // Hide red crosshair dot when modal opens
      if (this.soundingCrosshairDot) {
        this.soundingCrosshairDot.style.display = 'none';
      }

      // Default mini-map sounding probe to OFF (pure navigation mode)
      this.miniMapSoundingActive = false;
      const probeBtn = document.getElementById('btnNwpMiniMapSoundingToggle');
      const probeLbl = document.getElementById('lblNwpMiniMapSounding');
      const mapDiv = document.getElementById('nwpSoundingMiniMap');
      if (probeBtn) probeBtn.classList.remove('active');
      if (probeLbl) probeLbl.innerText = 'Probe OFF';
      if (mapDiv) mapDiv.classList.remove('nwp-minimap-crosshair');

      // Ensure mini-map card shows by default on modal open
      const card = document.getElementById('nwpSoundingMiniMapCard');
      const btnIcon = document.getElementById('nwpMiniMapCollapseIcon');
      if (card && this.soundingMiniMapCollapsed) {
        this.soundingMiniMapCollapsed = false;
        card.classList.remove('collapsed');
        if (btnIcon) btnIcon.className = 'fa-solid fa-minus';
      }

      if (this.soundingMiniMap) {
        setTimeout(() => {
          this.soundingMiniMap.invalidateSize();
          // Sync basemap to current MAP CUSTOMIZATION selection & refresh forecast overlay
          this.syncMiniMapBasemap();
          this.updateSoundingForecastOverlay();
        }, 200);
      }
    },

    /**
     * Toggle Sounding Probe Mode specifically on the Inset Mini-Map
     */
    toggleMiniMapSounding: function (force) {
      this.miniMapSoundingActive = (typeof force === 'boolean') ? force : !this.miniMapSoundingActive;
      const btn = document.getElementById('btnNwpMiniMapSoundingToggle');
      const lbl = document.getElementById('lblNwpMiniMapSounding');
      const mapDiv = document.getElementById('nwpSoundingMiniMap');

      if (this.miniMapSoundingActive) {
        if (btn) btn.classList.add('active');
        if (lbl) lbl.innerText = 'Probe ON';
        if (mapDiv) mapDiv.classList.add('nwp-minimap-crosshair');
      } else {
        if (btn) btn.classList.remove('active');
        if (lbl) lbl.innerText = 'Probe OFF';
        if (mapDiv) mapDiv.classList.remove('nwp-minimap-crosshair');
        if (this.soundingMiniMap && this.soundingMiniMap.dragging && !this.soundingMiniMap.dragging.enabled()) {
          this.soundingMiniMap.dragging.enable();
        }
      }
    },

    /**
     * Close Sounding Viewer Modal Window
     */
    closeSoundingModal: function () {
      if (this.soundingModal) {
        this.soundingModal.style.display = 'none';
      }
      if (this.soundingMapHighlightLayer && this.map) {
        this.map.removeLayer(this.soundingMapHighlightLayer);
        this.soundingMapHighlightLayer = null;
      }
    },

    /**
     * Launch Point Sounding (Lat, Lon)
     */
    openPointSounding: function (lat, lon) {
      const cLat = Math.max(0, Math.min(38, Number(lat)));
      const cLon = Math.max(50, Math.min(106, Number(lon)));

      this.soundingState.mode = 'point';
      this.soundingState.lat = Number(cLat.toFixed(2));
      this.soundingState.lon = Number(cLon.toFixed(2));
      this.soundingState.domain = '';
      this.soundingState.model = this.model || 'gfs';
      this.soundingState.runtime = this.runtime || (this.meta && this.meta.latest_runtime) || '2026111700';
      if (this.soundingState.fh === undefined) {
        this.soundingState.fh = (this.timesteps && this.timesteps[this.currentStepIndex] !== undefined) ? this.timesteps[this.currentStepIndex] : 6;
      }

      this.openSoundingModal();

      const coordInput = document.getElementById('nwpSoundingCoordInput');
      if (coordInput) coordInput.value = `${this.soundingState.lat.toFixed(2)}, ${this.soundingState.lon.toFixed(2)}`;

      const badge = document.getElementById('nwpSoundingLocBadge');
      if (badge) badge.innerHTML = '<i class="fa-solid fa-location-dot" style="margin-right:4px; color:#ef4444;"></i> Point Sounding';

      const coordSummary = document.getElementById('nwpSoundingCoordSummaryText');
      if (coordSummary) coordSummary.innerText = `Point: ${this.soundingState.lat.toFixed(2)}°N | ${this.soundingState.lon.toFixed(2)}°E`;

      this.updateMapHighlight('point', { lat: this.soundingState.lat, lon: this.soundingState.lon });
      this.updateSoundingMiniMap('point', { lat: this.soundingState.lat, lon: this.soundingState.lon });

      this.populateSoundingControls();
      this.fetchAndRenderSounding();
    },

    /**
     * Launch Area-Average Sounding (Domain: [lon1, lon2, lat1, lat2])
     */
    openAreaSounding: function (domainArr) {
      const rawLon1 = Number(domainArr[0]);
      const rawLon2 = Number(domainArr[1]);
      const rawLat1 = Number(domainArr[2]);
      const rawLat2 = Number(domainArr[3]);

      const lon1 = Math.max(50, Math.min(106, Math.min(rawLon1, rawLon2))).toFixed(2);
      const lon2 = Math.max(50, Math.min(106, Math.max(rawLon1, rawLon2))).toFixed(2);
      const lat1 = Math.max(0, Math.min(38, Math.min(rawLat1, rawLat2))).toFixed(2);
      const lat2 = Math.max(0, Math.min(38, Math.max(rawLat1, rawLat2))).toFixed(2);

      const domainStr = `${lon1}, ${lon2}, ${lat1}, ${lat2}`;
      this.soundingState.mode = 'area';
      this.soundingState.domain = domainStr;
      this.soundingState.lat = null;
      this.soundingState.lon = null;
      this.soundingState.model = this.model || 'gfs';
      this.soundingState.runtime = this.runtime || (this.meta && this.meta.latest_runtime) || '2026111700';
      if (this.soundingState.fh === undefined) {
        this.soundingState.fh = (this.timesteps && this.timesteps[this.currentStepIndex] !== undefined) ? this.timesteps[this.currentStepIndex] : 6;
      }

      this.openSoundingModal();

      const coordInput = document.getElementById('nwpSoundingCoordInput');
      if (coordInput) coordInput.value = domainStr;

      const badge = document.getElementById('nwpSoundingLocBadge');
      if (badge) badge.innerHTML = '<i class="fa-solid fa-vector-square" style="margin-right:4px; color:#ef4444;"></i> Area-Average Sounding';

      const coordSummary = document.getElementById('nwpSoundingCoordSummaryText');
      if (coordSummary) coordSummary.innerText = `Area: [${domainStr}]`;

      this.updateMapHighlight('area', [Number(lon1), Number(lon2), Number(lat1), Number(lat2)]);
      this.updateSoundingMiniMap('area', [Number(lon1), Number(lon2), Number(lat1), Number(lat2)]);

      this.populateSoundingControls();
      this.fetchAndRenderSounding();
    },

    /**
     * Populate Sounding Modal Dropdowns (Model, Runs, Forecast Hours)
     */
    populateSoundingControls: function () {
      const selModel = document.getElementById('nwpSoundingSelectModel');
      const selRun = document.getElementById('nwpSoundingSelectRun');
      const selFh = document.getElementById('nwpSoundingSelectFh');

      if (selModel) {
        selModel.value = this.soundingState.model || this.model || 'gfs';
      }

      // Populate Run Cycles
      if (selRun) {
        let runtimes = [];
        if (this.meta && Array.isArray(this.meta.available_runtimes) && this.meta.available_runtimes.length) {
          runtimes = this.meta.available_runtimes;
        } else {
          const baseRt = this.runtime || (this.meta && this.meta.latest_runtime) || '2026111700';
          runtimes = [baseRt];
        }

        selRun.innerHTML = runtimes.map(rt => {
          const yr = rt.slice(0, 4);
          const mo = rt.slice(4, 6);
          const dy = rt.slice(6, 8);
          const hr = rt.slice(8, 10);
          return `<option value="${rt}">${hr}z ${yr}-${mo}-${dy}</option>`;
        }).join('');

        if (this.soundingState.runtime) {
          selRun.value = this.soundingState.runtime;
        }
      }

      // Populate Forecast Hours
      if (selFh) {
        const isEcmwf = (this.soundingState.model === 'ecmwf');
        const gfsHours = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120, 126, 132, 138, 144, 150, 156, 162, 168, 174, 180, 186, 192, 198, 204, 210, 216, 222, 228, 234, 240, 252, 264, 276, 288, 300, 312, 324, 336, 348, 360, 372, 384];
        const ecmwfHours = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120, 126, 132, 138, 144, 150, 156, 162, 168, 174, 180, 186, 192, 198, 204, 210, 216, 222, 228, 234, 240];
        const hours = isEcmwf ? ecmwfHours : gfsHours;

        selFh.innerHTML = hours.map(h => {
          const valStr = String(h).padStart(3, '0');
          return `<option value="${h}">F${valStr}</option>`;
        }).join('');

        if (this.soundingState.fh !== undefined) {
          selFh.value = this.soundingState.fh;
        }
      }
    },

    /**
     * Handle Model change in Sounding Toolbar
     */
    onSoundingModelSelectChange: function () {
      const selModel = document.getElementById('nwpSoundingSelectModel');
      if (selModel) {
        this.soundingState.model = selModel.value;
      }
      this.populateSoundingControls();
      this.fetchAndRenderSounding();
    },

    /**
     * Handle Run or Hour change in Sounding Toolbar
     */
    onSoundingParamChange: function () {
      const selRun = document.getElementById('nwpSoundingSelectRun');
      const selFh = document.getElementById('nwpSoundingSelectFh');

      if (selRun && selRun.value) this.soundingState.runtime = selRun.value;
      if (selFh && selFh.value !== '') this.soundingState.fh = parseInt(selFh.value, 10);

      this.fetchAndRenderSounding();
    },

    /**
     * Step Forecast Hour by Delta (-1 or +1)
     */
    stepSoundingFh: function (delta) {
      const isEcmwf = (this.soundingState.model === 'ecmwf');
      const gfsHours = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120, 126, 132, 138, 144, 150, 156, 162, 168, 174, 180, 186, 192, 198, 204, 210, 216, 222, 228, 234, 240, 252, 264, 276, 288, 300, 312, 324, 336, 348, 360, 372, 384];
      const ecmwfHours = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102, 108, 114, 120, 126, 132, 138, 144, 150, 156, 162, 168, 174, 180, 186, 192, 198, 204, 210, 216, 222, 228, 234, 240];
      const hours = isEcmwf ? ecmwfHours : gfsHours;

      let currentFh = (this.soundingState.fh !== undefined) ? Number(this.soundingState.fh) : 6;
      let idx = hours.indexOf(currentFh);
      if (idx === -1) {
        idx = 0;
        for (let i = 0; i < hours.length; i++) {
          if (Math.abs(hours[i] - currentFh) < Math.abs(hours[idx] - currentFh)) {
            idx = i;
          }
        }
      }

      let nextIdx = idx + delta;
      if (nextIdx < 0) nextIdx = 0;
      if (nextIdx >= hours.length) nextIdx = hours.length - 1;

      this.soundingState.fh = hours[nextIdx];

      const selFh = document.getElementById('nwpSoundingSelectFh');
      if (selFh) selFh.value = this.soundingState.fh;

      this.fetchAndRenderSounding();
    },

    /**
     * Submit Sounding Query Form from Bottom Toolbar
     */
    submitSoundingForm: function () {
      const coordInput = document.getElementById('nwpSoundingCoordInput');
      const selModel = document.getElementById('nwpSoundingSelectModel');
      const selRun = document.getElementById('nwpSoundingSelectRun');
      const selFh = document.getElementById('nwpSoundingSelectFh');
      const stationInput = document.getElementById('nwpSoundingStationInput');

      if (selModel) this.soundingState.model = selModel.value;
      if (selRun && selRun.value) this.soundingState.runtime = selRun.value;
      if (selFh && selFh.value !== '') this.soundingState.fh = parseInt(selFh.value, 10);
      if (stationInput) this.soundingState.stationID = stationInput.value.trim();

      if (coordInput && coordInput.value.trim()) {
        const raw = coordInput.value.trim();
        const parts = raw.split(/[\s,]+/).map(Number).filter(n => !isNaN(n));
        if (parts.length >= 4) {
          // Area domain: [lon1, lon2, lat1, lat2]
          this.soundingState.mode = 'area';
          this.soundingState.domain = `${parts[0]}, ${parts[1]}, ${parts[2]}, ${parts[3]}`;
          this.soundingState.lat = null;
          this.soundingState.lon = null;
          const badge = document.getElementById('nwpSoundingLocBadge');
          if (badge) badge.innerText = `Area-Average: [${this.soundingState.domain}]`;
          const summary = document.getElementById('nwpSoundingCoordSummary');
          if (summary) summary.innerText = `Domain: [${this.soundingState.domain}]`;
          this.updateMapHighlight('area', [parts[0], parts[1], parts[2], parts[3]]);
          this.updateSoundingMiniMap('area', [parts[0], parts[1], parts[2], parts[3]]);
        } else if (parts.length >= 2) {
          // Point lat, lon
          this.soundingState.mode = 'point';
          this.soundingState.lat = parts[0];
          this.soundingState.lon = parts[1];
          this.soundingState.domain = '';
          const badge = document.getElementById('nwpSoundingLocBadge');
          if (badge) badge.innerText = `Point: ${parts[0]}°N, ${parts[1]}°E`;
          const summary = document.getElementById('nwpSoundingCoordSummary');
          if (summary) summary.innerText = `Lat: ${parts[0]}°N | Lon: ${parts[1]}°E`;
          this.updateMapHighlight('point', { lat: parts[0], lon: parts[1] });
          this.updateSoundingMiniMap('point', { lat: parts[0], lon: parts[1] });
        }
      }

      this.fetchAndRenderSounding();
    },

    /**
     * Query Upstream Relay and Render Sounding Diagram
     */
    fetchAndRenderSounding: function () {
      const spinner = document.getElementById('nwpSoundingSpinner');
      const errBox = document.getElementById('nwpSoundingError');
      const img = document.getElementById('nwpSoundingImage');
      const infoModel = document.getElementById('nwpSoundingInfoModel');
      const infoRun = document.getElementById('nwpSoundingInfoRun');
      const infoValid = document.getElementById('nwpSoundingInfoValid');

      if (spinner) spinner.style.display = 'flex';
      if (errBox) errBox.style.display = 'none';
      if (img) img.style.display = 'none';

      const model = this.soundingState.model || 'gfs';
      const runtime = this.soundingState.runtime || this.runtime || (this.meta && this.meta.latest_runtime) || '2026111700';
      const fh = (this.soundingState.fh !== undefined) ? this.soundingState.fh : 6;
      const stationID = (this.soundingState.stationID || '').trim();

      if (infoModel) infoModel.innerText = model.toUpperCase();
      if (infoRun && runtime.length >= 10) {
        infoRun.innerText = runtime.slice(0, 4) + '-' + runtime.slice(4, 6) + '-' + runtime.slice(6, 8) + ' ' + runtime.slice(8, 10) + 'z';
      }
      if (infoValid) {
        infoValid.innerText = `+${String(fh).padStart(3, '0')}h (F${String(fh).padStart(2, '0')})`;
      }

      let apiUrl = `api/model_forecast_relay.php?action=sounding&model=${model}&runtime=${runtime}&fh=${fh}&region=india`;
      if (this.soundingState.mode === 'area' || this.soundingState.domain) {
        apiUrl += `&domain=${encodeURIComponent(this.soundingState.domain)}`;
      } else if (this.soundingState.lat !== null && this.soundingState.lon !== null && this.soundingState.lat !== undefined) {
        apiUrl += `&lat=${this.soundingState.lat}&lon=${this.soundingState.lon}`;
      } else {
        apiUrl += `&lat=20.50&lon=85.00`;
      }
      if (stationID) {
        apiUrl += `&stationID=${encodeURIComponent(stationID)}`;
      }

      const self = this;
      fetch(apiUrl)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          const targetImgUrl = (data && (data.imageUrl || data.local_image_url || data.directImageUrl || data.remote_image_url)) || '';
          const remoteFallback = (data && (data.directImageUrl || data.remote_image_url)) || '';
          const targetQueryUrl = (data && (data.queryUrl || data.query_url)) || '';

          if (data && data.status === 'success' && targetImgUrl) {
            // Update Model Portals dropdown URLs (nwpSoundingTidbitsLink removed; use nwpPortalTidbitsLink via updateSoundingPortalLinks)
            self.updateSoundingPortalLinks(targetQueryUrl, data);

            self.soundingState.directImageUrl = targetImgUrl;
            self.resetSoundingZoom();

            // Load image via canvas to erase "TROPICALTIDBITS.COM" watermark
            self.cleanAndRenderSoundingImage(targetImgUrl, remoteFallback, spinner, errBox, img);
          } else {
            if (spinner) spinner.style.display = 'none';
            if (errBox) {
              errBox.style.display = 'flex';
              const msgEl = document.getElementById('nwpSoundingErrorMsg');
              if (msgEl) msgEl.innerText = (data && data.message) || 'Unable to retrieve sounding profile from upstream model.';
            }
          }
        })
        .catch(function (err) {
          if (spinner) spinner.style.display = 'none';
          if (errBox) {
            errBox.style.display = 'flex';
            const msgEl = document.getElementById('nwpSoundingErrorMsg');
            if (msgEl) msgEl.innerText = 'Network error communicating with sounding relay: ' + (err.message || err);
          }
        });
    },

    /**
     * Zoom Sounding Image
     */
    zoomSounding: function (delta) {
      this.soundingZoom = Math.max(0.6, Math.min(2.5, (this.soundingZoom || 1.0) + delta));
      const img = document.getElementById('nwpSoundingImage');
      if (img) {
        img.style.transform = `scale(${this.soundingZoom.toFixed(2)})`;
      }
    },

    /**
     * Reset Sounding Image Zoom to Fit
     */
    resetSoundingZoom: function () {
      this.soundingZoom = 1.0;
      const img = document.getElementById('nwpSoundingImage');
      if (img) {
        img.style.transform = 'none';
      }
    },

    /**
     * Download Sounding Diagram PNG
     */
    downloadSoundingImage: function () {
      const img = document.getElementById('nwpSoundingImage');
      if (!img || !img.src || img.style.display === 'none') {
        alert('Please wait for the sounding diagram to finish loading before saving.');
        return;
      }
      const model = (this.soundingState.model || 'gfs').toUpperCase();
      const run = this.soundingState.runtime || 'latest';
      const fh = (this.soundingState.fh !== undefined) ? this.soundingState.fh : '06';

      const a = document.createElement('a');
      a.href = img.src;
      a.download = `Model_Sounding_${model}_${run}_F${String(fh).padStart(3, '0')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },

    /**
     * Get basemap tile config matching the user's MAP CUSTOMIZATION active selection.
     */
    getMiniMapTileConfig: function () {
      const activeKey = window.currentBaseKey || 'street';
      const configs = {
        street: {
          url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
          options: { maxZoom: 18 }
        },
        satellite: {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          options: { maxZoom: 18 }
        },
        hybrid: {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          options: { maxZoom: 18 },
          overlayUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'
        },
        light: {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          options: { maxZoom: 16 }
        },
        dark: {
          url: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png',
          options: { maxZoom: 18 }
        },
        positron: {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          options: { maxZoom: 16 }
        },
        topo: {
          url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
          options: { maxZoom: 17 }
        },
        terrain: {
          url: 'https://{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}',
          options: { maxZoom: 18, subdomains: ['mt0', 'mt1', 'mt2', 'mt3'] }
        },
        solid: {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          options: { maxZoom: 16, opacity: 0.4 }
        }
      };
      return configs[activeKey] || configs['street'];
    },

    /**
     * Sync the mini-map base tile to the active MAP CUSTOMIZATION selection.
     */
    syncMiniMapBasemap: function () {
      if (!this.soundingMiniMap) return;
      const config = this.getMiniMapTileConfig();

      if (this.soundingMiniMapBaseTile) {
        this.soundingMiniMap.removeLayer(this.soundingMiniMapBaseTile);
        this.soundingMiniMapBaseTile = null;
      }
      if (this.soundingMiniMapOverlayTile) {
        this.soundingMiniMap.removeLayer(this.soundingMiniMapOverlayTile);
        this.soundingMiniMapOverlayTile = null;
      }

      this.soundingMiniMapBaseTile = L.tileLayer(config.url, config.options);
      this.soundingMiniMapBaseTile.addTo(this.soundingMiniMap);
      this.soundingMiniMapBaseTile.bringToBack();

      if (config.overlayUrl) {
        this.soundingMiniMapOverlayTile = L.tileLayer(config.overlayUrl, { maxZoom: 18, opacity: 0.9 });
        this.soundingMiniMapOverlayTile.addTo(this.soundingMiniMap);
      }
    },

    /**
     * Update the forecast weather image overlay on the mini-map.
     * India NWP domain: lat [0, 37], lon [50, 107]
     */
    updateSoundingForecastOverlay: function () {
      if (!this.soundingMiniMap) return;

      if (this.soundingMiniMapForecastLayer) {
        this.soundingMiniMap.removeLayer(this.soundingMiniMapForecastLayer);
        this.soundingMiniMapForecastLayer = null;
      }

      if (this.miniMapDisplayMode === 'forecast') {
        const forecastUrl = this.getImageUrl(this.soundingState.fh !== undefined ? this.soundingState.fh : 6);
        const indiaBounds = [[0.0, 50.0], [37.0, 107.0]];
        this.soundingMiniMapForecastLayer = L.imageOverlay(forecastUrl, indiaBounds, {
          opacity: 0.95,
          interactive: false,
          crossOrigin: true
        });
        this.soundingMiniMapForecastLayer.addTo(this.soundingMiniMap);
        // Keep selection marker/rect on top
        if (this.soundingMiniMapLayer) {
          this.soundingMiniMapLayer.bringToFront();
        }
      }
    },

    /**
     * Switch mini-map display mode: 'forecast' or 'base'
     */
    setMiniMapMode: function (mode) {
      this.miniMapDisplayMode = mode;

      const btnForecast = document.getElementById('btnNwpMiniMapModeForecast');
      const btnBase = document.getElementById('btnNwpMiniMapModeBase');
      if (btnForecast) btnForecast.classList.toggle('active', mode === 'forecast');
      if (btnBase) btnBase.classList.toggle('active', mode === 'base');

      if (mode === 'forecast') {
        // Hide basemap tiles, show forecast overlay
        if (this.soundingMiniMapBaseTile) this.soundingMiniMapBaseTile.setOpacity(0);
        if (this.soundingMiniMapOverlayTile) this.soundingMiniMapOverlayTile.setOpacity(0);
        this.updateSoundingForecastOverlay();
      } else {
        // Show basemap tiles, remove forecast overlay
        if (this.soundingMiniMapForecastLayer) {
          this.soundingMiniMap.removeLayer(this.soundingMiniMapForecastLayer);
          this.soundingMiniMapForecastLayer = null;
        }
        if (this.soundingMiniMapBaseTile) this.soundingMiniMapBaseTile.setOpacity(1);
        if (this.soundingMiniMapOverlayTile) this.soundingMiniMapOverlayTile.setOpacity(0.9);
        if (this.soundingMiniMapLayer) this.soundingMiniMapLayer.bringToFront();
      }

      if (this.soundingMiniMap) {
        setTimeout(() => { this.soundingMiniMap.invalidateSize(); }, 100);
      }
    },

    /**
     * Setup drag-to-reposition on the mini-map card header.
     */
    initMiniMapDrag: function () {
      const card = document.getElementById('nwpSoundingMiniMapCard');
      const handle = document.getElementById('nwpSoundingMiniMapDragHandle');
      if (!card || !handle) return;

      const self = this;
      let dragging = false;
      let startX = 0, startY = 0;
      let startRight = 0, startTop = 0;

      handle.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        handle.style.cursor = 'grabbing';

        const rect = card.getBoundingClientRect();
        const parentRect = card.offsetParent ? card.offsetParent.getBoundingClientRect() : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };

        startX = e.clientX;
        startY = e.clientY;
        startRight = parentRect.right - rect.right;
        startTop = rect.top - parentRect.top;

        // Switch from right-anchored to left-anchored for drag
        card.style.right = 'auto';
        card.style.left = (rect.left - parentRect.left) + 'px';
        card.style.top = startTop + 'px';
      });

      window.addEventListener('mousemove', function (e) {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        const curLeft = parseInt(card.style.left, 10) || 0;
        const curTop = parseInt(card.style.top, 10) || 0;

        const parentEl = card.offsetParent;
        const parentW = parentEl ? parentEl.clientWidth : window.innerWidth;
        const parentH = parentEl ? parentEl.clientHeight : window.innerHeight;
        const cardW = card.offsetWidth;
        const cardH = card.offsetHeight;

        const newLeft = Math.max(0, Math.min(parentW - cardW, curLeft + dx));
        const newTop = Math.max(0, Math.min(parentH - cardH, curTop + dy));

        card.style.left = newLeft + 'px';
        card.style.top = newTop + 'px';

        startX = e.clientX;
        startY = e.clientY;
      });

      window.addEventListener('mouseup', function () {
        if (!dragging) return;
        dragging = false;
        handle.style.cursor = 'grab';
        if (self.soundingMiniMap) {
          setTimeout(() => { self.soundingMiniMap.invalidateSize(); }, 100);
        }
      });
    },

    /**
     * Initialize Inset Mini-Map within Sounding Viewer
     */
    initSoundingMiniMap: function () {
      if (this.soundingMiniMap) return;
      const mapDiv = document.getElementById('nwpSoundingMiniMap');
      if (!mapDiv || typeof L === 'undefined') return;

      const miniMap = L.map(mapDiv, {
        center: [20.5, 83.0],
        zoom: 4,
        minZoom: 3,
        maxZoom: 9,
        zoomControl: false,
        attributionControl: false,
        dragging: true,
        scrollWheelZoom: true,
        doubleClickZoom: true
      });

      this.soundingMiniMap = miniMap;

      // Build basemap from current MAP CUSTOMIZATION selection (default: forecast mode)
      this.syncMiniMapBasemap();

      // Start in forecast mode — show forecast overlay immediately
      this.miniMapDisplayMode = 'forecast';

      // Setup drag-to-reposition
      this.initMiniMapDrag();

      // Setup interactive Crosshair & Click-to-Point / Drag-to-Rect selection
      this.initMiniMapDrawInteraction();

      // Close portals menu when clicking outside
      document.addEventListener('click', function (e) {
        const menu = document.getElementById('nwpSoundingPortalsMenu');
        const btn = document.getElementById('btnNwpSoundingPortals');
        if (menu && menu.style.display !== 'none' && !menu.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
          menu.style.display = 'none';
        }
      });
    },

    /**
     * Initialize Inset Mini-Map Interactive Crosshair & Selection (Click / Drag Box)
     */
    initMiniMapDrawInteraction: function () {
      const self = this;
      const miniMap = this.soundingMiniMap;
      if (!miniMap) return;

      const mapContainer = miniMap.getContainer();
      const canvas = document.getElementById('nwpMiniMapDrawCanvas');
      this.miniMapDrawCanvas = canvas;

      let isMiniDragging = false;
      let startPt = null;
      let startLatLng = null;

      // Capture phase mousedown on mini-map container (only when probe is active)
      mapContainer.addEventListener('mousedown', function (e) {
        if (!self.miniMapSoundingActive || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        const rect = mapContainer.getBoundingClientRect();
        const pt = L.point(e.clientX - rect.left, e.clientY - rect.top);
        const latlng = miniMap.containerPointToLatLng(pt);

        isMiniDragging = true;
        startPt = { clientX: e.clientX, clientY: e.clientY, x: pt.x, y: pt.y };
        startLatLng = latlng;

        if (miniMap.dragging && miniMap.dragging.enabled()) {
          miniMap.dragging.disable();
        }
      }, true);

      // Window mousemove for drawing rubber-band rectangle on mini-map canvas
      window.addEventListener('mousemove', function (e) {
        if (!isMiniDragging || !startPt || !canvas) return;

        const rect = mapContainer.getBoundingClientRect();
        const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

        // Sync canvas resolution to element display size
        if (canvas.width !== rect.width || canvas.height !== rect.height) {
          canvas.width = rect.width;
          canvas.height = rect.height;
        }

        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const x = Math.min(startPt.x, curX);
        const y = Math.min(startPt.y, curY);
        const w = Math.abs(curX - startPt.x);
        const h = Math.abs(curY - startPt.y);

        if (w < 4 && h < 4) return;

        // 1. Semi-transparent fill
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.fillRect(x, y, w, h);

        // 2. Animated marching ants dashed border
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -(Date.now() / 50) % 9;
        ctx.strokeRect(x, y, w, h);

        // 3. Corner handles
        ctx.setLineDash([]);
        ctx.fillStyle = '#ef4444';
        [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(function (c) {
          ctx.fillRect(c[0] - 3, c[1] - 3, 6, 6);
        });

        // Update pill with coordinates
        const pill = document.getElementById('nwpSoundingMiniMapPill');
        if (pill) {
          const curLatLng = miniMap.containerPointToLatLng(L.point(curX, curY));
          if (curLatLng && startLatLng) {
            const minLat = Math.min(startLatLng.lat, curLatLng.lat).toFixed(1);
            const maxLat = Math.max(startLatLng.lat, curLatLng.lat).toFixed(1);
            const minLon = Math.min(startLatLng.lng, curLatLng.lng).toFixed(1);
            const maxLon = Math.max(startLatLng.lng, curLatLng.lng).toFixed(1);
            pill.innerText = `Area [${minLon}°E, ${minLat}°N]`;
          }
        }
      });

      // Window mouseup to finish selection
      window.addEventListener('mouseup', function (e) {
        if (!isMiniDragging) return;
        isMiniDragging = false;

        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        if (miniMap.dragging && !miniMap.dragging.enabled()) {
          miniMap.dragging.enable();
        }

        if (!startPt || !startLatLng) return;

        const dist = Math.hypot(e.clientX - startPt.clientX, e.clientY - startPt.clientY);

        if (dist < 8) {
          // Point Sounding click
          self.openPointSounding(startLatLng.lat, startLatLng.lng);
        } else {
          // Area Sounding drag
          const rect = mapContainer.getBoundingClientRect();
          const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
          const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
          const endLatLng = miniMap.containerPointToLatLng(L.point(curX, curY));
          if (endLatLng) {
            const lon1 = Math.min(startLatLng.lng, endLatLng.lng);
            const lon2 = Math.max(startLatLng.lng, endLatLng.lng);
            const lat1 = Math.min(startLatLng.lat, endLatLng.lat);
            const lat2 = Math.max(startLatLng.lat, endLatLng.lat);
            self.openAreaSounding([lon1, lon2, lat1, lat2]);
          }
        }

        startPt = null;
        startLatLng = null;
      });
    },

    /**
     * Update Mini-Map Highlight Marker / Bounding Box & Recenter
     */
    updateSoundingMiniMap: function (type, coords) {
      if (!this.soundingMiniMap) {
        this.initSoundingMiniMap();
      }
      const miniMap = this.soundingMiniMap;
      if (!miniMap) return;

      setTimeout(function () {
        miniMap.invalidateSize();
      }, 100);

      if (this.soundingMiniMapLayer) {
        miniMap.removeLayer(this.soundingMiniMapLayer);
        this.soundingMiniMapLayer = null;
      }

      const pill = document.getElementById('nwpSoundingMiniMapPill');

      if (type === 'point' && coords && coords.lat !== undefined && coords.lon !== undefined) {
        const marker = L.circleMarker([coords.lat, coords.lon], {
          radius: 8,
          color: '#ef4444',
          weight: 2.5,
          fillColor: '#ef4444',
          fillOpacity: 0.6,
          className: 'nwp-sounding-map-marker-pulse'
        }).addTo(miniMap);

        this.soundingMiniMapLayer = marker;
        miniMap.setView([coords.lat, coords.lon], 5, { animate: true });

        if (pill) pill.innerText = `${coords.lat.toFixed(1)}°N, ${coords.lon.toFixed(1)}°E`;
      } else if (type === 'area' && Array.isArray(coords) && coords.length >= 4) {
        const bounds = [
          [coords[2], coords[0]],
          [coords[3], coords[1]]
        ];

        const rect = L.rectangle(bounds, {
          color: '#ef4444',
          weight: 2.5,
          dashArray: '5, 5',
          fillColor: '#ef4444',
          fillOpacity: 0.28,
          className: 'nwp-sounding-map-box-pulse'
        }).addTo(miniMap);

        this.soundingMiniMapLayer = rect;
        miniMap.fitBounds(bounds, { padding: [15, 15], maxZoom: 6, animate: true });

        if (pill) pill.innerText = `Area [${coords[0].toFixed(1)}°E, ${coords[2].toFixed(1)}°N]`;
      }

      // After placing marker/rect, refresh forecast overlay so it appears on top
      const self = this;
      setTimeout(function () { self.updateSoundingForecastOverlay(); }, 200);
    },

    /**
     * Minimize / Restore Sounding Mini-Map Card
     */
    toggleSoundingMiniMapCollapse: function () {
      const card = document.getElementById('nwpSoundingMiniMapCard');
      const btnIcon = document.getElementById('nwpMiniMapCollapseIcon');
      if (!card) return;

      this.soundingMiniMapCollapsed = !this.soundingMiniMapCollapsed;
      if (this.soundingMiniMapCollapsed) {
        card.classList.add('collapsed');
        if (btnIcon) btnIcon.className = 'fa-solid fa-plus';
      } else {
        card.classList.remove('collapsed');
        if (btnIcon) btnIcon.className = 'fa-solid fa-minus';
        if (this.soundingMiniMap) {
          setTimeout(() => { this.soundingMiniMap.invalidateSize(); }, 150);
        }
      }
    },

    /**
     * Expand / Normal Size Toggle for Sounding Mini-Map Card
     */
    toggleSoundingMiniMapExpand: function () {
      const card = document.getElementById('nwpSoundingMiniMapCard');
      if (!card) return;

      this.soundingMiniMapExpanded = !this.soundingMiniMapExpanded;
      if (this.soundingMiniMapExpanded) {
        card.classList.add('expanded');
      } else {
        card.classList.remove('expanded');
      }
      if (this.soundingMiniMap) {
        setTimeout(() => { this.soundingMiniMap.invalidateSize(); }, 150);
      }
    },

    /**
     * Clean TROPICALTIDBITS.COM watermark via Canvas and render sounding image.
     * Watermark region: X=[865..1090], Y=[0..28] on a 1100×700 canvas.
     */
    cleanAndRenderSoundingImage: function (imgUrl, fallbackUrl, spinner, errBox, imgEl) {
      const self = this;
      const tempImg = new Image();
      tempImg.crossOrigin = 'anonymous';

      tempImg.onload = function () {
        try {
          const canvas = document.createElement('canvas');
          const W = tempImg.naturalWidth || 1100;
          const H = tempImg.naturalHeight || 700;
          canvas.width = W;
          canvas.height = H;
          const ctx = canvas.getContext('2d');

          // 1. Draw raw diagram
          ctx.drawImage(tempImg, 0, 0);

          // 2. Erase "TROPICALTIDBITS.COM" watermark (top-right corner)
          const scaleX = W / 1100;
          const scaleY = H / 700;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(862 * scaleX), 0, Math.round(238 * scaleX), Math.round(32 * scaleY));

          // 3. Export clean data URL
          const cleanDataUrl = canvas.toDataURL('image/png');
          self.cleanedSoundingDataUrl = cleanDataUrl;

          if (spinner) spinner.style.display = 'none';
          if (imgEl) {
            imgEl.src = cleanDataUrl;
            imgEl.style.display = 'block';
          }

          // 4. Update forecast overlay in mini-map (now we know the fh is set)
          setTimeout(function () {
            self.updateSoundingForecastOverlay();
          }, 300);

        } catch (e) {
          // Canvas tainted / CORS blocked — fallback to raw URL
          console.warn('[Sounding] Canvas watermark removal failed (CORS?):', e.message);
          self.cleanedSoundingDataUrl = '';
          if (spinner) spinner.style.display = 'none';
          if (imgEl) { imgEl.src = imgUrl; imgEl.style.display = 'block'; }
          setTimeout(function () { self.updateSoundingForecastOverlay(); }, 300);
        }
      };

      tempImg.onerror = function () {
        // Try direct upstream URL
        if (fallbackUrl && fallbackUrl !== imgUrl) {
          if (imgEl) { imgEl.src = fallbackUrl; imgEl.style.display = 'block'; }
          if (spinner) spinner.style.display = 'none';
        } else {
          if (spinner) spinner.style.display = 'none';
          if (errBox) {
            errBox.style.display = 'flex';
            const msgEl = document.getElementById('nwpSoundingErrorMsg');
            if (msgEl) msgEl.innerText = 'Sounding diagram image could not be loaded.';
          }
        }
      };

      tempImg.src = imgUrl;
    },

    /**
     * Download Sounding Diagram PNG — uses cleaned (watermark-free) data URL when available.
     */
    downloadSoundingImage: function () {
      const img = document.getElementById('nwpSoundingImage');
      if (!img || (!img.src && !this.cleanedSoundingDataUrl)) {
        alert('Please wait for the sounding diagram to finish loading before saving.');
        return;
      }
      const model = (this.soundingState.model || 'gfs').toUpperCase();
      const run = this.soundingState.runtime || 'latest';
      const fh = (this.soundingState.fh !== undefined) ? this.soundingState.fh : '06';

      const src = this.cleanedSoundingDataUrl || img.src;
      const a = document.createElement('a');
      a.href = src;
      a.download = `Model_Sounding_${model}_${run}_F${String(fh).padStart(3, '0')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },

    /**
     * Update Model Portals dropdown with dynamic links based on current sounding state.
     */
    updateSoundingPortalLinks: function (tidbitsQueryUrl, data) {
      // Tropical Tidbits
      const tidbitsEl = document.getElementById('nwpPortalTidbitsLink');
      if (tidbitsEl && tidbitsQueryUrl) tidbitsEl.href = tidbitsQueryUrl;

      // Windy — use centre lat/lon
      const lat = this.soundingState.lat;
      const lon = this.soundingState.lon;
      const windyEl = document.getElementById('nwpPortalWindyLink');
      if (windyEl) {
        const wLat = lat || 20.5;
        const wLon = lon || 85.0;
        windyEl.href = `https://www.windy.com/sounding/${wLat.toFixed(2)}/${wLon.toFixed(2)}?${wLat.toFixed(2)},${wLon.toFixed(2)},7`;
      }

      // Open-Meteo
      const omEl = document.getElementById('nwpPortalOpenMeteoLink');
      if (omEl) {
        const oLat = lat || 20.5;
        const oLon = lon || 85.0;
        omEl.href = `https://open-meteo.com/en/docs?latitude=${oLat.toFixed(2)}&longitude=${oLon.toFixed(2)}&hourly=temperature_2m,relativehumidity_2m,windspeed_10m,cape`;
      }
    },

    /**
     * Toggle Model Portals dropdown menu open/close.
     */
    toggleSoundingPortalsMenu: function (e) {
      e.stopPropagation();
      const menu = document.getElementById('nwpSoundingPortalsMenu');
      if (!menu) return;

      if (menu.style.display === 'none' || !menu.style.display) {
        menu.style.display = 'block';
      } else {
        menu.style.display = 'none';
      }
    },

    /**
     * Copy the direct sounding URL to the clipboard with visual feedback.
     */
    copySoundingDirectLink: function () {
      // Use nwpPortalTidbitsLink (the new portals dropdown anchor) for the URL
      const tidbitsEl = document.getElementById('nwpPortalTidbitsLink');
      const url = (tidbitsEl && tidbitsEl.href && tidbitsEl.href !== '#' && tidbitsEl.href !== window.location.href) ? tidbitsEl.href : '';

      const titleEl = document.getElementById('nwpPortalCopyTitle');
      const descEl = document.getElementById('nwpPortalCopyDesc');
      const iconEl = document.getElementById('nwpPortalCopyIcon');

      if (!url) {
        if (descEl) descEl.innerText = 'No link available yet — probe a point first.';
        return;
      }

      navigator.clipboard.writeText(url).then(function () {
        if (iconEl) iconEl.className = 'fa-solid fa-check';
        if (titleEl) titleEl.innerText = 'Link Copied!';
        if (descEl) descEl.innerText = url.length > 48 ? url.slice(0, 48) + '...' : url;

        setTimeout(function () {
          if (iconEl) iconEl.className = 'fa-solid fa-copy';
          if (titleEl) titleEl.innerText = 'Copy Direct Sounding Link';
          if (descEl) descEl.innerText = 'Copy URL to clipboard';
        }, 2200);
      }).catch(function () {
        if (descEl) descEl.innerText = 'Copy failed — please copy manually.';
      });
    }
  };

  window.NumericalModelEngine = NumericalModelEngine;
})(window, document);
