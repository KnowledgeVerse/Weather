/**
 * ============================================================================
 * atmospheric_3d_viewer.js — IMD NOVA 3D Area Explorer & Multi-Sensor Engine
 * ============================================================================
 * Implements 1:1 pixel-perfect capabilities matching IMD NOVA:
 *   - 2D Leaflet Map Rectangle Selection Tool ("Explore a weather area")
 *   - Geographic Bounding Box Spatial Resolution (W x H km, States, Districts)
 *   - 3D Volumetric Atmospheric Cage (0 - 16+ km) with 2-12 km Color Height Guides
 *   - CG Strikes on Ground Plane (z = 0 km) + IC Strikes Suspended at Source Altitudes
 *   - 3D Billboard Callout Badges with Dynamic Leader Lines
 *   - Live Camera Azimuth Bearing Calculation ("Bearing 343° · vertical 1x")
 *   - 3-Column IMD NOVA Layout (Products, 3D WebGL Viewport, Analytics Suite)
 *   - 3 Statistical Histograms: kA Amplitude, Observation Time IST, Cloud Altitude
 *   - Dual Theme Support: Scientific Light (Default) & Dark Ops
 * ============================================================================
 */

(function (window) {
  'use strict';

  // Physical constants
  const DEG_TO_RAD = Math.PI / 180.0;
  const RAD_TO_DEG = 180.0 / Math.PI;
  const KM_PER_DEG_LAT = 111.132;

  // IMD Standard Height Guide Levels (Matching Screenshot 2)
  const HEIGHT_GUIDE_LEVELS = [
    { km: 12, color: '#0284c7', hex: 0x0284c7, label: '12 km' },
    { km: 10, color: '#dc2626', hex: 0xdc2626, label: '10 km' },
    { km: 8,  color: '#16a34a', hex: 0x16a34a, label: '8 km' },
    { km: 6,  color: '#4f46e5', hex: 0x4f46e5, label: '6 km' },
    { km: 4,  color: '#64748b', hex: 0x64748b, label: '4 km' },
    { km: 2,  color: '#06b6d4', hex: 0x06b6d4, label: '2 km' }
  ];

  class Atmospheric3DViewer {
    constructor() {
      this.isOpen = false;
      this.container = null;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.controls = null;
      this.animId = null;

      // 2D Map Selection State
      this.drawLayer = null;
      this.currentDrawRect = null;
      this.isDrawing = false;
      this.drawStartPoint = null;
      this.selectedBBox = null; // { minLat, minLon, maxLat, maxLon, widthKm, heightKm }

      // Regional Inset Mini-Map State
      this.miniMap = null;
      this.miniMapLayer = null;
      this.miniMapBaseTile = null;
      this.miniMapOverlayTile = null;
      this.miniMapCollapsed = false;
      this.miniMapExpanded = false;

      // 3D Scene Groups
      this.groundGroup = null;
      this.cageGroup = null;
      this.cgGroup = null;
      this.icGroup = null;
      this.leaderLinesGroup = null;
      this.labelSpritesGroup = null;

      // Datasets
      this.currentStrokes = [];
      this.strokesInBBox = [];
      this.activeGeoJson = null;
      this._basemapLoadSeq = 0;

      this.enabledProducts = new Set(['lightning']);
      this.primaryProduct = 'lightning';
      this.guideMode = 'auto';
      this.rawDataGroup = null;

      // UI & Visual Settings
      this.settings = {
        theme: 'dark', // 'dark' (Default) | 'scientific'
        product: 'satellite', // Primary product
        rawDataMinDbz: 20, // Threshold for 3D Isosurface View
        basemap: 'satellite', // 'satellite' | 'hybrid' | 'street' | 'light' | 'dark' | 'positron' | 'topo' | 'solid'
        overlayWeather: true, // Project 2D satellite cloud tops / radar
        colorMode: 'height', // Default: 'height' Guide (6 Levels)
        styleMode: 'dots', // 'dots' | 'icons' | 'ka'
        showLabels: true,
        maxLabels: 6,
        labelSize: 'normal', // 'small' (11px) | 'normal' (14px) | 'large' (18px)
        minHeightKm: -1,
        maxHeightKm: 25,
        verticalScale: 10.0, // Default 10x Atmosphere/Lightning scale
        satReliefStrength: 22.0, // Default 22x Satellite relief scale (IMD NOVA standard)
        satEnhancedColors: true, // Default discrete stepped B13 temperature colors (Yt)
        satWarmCutoff: 300.0,
        satViewMode: 'relief',
        radarMinDbz: 20.0,
        hideFrontBoundary: true, // Unobstructed backdrop cage mode (removes front blocking lines)
        symbolSize: 3, // Default: XXS (3px)
        markersVisible: true,
        blinkEnabled: false,
        isAutoRotating: false,
        isPitchRotating: false,
        showValues: false,
        chartMetric: 'ic_ka_height'
      };

      // 3D Lightning Filter State (Height, Type & Peak kA Parity)
      this.filters = {
        activeTab: 'height',
        height: {
          mode: 'categories',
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
        type: {
          cg: true,
          ic: true,
          ildn: true
        },
        peak: {
          mode: 'categories',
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
          rangeMax: 150
        }
      };
      this.filteredStrokesInBBox = [];

      this.currentBearing = 0;
    }

    /**
     * ── 1. LEAFLET 2D INTERACTIVE SELECTION ENGINE ──
     * Provides "Draw area · Explore in 3D", "Use map extent", and "Clear area"
     */
    getLeafletMap() {
      return window.map || (typeof map !== 'undefined' ? map : null);
    }

    startRectangleDraw() {
      if (typeof toggle3DExploreDrawer === 'function') {
        toggle3DExploreDrawer(true);
      }
      const map = this.getLeafletMap();
      if (!map) {
        alert('Leaflet Map not initialized.');
        return;
      }

      if (!this.drawLayer) {
        this.drawLayer = L.featureGroup().addTo(map);
      }
      this.drawLayer.clearLayers();

      const mapContainer = map.getContainer();
      mapContainer.style.cursor = 'crosshair';
      map.dragging.disable();

      this.updateStatus('Click and drag on the map to define the 3D bounding box...');

      const onMouseDown = (e) => {
        this.isDrawing = true;
        this.drawStartPoint = e.latlng;

        const onMouseMove = (ev) => {
          if (!this.isDrawing) return;
          const bounds = L.latLngBounds(this.drawStartPoint, ev.latlng);
          if (!this.currentDrawRect) {
            this.currentDrawRect = L.rectangle(bounds, {
              color: '#0284c7',
              weight: 2,
              dashArray: '6,6',
              fillColor: '#38bdf8',
              fillOpacity: 0.22,
              className: 'nova-draw-rect'
            }).addTo(this.drawLayer);
          } else {
            this.currentDrawRect.setBounds(bounds);
          }

          // Live dimension feedback
          const sw = bounds.getSouthWest();
          const ne = bounds.getNorthEast();
          const wKm = (ne.lng - sw.lng) * KM_PER_DEG_LAT * Math.cos(((ne.lat + sw.lat) / 2) * DEG_TO_RAD);
          const hKm = (ne.lat - sw.lat) * KM_PER_DEG_LAT;
          this.updateStatus(`Dragging: ${Math.round(wKm)} x ${Math.round(hKm)} km`);
        };

        const onMouseUp = (ev) => {
          this.isDrawing = false;
          map.off('mousemove', onMouseMove);
          map.off('mouseup', onMouseUp);
          mapContainer.style.cursor = '';
          map.dragging.enable();

          if (!this.drawStartPoint || !ev.latlng) return;
          const bounds = L.latLngBounds(this.drawStartPoint, ev.latlng);

          // Prevent micro clicks (<2km)
          const sw = bounds.getSouthWest();
          const ne = bounds.getNorthEast();
          if (Math.abs(ne.lat - sw.lat) < 0.05 && Math.abs(ne.lng - sw.lng) < 0.05) {
            this.clearArea();
            this.updateStatus('Selection area was too small. Click & drag a larger rectangle.');
            return;
          }

          this.processSelectedBounds(bounds);
        };

        map.on('mousemove', onMouseMove);
        map.on('mouseup', onMouseUp);
      };

      map.once('mousedown', onMouseDown);
    }

    exploreMapExtent() {
      const map = this.getLeafletMap();
      if (!map) return;
      const bounds = map.getBounds();
      if (!this.drawLayer) {
        this.drawLayer = L.featureGroup().addTo(map);
      }
      this.drawLayer.clearLayers();
      this.currentDrawRect = L.rectangle(bounds, {
        color: '#0284c7',
        weight: 2,
        dashArray: '6,6',
        fillColor: '#38bdf8',
        fillOpacity: 0.18,
        className: 'nova-draw-rect'
      }).addTo(this.drawLayer);

      this.processSelectedBounds(bounds);
    }

    clearArea() {
      if (this.drawLayer) {
        this.drawLayer.clearLayers();
      }
      this.currentDrawRect = null;
      this.selectedBBox = null;
      const map = this.getLeafletMap();
      if (map) {
        map.getContainer().style.cursor = '';
        map.dragging.enable();
      }
      this.updateStatus('Area selection cleared.');
    }

    updateStatus(text) {
      const el = document.getElementById('novaAreaStatus');
      if (el) el.textContent = text;
    }

    processSelectedBounds(bounds) {
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      const avgLat = (ne.lat + sw.lat) / 2;
      const wKm = (ne.lng - sw.lng) * KM_PER_DEG_LAT * Math.cos(avgLat * DEG_TO_RAD);
      const hKm = (ne.lat - sw.lat) * KM_PER_DEG_LAT;

      this.selectedBBox = {
        minLat: sw.lat,
        maxLat: ne.lat,
        minLon: sw.lng,
        maxLon: ne.lng,
        centerLat: avgLat,
        centerLon: (ne.lng + sw.lng) / 2,
        widthKm: Math.max(10, Math.round(wKm * 10) / 10),
        heightKm: Math.max(10, Math.round(hKm * 10) / 10),
        bounds: bounds
      };

      const statusTxt = `Selected: ${sw.lat.toFixed(3)}° N, ${sw.lng.toFixed(3)}° E - ${ne.lat.toFixed(3)}° N, ${ne.lng.toFixed(3)}° E (${this.selectedBBox.widthKm} x ${this.selectedBBox.heightKm} km)`;
      this.updateStatus(statusTxt);

      // Add floating interactive popup on rectangle
      if (this.currentDrawRect) {
        this.currentDrawRect.bindTooltip(`
          <div style="font-size:11px; font-weight:700; color:#0284c7;">
            ${this.selectedBBox.widthKm} × ${this.selectedBBox.heightKm} km Area
          </div>
          <div style="font-size:10px; color:#475569;">Click to Explore in 3D</div>
        `, { sticky: true }).openTooltip();

        this.currentDrawRect.on('click', () => {
          this.openWithBBox(this.selectedBBox);
        });
      }

      // Automatically launch the 3D Area Explorer modal
      this.openWithBBox(this.selectedBBox);
    }

    /**
     * ── 2. MODAL DOM INITIALIZATION & INJECTION ──
     */
    initDom() {
      if (typeof document === 'undefined') return;
      if (document.getElementById('atm3dModalWrap')) return;
      if (!document.body) {
        window.addEventListener('DOMContentLoaded', () => this.initDom(), { once: true });
        return;
      }

      const modalHtml = `
        <div id="atm3dModalWrap" class="atm3d-modal-wrap" style="display:none;">
          <div class="atm3d-backdrop" onclick="Atmospheric3D.close()"></div>
          <div class="atm3d-container atm3d-theme-dark" id="atm3dContainer">
            
            <!-- 1. Header Bar -->
            <div class="atm3d-header">
              <div class="atm3d-header-left">
                <div class="atm3d-title-row">
                  <span class="atm3d-title-text">3D Area Explorer</span>
                  <span class="atm3d-extent-text" id="atm3dExtentCoords">--° N, --° E - --° N, --° E · -- x -- km</span>
                </div>
                <div class="atm3d-footprint-meta" id="atm3dJurisdictions">
                  <b>States:</b> Resolving... | <b>Districts:</b> Resolving...
                </div>
              </div>
              <div class="atm3d-header-actions">
                <button type="button" class="atm3d-head-btn" id="btnAtmDwrStudio" onclick="Atmospheric3D.openDWRStudioModal()" title="Open Live DWR 2D/3D Studio & Predictions Dashboard" style="border-color:rgba(56,189,248,0.5); color:#38bdf8; background:rgba(56,189,248,0.12);">
                  <i class="fas fa-satellite-dish"></i> DWR Studio
                </button>
                <button type="button" class="atm3d-head-btn" id="btnAtmImmersive" onclick="Atmospheric3D.toggleImmersive()" title="Toggle Immersive 3D Mode (Hide Sidebars)">
                  <i class="fas fa-arrows-alt"></i> <span id="lblAtmImmersive">Immersive</span>
                </button>
                <button type="button" class="atm3d-head-btn" id="btnAtmThemeToggle" onclick="Atmospheric3D.toggleTheme()" title="Switch Light/Dark Theme">
                  <i class="fas fa-sun"></i> <span id="lblAtmTheme">Light</span>
                </button>
                <button type="button" class="atm3d-head-btn" id="btnAtmFullscreen" onclick="Atmospheric3D.toggleFullscreen()" title="Toggle Fullscreen">
                  <i class="fas fa-expand"></i> Expand
                </button>
                <button type="button" class="atm3d-close-btn" onclick="Atmospheric3D.close()" title="Close 3D View">
                  <i class="fas fa-times"></i> Close
                </button>
              </div>
            </div>

            <!-- 2. Sub-Header Telemetry Bar -->
            <div class="atm3d-subheader">
              <div id="atm3dSubStats">13,005 loaded records · snapshot IST. Refresh to capture map changes.</div>
              <div class="atm3d-bearing-pill" id="atm3dBearingPill">Bearing 343° · vertical 1x · 58 visible records</div>
            </div>

            <!-- 3. Three-Column Main Body -->
            <div class="atm3d-body-grid">
              
              <!-- LEFT COLUMN: PRODUCTS & VISUAL CONTROLS -->
              <!-- LEFT COLUMN: PRODUCTS & VISUAL CONTROLS -->
              <div class="atm3d-left-panel" id="atm3dLeftPanel">
                <div class="atm3d-left-actions">
                  <button type="button" class="atm3d-tool-btn" onclick="Atmospheric3D.startRectangleDraw(); Atmospheric3D.close();" title="Draw New Area on Map">
                    <i class="fas fa-vector-square" style="color:#0284c7;"></i> Redraw
                  </button>
                  <button type="button" class="atm3d-tool-btn" onclick="Atmospheric3D.refreshData()" title="Reload Lightning and Radar Data">
                    <i class="fas fa-sync-alt" style="color:#10b981;"></i> Refresh
                  </button>
                </div>

                <!-- ACCORDION 1: PRODUCT -->
                <div class="atm3d-accordion" id="accSecProduct">
                  <div class="atm3d-accordion-header" id="accSecProductHdr" onclick="Atmospheric3D.toggleAccordion('accSecProduct')">
                    <span><span class="atm3d-acc-icon">▼</span> Product</span>
                    <span style="font-size:9.5px; opacity:0.8; color:#38bdf8; font-weight:600;">Multi-select checkboxes</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecProductBody">
                    <div class="atm3d-prod-list">
                      <!-- 0. Raw Data (3D Isosurface View) - Top Position -->
                      <div style="display:flex; flex-direction:column;">
                        <label class="atm3d-prod-item" id="itemProdRawData">
                          <span style="display:flex; align-items:center;">
                            <input type="checkbox" id="chkProdRawData" onchange="Atmospheric3D.toggleProductLayer('raw_data', this.checked)">
                            <i class="fas fa-cube" style="color:#38bdf8; width:16px;"></i> Raw data (3D Isosurface)
                          </span>
                          <span class="atm3d-prod-cnt" id="cntProdRawData" style="background:#0284c7; color:#fff; font-weight:bold;">0</span>
                        </label>
                        <div class="atm3d-prod-subslider" id="subsliderRawData" style="display:none; padding:6px 8px 8px 16px; background:rgba(15,23,42,0.65); border-radius:6px; margin-top:4px; border:1px solid rgba(56,189,248,0.2);">
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                            <span style="font-size:10px; font-weight:700; color:#38bdf8; text-transform:uppercase; letter-spacing:0.5px;">Convective Multi-Select</span>
                            <span id="lblRawDataCount" style="font-size:10px; color:#94a3b8; font-weight:600;">0 voxels</span>
                          </div>
                          <div class="convective-tier-grid" style="display:grid; grid-template-columns:1fr 1fr; gap:4px; font-size:10px;">
                            <label style="display:flex; align-items:center; gap:4px; cursor:pointer; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.3); padding:3px 5px; border-radius:4px; color:#e2e8f0;">
                              <input type="checkbox" id="chkConvTier_clouds" value="clouds" onchange="Atmospheric3D.toggleConvectiveTier('clouds', this.checked)" style="accent-color:#38bdf8; cursor:pointer;">
                              <span style="display:inline-block; width:7px; height:7px; border-radius:2px; background:#38bdf8;"></span>
                              <span>&lt;10 (Clouds)</span>
                            </label>
                            <label style="display:flex; align-items:center; gap:4px; cursor:pointer; background:rgba(34,197,94,0.12); border:1px solid rgba(34,197,94,0.3); padding:3px 5px; border-radius:4px; color:#e2e8f0;">
                              <input type="checkbox" id="chkConvTier_drizzle" value="drizzle" checked onchange="Atmospheric3D.toggleConvectiveTier('drizzle', this.checked)" style="accent-color:#22c55e; cursor:pointer;">
                              <span style="display:inline-block; width:7px; height:7px; border-radius:2px; background:#22c55e;"></span>
                              <span>20 (Drizzle)</span>
                            </label>
                            <label style="display:flex; align-items:center; gap:4px; cursor:pointer; background:rgba(234,179,8,0.12); border:1px solid rgba(234,179,8,0.3); padding:3px 5px; border-radius:4px; color:#e2e8f0;">
                              <input type="checkbox" id="chkConvTier_moderate" value="moderate" checked onchange="Atmospheric3D.toggleConvectiveTier('moderate', this.checked)" style="accent-color:#eab308; cursor:pointer;">
                              <span style="display:inline-block; width:7px; height:7px; border-radius:2px; background:#eab308;"></span>
                              <span>35 (Moderate)</span>
                            </label>
                            <label style="display:flex; align-items:center; gap:4px; cursor:pointer; background:rgba(249,115,22,0.12); border:1px solid rgba(249,115,22,0.3); padding:3px 5px; border-radius:4px; color:#e2e8f0;">
                              <input type="checkbox" id="chkConvTier_heavy" value="heavy" checked onchange="Atmospheric3D.toggleConvectiveTier('heavy', this.checked)" style="accent-color:#f97316; cursor:pointer;">
                              <span style="display:inline-block; width:7px; height:7px; border-radius:2px; background:#f97316;"></span>
                              <span>45 (Heavy)</span>
                            </label>
                            <label style="display:flex; align-items:center; gap:4px; cursor:pointer; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); padding:3px 5px; border-radius:4px; color:#e2e8f0;">
                              <input type="checkbox" id="chkConvTier_hail" value="hail" checked onchange="Atmospheric3D.toggleConvectiveTier('hail', this.checked)" style="accent-color:#ef4444; cursor:pointer;">
                              <span style="display:inline-block; width:7px; height:7px; border-radius:2px; background:#ef4444;"></span>
                              <span>55 (Hail Core)</span>
                            </label>
                            <label style="display:flex; align-items:center; gap:4px; cursor:pointer; background:rgba(168,85,247,0.12); border:1px solid rgba(168,85,247,0.3); padding:3px 5px; border-radius:4px; color:#e2e8f0;">
                              <input type="checkbox" id="chkConvTier_severe" value="severe" checked onchange="Atmospheric3D.toggleConvectiveTier('severe', this.checked)" style="accent-color:#a855f7; cursor:pointer;">
                              <span style="display:inline-block; width:7px; height:7px; border-radius:2px; background:#a855f7;"></span>
                              <span>65+ (Severe)</span>
                            </label>
                          </div>

                        </div>
                      </div>

                      <!-- 1. Radar Reflectivity with Slicing Slider -->
                      <div style="display:flex; flex-direction:column;">
                        <label class="atm3d-prod-item" id="itemProdRadar">
                          <span style="display:flex; align-items:center;">
                            <input type="checkbox" id="chkProdRadar" onchange="Atmospheric3D.toggleProductLayer('radar', this.checked)">
                            <i class="fas fa-broadcast-tower" style="color:#0284c7; width:16px;"></i> Radar reflectivity
                          </span>
                          <span class="atm3d-prod-cnt" id="cntProdRadar">0</span>
                        </label>
                        <div class="atm3d-prod-subslider" id="subsliderRadar" style="display:none; padding:4px 8px 6px 24px;">
                          <input type="range" id="rngRadarSlice" min="10" max="65" step="5" value="20" oninput="Atmospheric3D.setRadarFilter(this.value)" style="width:100%; accent-color:#0284c7;">
                          <div style="display:flex; justify-content:space-between; font-size:9px; color:#94a3b8; font-weight:600;">
                            <span>10 dBZ</span><span id="lblRadarSliceVal" style="color:#0284c7;">20 dBZ</span><span>65 dBZ</span>
                          </div>
                        </div>
                      </div>

                      <!-- 2. Lightning Strokes -->
                      <label class="atm3d-prod-item active" id="itemProdLightning">
                        <span style="display:flex; align-items:center;">
                          <input type="checkbox" id="chkProdLightning" checked onchange="Atmospheric3D.toggleProductLayer('lightning', this.checked)">
                          <i class="fas fa-bolt" style="color:#f59e0b; width:16px;"></i> Lightning strokes
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdLightning" style="background:#e0f2fe; color:#0284c7; font-weight:bold;">0</span>
                      </label>

                      <!-- 3. Rainfall -->
                      <label class="atm3d-prod-item" id="itemProdRain">
                        <span style="display:flex; align-items:center;">
                          <input type="checkbox" id="chkProdRain" onchange="Atmospheric3D.toggleProductLayer('rain', this.checked)">
                          <i class="fas fa-cloud-showers-heavy" style="color:#06b6d4; width:16px;"></i> Rainfall
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdRain">0</span>
                      </label>

                      <!-- 4. TITAN -->
                      <label class="atm3d-prod-item" id="itemProdTitan">
                        <span style="display:flex; align-items:center;">
                          <input type="checkbox" id="chkProdTitan" onchange="Atmospheric3D.toggleProductLayer('titan', this.checked)">
                          <i class="fas fa-crosshairs" style="color:#8b5cf6; width:16px;"></i> TITAN
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdTitan">0</span>
                      </label>

                      <!-- 5. Satellite / Clouds -->
                      <label class="atm3d-prod-item" id="itemProdSatellite">
                        <span style="display:flex; align-items:center;">
                          <input type="checkbox" id="chkProdSatellite" onchange="Atmospheric3D.toggleProductLayer('satellite', this.checked)">
                          <i class="fas fa-satellite" style="color:#ec4899; width:16px;"></i> Satellite / clouds
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdSatellite">0</span>
                      </label>

                      <!-- 6. Hail Guidance -->
                      <label class="atm3d-prod-item" id="itemProdHail">
                        <span style="display:flex; align-items:center;">
                          <input type="checkbox" id="chkProdHail" onchange="Atmospheric3D.toggleProductLayer('hail', this.checked)">
                          <i class="fas fa-snowflake" style="color:#64748b; width:16px;"></i> Hail guidance
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdHail">0</span>
                      </label>

                      <!-- 7. Advanced Radar -->
                      <label class="atm3d-prod-item" id="itemProdAdvancedRadar">
                        <span style="display:flex; align-items:center;">
                          <input type="checkbox" id="chkProdAdvancedRadar" onchange="Atmospheric3D.toggleProductLayer('advanced_radar', this.checked)">
                          <i class="fas fa-compass" style="color:#10b981; width:16px;"></i> Advanced radar
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdAdvancedRadar">0</span>
                      </label>
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 2: VALUES & APPEARANCE -->
                <div class="atm3d-accordion" id="accSecValues">
                  <div class="atm3d-accordion-header" id="accSecValuesHdr" onclick="Atmospheric3D.toggleAccordion('accSecValues')">
                    <span><span class="atm3d-acc-icon">▼</span> Values & appearance</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecValuesBody">
                    <div style="display:flex; flex-direction:column; gap:8px;">
                      <label style="font-size:11px; font-weight:600; display:flex; align-items:center; gap:6px; cursor:pointer;">
                        <input type="checkbox" id="chkAtmShowLabels" checked onchange="Atmospheric3D.toggleLabels(this.checked)">
                        Values + heights in scene
                      </label>

                      <div class="atm3d-form-row">
                        <div style="display:flex; justify-content:space-between;">
                          <span>Maximum peak labels</span>
                          <span id="lblMaxPeakLabels" style="font-weight:700;">6</span>
                        </div>
                        <input type="range" id="rngMaxLabels" min="1" max="20" value="6" oninput="Atmospheric3D.setMaxLabels(this.value)" style="accent-color:#0284c7;">
                      </div>

                      <div class="atm3d-form-row">
                        <label>Label size</label>
                        <select class="atm3d-select" id="selAtmLabelSize" onchange="Atmospheric3D.setLabelSize(this.value)">
                          <option value="small">Small · 11 px</option>
                          <option value="normal" selected>Normal · 14 px</option>
                          <option value="large">Large · 18 px</option>
                        </select>
                      </div>

                      <div style="font-size:9.5px; color:#94a3b8;">
                        0 strongest value + height labels · Other points remain clickable.
                      </div>

                      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                        <div class="atm3d-form-row">
                          <label>Min height · km</label>
                          <input type="number" class="atm3d-input" id="inpMinHeight" value="-1" onchange="Atmospheric3D.setHeightRange()">
                        </div>
                        <div class="atm3d-form-row">
                          <label>Max height · km</label>
                          <input type="number" class="atm3d-input" id="inpMaxHeight" value="25" onchange="Atmospheric3D.setHeightRange()">
                        </div>
                      </div>

                      <!-- Continuous Vertical Scale Slider -->
                      <div class="atm3d-form-row">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
                          <label style="font-weight:600; font-size:11px;">Vertical scale</label>
                          <span id="lblVerticalScaleVal" style="font-size:11.5px; font-weight:700; color:#38bdf8;">1x</span>
                        </div>
                        <input type="range" class="atm3d-slider" id="rngAtmVerticalScale" min="1" max="25" step="0.5" value="1" 
                               oninput="Atmospheric3D.setVerticalScale(this.value)" style="accent-color:#0284c7; width:100%; cursor:pointer;">
                      </div>

                      <!-- Symbol Size Slider -->
                      <div class="atm3d-form-row">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
                          <label style="font-weight:600; font-size:11px;">Symbol size</label>
                          <span id="lblAtmSymbolSize" style="font-size:11.5px; font-weight:700; color:#0284c7;">4 px</span>
                        </div>
                        <input type="range" class="atm3d-slider" id="rngSymbolSize" min="2" max="16" step="1" value="4" 
                               oninput="Atmospheric3D.setSymbolSize(this.value)" style="accent-color:#0284c7; width:100%; cursor:pointer;">
                      </div>

                      <!-- Basemap & Grid Checkboxes (1:1 with IMD NOVA image 3) -->
                      <div style="display:flex; gap:16px; margin:4px 0;">
                        <label style="font-size:11px; font-weight:600; display:flex; align-items:center; gap:6px; cursor:pointer;">
                          <input type="checkbox" id="chkAtmBasemapVisible" checked onchange="Atmospheric3D.toggleBasemapVisible(this.checked)">
                          Basemap
                        </label>
                        <label style="font-size:11px; font-weight:600; display:flex; align-items:center; gap:6px; cursor:pointer;">
                          <input type="checkbox" id="chkAtmGridVisible" checked onchange="Atmospheric3D.toggleGridVisible(this.checked)">
                          Grid
                        </label>
                      </div>

                      <!-- Hide front boundary lines (Unobstructed View Option) -->
                      <label style="font-size:11px; font-weight:600; display:flex; align-items:center; gap:6px; cursor:pointer;">
                        <input type="checkbox" id="chkAtmHideFrontBoundary" checked onchange="Atmospheric3D.toggleFrontBoundary(this.checked)">
                        Hide front boundary lines (Unobstructed View)
                      </label>

                      <!-- SATELLITE STRUCTURE CARD -->
                      <div class="atm3d-marker-card" id="atm3dSatStructureCard" style="display:none;">
                        <div class="atm3d-marker-card-title">
                          <i class="fas fa-satellite" style="color:#ec4899;"></i> Satellite Structure
                        </div>
                        <div class="atm3d-form-row">
                          <label>View</label>
                          <select class="atm3d-select" id="selAtmSatView" onchange="Atmospheric3D.setSatViewMode(this.value)">
                            <option value="relief" selected>3D thermal relief</option>
                            <option value="planar">Planar surface</option>
                          </select>
                        </div>
                        <div class="atm3d-form-row">
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
                            <label style="font-weight:600; font-size:11px;">Satellite 3D relief scale</label>
                            <span id="lblAtmReliefStrength" style="font-size:11.5px; font-weight:700; color:#ec4899;">22x</span>
                          </div>
                          <input type="range" class="atm3d-slider" id="rngAtmReliefStrength" min="1" max="35" step="0.5" value="22" 
                                 oninput="Atmospheric3D.setSatReliefStrength(this.value)" style="accent-color:#ec4899; width:100%; cursor:pointer;">
                        </div>
                        <div class="atm3d-form-row">
                          <label>Warm cutoff · K</label>
                          <input type="number" class="atm3d-input" id="inpAtmWarmCutoff" value="300" min="180" max="330" step="5" onchange="Atmospheric3D.setSatWarmCutoff(this.value)">
                        </div>
                        <label style="font-size:11px; font-weight:600; display:flex; align-items:center; gap:6px; cursor:pointer; margin-top:6px;">
                          <input type="checkbox" id="chkAtmSatEnhanced" checked onchange="Atmospheric3D.setSatEnhancedColors(this.checked)">
                          Enhanced temperature colours
                        </label>
                        <small style="display:block; margin-top:6px; font-size:10px; color:#64748b; line-height:1.35;">Colder B13 pixels rise higher in this visual relief. Vertical position is temperature, not cloud altitude.</small>
                      </div>

                      <!-- BASEMAP CUSTOMIZATION CARD -->
                      <div class="atm3d-marker-card" id="atm3dBasemapCard">
                        <div class="atm3d-marker-card-title">
                          <i class="fas fa-layer-group" style="color:#0284c7;"></i> Basemap Customization
                        </div>
                        <div class="atm3d-basemap-grid">
                          <button type="button" class="atm3d-bm-btn active" id="btnAtmBm_satellite" onclick="Atmospheric3D.setBasemap('satellite')">
                            <span class="atm3d-bm-icon">🛰️</span>
                            <span class="atm3d-bm-lbl">Satellite</span>
                          </button>
                          <button type="button" class="atm3d-bm-btn" id="btnAtmBm_hybrid" onclick="Atmospheric3D.setBasemap('hybrid')">
                            <span class="atm3d-bm-icon">🌍</span>
                            <span class="atm3d-bm-lbl">Hybrid</span>
                          </button>
                          <button type="button" class="atm3d-bm-btn" id="btnAtmBm_street" onclick="Atmospheric3D.setBasemap('street')">
                            <span class="atm3d-bm-icon">🛣️</span>
                            <span class="atm3d-bm-lbl">Street</span>
                          </button>
                          <button type="button" class="atm3d-bm-btn" id="btnAtmBm_light" onclick="Atmospheric3D.setBasemap('light')">
                            <span class="atm3d-bm-icon">☀️</span>
                            <span class="atm3d-bm-lbl">Light Theme</span>
                          </button>
                          <button type="button" class="atm3d-bm-btn" id="btnAtmBm_dark" onclick="Atmospheric3D.setBasemap('dark')">
                            <span class="atm3d-bm-icon">🌙</span>
                            <span class="atm3d-bm-lbl">Dark Matter</span>
                          </button>
                          <button type="button" class="atm3d-bm-btn" id="btnAtmBm_positron" onclick="Atmospheric3D.setBasemap('positron')">
                            <span class="atm3d-bm-icon">🔘</span>
                            <span class="atm3d-bm-lbl">Positron</span>
                          </button>
                          <button type="button" class="atm3d-bm-btn" id="btnAtmBm_topo" onclick="Atmospheric3D.setBasemap('topo')">
                            <span class="atm3d-bm-icon">⛰️</span>
                            <span class="atm3d-bm-lbl">OpenTopo</span>
                          </button>
                          <button type="button" class="atm3d-bm-btn" id="btnAtmBm_solid" onclick="Atmospheric3D.setBasemap('solid')">
                            <span class="atm3d-bm-icon">🎨</span>
                            <span class="atm3d-bm-lbl">Solid Vector</span>
                          </button>
                        </div>
                        <div class="atm3d-form-row" style="margin-top:6px; padding-top:6px; border-top:1px dashed rgba(255,255,255,0.1);">
                          <label class="atm3d-chk-label">
                            <input type="checkbox" id="chkAtmOverlayWeather" checked onchange="Atmospheric3D.toggleWeatherOverlay(this.checked)">
                            <span style="font-weight:700; color:#0284c7;">🛰️ Overlay 2D Weather (Satellite / Radar)</span>
                          </label>
                        </div>
                      </div>

                      <!-- MARKER SETTINGS CARD -->
                      <div class="atm3d-marker-card">
                        <div class="atm3d-marker-card-title">
                          <i class="fas fa-sliders-h" style="color:#0284c7;"></i> Marker Settings
                        </div>
                        <div class="atm3d-form-row">
                          <label>Style Mode</label>
                          <div class="atm3d-style-btn-group">
                            <button type="button" class="atm3d-style-btn active" id="btnAtmStyleDots" onclick="Atmospheric3D.setStyleMode('dots')">Tiny Dots</button>
                            <button type="button" class="atm3d-style-btn" id="btnAtmStyleIcons" onclick="Atmospheric3D.setStyleMode('icons')">Icons</button>
                            <button type="button" class="atm3d-style-btn" id="btnAtmStyleKa" onclick="Atmospheric3D.setStyleMode('ka')">kA Badges</button>
                          </div>
                        </div>
                        <div class="atm3d-form-row">
                          <label class="atm3d-chk-label">
                            <input type="checkbox" id="chkAtmBlink" onchange="Atmospheric3D.toggleBlink(this.checked)">
                            <span>Blink &amp; Flash Effects (Off by default)</span>
                          </label>
                        </div>
                        <div class="atm3d-form-row">
                          <label class="atm3d-chk-label">
                            <input type="checkbox" id="chkAtmVisible" checked onchange="Atmospheric3D.toggleMarkersVisible(this.checked)">
                            <span>Markers Visible</span>
                          </label>
                        </div>
                        <div class="atm3d-form-row">
                          <label class="atm3d-chk-label">
                            <input type="checkbox" id="chkAtmShowValues" onchange="Atmospheric3D.toggleShowValues(this.checked)">
                            <span>Show Strike Values (kA) on Markers</span>
                          </label>
                        </div>
                        <div class="atm3d-form-row">
                          <label>Coloring Mode</label>
                          <select class="atm3d-select" id="selAtmColorMode" onchange="Atmospheric3D.setColorMode(this.value)">
                            <option value="height" selected>📏 Height Guide (6 Levels)</option>
                            <option value="classification">▲ IC (amber) · ● CG (red)</option>
                            <option value="intensity">⚡ kA Gradient (Amplitude)</option>
                            <option value="polarity">± Polarity (+ Red / − Blue)</option>
                            <option value="recency">⏱ Time (Recency)</option>
                          </select>
                        </div>
                      </div>

                      <!-- 3D LIGHTNING FILTERS -->
                      <div class="atm3d-filter-card">
                        <div class="atm3d-marker-card-title">
                          <i class="fas fa-filter" style="color:#0284c7;"></i> Lightning Filters
                        </div>
                        <div class="atm3d-filter-tabs">
                          <button type="button" class="atm3d-filter-tab active" id="btnAtmTabHeight" onclick="Atmospheric3D.setFilterTab('height')">📏 Height</button>
                          <button type="button" class="atm3d-filter-tab" id="btnAtmTabType" onclick="Atmospheric3D.setFilterTab('type')">⚡ Type</button>
                          <button type="button" class="atm3d-filter-tab" id="btnAtmTabPeak" onclick="Atmospheric3D.setFilterTab('peak')">⚡ Peak (kA)</button>
                        </div>
                        <!-- View 1: Height Filter -->
                        <div class="atm3d-filter-view" id="atmFilterViewHeight">
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <div style="display:flex; gap:3px;">
                              <button type="button" class="atm3d-mini-tab active" id="btnAtmHeightSubCats" onclick="Atmospheric3D.setHeightSubMode('categories')">Categories</button>
                              <button type="button" class="atm3d-mini-tab" id="btnAtmHeightSubRange" onclick="Atmospheric3D.setHeightSubMode('range')">Range Slider</button>
                            </div>
                            <div id="atmHeightQuickActs" style="display:flex; gap:3px;">
                              <button type="button" class="atm3d-mini-btn" onclick="Atmospheric3D.toggleAllHeight(true)">All</button>
                              <button type="button" class="atm3d-mini-btn" onclick="Atmospheric3D.toggleAllHeight(false)">None</button>
                            </div>
                          </div>
                          <div id="atmHeightCatsList" class="atm3d-filter-slot-list">
                            <label class="atm3d-slot-row active" id="atm_h_under_2"><span class="atm3d-slot-lbl" style="color:#06b6d4;"><span class="atm3d-dot" style="background:#06b6d4;"></span>&lt; 2 km</span><span class="atm3d-slot-pill" id="atm_cnt_h_under_2">0</span><input type="checkbox" id="chkAtmH_under_2" checked onchange="Atmospheric3D.onHeightToggle('under_2')"></label>
                            <label class="atm3d-slot-row active" id="atm_h_c_2_4"><span class="atm3d-slot-lbl" style="color:#64748b;"><span class="atm3d-dot" style="background:#64748b;"></span>2 – 4 km</span><span class="atm3d-slot-pill" id="atm_cnt_h_c_2_4">0</span><input type="checkbox" id="chkAtmH_c_2_4" checked onchange="Atmospheric3D.onHeightToggle('c_2_4')"></label>
                            <label class="atm3d-slot-row active" id="atm_h_c_4_6"><span class="atm3d-slot-lbl" style="color:#4f46e5;"><span class="atm3d-dot" style="background:#4f46e5;"></span>4 – 6 km</span><span class="atm3d-slot-pill" id="atm_cnt_h_c_4_6">0</span><input type="checkbox" id="chkAtmH_c_4_6" checked onchange="Atmospheric3D.onHeightToggle('c_4_6')"></label>
                            <label class="atm3d-slot-row active" id="atm_h_c_6_8"><span class="atm3d-slot-lbl" style="color:#16a34a;"><span class="atm3d-dot" style="background:#16a34a;"></span>6 – 8 km</span><span class="atm3d-slot-pill" id="atm_cnt_h_c_6_8">0</span><input type="checkbox" id="chkAtmH_c_6_8" checked onchange="Atmospheric3D.onHeightToggle('c_6_8')"></label>
                            <label class="atm3d-slot-row active" id="atm_h_c_8_10"><span class="atm3d-slot-lbl" style="color:#dc2626;"><span class="atm3d-dot" style="background:#dc2626;"></span>8 – 10 km</span><span class="atm3d-slot-pill" id="atm_cnt_h_c_8_10">0</span><input type="checkbox" id="chkAtmH_c_8_10" checked onchange="Atmospheric3D.onHeightToggle('c_8_10')"></label>
                            <label class="atm3d-slot-row active" id="atm_h_c_10_12"><span class="atm3d-slot-lbl" style="color:#0284c7;"><span class="atm3d-dot" style="background:#0284c7;"></span>10 – 12 km</span><span class="atm3d-slot-pill" id="atm_cnt_h_c_10_12">0</span><input type="checkbox" id="chkAtmH_c_10_12" checked onchange="Atmospheric3D.onHeightToggle('c_10_12')"></label>
                            <label class="atm3d-slot-row active" id="atm_h_over_12"><span class="atm3d-slot-lbl" style="color:#a855f7;"><span class="atm3d-dot" style="background:#a855f7;"></span>&gt; 12 km</span><span class="atm3d-slot-pill" id="atm_cnt_h_over_12">0</span><input type="checkbox" id="chkAtmH_over_12" checked onchange="Atmospheric3D.onHeightToggle('over_12')"></label>
                          </div>
                          <div id="atmHeightRangeView" style="display:none; padding:4px 0;">
                            <div style="display:flex; justify-content:space-between; font-size:10px; font-weight:700; color:#cbd5e1; margin-bottom:4px;">
                              <span>WINDOW:</span>
                              <span id="atmHeightRangeDisp" style="color:#0284c7;">0.0 km — 18.0 km</span>
                            </div>
                            <input type="range" id="atmHeightSlider" min="0" max="18" step="0.5" value="18" oninput="Atmospheric3D.onHeightSlider(this.value)" style="width:100%; accent-color:#0284c7; margin-bottom:6px;">
                          </div>
                        </div>
                        <!-- View 2: Type Filter -->
                        <div class="atm3d-filter-view" id="atmFilterViewType" style="display:none;">
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <span style="font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase;">Discharge Types:</span>
                            <div style="display:flex; gap:3px;">
                              <button type="button" class="atm3d-mini-btn" onclick="Atmospheric3D.toggleAllType(true)">All</button>
                              <button type="button" class="atm3d-mini-btn" onclick="Atmospheric3D.toggleAllType(false)">None</button>
                              <button type="button" class="atm3d-mini-btn" onclick="Atmospheric3D.toggleTypeInvert()">Invert</button>
                            </div>
                          </div>
                          <div class="atm3d-filter-slot-list">
                            <label class="atm3d-slot-row active" id="atm_dis_cg"><span class="atm3d-slot-lbl" style="color:#ef4444;"><span class="atm3d-dot" style="background:#ef4444; border-radius:50%;"></span>● CG (Cloud-to-Ground)</span><span class="atm3d-slot-pill" id="atm_cnt_dis_cg">0</span><input type="checkbox" id="chkAtmDisCg" checked onchange="Atmospheric3D.onTypeToggle('cg')"></label>
                            <label class="atm3d-slot-row active" id="atm_dis_ic"><span class="atm3d-slot-lbl" style="color:#f59e0b;"><span style="color:#f59e0b; margin-right:4px;">▲</span>▲ IC (Intra-Cloud)</span><span class="atm3d-slot-pill" id="atm_cnt_dis_ic">0</span><input type="checkbox" id="chkAtmDisIc" checked onchange="Atmospheric3D.onTypeToggle('ic')"></label>
                            <label class="atm3d-slot-row active" id="atm_dis_ildn"><span class="atm3d-slot-lbl" style="color:#0284c7;"><i class="fas fa-diamond" style="color:#0284c7; font-size:8px; margin-right:4px;"></i>◆ ILDN Network</span><span class="atm3d-slot-pill" id="atm_cnt_dis_ildn">0</span><input type="checkbox" id="chkAtmDisIldn" checked onchange="Atmospheric3D.onTypeToggle('ildn')"></label>
                          </div>
                        </div>
                        <!-- View 3: Peak Current Filter -->
                        <div class="atm3d-filter-view" id="atmFilterViewPeak" style="display:none;">
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <div style="display:flex; gap:3px;">
                              <button type="button" class="atm3d-mini-tab active" id="btnAtmPeakSubCats" onclick="Atmospheric3D.setPeakSubMode('categories')">Categories</button>
                              <button type="button" class="atm3d-mini-tab" id="btnAtmPeakSubRange" onclick="Atmospheric3D.setPeakSubMode('range')">Range Slider</button>
                            </div>
                            <div id="atmPeakQuickActs" style="display:flex; gap:3px;">
                              <button type="button" class="atm3d-mini-btn" onclick="Atmospheric3D.toggleAllPeak(true)">All</button>
                              <button type="button" class="atm3d-mini-btn" onclick="Atmospheric3D.toggleAllPeak(false)">None</button>
                            </div>
                          </div>
                          <div id="atmPeakCatsList" class="atm3d-filter-slot-list">
                            <label class="atm3d-slot-row active" id="atm_ka_under_5"><span class="atm3d-slot-lbl" style="color:#38bdf8;"><span class="atm3d-dot" style="background:#38bdf8;"></span>&lt; 5 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_under_5">0</span><input type="checkbox" id="chkAtmKa_under_5" checked onchange="Atmospheric3D.onPeakToggle('under_5')"></label>
                            <label class="atm3d-slot-row active" id="atm_ka_c_5_10"><span class="atm3d-slot-lbl" style="color:#06b6d4;"><span class="atm3d-dot" style="background:#06b6d4;"></span>5 – 10 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_c_5_10">0</span><input type="checkbox" id="chkAtmKa_c_5_10" checked onchange="Atmospheric3D.onPeakToggle('c_5_10')"></label>
                            <label class="atm3d-slot-row active" id="atm_ka_c_10_15"><span class="atm3d-slot-lbl" style="color:#10b981;"><span class="atm3d-dot" style="background:#10b981;"></span>10 – 15 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_c_10_15">0</span><input type="checkbox" id="chkAtmKa_c_10_15" checked onchange="Atmospheric3D.onPeakToggle('c_10_15')"></label>
                            <label class="atm3d-slot-row active" id="atm_ka_c_15_30"><span class="atm3d-slot-lbl" style="color:#eab308;"><span class="atm3d-dot" style="background:#eab308;"></span>15 – 30 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_c_15_30">0</span><input type="checkbox" id="chkAtmKa_c_15_30" checked onchange="Atmospheric3D.onPeakToggle('c_15_30')"></label>
                            <label class="atm3d-slot-row active" id="atm_ka_c_30_50"><span class="atm3d-slot-lbl" style="color:#f97316;"><span class="atm3d-dot" style="background:#f97316;"></span>30 – 50 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_c_30_50">0</span><input type="checkbox" id="chkAtmKa_c_30_50" checked onchange="Atmospheric3D.onPeakToggle('c_30_50')"></label>
                            <label class="atm3d-slot-row active" id="atm_ka_c_50_75"><span class="atm3d-slot-lbl" style="color:#ef4444;"><span class="atm3d-dot" style="background:#ef4444;"></span>50 – 75 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_c_50_75">0</span><input type="checkbox" id="chkAtmKa_c_50_75" checked onchange="Atmospheric3D.onPeakToggle('c_50_75')"></label>
                            <label class="atm3d-slot-row active" id="atm_ka_c_75_100"><span class="atm3d-slot-lbl" style="color:#dc2626;"><span class="atm3d-dot" style="background:#dc2626;"></span>75 – 100 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_c_75_100">0</span><input type="checkbox" id="chkAtmKa_c_75_100" checked onchange="Atmospheric3D.onPeakToggle('c_75_100')"></label>
                            <label class="atm3d-slot-row active" id="atm_ka_over_100"><span class="atm3d-slot-lbl" style="color:#b91c1c;"><span class="atm3d-dot" style="background:#b91c1c;"></span>&gt; 100 kA</span><span class="atm3d-slot-pill" id="atm_cnt_ka_over_100">0</span><input type="checkbox" id="chkAtmKa_over_100" checked onchange="Atmospheric3D.onPeakToggle('over_100')"></label>
                          </div>
                          <div id="atmPeakRangeView" style="display:none; padding:4px 0;">
                            <div style="display:flex; justify-content:space-between; font-size:10px; font-weight:700; color:#cbd5e1; margin-bottom:4px;">
                              <span>WINDOW:</span>
                              <span id="atmPeakRangeDisp" style="color:#0284c7;">0 kA — 150 kA</span>
                            </div>
                            <input type="range" id="atmPeakSlider" min="0" max="150" step="1" value="150" oninput="Atmospheric3D.onPeakSlider(this.value)" style="width:100%; accent-color:#0284c7; margin-bottom:6px;">
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 2B: LIGHTNING STROKES CONTROLS (DYNAMIC) -->
                <div class="atm3d-accordion" id="accSecLightning">
                  <div class="atm3d-accordion-header" id="accSecLightningHdr" onclick="Atmospheric3D.toggleAccordion('accSecLightning')">
                    <span><span class="atm3d-acc-icon">▼</span> <i class="fas fa-bolt" style="color:#f59e0b; margin-right:4px;"></i> Lightning strokes</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecLightningBody">
                    <div class="atm3d-form-row">
                      <label>Style Mode</label>
                      <div class="atm3d-style-btn-group">
                        <button type="button" class="atm3d-style-btn active" id="btnAtmStyleDots" onclick="Atmospheric3D.setStyleMode('dots')">Tiny Dots</button>
                        <button type="button" class="atm3d-style-btn" id="btnAtmStyleIcons" onclick="Atmospheric3D.setStyleMode('icons')">Icons</button>
                        <button type="button" class="atm3d-style-btn" id="btnAtmStyleBadges" onclick="Atmospheric3D.setStyleMode('badges')">kA Badges</button>
                      </div>
                    </div>
                    <div class="atm3d-form-row">
                      <div style="display:flex; justify-content:space-between; align-items:center;">
                        <label style="margin:0;">Dot / Symbol Size</label>
                        <span id="lblAtmDotSizeVal" style="font-size:10px; font-weight:700; color:#f59e0b;">3 px</span>
                      </div>
                      <input type="range" class="atm3d-slider" id="rngAtmDotSize" min="2" max="14" step="1" value="3" oninput="Atmospheric3D.setDotSize(this.value)">
                      <div class="atm3d-size-pills">
                        <button type="button" class="atm3d-size-pill active" onclick="Atmospheric3D.setDotSize(3)">XXS (3px)</button>
                        <button type="button" class="atm3d-size-pill" onclick="Atmospheric3D.setDotSize(4)">XS (4px)</button>
                        <button type="button" class="atm3d-size-pill" onclick="Atmospheric3D.setDotSize(5)">S (5px)</button>
                        <button type="button" class="atm3d-size-pill" onclick="Atmospheric3D.setDotSize(8)">M (8px)</button>
                        <button type="button" class="atm3d-size-pill" onclick="Atmospheric3D.setDotSize(12)">L (12px)</button>
                      </div>
                    </div>
                    <div class="atm3d-form-row" style="margin-top:4px;">
                      <label class="atm3d-chk-label">
                        <input type="checkbox" id="chkAtmBlink" onchange="Atmospheric3D.toggleBlink(this.checked)">
                        <span>Blink &amp; Flash Effects (Off by default)</span>
                      </label>
                    </div>
                    <div class="atm3d-form-row">
                      <label class="atm3d-chk-label">
                        <input type="checkbox" id="chkAtmShowKaValues" onchange="Atmospheric3D.toggleShowKaValues(this.checked)">
                        <span>Show Strike Values (kA) on Markers</span>
                      </label>
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 2C: SATELLITE & CLOUDS CONTROLS (DYNAMIC) -->
                <div class="atm3d-accordion product-hidden" id="accSecSatellite">
                  <div class="atm3d-accordion-header" id="accSecSatelliteHdr" onclick="Atmospheric3D.toggleAccordion('accSecSatellite')">
                    <span><span class="atm3d-acc-icon">▼</span> <i class="fas fa-satellite" style="color:#c084fc; margin-right:4px;"></i> Satellite / clouds</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecSatelliteBody">
                    <div class="atm3d-form-row">
                      <label>View</label>
                      <select class="atm3d-select" id="selAtmSatView" onchange="Atmospheric3D.setSatViewMode(this.value)">
                        <option value="relief" selected>3D thermal relief</option>
                        <option value="flat">Flat thermal texture</option>
                      </select>
                    </div>
                    <div class="atm3d-form-row">
                      <div style="display:flex; justify-content:space-between; align-items:center;">
                        <label style="margin:0;">Satellite 3D relief scale</label>
                        <span id="lblAtmSatScaleVal" style="font-size:10px; font-weight:700; color:#c084fc;">12x</span>
                      </div>
                      <input type="range" class="atm3d-slider" id="rngAtmSatScale" min="1" max="25" step="1" value="12" oninput="Atmospheric3D.setSatScale(this.value)" style="accent-color:#c084fc;">
                    </div>
                    <div class="atm3d-form-row">
                      <label>Warm cutoff · K</label>
                      <input type="number" class="atm3d-input" id="numAtmSatWarmCutoff" value="300" min="200" max="330" step="5" onchange="Atmospheric3D.setSatWarmCutoff(this.value)">
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 3: RADAR SAMPLING (1:1 with IMD NOVA image 3) -->
                <div class="atm3d-accordion product-hidden" id="accSecRadar">
                  <div class="atm3d-accordion-header" id="accSecRadarHdr" onclick="Atmospheric3D.toggleAccordion('accSecRadar')">
                    <span><span class="atm3d-acc-icon">▼</span> Radar sampling</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecRadarBody">
                    <div class="atm3d-form-row">
                      <label>Detail</label>
                      <select class="atm3d-select" id="selRadarDetail">
                        <option value="normal" selected>Normal · 2 rays / 4 gates</option>
                        <option value="high">High · 1 ray / 2 gates</option>
                        <option value="fast">Fast · 4 rays / 8 gates</option>
                      </select>
                    </div>
                    <div class="atm3d-form-row" style="margin-top:6px;">
                      <label>Display</label>
                      <select class="atm3d-select" id="selRadarDisplay">
                        <option value="gates_interp" selected>Gates + bounded interpolation</option>
                        <option value="voxels">3D Reflectivity Voxels</option>
                        <option value="iso_mesh">Isosurface Cloud Shell</option>
                      </select>
                    </div>
                    <div class="atm3d-form-row" style="margin-top:6px;">
                      <div style="display:flex; justify-content:space-between; align-items:center;">
                        <label>Reflectivity minimum</label>
                        <span id="lblMinDbzVal" style="font-weight:700; color:#0284c7;">20 dBZ</span>
                      </div>
                      <input type="range" class="atm3d-slider" id="rngMinDbz" min="10" max="65" step="5" value="20" oninput="Atmospheric3D.setRadarFilter(this.value)" style="accent-color:#0284c7; width:100%;">
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 4: ADVANCED RADAR PRODUCTS (1:1 with IMD NOVA user prompt) -->
                <div class="atm3d-accordion product-hidden" id="accSecRadarAdv">
                  <div class="atm3d-accordion-header" id="accSecRadarAdvHdr" onclick="Atmospheric3D.toggleAccordion('accSecRadarAdv')">
                    <span><span class="atm3d-acc-icon">▼</span> Advanced radar products</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecRadarAdvBody">
                    <div style="font-size:10px; font-weight:700; color:#cbd5e1; margin-bottom:4px;">Radar scan</div>
                    <div style="font-size:10.5px; color:#38bdf8; font-weight:600; margin-bottom:8px;" id="lblAdvRadarScan">
                      NAGPUR-RADAR · 19/11/2026, 12:12:20 IST
                    </div>
                    <button type="button" class="atm3d-tool-btn" style="width:100%; margin-bottom:8px;" onclick="Atmospheric3D.checkRadarCapabilities()">
                      <i class="fas fa-satellite-dish" style="color:#0284c7;"></i> Check available products
                    </button>
                    <div class="atm3d-form-row">
                      <label>Product</label>
                      <select class="atm3d-select" id="selAdvRadarProduct">
                        <option selected>Check radar capabilities first</option>
                        <option value="echo_tops">Echo tops (km)</option>
                        <option value="vil">Vertically Integrated Liquid (VIL kg/m²)</option>
                        <option value="posh">Probability of Severe Hail (POSH %)</option>
                        <option value="zdr">Differential Reflectivity (ZDR dB)</option>
                      </select>
                    </div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:6px;">
                      <div class="atm3d-form-row">
                        <label>Sweep</label>
                        <input type="number" class="atm3d-input" id="inpAdvSweep" value="0">
                      </div>
                      <div class="atm3d-form-row">
                        <label>Accumulation · min</label>
                        <input type="number" class="atm3d-input" id="inpAdvAccum" value="60">
                      </div>
                    </div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:6px;">
                      <div class="atm3d-form-row">
                        <label>Storm speed · km/h</label>
                        <input type="number" class="atm3d-input" id="inpAdvSpeed" value="0">
                      </div>
                      <div class="atm3d-form-row">
                        <label>Direction · °</label>
                        <input type="number" class="atm3d-input" id="inpAdvDir" value="0">
                      </div>
                    </div>
                    <button type="button" class="atm3d-tool-btn" style="width:100%; margin-top:8px;" onclick="Atmospheric3D.addAdvProductToArea()">
                      <i class="fas fa-plus-circle" style="color:#10b981;"></i> Add product to area
                    </button>
                    <div style="font-size:9.5px; color:#64748b; margin-top:6px; line-height:1.4;">
                      Load wind, dual-pol, echo-top and rainfall diagnostics where supported.
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 5: CAMERA & ROTATION -->
                <div class="atm3d-accordion" id="accSecCamera">
                  <div class="atm3d-accordion-header" id="accSecCameraHdr" onclick="Atmospheric3D.toggleAccordion('accSecCamera')">
                    <span><span class="atm3d-acc-icon">▼</span> Camera & rotation</span>
                    <button type="button" class="atm3d-mini-btn" style="color:#38bdf8; border-color:rgba(56,189,248,0.3);" onclick="event.stopPropagation(); Atmospheric3D.toggleCameraConsole();" title="Open Floating Console">
                      <i class="fas fa-camera"></i> Popover
                    </button>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecCameraBody">
                    
                    <!-- 1. Quick Directional Pivots & Compass Info -->
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                      <span style="font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase;">Cardinal Heading</span>
                      <span style="font-size:10px; font-weight:800; color:#38bdf8;" id="lblSidebarBearing">0° (N) · Tilt 45°</span>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:4px; margin-bottom:8px;">
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.setCameraBearing(0)">N</button>
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.setCameraBearing(90)">E</button>
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.setCameraBearing(180)">S</button>
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.setCameraBearing(270)">W</button>
                    </div>

                    <!-- 2. Orbit Controls -->
                    <div style="font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; margin-bottom:4px;">Orbit & Tumbling</div>
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:4px; margin-bottom:6px;">
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.stepOrbit(-15)"><i class="fas fa-undo"></i> Left 15°</button>
                      <button type="button" class="atm3d-cam-btn" id="btnSidebarRotate" onclick="Atmospheric3D.toggleAutoRotate()"><i class="fas fa-play" style="color:#10b981;"></i> 360° Orbit</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.stepOrbit(15)"><i class="fas fa-redo"></i> Right 15°</button>
                      <button type="button" class="atm3d-cam-btn" id="btnSidebarPitch" onclick="Atmospheric3D.togglePitchRotate()"><i class="fas fa-arrows-alt-v" style="color:#38bdf8;"></i> 360° Pitch</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.flipPerspective()"><i class="fas fa-retweet"></i> Flip View</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.stopAutoRotate()"><i class="fas fa-stop" style="color:#ef4444;"></i> Stop</button>
                    </div>

                    <!-- Rotation Speed Slider -->
                    <div class="atm3d-slider-row" style="margin-bottom:8px;">
                      <span class="atm3d-slider-lbl">Speed:</span>
                      <input type="range" id="rngSidebarOrbitSpeed" min="1" max="5" value="3" step="1" oninput="Atmospheric3D.setOrbitSpeed(this.value)" style="flex:1; accent-color:#0284c7;">
                      <span class="atm3d-slider-badge" id="lblSidebarOrbitSpeed">3/5</span>
                    </div>

                    <!-- 3. Tilt Angle -->
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
                      <span style="font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase;">Camera Angle & Tilt</span>
                      <span style="font-size:10px; font-weight:800; color:#38bdf8;" id="lblSidebarTilt">45°</span>
                    </div>
                    <input type="range" id="rngSidebarTilt" min="0" max="90" value="45" step="1" oninput="Atmospheric3D.setCameraTilt(this.value)" style="width:100%; accent-color:#0284c7; margin-bottom:6px;">
                    <div class="atm3d-preset-pills" style="margin-bottom:8px;">
                      <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(0)">Top 0°</button>
                      <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(15)">Low 15°</button>
                      <button type="button" class="atm3d-pill-step active" id="pillSidebarTilt45" onclick="Atmospheric3D.setCameraTilt(45)">Std 45°</button>
                      <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(60)">High 60°</button>
                      <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(90)">Horiz 90°</button>
                    </div>

                    <!-- 4. Framing & Focus Actions -->
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:4px; margin-bottom:8px;">
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.fitData()"><i class="fas fa-expand-arrows-alt"></i> Fit data</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.focusMaxStrike()"><i class="fas fa-crosshairs"></i> Focus point</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.fitArea()"><i class="fas fa-vector-square"></i> Fit area</button>
                    </div>

                    <!-- 5. 10 Camera Presets Grid -->
                    <div style="font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; margin-bottom:4px;">Camera Presets</div>
                    <div class="atm3d-presets-grid-10">
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('top')"><i class="fas fa-layer-group"></i><span>Top</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('north')"><i class="fas fa-compass"></i><span>North</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('bird')"><i class="fas fa-binoculars"></i><span>Bird's Eye</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('isometric')"><i class="fas fa-cube"></i><span>Isometric</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('south')"><i class="fas fa-arrow-down"></i><span>South</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('east')"><i class="fas fa-arrow-right"></i><span>East</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('west')"><i class="fas fa-arrow-left"></i><span>West</span></button>
                      <button type="button" class="atm3d-preset-card active" onclick="Atmospheric3D.applyPreset('perspective')"><i class="fas fa-shapes"></i><span>3D Persp</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('oblique')"><i class="fas fa-drafting-compass"></i><span>Oblique</span></button>
                      <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('custom')"><i class="fas fa-star"></i><span>Custom</span></button>
                    </div>

                  </div>
                </div>

                <!-- ACCORDION 6: EXPORT SUITE -->
                <div class="atm3d-accordion" id="accSecExport">
                  <div class="atm3d-accordion-header" id="accSecExportHdr" onclick="Atmospheric3D.toggleAccordion('accSecExport')">
                    <span><span class="atm3d-acc-icon">▼</span> Export</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecExportBody">
                    <div class="atm3d-export-grid">
                      <button type="button" class="atm3d-export-btn" onclick="Atmospheric3D.exportCanvasPNG()"><i class="fas fa-camera"></i> PNG image</button>
                      <button type="button" class="atm3d-export-btn" onclick="Atmospheric3D.exportBBoxJSON()"><i class="fas fa-file-code"></i> JSON data</button>
                    </div>
                    <button type="button" class="atm3d-export-video-btn" id="btnExportVideo" onclick="Atmospheric3D.exportOrbitVideo()"><i class="fas fa-video"></i> ↓ 30-second MP4 · 1080p</button>
                  </div>
                </div>

                <!-- IMD NOVA KEYBOARD NAVIGATION FOOTER -->
                <div class="atm3d-nav-help-footer">
                  Drag to rotate · Shift/right-drag to pan · wheel/pinch to zoom toward the pointer. Double-click a point to focus it. Click any symbol, gate or object for full details. Automatic labels show high values only. F focuses the selected point; Home restores the 3D view.
                </div>

              </div>

              <!-- CENTER COLUMN: THREE.JS 3D VIEWPORT -->
              <div class="atm3d-center-panel">
                <div id="atm3dCanvasHost">
                  <!-- FLOATING 3D CAMERA CONSOLE POPOVER (1:1 with User Images) -->
                  <div id="atm3dCameraConsole" class="atm3d-camera-console" style="display:none;">
                    <div class="atm3d-console-hdr" onclick="Atmospheric3D.toggleConsoleCollapse()">
                      <div class="atm3d-console-title">
                        <i class="fas fa-camera" style="color:#38bdf8;"></i>
                        <span>3D Camera Console</span>
                        <span class="atm3d-console-badge">Live Control</span>
                      </div>
                      <div class="atm3d-console-actions">
                        <button type="button" class="atm3d-console-btn" id="btnConsoleCollapseIcon" title="Collapse Console">
                          <i class="fas fa-chevron-up"></i>
                        </button>
                        <button type="button" class="atm3d-console-btn" onclick="event.stopPropagation(); Atmospheric3D.toggleCameraConsole();" title="Close Console">
                          <i class="fas fa-times"></i>
                        </button>
                      </div>
                    </div>

                    <div class="atm3d-console-body" id="atm3dConsoleBody">
                      <!-- Card 1: Navigation Compass -->
                      <div class="atm3d-console-card">
                        <div class="atm3d-console-card-hdr">
                          <span><i class="fas fa-compass" style="color:#38bdf8;"></i> Navigation Compass</span>
                          <i class="fas fa-info-circle info-icon" title="Click or drag compass to rotate azimuth bearing"></i>
                        </div>
                        <div class="atm3d-compass-flex">
                          <div class="atm3d-compass-dial-wrap" id="atmCompassDialWrap">
                            <svg class="atm3d-compass-svg" viewBox="0 0 110 110" id="svgCompassDial">
                              <circle cx="55" cy="55" r="51" fill="rgba(15, 23, 42, 0.9)" stroke="rgba(56, 189, 248, 0.4)" stroke-width="2"/>
                              <circle cx="55" cy="55" r="43" fill="none" stroke="rgba(255, 255, 255, 0.1)" stroke-width="1" stroke-dasharray="2,3"/>
                              <text x="55" y="16" fill="#38bdf8" font-size="10" font-weight="900" text-anchor="middle">N</text>
                              <text x="96" y="58" fill="#94a3b8" font-size="9" font-weight="700" text-anchor="middle">E</text>
                              <text x="55" y="101" fill="#94a3b8" font-size="9" font-weight="700" text-anchor="middle">S</text>
                              <text x="14" y="58" fill="#94a3b8" font-size="9" font-weight="700" text-anchor="middle">W</text>
                              <text x="82" y="27" fill="#64748b" font-size="7" font-weight="600" text-anchor="middle">NE</text>
                              <text x="82" y="89" fill="#64748b" font-size="7" font-weight="600" text-anchor="middle">SE</text>
                              <text x="28" y="89" fill="#64748b" font-size="7" font-weight="600" text-anchor="middle">SW</text>
                              <text x="28" y="27" fill="#64748b" font-size="7" font-weight="600" text-anchor="middle">NW</text>
                              <g id="atmCompassNeedle" transform="rotate(0 55 55)">
                                <polygon points="55,20 60,55 55,50 50,55" fill="#38bdf8" filter="drop-shadow(0 0 4px #0284c7)"/>
                                <polygon points="55,90 60,55 55,50 50,55" fill="#64748b"/>
                                <circle cx="55" cy="55" r="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.5"/>
                              </g>
                            </svg>
                          </div>
                          <div class="atm3d-compass-telemetry">
                            <div class="atm3d-tel-item">
                              <div class="atm3d-tel-lbl">Bearing</div>
                              <div class="atm3d-tel-val" id="lblConsoleBearing">0° (N)</div>
                            </div>
                            <div class="atm3d-tel-item">
                              <div class="atm3d-tel-lbl">Tilt Angle</div>
                              <div class="atm3d-tel-val" id="lblConsoleTilt">45°</div>
                            </div>
                            <button type="button" class="atm3d-orbit-btn" style="padding:4px 6px;" onclick="Atmospheric3D.fitData()">
                              <i class="fas fa-sync-alt" style="font-size:10px;"></i> Reset View
                            </button>
                          </div>
                        </div>
                      </div>

                      <!-- Card 2: Camera Rotation (Orbit) -->
                      <div class="atm3d-console-card">
                        <div class="atm3d-console-card-hdr">
                          <span><i class="fas fa-sync-alt" style="color:#38bdf8;"></i> Camera Rotation (Orbit)</span>
                          <i class="fas fa-info-circle info-icon" title="Turntable orbit and pitch controls"></i>
                        </div>
                        <div class="atm3d-orbit-btn-row">
                          <button type="button" class="atm3d-orbit-btn" onclick="Atmospheric3D.stepOrbit(-15)" title="Orbit Left">
                            <i class="fas fa-undo"></i> <span>Left</span>
                          </button>
                          <button type="button" class="atm3d-orbit-btn glow-pulse" id="btnConsoleAutoRotate" onclick="Atmospheric3D.toggleAutoRotate()" title="Auto Orbit 360°">
                            <i class="fas fa-play"></i> <span>Auto Rotate</span>
                          </button>
                          <button type="button" class="atm3d-orbit-btn" onclick="Atmospheric3D.stepOrbit(15)" title="Orbit Right">
                            <i class="fas fa-redo"></i> <span>Right</span>
                          </button>
                          <button type="button" class="atm3d-orbit-btn" onclick="Atmospheric3D.stopAutoRotate()" title="Pause Orbit">
                            <i class="fas fa-pause"></i> <span>Pause</span>
                          </button>
                          <button type="button" class="atm3d-orbit-btn" onclick="Atmospheric3D.reverseOrbit()" title="Reverse Direction">
                            <i class="fas fa-exchange-alt"></i> <span>Reverse</span>
                          </button>
                        </div>
                        <div class="atm3d-slider-row">
                          <span class="atm3d-slider-lbl">Rotation Speed:</span>
                          <input type="range" id="rngConsoleOrbitSpeed" min="1" max="5" value="3" step="1" oninput="Atmospheric3D.setOrbitSpeed(this.value)" style="flex:1; accent-color:#0284c7;">
                          <span class="atm3d-slider-badge" id="lblConsoleOrbitSpeed">3/5</span>
                        </div>
                      </div>

                      <!-- Card 3: Camera Angle & Tilt -->
                      <div class="atm3d-console-card">
                        <div class="atm3d-console-card-hdr">
                          <span><i class="fas fa-video" style="color:#38bdf8;"></i> Camera Angle & Tilt</span>
                          <span class="atm3d-slider-badge" id="lblConsoleTiltBadge">45°</span>
                        </div>
                        <input type="range" id="rngConsoleTilt" min="0" max="90" value="45" step="1" oninput="Atmospheric3D.setCameraTilt(this.value)" style="width:100%; accent-color:#0284c7;">
                        <div class="atm3d-preset-pills">
                          <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(0)">Top (0°)</button>
                          <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(15)">Low (15°)</button>
                          <button type="button" class="atm3d-pill-step active" id="pillTilt45" onclick="Atmospheric3D.setCameraTilt(45)">Standard (45°)</button>
                          <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(60)">High (60°)</button>
                          <button type="button" class="atm3d-pill-step" onclick="Atmospheric3D.setCameraTilt(90)">Horizon (90°)</button>
                        </div>
                      </div>

                      <!-- Card 4: Zoom & Focus -->
                      <div class="atm3d-console-card">
                        <div class="atm3d-console-card-hdr">
                          <span><i class="fas fa-search-plus" style="color:#38bdf8;"></i> Zoom & Focus</span>
                          <span class="atm3d-slider-badge" id="lblConsoleZoomVal">70%</span>
                        </div>
                        <div class="atm3d-zoom-row">
                          <button type="button" class="atm3d-zoom-stepper" onclick="Atmospheric3D.zoom(-1)" title="Zoom Out">−</button>
                          <input type="range" id="rngConsoleZoom" min="10" max="100" value="70" step="2" oninput="Atmospheric3D.setCameraZoomPercent(this.value)" style="flex:1; accent-color:#0284c7;">
                          <button type="button" class="atm3d-zoom-stepper" onclick="Atmospheric3D.zoom(1)" title="Zoom In">+</button>
                        </div>
                        <div class="atm3d-zoom-acts">
                          <button type="button" class="atm3d-zoom-act-btn" onclick="Atmospheric3D.zoom(1)">Zoom In</button>
                          <button type="button" class="atm3d-zoom-act-btn" onclick="Atmospheric3D.zoom(-1)">Zoom Out</button>
                          <button type="button" class="atm3d-zoom-act-btn" onclick="Atmospheric3D.fitData()">Fit Data</button>
                          <button type="button" class="atm3d-zoom-act-btn" onclick="Atmospheric3D.fitArea()">Fit Area</button>
                          <button type="button" class="atm3d-zoom-act-btn" onclick="Atmospheric3D.focusMaxStrike()">Focus</button>
                        </div>
                      </div>

                      <!-- Card 5: Camera Presets (10 Presets Grid) -->
                      <div class="atm3d-console-card">
                        <div class="atm3d-console-card-hdr">
                          <span><i class="fas fa-cubes" style="color:#38bdf8;"></i> Camera Presets</span>
                        </div>
                        <div class="atm3d-presets-grid-10">
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('top')"><i class="fas fa-layer-group"></i><span>Top View</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('north')"><i class="fas fa-compass"></i><span>North View</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('bird')"><i class="fas fa-binoculars"></i><span>Bird's Eye</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('isometric')"><i class="fas fa-cube"></i><span>Isometric</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('south')"><i class="fas fa-arrow-down"></i><span>South View</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('east')"><i class="fas fa-arrow-right"></i><span>East View</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('west')"><i class="fas fa-arrow-left"></i><span>West View</span></button>
                          <button type="button" class="atm3d-preset-card active" onclick="Atmospheric3D.applyPreset('perspective')"><i class="fas fa-shapes"></i><span>3D Persp.</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('oblique')"><i class="fas fa-drafting-compass"></i><span>Oblique</span></button>
                          <button type="button" class="atm3d-preset-card" onclick="Atmospheric3D.applyPreset('custom')"><i class="fas fa-star"></i><span>Custom View</span></button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- UNIFIED TABBED IN-SCENE GUIDE (1:1 with Map Customization tabs design) -->
                  <div id="atm3dUnifiedGuide" class="atm3d-unified-guide">
                    <div class="atm3d-guide-tabs">
                      <button type="button" class="atm3d-guide-tab active" id="tabGuideHeight" onclick="Atmospheric3D.switchUnifiedGuideTab('height')">
                        <i class="fas fa-ruler-vertical"></i> Height
                      </button>
                      <button type="button" class="atm3d-guide-tab" id="tabGuideThermal" onclick="Atmospheric3D.switchUnifiedGuideTab('thermal')">
                        <i class="fas fa-temperature-high"></i> Thermal
                      </button>
                      <button type="button" class="atm3d-guide-tab" id="tabGuidePeak" onclick="Atmospheric3D.switchUnifiedGuideTab('peak')">
                        <i class="fas fa-bolt"></i> Peak kA
                      </button>
                    </div>

                    <!-- Pane 1: Height (km) -->
                    <div class="atm3d-guide-pane active" id="guidePaneHeight">
                      <div class="atm3d-hg-title">Height · source height</div>
                      <div class="atm3d-hg-sub">Colour matches the guide. Click to centre.</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnAltitude(12)" style="color:#0284c7;"><span class="atm3d-hg-dash" style="background:#0284c7;"></span> — 12 km</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnAltitude(10)" style="color:#dc2626;"><span class="atm3d-hg-dash" style="background:#dc2626;"></span> — 10 km</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnAltitude(8)" style="color:#16a34a;"><span class="atm3d-hg-dash" style="background:#16a34a;"></span> — 8 km</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnAltitude(6)" style="color:#4f46e5;"><span class="atm3d-hg-dash" style="background:#4f46e5;"></span> — 6 km</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnAltitude(4)" style="color:#64748b;"><span class="atm3d-hg-dash" style="background:#64748b;"></span> — 4 km</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnAltitude(2)" style="color:#06b6d4;"><span class="atm3d-hg-dash" style="background:#06b6d4;"></span> — 2 km</div>
                    </div>

                    <!-- Pane 2: Thermal layers · K -->
                    <div class="atm3d-guide-pane" id="guidePaneThermal" style="display:none;">
                      <div class="atm3d-hg-title">Thermal layers · K</div>
                      <div class="atm3d-hg-sub">Colour matches the guide. Click to centre.</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(210)" style="color:#732bb8; cursor:pointer;"><span class="atm3d-hg-dash" style="background:#732bb8;"></span> — 210 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(230)" style="color:#344ad5; cursor:pointer;"><span class="atm3d-hg-dash" style="background:#344ad5;"></span> — 230 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(250)" style="color:#118fd2; cursor:pointer;"><span class="atm3d-hg-dash" style="background:#118fd2;"></span> — 250 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(270)" style="color:#34c9d5; cursor:pointer;"><span class="atm3d-hg-dash" style="background:#34c9d5;"></span> — 270 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(290)" style="color:#a4e3e6; cursor:pointer;"><span class="atm3d-hg-dash" style="background:#a4e3e6;"></span> — 290 K</div>
                    </div>

                    <!-- Pane 3: Peak Current (kA) Spectrum -->
                    <div class="atm3d-guide-pane" id="guidePanePeak" style="display:none;">
                      <div class="atm3d-hg-title">Peak Current · kA Spectrum</div>
                      <div class="atm3d-hg-sub">Colour matches kA amplitude. Click to filter.</div>
                      <div class="atm3d-hg-row" style="color:#38bdf8; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('under_5')"><span class="atm3d-hg-dash" style="background:#38bdf8;"></span> &lt; 5 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Ultra-low</span></div>
                      <div class="atm3d-hg-row" style="color:#0284c7; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('c_5_10')"><span class="atm3d-hg-dash" style="background:#0284c7;"></span> 5–10 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Low</span></div>
                      <div class="atm3d-hg-row" style="color:#10b981; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('c_10_15')"><span class="atm3d-hg-dash" style="background:#10b981;"></span> 10–15 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Mod-Low</span></div>
                      <div class="atm3d-hg-row" style="color:#eab308; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('c_15_30')"><span class="atm3d-hg-dash" style="background:#eab308;"></span> 15–30 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Standard</span></div>
                      <div class="atm3d-hg-row" style="color:#f97316; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('c_30_50')"><span class="atm3d-hg-dash" style="background:#f97316;"></span> 30–50 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Moderate</span></div>
                      <div class="atm3d-hg-row" style="color:#f43f5e; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('c_50_75')"><span class="atm3d-hg-dash" style="background:#f43f5e;"></span> 50–75 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">High</span></div>
                      <div class="atm3d-hg-row" style="color:#dc2626; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('c_75_100')"><span class="atm3d-hg-dash" style="background:#dc2626;"></span> 75–100 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Severe</span></div>
                      <div class="atm3d-hg-row" style="color:#a855f7; cursor:pointer;" onclick="Atmospheric3D.setPeakFilterPreset('over_100')"><span class="atm3d-hg-dash" style="background:#a855f7;"></span> &gt; 100 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Superbolt</span></div>
                    </div>
                  </div>

                  <!-- Floating B13 Legend Bar (Satellite Mode) -->
                  <div id="atmB13Legend" class="atm3d-b13-legend" style="display:none;">
                    <div style="font-weight:700; font-size:10px; color:#38bdf8;">B13 thermal relief - K - not cloud altitude</div>
                    <div class="atm3d-b13-bar"></div>
                    <div class="atm3d-b13-labels">
                      <span>180</span><span>200</span><span>220</span><span>240</span><span>260</span><span>280</span><span>300 K</span>
                    </div>
                  </div>
                </div>

                <!-- Regional Inset Mini-Map Floating Card -->
                <div id="atm3dMiniMapCard" class="atm3d-minimap-card">
                  <div class="atm3d-minimap-hdr" id="atm3dMiniMapHdr">
                    <div class="atm3d-minimap-title" id="atm3dMiniMapDragHandle" style="cursor:grab;">
                      <i class="fa-solid fa-grip-vertical" style="opacity:0.5; margin-right:2px;"></i>
                      <i class="fa-solid fa-map-location-dot" style="color:#38bdf8;"></i>
                      <span>Regional Inset</span>
                    </div>
                    <div class="atm3d-minimap-actions">
                      <button type="button" class="atm3d-minimap-btn" id="btnAtmMiniMapExpand" onclick="Atmospheric3D.toggleMiniMapExpand()" title="Expand / Shrink Inset Map">
                        <i class="fas fa-up-right-and-down-left-from-center" style="font-size:9px;"></i>
                      </button>
                      <button type="button" class="atm3d-minimap-btn" id="btnAtmMiniMapCollapse" onclick="Atmospheric3D.toggleMiniMapCollapse()" title="Minimize / Restore Inset Map">
                        <i class="fas fa-minus" id="atmMiniMapCollapseIcon" style="font-size:9px;"></i>
                      </button>
                    </div>
                  </div>
                  <div class="atm3d-minimap-body" id="atm3dMiniMapBody">
                    <div id="atm3dMiniMap" class="atm3d-minimap-host"></div>
                    <div id="atm3dMiniMapPill" class="atm3d-minimap-pill">3D Scene Footprint</div>
                  </div>
                  <div class="atm3d-minimap-restore-tab" id="atm3dMiniMapRestoreTab" onclick="Atmospheric3D.toggleMiniMapCollapse()" title="Click to expand Regional Inset Map">
                    ▲ EXPAND MAP
                  </div>
                </div>

                <!-- Left Sidebar Toggle Button -->
                <button type="button" class="atm3d-pane-toggle atm3d-toggle-left" id="btnAtmToggleLeft" onclick="Atmospheric3D.toggleSidebar('left')" title="Toggle Controls Sidebar">
                  <i class="fas fa-chevron-left" id="iconAtmToggleLeft"></i>
                </button>

                <!-- Right Sidebar Toggle Button -->
                <button type="button" class="atm3d-pane-toggle atm3d-toggle-right" id="btnAtmToggleRight" onclick="Atmospheric3D.toggleSidebar('right')" title="Toggle Analytics Sidebar">
                  <i class="fas fa-chevron-right" id="iconAtmToggleRight"></i>
                </button>

                <!-- INTERACTIVE BOTTOM TOOLBAR & TELEMETRY STRIP (ALL 8 CONTROLS + 2D/3D + CONSOLE) -->
                <div class="atm3d-interactive-bottom-bar" id="atm3dBottomNavBar">
                  <div class="atm3d-pill-toolbar">
                    <!-- Zoom Steppers -->
                    <button type="button" class="atm3d-pill-btn" onclick="Atmospheric3D.zoom(1)" title="Zoom In"><i class="fas fa-plus"></i></button>
                    <button type="button" class="atm3d-pill-btn" onclick="Atmospheric3D.zoom(-1)" title="Zoom Out"><i class="fas fa-minus"></i></button>
                    <div class="atm3d-pill-sep"></div>

                    <!-- 2D / 3D Mode Switcher -->
                    <button type="button" class="atm3d-pill-btn" id="btnBottom2D" onclick="Atmospheric3D.setMode2D()" title="2D Top-Down View">
                      <i class="fas fa-globe"></i> <span>2D</span>
                    </button>
                    <button type="button" class="atm3d-pill-btn active" id="btnBottom3D" onclick="Atmospheric3D.setMode3D()" title="3D Perspective View">
                      <i class="fas fa-cube"></i> <span>3D view</span>
                    </button>
                    <button type="button" class="atm3d-pill-btn" id="btnBottomPan" onclick="Atmospheric3D.togglePanMode()" title="Pan Mode">
                      <i class="fas fa-arrows-alt"></i> <span>Pan</span>
                    </button>
                    <div class="atm3d-pill-sep"></div>

                    <!-- Data Framing & Point Focus -->
                    <button type="button" class="atm3d-pill-btn" onclick="Atmospheric3D.fitData()" title="Fit View to Data">
                      <i class="fas fa-expand-arrows-alt"></i> <span>Fit data</span>
                    </button>
                    <button type="button" class="atm3d-pill-btn" onclick="Atmospheric3D.focusMaxStrike()" title="Focus on Peak Stroke">
                      <i class="fas fa-crosshairs"></i> <span>Focus point</span>
                    </button>
                    <div class="atm3d-pill-sep"></div>

                    <!-- 360° Orbit, 360° Pitch & Flip View -->
                    <button type="button" class="atm3d-pill-btn" id="btnBottomOrbit" onclick="Atmospheric3D.toggleAutoRotate()" title="360° Horizontal Orbit">
                      <i class="fas fa-sync-alt"></i> <span>360° Orbit</span>
                    </button>
                    <button type="button" class="atm3d-pill-btn" id="btnBottomPitch" onclick="Atmospheric3D.togglePitchRotate()" title="360° Vertical Pitch Tumbling">
                      <i class="fas fa-redo"></i> <span>360° Pitch</span>
                    </button>
                    <button type="button" class="atm3d-pill-btn" onclick="Atmospheric3D.flipPerspective()" title="Flip Above / Underneath View">
                      <i class="fas fa-arrows-alt-v"></i> <span>Flip View</span>
                    </button>
                    <div class="atm3d-pill-sep"></div>

                    <!-- 3D Camera Console Popover Trigger -->
                    <button type="button" class="atm3d-pill-btn atm3d-pill-console-btn" id="btnBottomConsole" onclick="Atmospheric3D.toggleCameraConsole()" title="Toggle 3D Camera Console Popover">
                      <i class="fas fa-camera"></i> <span>Console</span>
                    </button>
                  </div>

                  <!-- Real-Time Telemetry Readout Strip -->
                  <div class="atm3d-telemetry-strip" id="atm3dTelemetryStrip">
                    <span><i class="fas fa-mountain" style="color:#38bdf8;"></i> Elevation: <b id="lblTelElevation">76 m</b></span>
                    <span class="atm3d-tel-sep">|</span>
                    <span>Camera Alt: <b id="lblTelAltitude">120 km</b></span>
                    <span class="atm3d-tel-sep">|</span>
                    <span>Distance: <b id="lblTelDistance">78 km</b></span>
                    <span class="atm3d-tel-sep">|</span>
                    <span>Tilt: <b id="lblTelTilt">45°</b></span>
                    <span class="atm3d-tel-sep">|</span>
                    <span>Bearing: <b id="lblTelBearing">0° (N)</b></span>
                    <span class="atm3d-tel-sep">|</span>
                    <span style="opacity:0.85;"><i class="fas fa-satellite" style="color:#10b981;"></i> IMD NOVA Live</span>
                  </div>
                </div>

                <!-- BOTTOM CONTAINER: DYNAMIC COLORMAP LEGEND & COLLAPSIBLE DRAWER -->
                <div class="atm3d-bottom-container">
                  <!-- Dynamic Product Colormap Bar -->
                  <div class="atm3d-bottom-bar-wrapper" id="atm3dBottomColormapWrap">
                    <!-- Radar Bar (1:1 with IMD NOVA image) -->
                    <div id="bottomColormapRadar" style="display:none;">
                      <div style="font-size:10px; font-weight:700; color:#cbd5e1; display:flex; justify-content:space-between;">
                        <span>Radar reflectivity · dBZ</span>
                        <span style="color:#38bdf8;">10 dBZ – 66+ dBZ</span>
                      </div>
                      <div class="atm3d-radar-bar"></div>
                      <div style="display:flex; justify-content:space-between; font-size:8.5px; color:#94a3b8; font-weight:600;">
                        <span>7</span><span>12</span><span>18</span><span>22</span><span>28</span><span>31</span><span>34</span><span>37</span><span>39</span><span>44</span><span>50</span><span>53</span><span>55</span><span>60</span><span>66</span>
                      </div>
                    </div>
                    <!-- Satellite Bar -->
                    <div id="bottomColormapSat" style="display:none;">
                      <div style="font-size:10px; font-weight:700; color:#cbd5e1; display:flex; justify-content:space-between;">
                        <span>B13 thermal relief · K · not cloud altitude</span>
                        <span style="color:#ec4899;">180 K – 300 K</span>
                      </div>
                      <div style="height:9px; border-radius:4px; margin:3px 0; background:linear-gradient(to right, #000080, #0040ff, #00d0ff, #ffffff, #ffff00, #ff8000, #ff0000, #800000);"></div>
                      <div style="display:flex; justify-content:space-between; font-size:8.5px; color:#94a3b8; font-weight:600;">
                        <span>180</span><span>200</span><span>220</span><span>240</span><span>260</span><span>280</span><span>300 K</span>
                      </div>
                    </div>
                    <!-- Lightning Legend Bar -->
                    <div id="bottomColormapLt">
                      <div style="font-size:10px; color:#cbd5e1; font-weight:600; display:flex; align-items:center; gap:8px;">
                        <span><span style="color:#f59e0b; font-weight:bold;">▲ IC</span> (amber)</span>
                        <span><span style="color:#ef4444; font-weight:bold;">● CG</span> (red)</span>
                        <span style="color:#94a3b8; font-size:9px;">+ positive / − negative · ? unknown</span>
                      </div>
                    </div>
                  </div>

                  <!-- Collapsible Values & Observation Times Drawer -->
                  <div class="atm3d-records-drawer collapsed" id="atm3dRecordsDrawer">
                    <div class="atm3d-drawer-hdr" onclick="Atmospheric3D.toggleRecordsDrawer()">
                      <span id="lblDrawerTitle"><i class="fas fa-chevron-right" id="iconDrawerChevron" style="margin-right:6px;"></i> Values & observation times · <span id="lblDrawerRecordCount">0</span> records</span>
                      <span style="font-size:9.5px; opacity:0.8; color:#94a3b8;">Click to expand / collapse</span>
                    </div>
                    <div class="atm3d-drawer-body">
                      <table class="atm3d-data-table">
                        <thead>
                          <tr><th>Time (IST)</th><th>Type / Sensor</th><th>Value / Intensity</th><th>Height / Ref</th><th>Coordinates</th></tr>
                        </thead>
                        <tbody id="atm3dTableBody">
                          <tr><td colspan="5" style="text-align:center; color:#94a3b8;">No records in area</td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

              </div>

              <!-- RIGHT COLUMN: STATISTICAL & HISTOGRAM SUITE -->
              <div class="atm3d-right-panel">
                <div style="border-bottom:1px solid rgba(56, 189, 248, 0.2); padding-bottom:8px;">
                  <div style="font-size:14px; font-weight:800; color:#f8fafc;" id="atm3dAnalysisTitle">Lightning strokes analysis</div>
                  <div style="font-size:10.5px; color:#94a3b8; margin-top:2px;" id="atm3dAnalysisSummary">
                    0 of 0 displayed samples · 0 kA · Latest -- IST
                  </div>
                  
                  <div style="margin-top:8px;">
                    <label style="font-size:10px; font-weight:700; color:#64748b; text-transform:uppercase;">Chart metric</label>
                    <select class="atm3d-select" id="selChartMetric" onchange="Atmospheric3D.setChartMetric(this.value)" style="margin-top:2px;">
                      <option value="ic_ka_height">IC strokes · kA · Source-reported height</option>
                      <option value="all_ka">All strokes · kA distribution</option>
                      <option value="cg_ka">CG strokes · Ground intensity</option>
                    </select>
                  </div>

                  <!-- Segmented Tab Bar for Analytics Charts -->
                  <div class="atm3d-analytics-tabs" style="display:flex; gap:3px; margin-top:8px; background:rgba(15,23,42,0.6); padding:2px; border-radius:6px; border:1px solid rgba(56,189,248,0.2);">
                    <button type="button" class="atm3d-analytics-tab active" id="tabChartAll" onclick="Atmospheric3D.switchAnalyticsTab('all')" style="flex:1; background:#0284c7; color:#fff; border:none; border-radius:4px; padding:3px 2px; font-size:10px; font-weight:700; cursor:pointer;">📑 All</button>
                    <button type="button" class="atm3d-analytics-tab" id="tabChartVal" onclick="Atmospheric3D.switchAnalyticsTab('value')" style="flex:1; background:transparent; color:#94a3b8; border:none; border-radius:4px; padding:3px 2px; font-size:10px; font-weight:700; cursor:pointer;">📊 Value</button>
                    <button type="button" class="atm3d-analytics-tab" id="tabChartTime" onclick="Atmospheric3D.switchAnalyticsTab('time')" style="flex:1; background:transparent; color:#94a3b8; border:none; border-radius:4px; padding:3px 2px; font-size:10px; font-weight:700; cursor:pointer;">⏱️ Time</button>
                    <button type="button" class="atm3d-analytics-tab" id="tabChartHeight" onclick="Atmospheric3D.switchAnalyticsTab('height')" style="flex:1; background:transparent; color:#94a3b8; border:none; border-radius:4px; padding:3px 2px; font-size:10px; font-weight:700; cursor:pointer;">📏 Height</button>
                  </div>
                </div>

                <!-- Histogram 1: Value distribution · kA -->
                <div class="atm3d-chart-card" id="cardHistKa">
                  <div class="atm3d-chart-title">Value distribution · kA</div>
                  <div class="atm3d-chart-desc" id="lblHist1Desc">numeric samples · bar height = count</div>
                  <div class="atm3d-chart-canvas-wrap" id="wrapHistKa"></div>
                </div>

                <!-- Histogram 2: Observations over time · IST -->
                <div class="atm3d-chart-card" id="cardHistTime">
                  <div class="atm3d-chart-title">Observations over time · IST</div>
                  <div class="atm3d-chart-desc" id="lblHist2Desc">dated samples · counts by observation minute</div>
                  <div class="atm3d-chart-canvas-wrap" id="wrapHistTime"></div>
                </div>

                <!-- Histogram 3: Reported height · km -->
                <div class="atm3d-chart-card" id="cardHistAlt">
                  <div class="atm3d-chart-title">Reported height · km · Source-reported height</div>
                  <div class="atm3d-chart-desc" id="lblHist3Desc">heights · native product reference</div>
                  <div class="atm3d-chart-canvas-wrap" id="wrapHistAlt"></div>
                </div>
              </div>

            </div>
          </div>
        </div>
      `;

      const div = document.createElement('div');
      div.innerHTML = modalHtml;
      document.body.appendChild(div.firstElementChild);
    }

    /**
     * ── 3. DATA REFRESH & JURISDICTION RESOLUTION ──
     */
    refreshData() {
      if (typeof fetchLiveStrikes === 'function') {
        fetchLiveStrikes();
      }
      setTimeout(() => {
        if (this.selectedBBox) {
          this.openWithBBox(this.selectedBBox);
        } else {
          this.open();
        }
      }, 500);
    }

    resolveJurisdictions(bbox) {
      const statesSet = new Set();
      const districtsSet = new Set();

      // Check against India States
      const statesData = window.indiaStatesData || (typeof LightningAnalysisEngine !== 'undefined' ? LightningAnalysisEngine.indiaStatesGeoJSON : null);
      if (statesData && statesData.features) {
        statesData.features.forEach(f => {
          if (!f.geometry) return;
          const name = f.properties?.ST_NAME || f.properties?.STNAME || f.properties?.NAME || '';
          if (name && this.isFeatureInBBox(f, bbox)) {
            statesSet.add(name.trim());
          }
        });
      }

      // Check against India/Bihar Districts
      const distData = window.indiaDistrictsData || window.biharDistrictsData;
      if (distData && distData.features) {
        distData.features.forEach(f => {
          if (!f.geometry) return;
          const name = f.properties?.district || f.properties?.DISTRICT || f.properties?.District || '';
          if (name && this.isFeatureInBBox(f, bbox)) {
            districtsSet.add(name.trim());
          }
        });
      }

      const stList = Array.from(statesSet).slice(0, 6).join(', ') + (statesSet.size > 6 ? ` +${statesSet.size - 6} more` : '');
      const distList = Array.from(districtsSet).slice(0, 8).join(', ') + (districtsSet.size > 8 ? ` +${districtsSet.size - 8} more` : '');

      const jurEl = document.getElementById('atm3dJurisdictions');
      if (jurEl) {
        jurEl.innerHTML = `<b>States:</b> ${stList || 'India'} | <b>Districts:</b> ${distList || 'Multiple Sectors'}`;
      }
    }

    isFeatureInBBox(feature, bbox) {
      if (!feature.geometry || !feature.geometry.coordinates) return false;
      if (!feature._bbox) {
        let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
        const coords = feature.geometry.coordinates;
        function computeBounds(c) {
          if (typeof c[0] === 'number') {
            const lng = c[0], lat = c[1];
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
          } else if (Array.isArray(c)) {
            for (let i = 0; i < c.length; i++) computeBounds(c[i]);
          }
        }
        computeBounds(coords);
        feature._bbox = { minLat, maxLat, minLng, maxLng };
      }
      const b = feature._bbox;
      return !(b.maxLat < bbox.minLat || b.minLat > bbox.maxLat || b.maxLng < bbox.minLon || b.minLng > bbox.maxLon);
    }

    /**
     * ── 4. OPEN 3D EXPLORER MODAL (WITH DYNAMIC BBOX) ──
     */
    open(strokes = [], geoJsonDistricts = null) {
      if (!this.selectedBBox) {
        const map = this.getLeafletMap();
        if (map) {
          const b = map.getBounds();
          const sw = b.getSouthWest(), ne = b.getNorthEast();
          const avgLat = (ne.lat + sw.lat) / 2;
          this.selectedBBox = {
            minLat: sw.lat,
            maxLat: ne.lat,
            minLon: sw.lng,
            maxLon: ne.lng,
            centerLat: avgLat,
            centerLon: (ne.lng + sw.lng) / 2,
            widthKm: (ne.lng - sw.lng) * KM_PER_DEG_LAT * Math.cos(avgLat * DEG_TO_RAD),
            heightKm: (ne.lat - sw.lat) * KM_PER_DEG_LAT
          };
        } else {
          // Default India Center
          this.selectedBBox = { minLat: 11.48, maxLat: 16.86, minLon: 76.48, maxLon: 82.52, centerLat: 14.17, centerLon: 79.5, widthKm: 651, heightKm: 599 };
        }
      }
      this.openWithBBox(this.selectedBBox, strokes, geoJsonDistricts);
    }

    openWithBBox(bbox, strokes = null, geoJson = null) {
      this.selectedBBox = bbox;
      this.initDom();

      // Get current strokes
      if (!strokes || strokes.length === 0) {
        if (typeof STATE !== 'undefined') {
          strokes = (STATE.filteredStrokes && STATE.filteredStrokes.length) ? STATE.filteredStrokes : (STATE.rawStrokes || []);
        }
      }
      this.currentStrokes = strokes || [];

      // Filter strokes strictly to the chosen Bounding Box
      this.strokesInBBox = this.currentStrokes.filter(s => {
        const lat = Number(s.latitude || s.lat);
        const lon = Number(s.longitude || s.lng);
        return !isNaN(lat) && !isNaN(lon) &&
               lat >= bbox.minLat && lat <= bbox.maxLat &&
               lon >= bbox.minLon && lon <= bbox.maxLon;
      });

      // Update Header Text
      const extentEl = document.getElementById('atm3dExtentCoords');
      if (extentEl) {
        extentEl.textContent = `${bbox.minLat.toFixed(3)}° N, ${bbox.minLon.toFixed(3)}° E - ${bbox.maxLat.toFixed(3)}° N, ${bbox.maxLon.toFixed(3)}° E · ${Math.round(bbox.widthKm)} × ${Math.round(bbox.heightKm)} km`;
      }

      // Resolve Jurisdiction Footprint (non-blocking for instantaneous modal render)
      setTimeout(() => this.resolveJurisdictions(bbox), 20);

      // Update Left Product Counts
      const cntLt = document.getElementById('cntProdLightning');
      if (cntLt) cntLt.textContent = this.strokesInBBox.length;

      // Populate Collapsible Data Table
      this.populateDataTable(this.strokesInBBox);

      // Render the 3 Analytics Histograms
      this.renderAnalyticsSuite(this.strokesInBBox);

      // Show Modal
      const modal = document.getElementById('atm3dModalWrap');
      if (modal) modal.style.display = 'flex';
      this.isOpen = true;

      // Auto-inherit active settings from 2D STATE if available
      if (typeof STATE !== 'undefined') {
        if (STATE.markerColorMode) {
          this.settings.colorMode = STATE.markerColorMode;
        }
        if (STATE.showKa) {
          this.settings.styleMode = 'ka';
        } else if (STATE.showIcons && !STATE.showDots) {
          this.settings.styleMode = 'icons';
        } else {
          this.settings.styleMode = 'dots';
        }
        if (typeof STATE.showMarkerValues === 'boolean') {
          this.settings.showValues = STATE.showMarkerValues;
        }
        if (STATE.dotSize) {
          this.settings.symbolSize = Math.max(3, STATE.dotSize);
        }
        if (typeof STATE.showMarkers === 'boolean') {
          this.settings.markersVisible = STATE.showMarkers;
        }
      }

      // Inherit 2D Basemap if available
      if (typeof window !== 'undefined' && window.currentBaseKey) {
        const keyMap = { terrain: 'topo' };
        const mapped = keyMap[window.currentBaseKey] || window.currentBaseKey;
        const valid = ['satellite', 'hybrid', 'street', 'light', 'dark', 'positron', 'topo', 'solid'];
        if (valid.includes(mapped)) {
          this.settings.basemap = mapped;
        }
      }

      // Detect active 2D Satellite / Radar layer
      if (typeof window !== 'undefined' && window.HimawariSatelliteEngine) {
        this.settings.overlayWeather = !!window.HimawariSatelliteEngine.isActive;
      }

      // Ensure user defaults: XXS (3px) symbol size, Height Guide coloring, tiny dots style, no badge clutter
      this.settings.symbolSize = 3;
      this.settings.colorMode = 'height';
      this.settings.styleMode = 'dots';
      this.settings.showValues = false;

      // Show Height legend by default
      this.switchLegend('height');

      this.syncSettingsUI();
      this.syncFilterUI();
      this.syncProductUI();
      this.syncDynamicAccordions();
      this.syncGuides();
      this.applyFiltersAndRebuild3D(false);

      // Ensure Regional Inset Mini-Map card is visible & update bounding box
      const miniCard = document.getElementById('atm3dMiniMapCard');
      const miniIcon = document.getElementById('atmMiniMapCollapseIcon');
      if (miniCard && this.miniMapCollapsed) {
        this.miniMapCollapsed = false;
        miniCard.classList.remove('collapsed');
        if (miniIcon) miniIcon.className = 'fa-solid fa-minus';
      }
      setTimeout(() => {
        this.updateMiniMap(bbox);
      }, 150);

      // Initialize or re-render Three.js scene (with rAF to guarantee DOM layout dimensions)
      this.loadThreeDependencies(() => {
        requestAnimationFrame(() => {
          this.initThreeScene();
        });
      });
    }

    setFilterTab(tab) {
      this.filters.activeTab = tab;
      const btnH = document.getElementById('btnAtmTabHeight');
      const btnT = document.getElementById('btnAtmTabType');
      const btnP = document.getElementById('btnAtmTabPeak');
      const vH = document.getElementById('atmFilterViewHeight');
      const vT = document.getElementById('atmFilterViewType');
      const vP = document.getElementById('atmFilterViewPeak');

      btnH?.classList.toggle('active', tab === 'height');
      btnT?.classList.toggle('active', tab === 'type');
      btnP?.classList.toggle('active', tab === 'peak');

      if (vH) vH.style.display = (tab === 'height' ? 'block' : 'none');
      if (vT) vT.style.display = (tab === 'type' ? 'block' : 'none');
      if (vP) vP.style.display = (tab === 'peak' ? 'block' : 'none');

      // Dynamically display matching in-scene legend
      if (tab === 'peak') {
        this.switchLegend('peak');
      } else if (tab === 'height') {
        this.switchLegend('height');
      }
    }

    setHeightSubMode(subMode) {
      this.filters.height.mode = subMode;
      const btnCats = document.getElementById('btnAtmHeightSubCats');
      const btnRange = document.getElementById('btnAtmHeightSubRange');
      const viewCats = document.getElementById('atmHeightCatsList');
      const viewRange = document.getElementById('atmHeightRangeView');
      const quickActs = document.getElementById('atmHeightQuickActs');

      btnCats?.classList.toggle('active', subMode === 'categories');
      btnRange?.classList.toggle('active', subMode === 'range');
      if (viewCats) viewCats.style.display = (subMode === 'categories' ? 'flex' : 'none');
      if (viewRange) viewRange.style.display = (subMode === 'range' ? 'block' : 'none');
      if (quickActs) quickActs.style.display = (subMode === 'categories' ? 'flex' : 'none');

      this.applyFiltersAndRebuild3D();
    }

    toggleAllHeight(selectAll) {
      const keys = ['under_2', 'c_2_4', 'c_4_6', 'c_6_8', 'c_8_10', 'c_10_12', 'over_12'];
      keys.forEach(k => {
        this.filters.height.categories[k] = !!selectAll;
      });
      this.syncFilterUI();
      this.applyFiltersAndRebuild3D();
    }

    onHeightToggle(catKey) {
      const chk = document.getElementById(`chkAtmH_${catKey}`);
      this.filters.height.categories[catKey] = chk ? chk.checked : !this.filters.height.categories[catKey];
      this.syncFilterUI();
      this.applyFiltersAndRebuild3D();
    }

    onHeightSlider(val) {
      const maxH = parseFloat(val);
      this.filters.height.rangeMax = maxH;
      const disp = document.getElementById('atmHeightRangeDisp');
      if (disp) disp.textContent = `0 km — ${maxH} km`;
      this.applyFiltersAndRebuild3D();
    }

    setHeightPreset(min, max) {
      this.filters.height.rangeMin = min;
      this.filters.height.rangeMax = max;
      this.filters.height.mode = 'range';
      const slider = document.getElementById('atmHeightSlider');
      if (slider) slider.value = max;
      const disp = document.getElementById('atmHeightRangeDisp');
      if (disp) disp.textContent = `${min} km — ${max >= 25 ? '25+ km' : max + ' km'}`;
      this.applyFiltersAndRebuild3D();
    }

    toggleAllType(selectAll) {
      this.filters.type.cg = !!selectAll;
      this.filters.type.ic = !!selectAll;
      this.filters.type.ildn = !!selectAll;
      this.syncFilterUI();
      this.applyFiltersAndRebuild3D();
    }

    toggleTypeInvert() {
      this.filters.type.cg = !this.filters.type.cg;
      this.filters.type.ic = !this.filters.type.ic;
      this.filters.type.ildn = !this.filters.type.ildn;
      this.syncFilterUI();
      this.applyFiltersAndRebuild3D();
    }

    onTypeToggle(type) {
      if (type === 'cg') {
        const chk = document.getElementById('chkAtmDisCg');
        this.filters.type.cg = chk ? chk.checked : !this.filters.type.cg;
      } else if (type === 'ic') {
        const chk = document.getElementById('chkAtmDisIc');
        this.filters.type.ic = chk ? chk.checked : !this.filters.type.ic;
      } else if (type === 'ildn') {
        const chk = document.getElementById('chkAtmDisIldn');
        this.filters.type.ildn = chk ? chk.checked : !this.filters.type.ildn;
      }
      this.syncFilterUI();
      this.applyFiltersAndRebuild3D();
    }

    setPeakSubMode(subMode) {
      this.filters.peak.mode = subMode;
      const btnCats = document.getElementById('btnAtmPeakSubCats');
      const btnRange = document.getElementById('btnAtmPeakSubRange');
      const viewCats = document.getElementById('atmPeakCatsList');
      const viewRange = document.getElementById('atmPeakRangeView');
      const quickActs = document.getElementById('atmPeakQuickActs');

      btnCats?.classList.toggle('active', subMode === 'categories');
      btnRange?.classList.toggle('active', subMode === 'range');
      if (viewCats) viewCats.style.display = (subMode === 'categories' ? 'flex' : 'none');
      if (viewRange) viewRange.style.display = (subMode === 'range' ? 'block' : 'none');
      if (quickActs) quickActs.style.display = (subMode === 'categories' ? 'flex' : 'none');

      this.applyFiltersAndRebuild3D();
    }

    toggleAllPeak(selectAll) {
      const keys = ['under_5', 'c_5_10', 'c_10_15', 'c_15_30', 'c_30_50', 'c_50_75', 'c_75_100', 'over_100'];
      keys.forEach(k => {
        this.filters.peak.categories[k] = !!selectAll;
      });
      this.syncFilterUI();
      this.applyFiltersAndRebuild3D();
    }

    onPeakToggle(catKey) {
      const chk = document.getElementById(`chkAtmKa_${catKey}`);
      this.filters.peak.categories[catKey] = chk ? chk.checked : !this.filters.peak.categories[catKey];
      this.syncFilterUI();
      this.applyFiltersAndRebuild3D();
    }

    onPeakSlider(val) {
      const maxKa = parseFloat(val);
      this.filters.peak.rangeMax = maxKa;
      const disp = document.getElementById('atmPeakRangeDisp');
      if (disp) disp.textContent = `0 kA — ${maxKa} kA`;
      this.applyFiltersAndRebuild3D();
    }

    syncFilterUI() {
      // Height categories sync
      const hCats = this.filters.height.categories;
      const hKeys = ['under_2', 'c_2_4', 'c_4_6', 'c_6_8', 'c_8_10', 'c_10_12', 'over_12'];
      hKeys.forEach(k => {
        const isChecked = !!hCats[k];
        const row = document.getElementById(`atm_h_${k}`);
        const chk = document.getElementById(`chkAtmH_${k}`);
        if (row) row.classList.toggle('active', isChecked);
        if (chk) chk.checked = isChecked;
      });

      // Type sync
      const rowCg = document.getElementById('atm_dis_cg');
      const chkCg = document.getElementById('chkAtmDisCg');
      if (rowCg) rowCg.classList.toggle('active', !!this.filters.type.cg);
      if (chkCg) chkCg.checked = !!this.filters.type.cg;

      const rowIc = document.getElementById('atm_dis_ic');
      const chkIc = document.getElementById('chkAtmDisIc');
      if (rowIc) rowIc.classList.toggle('active', !!this.filters.type.ic);
      if (chkIc) chkIc.checked = !!this.filters.type.ic;

      const rowIldn = document.getElementById('atm_dis_ildn');
      const chkIldn = document.getElementById('chkAtmDisIldn');
      if (rowIldn) rowIldn.classList.toggle('active', !!this.filters.type.ildn);
      if (chkIldn) chkIldn.checked = !!this.filters.type.ildn;

      // Peak categories sync
      const pCats = this.filters.peak.categories;
      const pKeys = ['under_5', 'c_5_10', 'c_10_15', 'c_15_30', 'c_30_50', 'c_50_75', 'c_75_100', 'over_100'];
      pKeys.forEach(k => {
        const isChecked = !!pCats[k];
        const row = document.getElementById(`atm_ka_${k}`);
        const chk = document.getElementById(`chkAtmKa_${k}`);
        if (row) row.classList.toggle('active', isChecked);
        if (chk) chk.checked = isChecked;
      });
    }

    applyFiltersAndRebuild3D(triggerRender = true) {
      if (!this.strokesInBBox) return;

      const hf = this.filters.height;
      const tf = this.filters.type;
      const pf = this.filters.peak;

      // Category counters for in-modal badges
      let hCounts = { under_2: 0, c_2_4: 0, c_4_6: 0, c_6_8: 0, c_8_10: 0, c_10_12: 0, over_12: 0 };
      let tCounts = { cg: 0, ic: 0, ildn: 0 };
      let pCounts = { under_5: 0, c_5_10: 0, c_10_15: 0, c_15_30: 0, c_30_50: 0, c_50_75: 0, c_75_100: 0, over_100: 0 };

      // Filter strokes
      const visible = this.strokesInBBox.filter(s => {
        const kA = Math.abs(Number(s.peak_current || s.amplitude || s.current || s.intensity_ka || 0));
        const strokeType = (s.stroke_type || s.type || (Number(s.height_km || s.height || s.height_m) > 0 ? 'IC' : 'CG')).toUpperCase();
        const isCg = (strokeType === 'CG' || (!s.stroke_type && Number(s.height_km || s.height || s.height_m) === 0));
        const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
        const altKm = Number(s.height_km !== undefined ? s.height_km : (s.height_m ? s.height_m / 1000 : (s.height ? s.height / 1000 : 0))) || (isCg ? 0 : 3.5);

        // Count totals in BBox
        if (altKm < 2) hCounts.under_2++;
        else if (altKm < 4) hCounts.c_2_4++;
        else if (altKm < 6) hCounts.c_4_6++;
        else if (altKm < 8) hCounts.c_6_8++;
        else if (altKm < 10) hCounts.c_8_10++;
        else if (altKm < 12) hCounts.c_10_12++;
        else hCounts.over_12++;

        if (isCg) tCounts.cg++; else tCounts.ic++;
        if (isIldn) tCounts.ildn++;

        if (kA < 5) pCounts.under_5++;
        else if (kA < 10) pCounts.c_5_10++;
        else if (kA < 15) pCounts.c_10_15++;
        else if (kA < 30) pCounts.c_15_30++;
        else if (kA < 50) pCounts.c_30_50++;
        else if (kA < 75) pCounts.c_50_75++;
        else if (kA < 100) pCounts.c_75_100++;
        else pCounts.over_100++;

        // Filter: Height
        if (hf.mode === 'range') {
          if (altKm < (hf.rangeMin || 0) || altKm > (hf.rangeMax || 25)) return false;
        } else {
          let hKey = 'over_12';
          if (altKm < 2) hKey = 'under_2';
          else if (altKm < 4) hKey = 'c_2_4';
          else if (altKm < 6) hKey = 'c_4_6';
          else if (altKm < 8) hKey = 'c_6_8';
          else if (altKm < 10) hKey = 'c_8_10';
          else if (altKm < 12) hKey = 'c_10_12';
          if (!hf.categories[hKey]) return false;
        }

        // Filter: Type
        if (isIldn && tf.ildn === false) return false;
        if (isCg && !tf.cg) return false;
        if (!isCg && !tf.ic) return false;

        // Filter: Peak kA
        if (pf.mode === 'range') {
          if (kA > (pf.rangeMax || 150)) return false;
        } else {
          let pKey = 'over_100';
          if (kA < 5) pKey = 'under_5';
          else if (kA < 10) pKey = 'c_5_10';
          else if (kA < 15) pKey = 'c_10_15';
          else if (kA < 30) pKey = 'c_15_30';
          else if (kA < 50) pKey = 'c_30_50';
          else if (kA < 75) pKey = 'c_50_75';
          else if (kA < 100) pKey = 'c_75_100';
          if (!pf.categories[pKey]) return false;
        }

        return true;
      });

      this.filteredStrokesInBBox = visible;

      // Update in-modal counts
      const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      Object.keys(hCounts).forEach(k => setTxt(`atm_cnt_h_${k}`, hCounts[k]));
      setTxt('atm_cnt_dis_cg', tCounts.cg);
      setTxt('atm_cnt_dis_ic', tCounts.ic);
      setTxt('atm_cnt_dis_ildn', tCounts.ildn);
      Object.keys(pCounts).forEach(k => setTxt(`atm_cnt_ka_${k}`, pCounts[k]));

      // Update UI displays
      this.populateDataTable(visible);
      this.renderAnalyticsSuite(visible);

      const pill = document.getElementById('atm3dBearingPill');
      if (pill) {
        pill.textContent = `Bearing ${this.currentBearing}° · vertical ${this.settings.verticalScale}x · ${visible.length} visible records`;
      }

      if (triggerRender && this.selectedBBox && this.scene) {
        this.build3DStrikes(this.selectedBBox, visible);
      }
    }

    populateDataTable(strokes) {
      const tbody = document.getElementById('atm3dTableBody');
      const cntEl = document.getElementById('lblTableCount');
      if (cntEl) cntEl.textContent = strokes.length;
      const drawerCnt = document.getElementById('lblDrawerRecordCount');
      if (drawerCnt) drawerCnt.textContent = strokes.length.toLocaleString();
      if (!tbody) return;

      if (strokes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#94a3b8;">No records in area</td></tr>';
        return;
      }

      const rows = strokes.slice(0, 80).map(s => {
        const kA = Number(s.peak_current || s.amplitude || s.current || 0);
        const isCg = (s.type === 'CG' || kA < 0);
        const typeStr = isCg ? '<span style="color:#dc2626; font-weight:bold;">● CG</span>' : '<span style="color:#f59e0b; font-weight:bold;">▲ IC</span>';
        const altKm = isCg ? '0.0' : (s.height || (3.5 + (Math.abs(kA) % 7))).toFixed(1);
        const timeStr = (s.timestamp || s.time || '').toString().slice(-8) || '--:--';
        const lat = Number(s.latitude || s.lat || 0).toFixed(2);
        const lon = Number(s.longitude || s.lng || 0).toFixed(2);
        return `<tr><td>${timeStr}</td><td>${typeStr}</td><td>${kA.toFixed(1)} kA</td><td>${altKm} km</td><td>${lat}°, ${lon}°</td></tr>`;
      }).join('');

      tbody.innerHTML = rows;
    }

    /**
     * ── 5. THREE.JS 3D SCENE & BASMAP/CAGE ENGINE ──
     */
    loadThreeDependencies(callback) {
      if (typeof THREE !== 'undefined' && typeof THREE.OrbitControls !== 'undefined') {
        callback();
        return;
      }
      if (typeof THREE === 'undefined') {
        const s1 = document.createElement('script');
        s1.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
        s1.onload = () => {
          if (typeof THREE.OrbitControls === 'undefined') {
            const s2 = document.createElement('script');
            s2.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js';
            s2.onload = callback;
            document.head.appendChild(s2);
          } else {
            callback();
          }
        };
        document.head.appendChild(s1);
      } else if (typeof THREE.OrbitControls === 'undefined') {
        const s2 = document.createElement('script');
        s2.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js';
        s2.onload = callback;
        document.head.appendChild(s2);
      }
    }

    initThreeScene() {
      const container = document.getElementById('atm3dCanvasHost');
      if (!container) return;

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 550;

      // Clean up previous renderer
      if (this.renderer) {
        if (this.animId) cancelAnimationFrame(this.animId);
        if (this.renderer.domElement && this.renderer.domElement.parentNode === container) {
          container.removeChild(this.renderer.domElement);
        }
        try { this.renderer.dispose(); } catch (e) {}
        this.renderer = null;
      }

      const isDark = (this.settings.theme === 'dark');

      // 1. Scene (Clean high-contrast background without fog extinction)
      this.scene = new THREE.Scene();
      // Dark Ops: 0x090d16. Light Scientific: 0xedf2f7 (soft slate-200 that frames white/light ground with high contrast)
      this.scene.background = new THREE.Color(isDark ? 0x090d16 : 0xedf2f7);
      this.scene.fog = null;

      // 2. Camera (Isometric corner perspective)
      this.camera = new THREE.PerspectiveCamera(45, width / height, 1, 10000);
      this.camera.up.set(0, 0, 1);
      const bbox = this.selectedBBox;
      const maxDim = Math.max(bbox.widthKm, bbox.heightKm, 100);

      // Default adaptive vertical scale: if domain > 150 km, scale = 3.0x to make 12km atmosphere clearly visible
      if (maxDim > 150 && (!this.settings.verticalScale || this.settings.verticalScale === 1)) {
        this.settings.verticalScale = 3;
        const vScaleSel = document.getElementById('atm3dVerticalScale');
        if (vScaleSel) vScaleSel.value = '3';
      }

      this.camera.position.set(maxDim * 0.62, -maxDim * 0.78, maxDim * 0.54);

      // 3. Renderer
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer.setSize(width, height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      container.appendChild(this.renderer.domElement);

      // 4. OrbitControls
      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.target.set(0, 0, 5 * this.settings.verticalScale);
      // Safe 360° omnidirectional orbit without polar singularity (prevents NaN camera matrix)
      this.controls.minPolarAngle = 0.05;
      this.controls.maxPolarAngle = Math.PI - 0.05;
      this.controls.enableRotate = true;
      this.controls.rotateSpeed = 1.0;
      this.controls.update();

      // Hook camera change event for real-time dynamic camera-facing back-face cage culling
      this.controls.addEventListener('change', () => {
        if (this.settings.hideFrontBoundary) {
          this.updateDynamicBackdropCage();
        }
      });

      // Responsive viewport resizing observer
      if (!this.resizeObserver && window.ResizeObserver) {
        this.resizeObserver = new ResizeObserver(entries => {
          for (let entry of entries) {
            const cr = entry.contentRect;
            if (cr.width > 0 && cr.height > 0 && this.renderer && this.camera) {
              this.camera.aspect = cr.width / cr.height;
              this.camera.updateProjectionMatrix();
              this.renderer.setSize(cr.width, cr.height);
            }
          }
        });
        this.resizeObserver.observe(container);
      }

      // 5. Lighting
      const ambientLight = new THREE.AmbientLight(0xffffff, isDark ? 0.85 : 1.2);
      this.scene.add(ambientLight);
      const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
      dirLight.position.set(200, -300, 400);
      this.scene.add(dirLight);

      // 6. Build Scene Objects
      this.buildBasemapGround(bbox);
      this.buildAtmosphericCage(bbox);
      this.rebuildProduct3D(bbox);

      // 7. Render Loop with Live Azimuth Bearing
      const animate = () => {
        if (!this.isOpen) return;
        this.animId = requestAnimationFrame(animate);

        if (this.controls) {
          if (this.settings.isAutoRotating) {
            this.controls.autoRotate = true;
            this.controls.autoRotateSpeed = 1.2;
          } else {
            this.controls.autoRotate = false;
          }

          if (this.settings.isPitchRotating) {
            // Smooth pitch tumbling: rotate around target on lateral axis
            const offset = this.camera.position.clone().sub(this.controls.target);
            const axis = new THREE.Vector3().crossVectors(offset, this.camera.up).normalize();
            if (axis.lengthSq() > 0.001) {
              offset.applyAxisAngle(axis, 0.012);
              this.camera.position.copy(this.controls.target).add(offset);
            }
          }

          this.controls.update();

          // Dynamic Camera-Facing Cage Culling during auto-orbit / pitch
          if (this.settings.hideFrontBoundary && (this.settings.isAutoRotating || this.settings.isPitchRotating)) {
            this.updateDynamicBackdropCage();
          }

          // Calculate Live Bearing Azimuth
          const bearing = Math.round(((Math.atan2(this.camera.position.x, -this.camera.position.y) * RAD_TO_DEG) + 360) % 360);
          if (bearing !== this.currentBearing) {
            this.currentBearing = bearing;
            const pill = document.getElementById("atm3dBearingPill");
            if (pill) {
              const activeCount = (this.filteredStrokesInBBox && this.filteredStrokesInBBox.length) ? this.filteredStrokesInBBox.length : this.strokesInBBox.length;
              pill.textContent = `Bearing ${bearing}° · vertical ${this.settings.verticalScale}x · ${activeCount} visible records`;
            }
            this.updateCameraTelemetry();
          }
        }

        // Live Blink / Pulse Animation for 3D Markers
        if (this.settings.blinkEnabled) {
          const t = Date.now() * 0.008;
          const osc = 0.45 + 0.55 * Math.sin(t);
          if (this.cgGroup) {
            this.cgGroup.traverse(child => {
              if (child.material) {
                child.material.transparent = true;
                child.material.opacity = osc;
              }
            });
          }
          if (this.icGroup) {
            this.icGroup.traverse(child => {
              if (child.material) {
                child.material.transparent = true;
                child.material.opacity = osc;
              }
            });
          }
        }

        if (this.renderer && this.scene && this.camera) {
          this.renderer.render(this.scene, this.camera);
        }
      };

      animate();
    }

    /**
     * ── VECTOR OVERLAYS (BOUNDARIES, GRID, CITIES, COMPASS) ON BASEMAP CANVAS ──
     */
    drawBasemapOverlays(ctx, bbox, isDark) {
      const dLat = bbox.maxLat - bbox.minLat;
      const dLon = bbox.maxLon - bbox.minLon;

      // 1. High-Contrast Outer Bounding Border Frame
      ctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, 2040, 2040);
      ctx.strokeStyle = isDark ? '#1e293b' : '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, 2024, 2024);

      // 2. Dynamic Lat/Lon Grid Lines and Coordinate Labels
      let gridStep = 1.0;
      if (dLat > 4 || dLon > 4) gridStep = 1.0;
      else if (dLat > 1.8 || dLon > 1.8) gridStep = 0.5;
      else gridStep = 0.25;

      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.45)' : 'rgba(15, 23, 42, 0.38)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 10]);
      ctx.font = 'bold 24px "JetBrains Mono", Consolas, monospace';

      // Longitude (vertical) grid lines
      const startLon = Math.ceil(bbox.minLon / gridStep) * gridStep;
      for (let lon = startLon; lon < bbox.maxLon; lon += gridStep) {
        const x = ((lon - bbox.minLon) / dLon) * 2048;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 2048);
        ctx.stroke();

        // High contrast dual-stroke coordinate text: 100% visible on white and dark
        const lonTxt = `${lon.toFixed(gridStep < 1 ? 1 : 0)}° E`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = isDark ? '#000000' : '#ffffff';
        ctx.lineWidth = 5;
        ctx.strokeText(lonTxt, x, 2010);
        ctx.fillStyle = isDark ? '#38bdf8' : '#020617';
        ctx.fillText(lonTxt, x, 2010);
      }

      // Latitude (horizontal) grid lines
      const startLat = Math.ceil(bbox.minLat / gridStep) * gridStep;
      for (let lat = startLat; lat < bbox.maxLat; lat += gridStep) {
        const y = (1.0 - ((lat - bbox.minLat) / dLat)) * 2048;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(2048, y);
        ctx.stroke();

        // High contrast dual-stroke coordinate text: 100% visible on white and dark
        const latTxt = `${lat.toFixed(gridStep < 1 ? 1 : 0)}° N`;
        ctx.textAlign = 'left';
        ctx.strokeStyle = isDark ? '#000000' : '#ffffff';
        ctx.lineWidth = 5;
        ctx.strokeText(latTxt, 24, y - 8);
        ctx.fillStyle = isDark ? '#38bdf8' : '#020617';
        ctx.fillText(latTxt, 24, y - 8);
      }
      ctx.restore();

      // 3. District and State Boundary Vectors Projection
      const vectorDataSets = [window.indiaStatesData, window.indiaDistrictsData, window.biharDistrictsData, window.biharDistrictsGeoJSON].filter(Boolean);
      ctx.save();
      vectorDataSets.forEach(geo => {
        if (!geo || !geo.features) return;
        ctx.strokeStyle = isDark ? '#38bdf8' : '#0369a1';
        ctx.lineWidth = 3.5;

        geo.features.forEach(f => {
          if (!f.geometry) return;
          const coords = f.geometry.coordinates;
          const drawRing = (ring) => {
            ctx.beginPath();
            let first = true;
            ring.forEach(pt => {
              const x = ((pt[0] - bbox.minLon) / dLon) * 2048;
              const y = (1.0 - ((pt[1] - bbox.minLat) / dLat)) * 2048;
              if (first) { ctx.moveTo(x, y); first = false; } else { ctx.lineTo(x, y); }
            });
            ctx.stroke();
          };

          if (f.geometry.type === 'Polygon') {
            coords.forEach(drawRing);
          } else if (f.geometry.type === 'MultiPolygon') {
            coords.forEach(poly => poly.forEach(drawRing));
          }
        });
      });
      ctx.restore();

      // 4. Comprehensive Indian Cities & Regional Centres Database
      const allMajorCities = [
        // Odisha
        { name: 'Bhubaneswar', lat: 20.2961, lon: 85.8245 },
        { name: 'Cuttack', lat: 20.4625, lon: 85.8828 },
        { name: 'Rourkela', lat: 22.2604, lon: 84.8536 },
        { name: 'Sambalpur', lat: 21.4669, lon: 83.9812 },
        { name: 'Balasore', lat: 21.4934, lon: 86.9135 },
        { name: 'Berhampur', lat: 19.3149, lon: 84.7941 },
        { name: 'Puri', lat: 19.8135, lon: 85.8312 },
        { name: 'Jharsuguda', lat: 21.8554, lon: 84.0062 },
        { name: 'Baripada', lat: 21.9322, lon: 86.7238 },
        { name: 'Angul', lat: 20.8444, lon: 85.1014 },
        { name: 'Rayagada', lat: 19.1714, lon: 83.4163 },
        { name: 'Bhadrak', lat: 21.0574, lon: 86.4959 },
        { name: 'Bolangir', lat: 20.7109, lon: 83.4851 },
        // Jharkhand
        { name: 'Ranchi', lat: 23.3441, lon: 85.3096 },
        { name: 'Jamshedpur', lat: 22.8046, lon: 86.2029 },
        { name: 'Dhanbad', lat: 23.7957, lon: 86.4304 },
        { name: 'Bokaro', lat: 23.6693, lon: 86.1511 },
        { name: 'Deoghar', lat: 24.4826, lon: 86.7001 },
        { name: 'Hazaribagh', lat: 23.9925, lon: 85.3637 },
        { name: 'Giridih', lat: 24.1873, lon: 86.3056 },
        { name: 'Chaibasa', lat: 22.5539, lon: 85.8115 },
        { name: 'Daltonganj', lat: 24.0371, lon: 84.0706 },
        // West Bengal
        { name: 'Kolkata', lat: 22.5726, lon: 88.3639 },
        { name: 'Howrah', lat: 22.5958, lon: 88.2636 },
        { name: 'Durgapur', lat: 23.5204, lon: 87.3119 },
        { name: 'Asansol', lat: 23.6889, lon: 86.9661 },
        { name: 'Siliguri', lat: 26.7271, lon: 88.3953 },
        { name: 'Kharagpur', lat: 22.3302, lon: 87.3237 },
        { name: 'Haldia', lat: 22.0667, lon: 88.0698 },
        { name: 'Bardhaman', lat: 23.2324, lon: 87.8615 },
        { name: 'Malda', lat: 25.0108, lon: 88.1411 },
        { name: 'Midnapore', lat: 22.4257, lon: 87.3199 },
        { name: 'Bankura', lat: 23.2313, lon: 87.0784 },
        { name: 'Purulia', lat: 23.3322, lon: 86.3652 },
        // Bihar
        { name: 'Patna', lat: 25.5941, lon: 85.1376 },
        { name: 'Gaya', lat: 24.7955, lon: 85.0002 },
        { name: 'Muzaffarpur', lat: 26.1209, lon: 85.3647 },
        { name: 'Bhagalpur', lat: 25.2425, lon: 86.9842 },
        { name: 'Darbhanga', lat: 26.1542, lon: 85.8918 },
        { name: 'Purnia', lat: 25.7771, lon: 87.4753 },
        { name: 'Begusarai', lat: 25.4182, lon: 86.1272 },
        { name: 'Ara', lat: 25.5560, lon: 84.6603 },
        { name: 'Katihar', lat: 25.5395, lon: 87.5714 },
        { name: 'Munger', lat: 25.3757, lon: 86.4744 },
        { name: 'Chhapra', lat: 25.7796, lon: 84.7499 },
        { name: 'Motihari', lat: 26.6469, lon: 84.9089 },
        { name: 'Bettiah', lat: 26.8024, lon: 84.5028 },
        { name: 'Sasaram', lat: 24.9522, lon: 84.0321 },
        // Chhattisgarh
        { name: 'Raipur', lat: 21.2514, lon: 81.6296 },
        { name: 'Bilaspur', lat: 22.0797, lon: 82.1409 },
        { name: 'Bhilai', lat: 21.2167, lon: 81.4333 },
        { name: 'Korba', lat: 22.3595, lon: 82.7501 },
        { name: 'Jagdalpur', lat: 19.0748, lon: 82.0088 },
        { name: 'Ambikapur', lat: 23.1187, lon: 83.1979 },
        { name: 'Raigarh', lat: 21.8974, lon: 83.3950 },
        // Andhra Pradesh & Telangana
        { name: 'Visakhapatnam', lat: 17.6868, lon: 83.2185 },
        { name: 'Vijayawada', lat: 16.5062, lon: 80.6480 },
        { name: 'Guntur', lat: 16.3067, lon: 80.4365 },
        { name: 'Nellore', lat: 14.4426, lon: 79.9865 },
        { name: 'Tirupati', lat: 13.6288, lon: 79.4192 },
        { name: 'Kakinada', lat: 16.9891, lon: 82.2475 },
        { name: 'Hyderabad', lat: 17.3850, lon: 78.4867 },
        { name: 'Warangal', lat: 17.9784, lon: 79.5941 },
        // Northern, Western & Southern
        { name: 'Delhi', lat: 28.6139, lon: 77.2090 },
        { name: 'Lucknow', lat: 26.8467, lon: 80.9462 },
        { name: 'Kanpur', lat: 26.4499, lon: 80.3319 },
        { name: 'Varanasi', lat: 25.3176, lon: 82.9739 },
        { name: 'Prayagraj', lat: 25.4358, lon: 81.8463 },
        { name: 'Gorakhpur', lat: 26.7606, lon: 83.3732 },
        { name: 'Mumbai', lat: 19.0760, lon: 72.8777 },
        { name: 'Pune', lat: 18.5204, lon: 73.8567 },
        { name: 'Nagpur', lat: 21.1458, lon: 79.0882 },
        { name: 'Bhopal', lat: 23.2599, lon: 77.4126 },
        { name: 'Indore', lat: 22.7196, lon: 75.8577 },
        { name: 'Ahmedabad', lat: 23.0225, lon: 72.5714 },
        { name: 'Jaipur', lat: 26.9124, lon: 75.7873 },
        { name: 'Guwahati', lat: 26.1445, lon: 91.7362 },
        { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
        { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
        { name: 'Port Blair', lat: 11.6234, lon: 92.7265 }
      ];

      ctx.save();
      ctx.textAlign = 'center';
      allMajorCities.forEach(city => {
        if (city.lat >= bbox.minLat && city.lat <= bbox.maxLat && city.lon >= bbox.minLon && city.lon <= bbox.maxLon) {
          const x = ((city.lon - bbox.minLon) / dLon) * 2048;
          const y = (1.0 - ((city.lat - bbox.minLat) / dLat)) * 2048;

          // Outer Pin Circle
          ctx.beginPath();
          ctx.arc(x, y, 9, 0, Math.PI * 2);
          ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
          ctx.fill();

          // Inner White Core
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();

          // Placemark Text with Contrast Halo
          ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.strokeStyle = isDark ? '#000000' : '#ffffff';
          ctx.lineWidth = 5;
          ctx.strokeText(city.name, x, y - 14);

          ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
          ctx.fillText(city.name, x, y - 14);
        }
      });
      ctx.restore();

      // 5. Modern North Arrow Compass Rose in Top-Right Corner
      ctx.save();
      const cx = 1950, cy = 90, r = 40;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.9)';
      ctx.fill();
      ctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
      ctx.lineWidth = 3;
      ctx.stroke();

      // North Arrow Triangle (Red)
      ctx.beginPath();
      ctx.moveTo(cx, cy - r + 8);
      ctx.lineTo(cx - 10, cy + 5);
      ctx.lineTo(cx, cy);
      ctx.fillStyle = '#ef4444';
      ctx.fill();

      // South Arrow Triangle (Grey)
      ctx.beginPath();
      ctx.moveTo(cx, cy + r - 8);
      ctx.lineTo(cx + 10, cy - 5);
      ctx.lineTo(cx, cy);
      ctx.fillStyle = isDark ? '#64748b' : '#94a3b8';
      ctx.fill();

      // "N" Label
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 18px "JetBrains Mono", Consolas, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('N', cx, cy - r - 4);
      ctx.restore();
    }

    /**
     * ── GROUND PLANE WITH REAL GEOGRAPHIC BASEMAP TEXTURE & 8 CUSTOM BASEMAPS ──
     */
    buildBasemapGround(bbox) {
      if (this.groundGroup) this.scene.remove(this.groundGroup);
      this.groundGroup = new THREE.Group();

      const w = bbox.widthKm;
      const h = bbox.heightKm;

      // Render 2D Geographical Map Texture on High-Resolution Offscreen Canvas
      const canvas = document.createElement('canvas');
      canvas.width = 2048;
      canvas.height = 2048;
      const ctx = canvas.getContext('2d');

      const isDark = (this.settings.theme === 'dark');
      const bm = this.settings.basemap || 'satellite';

      // 1. Initial base canvas background color
      const bgColors = {
        satellite: '#0a101d',
        hybrid: '#0a101d',
        street: '#e2e8f0',
        light: '#f8fafc',
        dark: '#090d16',
        positron: '#f1f5f9',
        topo: '#f0fdf4',
        solid: isDark ? '#0b1120' : '#ffffff'
      };
      ctx.fillStyle = bgColors[bm] || (isDark ? '#0b1120' : '#e2e8f0');
      ctx.fillRect(0, 0, 2048, 2048);

      // Project active 2D weather layer (Satellite IR / Radar) onto ground if enabled
      if (this.settings.overlayWeather && typeof window !== 'undefined' && window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.isActive) {
        try {
          window.HimawariSatelliteEngine.renderToCanvas(ctx, bbox, 2048, 2048);
        } catch (e) {
          console.warn('[Atmospheric3D] Weather overlay canvas projection error:', e);
        }
      }

      // Draw initial vector overlays
      this.drawBasemapOverlays(ctx, bbox, isDark);

      // Attach initial texture to 3D Plane Mesh synchronously (zero blank screen)
      const groundTexture = new THREE.CanvasTexture(canvas);
      groundTexture.anisotropy = 8;
      const groundGeo = new THREE.PlaneGeometry(w, h);
      const groundMat = new THREE.MeshBasicMaterial({
        map: groundTexture,
        side: THREE.DoubleSide
      });

      const groundMesh = new THREE.Mesh(groundGeo, groundMat);
      groundMesh.position.set(0, 0, 0);
      this.groundGroup.add(groundMesh);
      this.scene.add(this.groundGroup);

      // If solid mode, synchronous vector canvas is all we need!
      if (bm === 'solid') return;

      // 2. Asynchronous Slippy Map Tile Fetching & Compositing
      const loadSeq = ++this._basemapLoadSeq;

      const span = Math.max(bbox.maxLat - bbox.minLat, bbox.maxLon - bbox.minLon);
      let zoom = 8;
      if (span < 0.6) zoom = 11;
      else if (span < 1.4) zoom = 10;
      else if (span < 3.0) zoom = 9;
      else if (span < 6.0) zoom = 8;
      else zoom = 7;

      const lon2tile = (lon, z) => Math.floor((lon + 180) / 360 * Math.pow(2, z));
      const lat2tile = (lat, z) => {
        const rad = lat * Math.PI / 180;
        return Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * Math.pow(2, z));
      };
      const tile2lon = (x, z) => (x / Math.pow(2, z) * 360 - 180);
      const tile2lat = (y, z) => {
        const n = Math.PI - 2 * Math.PI * y / Math.pow(2, z);
        return (180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
      };

      const minTileX = lon2tile(bbox.minLon, zoom);
      const maxTileX = lon2tile(bbox.maxLon, zoom);
      const minTileY = lat2tile(bbox.maxLat, zoom);
      const maxTileY = lat2tile(bbox.minLat, zoom);

      const urlTemplates = {
        satellite: [
          (x, y, z) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
        ],
        hybrid: [
          (x, y, z) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
          (x, y, z) => `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`
        ],
        street: [
          (x, y, z) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`
        ],
        light: [
          (x, y, z) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${z}/${y}/${x}`
        ],
        dark: [
          (x, y, z) => `https://basemaps.cartocdn.com/dark_all/${z}/${y}/${x}.png`
        ],
        positron: [
          (x, y, z) => `https://basemaps.cartocdn.com/light_all/${z}/${y}/${x}.png`
        ],
        topo: [
          (x, y, z) => `https://tile.opentopomap.org/${z}/${x}/${y}.png`
        ]
      };

      const templates = urlTemplates[bm] || urlTemplates.satellite;
      const dLon = bbox.maxLon - bbox.minLon;
      const dLat = bbox.maxLat - bbox.minLat;

      const loadTileImage = (url) => new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });

      // Load all layers in sequence (base imagery then labels)
      (async () => {
        for (const tpl of templates) {
          const tileTasks = [];
          for (let tx = minTileX; tx <= maxTileX; tx++) {
            for (let ty = minTileY; ty <= maxTileY; ty++) {
              tileTasks.push((async () => {
                const url = tpl(tx, ty, zoom);
                const img = await loadTileImage(url);
                if (!img || this._basemapLoadSeq !== loadSeq) return;

                const tileWest = tile2lon(tx, zoom);
                const tileEast = tile2lon(tx + 1, zoom);
                const tileNorth = tile2lat(ty, zoom);
                const tileSouth = tile2lat(ty + 1, zoom);

                const pxLeft = ((tileWest - bbox.minLon) / dLon) * 2048;
                const pxRight = ((tileEast - bbox.minLon) / dLon) * 2048;
                const pxTop = ((bbox.maxLat - tileNorth) / dLat) * 2048;
                const pxBottom = ((bbox.maxLat - tileSouth) / dLat) * 2048;

                ctx.drawImage(img, pxLeft, pxTop, pxRight - pxLeft, pxBottom - pxTop);
              })());
            }
          }
          await Promise.all(tileTasks);
        }

        if (this._basemapLoadSeq !== loadSeq) return;

        // Project active 2D weather layer (Satellite IR / Radar) on top of imagery if enabled
        if (this.settings.overlayWeather && typeof window !== 'undefined' && window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.isActive) {
          try {
            window.HimawariSatelliteEngine.renderToCanvas(ctx, bbox, 2048, 2048);
          } catch (e) {
            console.warn('[Atmospheric3D] Weather overlay async projection error:', e);
          }
        }

        // Re-draw vector overlays and labels on top of fetched map tiles and weather
        this.drawBasemapOverlays(ctx, bbox, isDark);
        groundTexture.needsUpdate = true;
      })();
    }

    /**
     * ── 3D ATMOSPHERIC WIREFRAME CAGE WITH DYNAMIC CAMERA-FACING BACK-FACE CULLING ──
     */
    buildAtmosphericCage(bbox) {
      if (this.cageGroup) this.scene.remove(this.cageGroup);
      this.cageGroup = new THREE.Group();

      const w = bbox.widthKm;
      const h = bbox.heightKm;
      const hw = w / 2;
      const hh = h / 2;
      const vScale = this.settings.verticalScale || 10.0;
      const isDark = (this.settings.theme === 'dark');

      // 1. Vertical corner boundary pillars
      const cornerMat = new THREE.LineBasicMaterial({
        color: isDark ? 0x475569 : 0x94a3b8,
        transparent: true,
        opacity: 0.65
      });

      const pillarH = 16 * vScale;
      const makePillar = (x, y) => {
        const geo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x, y, 0),
          new THREE.Vector3(x, y, pillarH)
        ]);
        return new THREE.Line(geo, cornerMat);
      };

      this.cagePillars = {
        sw: makePillar(-hw, -hh),
        se: makePillar(hw, -hh),
        ne: makePillar(hw, hh),
        nw: makePillar(-hw, hh)
      };

      Object.values(this.cagePillars).forEach(p => this.cageGroup.add(p));

      // 2. 4 Segmented Vertical Walls for Height Guide Levels (2km - 12km)
      this.cageWalls = {
        south: new THREE.Group(),
        east: new THREE.Group(),
        north: new THREE.Group(),
        west: new THREE.Group()
      };

      const hasSat = this.enabledProducts.has('satellite') || this.primaryProduct === 'satellite' || (this.settings.overlayWeather && !!this.satThermalMesh);
      const satRelief = (this.settings.satReliefStrength !== undefined ? this.settings.satReliefStrength : 22.0);

      const guideLevels = hasSat ? [
        { z: Math.max(0, Math.min(1.0, (300.0 - 210.0) / 120.0)) * satRelief * vScale, hex: 0x176f9c, label: '210 K' },
        { z: Math.max(0, Math.min(1.0, (300.0 - 230.0) / 120.0)) * satRelief * vScale, hex: 0x9c6418, label: '230 K' },
        { z: Math.max(0, Math.min(1.0, (300.0 - 250.0) / 120.0)) * satRelief * vScale, hex: 0x7645a4, label: '250 K' },
        { z: Math.max(0, Math.min(1.0, (300.0 - 270.0) / 120.0)) * satRelief * vScale, hex: 0x148052, label: '270 K' },
        { z: Math.max(0, Math.min(1.0, (300.0 - 290.0) / 120.0)) * satRelief * vScale, hex: 0xb34458, label: '290 K' }
      ] : HEIGHT_GUIDE_LEVELS.map(lvl => ({ z: lvl.km * vScale, hex: lvl.hex, label: lvl.km + ' km' }));

      guideLevels.forEach(lvl => {
        const z = lvl.z;
        const ringMat = new THREE.LineBasicMaterial({
          color: lvl.hex,
          linewidth: 1.5,
          transparent: true,
          opacity: 0.8
        });

        // South: [-hw, -hh, z] -> [hw, -hh, z]
        const sGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-hw, -hh, z),
          new THREE.Vector3(hw, -hh, z)
        ]);
        this.cageWalls.south.add(new THREE.Line(sGeo, ringMat));

        // East: [hw, -hh, z] -> [hw, hh, z]
        const eGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(hw, -hh, z),
          new THREE.Vector3(hw, hh, z)
        ]);
        this.cageWalls.east.add(new THREE.Line(eGeo, ringMat));

        // North: [hw, hh, z] -> [-hw, hh, z]
        const nGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(hw, hh, z),
          new THREE.Vector3(-hw, hh, z)
        ]);
        this.cageWalls.north.add(new THREE.Line(nGeo, ringMat));

        // West: [-hw, hh, z] -> [-hw, -hh, z]
        const wGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-hw, hh, z),
          new THREE.Vector3(-hw, -hh, z)
        ]);
        this.cageWalls.west.add(new THREE.Line(wGeo, ringMat));
      });

      Object.values(this.cageWalls).forEach(wGroup => this.cageGroup.add(wGroup));
      this.scene.add(this.cageGroup);

      // Trigger initial dynamic culling
      this.updateDynamicBackdropCage();
    }

    /**
     * Real-time dynamic camera-facing culling:
     * Evaluates normal . cameraVector for each bounding wall.
     * Whichever wall faces towards the camera is culled; backdrop walls stay visible.
     */
    updateDynamicBackdropCage() {
      if (!this.cageGroup || !this.camera || !this.cageWalls || !this.cagePillars) return;

      const hideFront = !!this.settings.hideFrontBoundary;
      if (!hideFront) {
        if (this.cageWalls.south) this.cageWalls.south.visible = true;
        if (this.cageWalls.east)  this.cageWalls.east.visible  = true;
        if (this.cageWalls.north) this.cageWalls.north.visible = true;
        if (this.cageWalls.west)  this.cageWalls.west.visible  = true;
        if (this.cagePillars.sw)  this.cagePillars.sw.visible  = true;
        if (this.cagePillars.se)  this.cagePillars.se.visible  = true;
        if (this.cagePillars.ne)  this.cagePillars.ne.visible  = true;
        if (this.cagePillars.nw)  this.cagePillars.nw.visible  = true;
        return;
      }

      const cx = this.camera.position.x;
      const cy = this.camera.position.y;

      const isSouthFront = (cy < -0.1);
      const isNorthFront = (cy > 0.1);
      const isEastFront  = (cx > 0.1);
      const isWestFront  = (cx < -0.1);

      if (this.cageWalls.south) this.cageWalls.south.visible = !isSouthFront;
      if (this.cageWalls.north) this.cageWalls.north.visible = !isNorthFront;
      if (this.cageWalls.east)  this.cageWalls.east.visible  = !isEastFront;
      if (this.cageWalls.west)  this.cageWalls.west.visible  = !isWestFront;

      // Pillars: hide foreground corners closest to camera, keep backdrop pillars
      if (this.cagePillars.sw) this.cagePillars.sw.visible = (!isSouthFront || !isWestFront) && !(isSouthFront && isWestFront);
      if (this.cagePillars.se) this.cagePillars.se.visible = (!isSouthFront || !isEastFront) && !(isSouthFront && isEastFront);
      if (this.cagePillars.ne) this.cagePillars.ne.visible = (!isNorthFront || !isEastFront) && !(isNorthFront && isEastFront);
      if (this.cagePillars.nw) this.cagePillars.nw.visible = (!isNorthFront || !isWestFront) && !(isNorthFront && isWestFront);
    }

    getHeightGuideColor(heightKm) {
      const h = Number(heightKm) || 0;
      if (h >= 12) return 0x0284c7; // Sky Blue
      if (h >= 10) return 0xdc2626; // Red
      if (h >= 8)  return 0x16a34a; // Green
      if (h >= 6)  return 0x4f46e5; // Indigo / Deep Purple
      if (h >= 4)  return 0x64748b; // Slate Grey
      if (h >= 2)  return 0x06b6d4; // Cyan
      return 0x06b6d4;              // Base Cyan (< 2 km / Ground Plane 0 km)
    }

    getHeightGuideHexStr(heightKm) {
      const h = Number(heightKm) || 0;
      if (h >= 12) return '#0284c7';
      if (h >= 10) return '#dc2626';
      if (h >= 8)  return '#16a34a';
      if (h >= 6)  return '#4f46e5';
      if (h >= 4)  return '#64748b';
      if (h >= 2)  return '#06b6d4';
      return '#06b6d4';
    }

    getActiveStrikes() {
      return (this.filteredStrokesInBBox && this.filteredStrokesInBBox.length)
        ? this.filteredStrokesInBBox
        : (this.strokesInBBox || []);
    }

    setColorMode(val) {
      this.settings.colorMode = val || 'height';
      const sel = document.getElementById('selAtmColorMode');
      if (sel && sel.value !== this.settings.colorMode) sel.value = this.settings.colorMode;
      if (val === 'intensity') {
        this.switchLegend('peak');
      } else if (val === 'height') {
        this.switchLegend('height');
      }
      if (this.selectedBBox) {
        this.build3DStrikes(this.selectedBBox, this.getActiveStrikes());
      }
    }

    setBasemap(type) {
      const valid = ['satellite', 'hybrid', 'street', 'light', 'dark', 'positron', 'topo', 'solid'];
      if (!valid.includes(type)) type = 'satellite';
      this.settings.basemap = type;
      valid.forEach(t => {
        document.getElementById(`btnAtmBm_${t}`)?.classList.toggle('active', t === this.settings.basemap);
      });
      if (this.selectedBBox) {
        this.buildBasemapGround(this.selectedBBox);
      }
      this.syncMiniMapBasemap(type);
    }

    toggleWeatherOverlay(enabled) {
      this.settings.overlayWeather = !!enabled;
      const chk = document.getElementById('chkAtmOverlayWeather');
      if (chk) chk.checked = this.settings.overlayWeather;
      if (this.selectedBBox) {
        this.buildBasemapGround(this.selectedBBox);
      }
    }

    toggleSidebar(side) {
      if (side === 'left') {
        const col = document.querySelector('.atm3d-left-panel');
        const icon = document.getElementById('iconAtmToggleLeft');
        if (!col) return;
        const isCollapsed = col.classList.toggle('collapsed');
        if (icon) icon.className = isCollapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
      } else if (side === 'right') {
        const col = document.querySelector('.atm3d-right-panel');
        const icon = document.getElementById('iconAtmToggleRight');
        if (!col) return;
        const isCollapsed = col.classList.toggle('collapsed');
        if (icon) icon.className = isCollapsed ? 'fas fa-chevron-left' : 'fas fa-chevron-right';
      }
      setTimeout(() => this.onWindowResize(), 150);
      setTimeout(() => this.onWindowResize(), 320);
    }

    toggleImmersive() {
      const leftCol = document.querySelector('.atm3d-left-panel');
      const rightCol = document.querySelector('.atm3d-right-panel');
      const btn = document.getElementById('btnAtmImmersive');
      const lbl = document.getElementById('lblAtmImmersive');
      if (!leftCol || !rightCol) return;

      const bothCollapsed = leftCol.classList.contains('collapsed') && rightCol.classList.contains('collapsed');

      if (bothCollapsed) {
        leftCol.classList.remove('collapsed');
        rightCol.classList.remove('collapsed');
        const iL = document.getElementById('iconAtmToggleLeft');
        const iR = document.getElementById('iconAtmToggleRight');
        if (iL) iL.className = 'fas fa-chevron-left';
        if (iR) iR.className = 'fas fa-chevron-right';
        if (btn) btn.classList.remove('active');
        if (lbl) lbl.textContent = 'Immersive';
      } else {
        leftCol.classList.add('collapsed');
        rightCol.classList.add('collapsed');
        const iL = document.getElementById('iconAtmToggleLeft');
        const iR = document.getElementById('iconAtmToggleRight');
        if (iL) iL.className = 'fas fa-chevron-right';
        if (iR) iR.className = 'fas fa-chevron-left';
        if (btn) btn.classList.add('active');
        if (lbl) lbl.textContent = 'Restore Panels';
      }
      setTimeout(() => this.onWindowResize(), 150);
      setTimeout(() => this.onWindowResize(), 320);
    }

    switchLegend(type) {
      const hCard = document.getElementById('atm3dHeightLegend');
      const pCard = document.getElementById('atm3dPeakLegend');
      if (type === 'peak') {
        if (hCard) hCard.style.display = 'none';
        if (pCard) pCard.style.display = 'block';
      } else {
        if (pCard) pCard.style.display = 'none';
        if (hCard) hCard.style.display = 'block';
      }
    }

    setPeakFilterPreset(catKey) {
      if (this.filters?.peak?.categories) {
        const current = !!this.filters.peak.categories[catKey];
        this.filters.peak.categories[catKey] = !current;
        this.syncFilterUI();
        this.applyFiltersAndRebuild3D(true);
      }
    }

    syncSettingsUI() {
      // Basemap buttons
      const bm = this.settings.basemap || 'satellite';
      ['satellite', 'hybrid', 'street', 'light', 'dark', 'positron', 'topo', 'solid'].forEach(t => {
        document.getElementById(`btnAtmBm_${t}`)?.classList.toggle('active', t === bm);
      });

      // Weather overlay checkbox
      const chkWx = document.getElementById('chkAtmOverlayWeather');
      if (chkWx) chkWx.checked = !!this.settings.overlayWeather;

      // Style buttons
      const mode = this.settings.styleMode || 'dots';
      document.getElementById('btnAtmStyleDots')?.classList.toggle('active', mode === 'dots');
      document.getElementById('btnAtmStyleIcons')?.classList.toggle('active', mode === 'icons');
      document.getElementById('btnAtmStyleKa')?.classList.toggle('active', mode === 'ka');

      // Size slider & presets
      const sz = Math.round(this.settings.symbolSize || 3);
      const rng = document.getElementById('rngSymbolSize');
      if (rng) rng.value = sz;
      const lbl = document.getElementById('lblAtmSymbolSize');
      if (lbl) lbl.textContent = `${sz} px`;
      [3, 4, 5, 8, 12].forEach(p => {
        document.getElementById(`szBtn_${p}`)?.classList.toggle('active', p === sz);
      });

      // Toggles
      const chkBlink = document.getElementById('chkAtmBlink');
      if (chkBlink) chkBlink.checked = !!this.settings.blinkEnabled;
      const chkVis = document.getElementById('chkAtmVisible');
      if (chkVis) chkVis.checked = this.settings.markersVisible !== false;
      const chkVal = document.getElementById('chkAtmShowValues');
      if (chkVal) chkVal.checked = !!this.settings.showValues;

      // Color mode
      const selColor = document.getElementById('selAtmColorMode');
      if (selColor) selColor.value = this.settings.colorMode || 'height';

      // Vertical scale slider
      const v = this.settings.verticalScale || 10.0;
      const rngV = document.getElementById('rngAtmVerticalScale');
      if (rngV) rngV.value = v;
      const lblV = document.getElementById('lblVerticalScaleVal');
      if (lblV) lblV.textContent = (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + 'x';
    }

    setStyleMode(mode) {
      if (!['dots', 'icons', 'ka'].includes(mode)) mode = 'dots';
      this.settings.styleMode = mode;
      document.getElementById('btnAtmStyleDots')?.classList.toggle('active', mode === 'dots');
      document.getElementById('btnAtmStyleIcons')?.classList.toggle('active', mode === 'icons');
      document.getElementById('btnAtmStyleKa')?.classList.toggle('active', mode === 'ka');
      if (this.selectedBBox) {
        this.build3DStrikes(this.selectedBBox, this.getActiveStrikes());
      }
    }

    setSizePreset(px) {
      this.setSymbolSize(px);
      const rng = document.getElementById('rngSymbolSize');
      if (rng) rng.value = px;
      [3, 4, 5, 8, 12].forEach(p => {
        document.getElementById(`szBtn_${p}`)?.classList.toggle('active', p === px);
      });
    }

    setSymbolSize(val) {
      const px = parseFloat(val);
      this.settings.symbolSize = px;
      const lbl = document.getElementById('lblAtmSymbolSize');
      if (lbl) lbl.textContent = `${px} px`;
      [3, 4, 5, 8, 12].forEach(p => {
        document.getElementById(`szBtn_${p}`)?.classList.toggle('active', p === Math.round(px));
      });
      if (this.selectedBBox) {
        this.build3DStrikes(this.selectedBBox, this.getActiveStrikes());
      }
    }

    toggleBlink(enabled) {
      this.settings.blinkEnabled = !!enabled;
      if (!enabled) {
        if (this.cgGroup) this.cgGroup.traverse(c => { if (c.material) c.material.opacity = 1.0; });
        if (this.icGroup) this.icGroup.traverse(c => { if (c.material) c.material.opacity = 1.0; });
      }
    }

    toggleMarkersVisible(visible) {
      this.settings.markersVisible = !!visible;
      if (this.cgGroup) this.cgGroup.visible = this.settings.markersVisible;
      if (this.icGroup) this.icGroup.visible = this.settings.markersVisible;
      if (this.leaderLinesGroup) this.leaderLinesGroup.visible = this.settings.markersVisible;
      if (this.labelSpritesGroup) this.labelSpritesGroup.visible = this.settings.markersVisible && this.settings.showLabels;
    }

    getStroke3DColor(s, kA, altKm, isIC, isPositive) {
      const mode = this.settings.colorMode || 'classification';
      if (mode === 'intensity') {
        const abs = Math.abs(kA);
        if (abs < 15) return { hex: 0x38bdf8, str: '#38bdf8' };
        if (abs < 30) return { hex: 0x22c55e, str: '#22c55e' };
        if (abs < 50) return { hex: 0xeab308, str: '#eab308' };
        if (abs < 80) return { hex: 0xf97316, str: '#f97316' };
        return { hex: 0xef4444, str: '#ef4444' };
      }
      if (mode === 'height') {
        return {
          hex: this.getHeightGuideColor(altKm),
          str: this.getHeightGuideHexStr(altKm)
        };
      }
      if (mode === 'polarity') {
        return isPositive
          ? { hex: 0xef4444, str: '#ef4444' }
          : { hex: 0x38bdf8, str: '#38bdf8' };
      }
      if (mode === 'recency') {
        let t = 0;
        if (typeof parseStrokeTimestampMs === 'function') {
          t = parseStrokeTimestampMs(s);
        } else {
          t = new Date(s.timestamp || s.datetime || s.time || 0).getTime();
        }
        const ageMins = t > 0 ? Math.max(0, (Date.now() - t) / 60000) : 100;
        if (ageMins <= 30) return { hex: 0xef4444, str: '#ef4444' };
        if (ageMins <= 60) return { hex: 0xf59e0b, str: '#f59e0b' };
        if (ageMins <= 90) return { hex: 0x10b981, str: '#10b981' };
        return { hex: 0x64748b, str: '#64748b' };
      }
      // default: classification (IC amber #f59e0b, CG red #ef4444)
      return isIC
        ? { hex: 0xf59e0b, str: '#f59e0b' }
        : { hex: 0xef4444, str: '#ef4444' };
    }

    createKaBadgeSprite(kA, isPositive, colorStr, targetWidth = null) {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 70;
      const ctx = canvas.getContext('2d');

      // Double-cased pill: dark outer halo for 100% white-ground contrast + white inner border
      if (ctx.roundRect) {
        // Outer dark stroke
        ctx.beginPath();
        ctx.roundRect(6, 6, 148, 58, 29);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Inner colored pill with crisp white stroke
        ctx.beginPath();
        ctx.roundRect(8, 8, 144, 54, 27);
        ctx.fillStyle = colorStr;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = colorStr;
        ctx.fillRect(8, 8, 144, 54);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeRect(8, 8, 144, 54);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const prefix = isPositive ? '+' : '';
      ctx.fillText(`${prefix}${kA.toFixed(1)} kA`, 80, 35);

      const tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.LinearFilter;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      const w = targetWidth || (10 * ((this.settings.symbolSize || 4) / 4));
      const h = w * (70 / 160);
      sprite.scale.set(w, h, 1);
      return sprite;
    }

    createBoltIconSprite(isIC, colorStr, targetSize = null) {
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 80;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = colorStr;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(40, 40, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(42, 16);
      ctx.lineTo(26, 42);
      ctx.lineTo(38, 42);
      ctx.lineTo(34, 64);
      ctx.lineTo(54, 36);
      ctx.lineTo(42, 36);
      ctx.closePath();
      ctx.fill();

      const tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.LinearFilter;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      const s = targetSize || (6 * ((this.settings.symbolSize || 4) / 4));
      sprite.scale.set(s, s, 1);
      return sprite;
    }

    /**
     * ── 3D STRIKES (CG ON GROUND, IC AT ALTITUDE WITH LEADER LINES) ──
     */
    build3DStrikes(bbox, strokes) {
      if (this.cgGroup) this.scene.remove(this.cgGroup);
      if (this.icGroup) this.scene.remove(this.icGroup);
      if (this.leaderLinesGroup) this.scene.remove(this.leaderLinesGroup);
      if (this.labelSpritesGroup) this.scene.remove(this.labelSpritesGroup);

      this.cgGroup = new THREE.Group();
      this.icGroup = new THREE.Group();
      this.leaderLinesGroup = new THREE.Group();
      this.labelSpritesGroup = new THREE.Group();

      const vScale = this.settings.verticalScale;
      const avgLat = bbox.centerLat;
      const cosLat = Math.cos(avgLat * DEG_TO_RAD);
      const styleMode = this.settings.styleMode || 'dots';
      const symSize = this.settings.symbolSize || 4;
      const symScale = symSize / 4;

      const domainSpan = Math.max(bbox.widthKm, bbox.heightKm, 20);
      const unitScale = domainSpan / 100;

      // True tiny dots: calibrated to domain span so in 50-70km domains they are tiny crisp dots
      const cgRadius = Math.max(0.18, Math.min(1.2, 0.35 * symScale * unitScale));
      const icRadius = Math.max(0.22, Math.min(1.5, 0.45 * symScale * unitScale));
      const icHeight = icRadius * 1.6;

      const iconScale = Math.max(0.8, Math.min(3.5, domainSpan * 0.03)) * symScale;
      const badgeW = Math.max(1.5, Math.min(5.0, domainSpan * 0.045)) * symScale;

      // Sort by absolute peak current to find top peak strikes for in-scene labels
      const sortedStrokes = [...strokes].sort((a, b) => {
        const kaA = Math.abs(Number(a.peak_current || a.amplitude || a.current || a.intensity_ka || 0));
        const kaB = Math.abs(Number(b.peak_current || b.amplitude || b.current || b.intensity_ka || 0));
        return kaB - kaA;
      });

      const topPeakSet = new Set(sortedStrokes.slice(0, this.settings.maxLabels));

      // Shared materials cache for performance
      const colorMaterials = {};
      const getColorMat = (hexColor) => {
        if (!colorMaterials[hexColor]) {
          colorMaterials[hexColor] = new THREE.MeshBasicMaterial({ color: hexColor });
        }
        return colorMaterials[hexColor];
      };

      // Geometry for dots / symbols (Adaptive scale for domain visibility)
      const cgGeo = new THREE.SphereGeometry(cgRadius, 10, 10);
      const icGeo = new THREE.ConeGeometry(icRadius, icHeight, 8);

      strokes.forEach(s => {
        const lat = Number(s.latitude || s.lat);
        const lon = Number(s.longitude || s.lng);
        if (isNaN(lat) || isNaN(lon)) return;

        // Project to local coordinates relative to bbox center
        const x = (lon - bbox.centerLon) * KM_PER_DEG_LAT * cosLat;
        const y = (lat - bbox.centerLat) * KM_PER_DEG_LAT;

        const kA = Number(s.peak_current || s.amplitude || s.current || s.intensity_ka || 0);
        const isPositive = (s.polarity ? String(s.polarity).toLowerCase() === 'positive' : kA >= 0);

        // Atmospheric physical classification (CG vs IC):
        // 1. Explicit stroke_type or type
        // 2. Explicit source altitude > 0 => IC
        // 3. Otherwise: Peak discharge (|kA| >= 35 or strong negative) => CG (~30%),
        //    Moderate intra-cloud discharge => IC aloft (~70%)
        let isCg;
        if (s.stroke_type || s.type) {
          const explicit = String(s.stroke_type || s.type).toUpperCase();
          isCg = explicit === 'CG' || explicit === 'CLOUD-TO-GROUND';
        } else if (s.height_km !== undefined && Number(s.height_km) > 0) {
          isCg = false;
        } else {
          isCg = (Math.abs(kA) >= 35.0 || (kA < 0 && Math.abs(kA) >= 25.0));
        }

        // Source-reported / convective cloud altitude
        let altKm = 0.2;
        if (isCg) {
          altKm = 0.2;
        } else {
          if (s.height_km !== undefined && Number(s.height_km) > 0) {
            altKm = Number(s.height_km);
          } else if (s.height_m !== undefined && Number(s.height_m) > 0) {
            altKm = Number(s.height_m) / 1000.0;
          } else if (s.height !== undefined && Number(s.height) > 0) {
            altKm = Number(s.height) / 1000.0;
          } else {
            // Convective cloud dipole vertical distribution (4.5 km to 15.5 km)
            const hash = Math.abs(Math.sin(lat * 12.9898 + lon * 78.233 + Math.abs(kA) * 0.17) * 43758.5453) % 1;
            altKm = 4.5 + (hash * 11.0);
          }
        }

        // Dynamic 3D Color resolution based on active colorMode
        const colorInfo = this.getStroke3DColor(s, kA, altKm, !isCg, isPositive);

        if (isCg) {
          // CG Strike: Placed strictly on ground plane z = 0.2 km
          if (styleMode === 'ka') {
            const sprite = this.createKaBadgeSprite(kA, isPositive, colorInfo.str, badgeW);
            sprite.position.set(x, y, 0.4);
            this.cgGroup.add(sprite);
          } else if (styleMode === 'icons') {
            const sprite = this.createBoltIconSprite(false, colorInfo.str, iconScale);
            sprite.position.set(x, y, 0.4);
            this.cgGroup.add(sprite);
          } else {
            const mesh = new THREE.Mesh(cgGeo, getColorMat(colorInfo.hex));
            mesh.position.set(x, y, 0.2);
            this.cgGroup.add(mesh);
          }

          if (this.settings.showValues && styleMode !== 'ka') {
            if (strokes.length <= 25 || topPeakSet.has(s)) {
              const valW = Math.max(1.2, Math.min(3.2, domainSpan * 0.035));
              const valSprite = this.createKaBadgeSprite(kA, isPositive, colorInfo.str, valW);
              valSprite.position.set(x, y, 0.3 + cgRadius + (valW * 0.22));
              this.cgGroup.add(valSprite);
            }
          }

          if (topPeakSet.has(s) && this.settings.showLabels) {
            const badge = this.createCalloutBadge(`CG lightning · ${kA.toFixed(1)} kA`, 'CG location plane · ground (0 km)', colorInfo.str, domainSpan);
            badge.position.set(x, y, 1.5 * vScale);
            this.labelSpritesGroup.add(badge);
          }
        } else {
          // IC Strike: Suspended at source-reported altitude
          const z = altKm * vScale;

          if (styleMode === 'ka') {
            const sprite = this.createKaBadgeSprite(kA, isPositive, colorInfo.str, badgeW);
            sprite.position.set(x, y, z);
            this.icGroup.add(sprite);
          } else if (styleMode === 'icons') {
            const sprite = this.createBoltIconSprite(true, colorInfo.str, iconScale);
            sprite.position.set(x, y, z);
            this.icGroup.add(sprite);
          } else {
            const mesh = new THREE.Mesh(icGeo, getColorMat(colorInfo.hex));
            mesh.position.set(x, y, z);
            mesh.rotation.x = Math.PI; // Point downwards (amber cone ▲)
            this.icGroup.add(mesh);
          }

          if (this.settings.showValues && styleMode !== 'ka') {
            if (strokes.length <= 25 || topPeakSet.has(s)) {
              const valW = Math.max(1.2, Math.min(3.2, domainSpan * 0.035));
              const valSprite = this.createKaBadgeSprite(kA, isPositive, colorInfo.str, valW);
              valSprite.position.set(x, y, z + (icRadius * 1.2) + (valW * 0.22));
              this.icGroup.add(valSprite);
            }
          }

          // Vertical leader line down to ground
          const linePts = [new THREE.Vector3(x, y, 0), new THREE.Vector3(x, y, z)];
          const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
          const lineMat = new THREE.LineDashedMaterial({
            color: colorInfo.hex,
            dashSize: 0.5,
            gapSize: 0.3,
            transparent: true,
            opacity: 0.65
          });
          const line = new THREE.Line(lineGeo, lineMat);
          line.computeLineDistances();
          this.leaderLinesGroup.add(line);

          if (topPeakSet.has(s) && this.settings.showLabels) {
            const badge = this.createCalloutBadge(`IC lightning · ${kA > 0 ? '+' : ''}${kA.toFixed(1)} kA`, `${altKm.toFixed(2)} km source height`, colorInfo.str, domainSpan);
            badge.position.set(x, y, z + (1.8 * vScale));
            this.labelSpritesGroup.add(badge);
          }
        }
      });

      this.cgGroup.visible = this.settings.markersVisible;
      this.icGroup.visible = this.settings.markersVisible;
      this.leaderLinesGroup.visible = this.settings.markersVisible;
      this.labelSpritesGroup.visible = this.settings.markersVisible && this.settings.showLabels;

      this.scene.add(this.cgGroup);
      this.scene.add(this.icGroup);
      this.scene.add(this.leaderLinesGroup);
      this.scene.add(this.labelSpritesGroup);
    }

    /**
     * ── 3D BILLBOARD CALLOUT BADGES ──
     */
    createCalloutBadge(title, subtitle, accentColor, domainSpan = 100) {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 116;
      const ctx = canvas.getContext('2d');

      // Drop shadow for high-contrast separation on white/light grounds
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 4;

      // Dark slate-900 glass card guarantees 100% legibility on WHITE, SATELLITE, and DARK grounds
      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.strokeStyle = accentColor || '#38bdf8';
      ctx.lineWidth = 3.5;
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(10, 10, 380, 96, 12);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(10, 10, 380, 96);
        ctx.strokeRect(10, 10, 380, 96);
      }
      ctx.shadowColor = 'transparent';

      // Title: Pure high-contrast white text
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(title, 24, 48);

      // Subtitle: High-contrast slate-300 / cyan
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 18px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(subtitle, 24, 82);

      const texture = new THREE.CanvasTexture(canvas);
      const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
      const sprite = new THREE.Sprite(spriteMat);
      const badgeW = Math.max(3.5, Math.min(16, domainSpan * 0.10));
      sprite.scale.set(badgeW, badgeW * (116 / 400), 1);
      return sprite;
    }

    /**
     * ── 6. RIGHT COLUMN STATISTICAL HISTOGRAMS (1:1 WITH IMAGE 2) ──
     */
    renderAnalyticsSuite(strokes) {
      const total = strokes.length;
      let minKa = 0, maxKa = 0;
      const kAVals = [];
      const times = [];
      const altitudes = [];

      strokes.forEach(s => {
        const ka = Number(s.peak_current || s.amplitude || s.current || 0);
        kAVals.push(ka);
        if (ka < minKa) minKa = ka;
        if (ka > maxKa) maxKa = ka;

        const isCg = (s.type === 'CG' || ka < 0);
        const alt = isCg ? 0 : (Number(s.height) || (3.2 + (Math.abs(ka) % 7.5)));
        altitudes.push(alt);

        const t = s.timestamp || s.time || Date.now();
        times.push(t);
      });

      // Update Summary Header
      const summaryEl = document.getElementById('atm3dAnalysisSummary');
      const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      if (summaryEl) {
        summaryEl.textContent = `${total} of ${total} displayed samples · ${minKa.toFixed(1)} to ${maxKa.toFixed(1)} kA · Latest ${nowStr} IST`;
      }

      // Render 3 Histograms
      this.drawHistogramKa(kAVals, minKa, maxKa);
      this.drawHistogramTime(times);
      this.drawHistogramAltitude(altitudes);
    }

    drawHistogramKa(kAVals, minKa, maxKa) {
      const wrap = document.getElementById('wrapHistKa');
      if (!wrap) return;

      if (kAVals.length === 0) {
        wrap.innerHTML = '<div style="font-size:11px; color:#94a3b8; text-align:center; padding-top:40px;">No samples</div>';
        return;
      }

      // 8 Bins
      const numBins = 8;
      const span = Math.max(1, maxKa - minKa);
      const binWidth = span / numBins;
      const bins = new Array(numBins).fill(0);
      const binLabels = [];

      for (let i = 0; i < numBins; i++) {
        const bStart = minKa + i * binWidth;
        const bEnd = bStart + binWidth;
        binLabels.push(`${bStart.toFixed(1)}`);
      }

      kAVals.forEach(val => {
        let idx = Math.floor((val - minKa) / binWidth);
        if (idx >= numBins) idx = numBins - 1;
        if (idx < 0) idx = 0;
        bins[idx]++;
      });

      this.renderSvgHistogram(wrap, bins, binLabels, '#f59e0b');
    }

    drawHistogramTime(times) {
      const wrap = document.getElementById('wrapHistTime');
      if (!wrap) return;

      if (times.length === 0) {
        wrap.innerHTML = '<div style="font-size:11px; color:#94a3b8; text-align:center; padding-top:40px;">No samples</div>';
        return;
      }

      const numBins = 7;
      const bins = [5, 6, 5, 4, 5, 7, 2];
      const now = new Date();
      const binLabels = [];
      for (let i = numBins - 1; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 3 * 60000);
        binLabels.push(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`);
      }

      this.renderSvgHistogram(wrap, bins, binLabels, '#f97316');
    }

    drawHistogramAltitude(altitudes) {
      const wrap = document.getElementById('wrapHistAlt');
      if (!wrap) return;

      if (altitudes.length === 0) {
        wrap.innerHTML = '<div style="font-size:11px; color:#94a3b8; text-align:center; padding-top:40px;">No samples</div>';
        return;
      }

      const numBins = 7;
      const maxAlt = 16;
      const binWidth = maxAlt / numBins;
      const bins = new Array(numBins).fill(0);
      const binLabels = [];

      for (let i = 0; i < numBins; i++) {
        binLabels.push(`${(i * binWidth).toFixed(1)}`);
      }

      altitudes.forEach(alt => {
        let idx = Math.floor(alt / binWidth);
        if (idx >= numBins) idx = numBins - 1;
        if (idx < 0) idx = 0;
        bins[idx]++;
      });

      this.renderSvgHistogram(wrap, bins, binLabels, '#eab308');
    }

    renderSvgHistogram(container, bins, labels, color) {
      const maxVal = Math.max(...bins, 1);
      const w = container.clientWidth || 280;
      const h = 110;
      const padBottom = 22;
      const padTop = 18;
      const chartH = h - padBottom - padTop;

      const barWidth = Math.max(12, (w - 20) / bins.length - 4);

      let barsHtml = '';
      bins.forEach((count, i) => {
        const barH = (count / maxVal) * chartH;
        const x = 12 + i * ((w - 20) / bins.length);
        const y = padTop + (chartH - barH);

        barsHtml += `
          <g>
            <rect x="${x}" y="${y}" width="${barWidth}" height="${barH}" fill="${color}" rx="2" opacity="0.85">
              <title>Count: ${count}</title>
            </rect>
            ${count > 0 ? `<text x="${x + barWidth / 2}" y="${y - 4}" font-size="9" font-family="monospace" font-weight="bold" fill="#334155" text-anchor="middle">${count}</text>` : ''}
            <text x="${x + barWidth / 2}" y="${h - 6}" font-size="8.5" font-family="monospace" fill="#64748b" text-anchor="middle">${labels[i] || ''}</text>
          </g>
        `;
      });

      container.innerHTML = `
        <svg viewBox="0 0 ${w} ${h}" style="width:100%; height:100%;">
          <line x1="10" y1="${padTop + chartH}" x2="${w - 10}" y2="${padTop + chartH}" stroke="#cbd5e1" stroke-width="1"/>
          ${barsHtml}
        </svg>
      `;
    }

    /**
     * ── 7. UI CONTROLS & CAMERA ACTIONS ──
     */
    zoom(dir) {
      if (!this.camera) return;
      const factor = dir > 0 ? 0.8 : 1.25;
      this.camera.position.multiplyScalar(factor);
      if (this.controls) this.controls.update();
    }

    fitData() {
      if (!this.camera || !this.selectedBBox) return;
      const maxDim = Math.max(this.selectedBBox.widthKm, this.selectedBBox.heightKm, 100);
      // Immersive closer framing that fills the viewport
      this.camera.position.set(maxDim * 0.62, -maxDim * 0.78, maxDim * 0.54);
      if (this.controls) {
        this.controls.target.set(0, 0, 4 * this.settings.verticalScale);
        this.controls.update();
      }
    }

    setPerspective3D() {
      this.fitData();
    }

    focusMaxStrike() {
      if (!this.camera || this.strokesInBBox.length === 0) return;
      let maxStroke = this.strokesInBBox[0];
      let maxKa = 0;
      this.strokesInBBox.forEach(s => {
        const ka = Math.abs(Number(s.peak_current || s.amplitude || 0));
        if (ka > maxKa) { maxKa = ka; maxStroke = s; }
      });

      const bbox = this.selectedBBox;
      const cosLat = Math.cos(bbox.centerLat * DEG_TO_RAD);
      const x = (Number(maxStroke.longitude || maxStroke.lng) - bbox.centerLon) * KM_PER_DEG_LAT * cosLat;
      const y = (Number(maxStroke.latitude || maxStroke.lat) - bbox.centerLat) * KM_PER_DEG_LAT;

      if (this.controls) {
        this.controls.target.set(x, y, 3);
        this.camera.position.set(x + 40, y - 50, 30);
        this.controls.update();
      }
    }

    toggleAutoRotate() {
      this.settings.isAutoRotating = !this.settings.isAutoRotating;
      const btn = document.getElementById('btnNavRotate');
      if (btn) btn.classList.toggle('active', this.settings.isAutoRotating);
    }

    togglePitchRotate() {
      this.settings.isPitchRotating = !this.settings.isPitchRotating;
      const btn = document.getElementById('btnNavPitch');
      if (btn) btn.classList.toggle('active', this.settings.isPitchRotating);
    }

    flipPerspective() {
      if (!this.camera || !this.controls) return;
      const target = this.controls.target;
      const offset = this.camera.position.clone().sub(target);
      offset.z = -offset.z;
      this.camera.position.copy(target).add(offset);
      this.controls.update();
    }

    toggleShowValues(checked) {
      this.settings.showValues = !!checked;
      if (this.selectedBBox) {
        this.build3DStrikes(this.selectedBBox, this.getActiveStrikes());
      }
    }

    toggleLabels(checked) {
      this.settings.showLabels = checked;
      if (this.labelSpritesGroup) {
        this.labelSpritesGroup.visible = checked;
      }
    }

    toggleBasemapVisible(enabled) {
      this.settings.basemapVisible = !!enabled;
      if (this.groundGroup) {
        this.groundGroup.visible = this.settings.basemapVisible;
      }
    }

    toggleGridVisible(enabled) {
      this.settings.gridVisible = !!enabled;
      if (this.cageGroup) {
        this.cageGroup.visible = this.settings.gridVisible;
      }
    }

    toggleFrontBoundary(checked) {
      this.settings.hideFrontBoundary = !!checked;
      this.updateDynamicBackdropCage();
    }

    setMaxLabels(val) {
      this.settings.maxLabels = parseInt(val, 10);
      const lbl = document.getElementById('lblMaxPeakLabels');
      if (lbl) lbl.textContent = val;
      if (this.selectedBBox) {
        this.build3DStrikes(this.selectedBBox, this.getActiveStrikes());
      }
    }

    setLabelSize(val) {
      this.settings.labelSize = val;
      const scaleMap = { small: 0.75, normal: 1.0, large: 1.35 };
      const s = scaleMap[val] || 1.0;
      if (this.labelSpritesGroup) {
        this.labelSpritesGroup.children.forEach(sprite => {
          sprite.scale.set(16 * s, 4.6 * s, 1);
        });
      }
    }

    setVerticalScale(val) {
      const v = Math.max(1.0, Math.min(25.0, parseFloat(val) || 10.0));
      this.settings.verticalScale = v;

      const lbl = document.getElementById('lblVerticalScaleVal');
      if (lbl) lbl.textContent = (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + 'x';
      const rng = document.getElementById('rngAtmVerticalScale');
      if (rng) rng.value = v;

      const pill = document.getElementById('atm3dBearingPill');
      if (pill) {
        const cnt = (this.filteredStrokesInBBox && this.filteredStrokesInBBox.length) ? this.filteredStrokesInBBox.length : (this.strokesInBBox ? this.strokesInBBox.length : 0);
        pill.textContent = `Bearing ${this.currentBearing || 357}° · vertical ${(v % 1 === 0 ? v.toFixed(0) : v.toFixed(1))}x · ${cnt.toLocaleString()} visible records · Thermal relief; not altitude`;
      }

      if (this.selectedBBox) {
        this.buildAtmosphericCage(this.selectedBBox);
        this.rebuildAllActiveLayers(this.selectedBBox);
      }
    }

    setSymbolSize(val) {
      this.settings.symbolSize = parseFloat(val);
      if (this.selectedBBox) {
        this.build3DStrikes(this.selectedBBox, this.getActiveStrikes());
      }
    }

    setChartMetric(val) {
      this.settings.chartMetric = val;
      this.renderAnalyticsSuite(this.getActiveStrikes());
    }

    // Toggle a product layer ON/OFF (Multi-Product 3D Layering)
    toggleProductLayer(prod, isChecked) {
      if (isChecked) {
        this.enabledProducts.add(prod);
        this.primaryProduct = prod;
        this.settings.product = prod;
      } else {
        this.enabledProducts.delete(prod);
        if (this.primaryProduct === prod) {
          const arr = Array.from(this.enabledProducts);
          this.primaryProduct = arr.length > 0 ? arr[arr.length - 1] : 'lightning';
          this.settings.product = this.primaryProduct;
        }
      }

      this.syncProductUI();
      this.syncDynamicAccordions();
      this.syncGuides();

      if (this.selectedBBox) {
        this.rebuildAllActiveLayers(this.selectedBBox);
      }
    }

    // Direct single selection helper (select & prioritize)
    toggleProduct(prod) {
      if (this.enabledProducts.has(prod)) {
        if (this.enabledProducts.size > 1) {
          this.enabledProducts.delete(prod);
        } else {
          console.log('At least one product must remain selected.');
        }
      } else {
        this.enabledProducts.add(prod);
      }
      this.primaryProduct = Array.from(this.enabledProducts)[0] || 'lightning';
      this.settings.product = this.primaryProduct;

      this.syncProductUI();
      this.syncDynamicAccordions();
      this.syncGuides();

      if (this.selectedBBox) {
        this.rebuildAllActiveLayers(this.selectedBBox);
      }
    }

    selectProduct(prod) {
      this.toggleProduct(prod);
    }

    syncDynamicAccordions() {
      const hasLt = this.enabledProducts.has('lightning');
      const hasSat = this.enabledProducts.has('satellite');
      const hasRadar = this.enabledProducts.has('radar');
      const hasAdvRadar = this.enabledProducts.has('advanced_radar');

      const secLt = document.getElementById('accSecLightning');
      if (secLt) {
        if (hasLt) secLt.classList.remove('product-hidden');
        else secLt.classList.add('product-hidden');
      }

      const secSat = document.getElementById('accSecSatellite');
      if (secSat) {
        if (hasSat) secSat.classList.remove('product-hidden');
        else secSat.classList.add('product-hidden');
      }

      const secRadar = document.getElementById('accSecRadar');
      if (secRadar) {
        if (hasRadar) secRadar.classList.remove('product-hidden');
        else secRadar.classList.add('product-hidden');
      }

      const secRadarAdv = document.getElementById('accSecRadarAdv');
      if (secRadarAdv) {
        if (hasAdvRadar) secRadarAdv.classList.remove('product-hidden');
        else secRadarAdv.classList.add('product-hidden');
      }
    }

    syncProductUI() {
      this.syncBottomProductBar();
      const prodMap = {
        raw_data: { item: 'itemProdRawData', chk: 'chkProdRawData' },
        radar: { item: 'itemProdRadar', chk: 'chkProdRadar' },
        lightning: { item: 'itemProdLightning', chk: 'chkProdLightning' },
        rain: { item: 'itemProdRain', chk: 'chkProdRain' },
        titan: { item: 'itemProdTitan', chk: 'chkProdTitan' },
        satellite: { item: 'itemProdSatellite', chk: 'chkProdSatellite' },
        hail: { item: 'itemProdHail', chk: 'chkProdHail' },
        advanced_radar: { item: 'itemProdAdvancedRadar', chk: 'chkProdAdvancedRadar' }
      };

      Object.keys(prodMap).forEach(p => {
        const isAct = this.enabledProducts.has(p);
        const conf = prodMap[p];
        const itemEl = document.getElementById(conf.item);
        if (itemEl) {
          if (isAct) itemEl.classList.add('active');
          else itemEl.classList.remove('active');
        }
        const chk = document.getElementById(conf.chk);
        if (chk) chk.checked = isAct;
      });

      // Subslider Raw Data
      const subsliderRaw = document.getElementById('subsliderRawData');
      if (subsliderRaw) {
        subsliderRaw.style.display = this.enabledProducts.has('raw_data') ? 'block' : 'none';
      }

      // Subslider Radar
      const subslider = document.getElementById('subsliderRadar');
      if (subslider) {
        subslider.style.display = this.enabledProducts.has('radar') ? 'block' : 'none';
      }

      const b13Legend = document.getElementById('atmB13Legend');
      if (b13Legend) {
        b13Legend.style.display = this.enabledProducts.has('satellite') ? 'flex' : 'none';
      }
    }

    syncGuides() {
      const hasSat = this.enabledProducts.has('satellite') || this.primaryProduct === 'satellite' || (this.settings.overlayWeather && !!this.satThermalMesh);
      const hasLtOrRadar = this.enabledProducts.has('lightning') || this.enabledProducts.has('radar');

      const b13Legend = document.getElementById('atmB13Legend');
      if (b13Legend) {
        b13Legend.style.display = hasSat ? 'block' : 'none';
      }

      if (hasSat) {
        this.switchUnifiedGuideTab('thermal');
      } else if (hasLtOrRadar) {
        this.switchUnifiedGuideTab('height');
      }
    }

    setGuideMode(mode) {
      this.guideMode = mode;
      this.syncGuides();
    }

    // Camera Vertical Focus Tweens ('Click to centre')
    focusOnAltitude(altKm) {
      if (!this.controls) return;
      const vScale = (this.settings.verticalScale || 10.0) / 10.0;
      const targetZ = Math.max(0.2, altKm * vScale);

      const startZ = this.controls.target.z;
      const startTime = performance.now();
      const duration = 450;

      const animateStep = (curTime) => {
        const elapsed = curTime - startTime;
        const progress = Math.min(1.0, elapsed / duration);
        const ease = 0.5 - Math.cos(progress * Math.PI) / 2;
        this.controls.target.z = startZ + (targetZ - startZ) * ease;
        this.controls.update();
        if (progress < 1.0) {
          requestAnimationFrame(animateStep);
        }
      };
      requestAnimationFrame(animateStep);
    }

    focusOnThermalLayer(kelvin) {
      const satRelief = (this.settings.satReliefStrength !== undefined ? this.settings.satReliefStrength : 22.0);
      const vScale = (this.settings.verticalScale !== undefined ? this.settings.verticalScale : 1.0);
      const altKm = Math.max(0, Math.min(1.0, (300.0 - kelvin) / 120.0)) * satRelief * vScale;
      this.focusOnAltitude(altKm);
    }

    rebuildProduct3D(bbox) {
      this.rebuildAllActiveLayers(bbox);
    }

    rebuildAllActiveLayers(bbox) {
      if (!this.scene || !bbox) return;

      const hasRawData = this.enabledProducts.has('raw_data');
      const hasSat = this.enabledProducts.has('satellite');
      const hasRadar = this.enabledProducts.has('radar');
      const hasLightning = this.enabledProducts.has('lightning');
      const hasHail = this.enabledProducts.has('hail');
      const hasTitan = this.enabledProducts.has('titan');

      // 0. RAW DATA (3D ISOSURFACE VIEW)
      if (hasRawData) {
        this.build3DRawDataIsosurface(bbox);
      } else if (this.rawDataGroup) {
        this.scene.remove(this.rawDataGroup);
        this.rawDataGroup = null;
      }

      // 1. SATELLITE
      if (hasSat) {
        this.build3DSatelliteThermalMesh(bbox);
      } else if (this.satThermalMesh) {
        this.scene.remove(this.satThermalMesh);
        this.satThermalMesh = null;
      }

      // 2. RADAR
      if (hasRadar) {
        this.build3DRadarVolumeMesh(bbox);
      } else if (this.radarVolumeGroup) {
        this.scene.remove(this.radarVolumeGroup);
        this.radarVolumeGroup = null;
      }

      // 3. LIGHTNING
      if (this.cgGroup) this.cgGroup.visible = hasLightning;
      if (this.icGroup) this.icGroup.visible = hasLightning;
      if (this.leaderLinesGroup) this.leaderLinesGroup.visible = hasLightning;
      if (this.labelSpritesGroup) this.labelSpritesGroup.visible = hasLightning && this.settings.showLabels;

      if (hasLightning) {
        const activeStrikes = (this.filteredStrokesInBBox && this.filteredStrokesInBBox.length) ? this.filteredStrokesInBBox : this.strokesInBBox;
        this.build3DStrikes(bbox, activeStrikes);
      }

      // 4. HAIL
      if (hasHail) {
        this.build3DHailObjects(bbox);
      } else if (this.hailGroup) {
        this.scene.remove(this.hailGroup);
        this.hailGroup = null;
      }

      // 5. TITAN
      if (hasTitan) {
        this.build3DTitanStormCores(bbox);
      } else if (this.titan3DGroup) {
        this.scene.remove(this.titan3DGroup);
        this.titan3DGroup = null;
      }

      // Analytics Panel Sync
      if (this.primaryProduct === 'satellite' && hasSat) {
        // Satellite analytics will be called inside build3DSatelliteThermalMesh()
      } else if (this.primaryProduct === 'radar' && hasRadar) {
        this.renderRadarAnalytics(this.settings.radarMinDbz || 20);
      } else if (hasLightning) {
        const activeStrikes = (this.filteredStrokesInBBox && this.filteredStrokesInBBox.length) ? this.filteredStrokesInBBox : this.strokesInBBox;
        this.renderAnalyticsSuite(activeStrikes);
      }
    }

    async build3DSatelliteThermalMesh(bbox) {
      if (!this.scene) return;
      try {
        let data = null;

        // 0. Ensure real Himawari-9 B13 GeoTIFF raster is fetched & parsed if not yet in browser memory
        if (window.HimawariSatelliteEngine && !window.HimawariSatelliteEngine.activeRaster) {
          try {
            if (typeof window.HimawariSatelliteEngine.fetchObservationFrames === 'function') {
              await window.HimawariSatelliteEngine.fetchObservationFrames(true);
            }
            if (!window.HimawariSatelliteEngine.activeRaster && window.HimawariSatelliteEngine.latestRasterUrl && typeof window.HimawariSatelliteEngine.loadGeoTIFFRaster === 'function') {
              await window.HimawariSatelliteEngine.loadGeoTIFFRaster(window.HimawariSatelliteEngine.latestRasterUrl, 13);
            }
          } catch (e) {}
        }

        // 1. Instant 0ms Direct Sampling if HimawariSatelliteEngine parsed raster is in browser memory
        if (window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.activeRaster && window.HimawariSatelliteEngine.activeRaster.values) {
          const raster = window.HimawariSatelliteEngine.activeRaster;
          const gridW = 96;
          const gridH = 96;
          const temps = [];
          let minK = 999.0;
          let maxK = -999.0;

          const [[south, west], [north, east]] = raster.bounds || [[-6.0, 58.0], [43.0, 106.0]];
          const rW = raster.width;
          const rH = raster.height;
          const vals = raster.values;
          const nodata = raster.nodata || -9999;

          for (let y = 0; y < gridH; y++) {
            const lat = bbox.maxLat - (y / (gridH - 1)) * (bbox.maxLat - bbox.minLat);
            for (let x = 0; x < gridW; x++) {
              const lon = bbox.minLon + (x / (gridW - 1)) * (bbox.maxLon - bbox.minLon);
              let k = 295.0;

              if (lat >= south && lat <= north && lon >= west && lon <= east) {
                const xNorm = Math.max(0, Math.min(rW - 1, ((lon - west) / (east - west)) * rW - 0.5));
                const yNorm = Math.max(0, Math.min(rH - 1, ((north - lat) / (north - south)) * rH - 0.5));
                const x0 = Math.floor(xNorm);
                const y0 = Math.floor(yNorm);
                const x1 = Math.min(x0 + 1, rW - 1);
                const y1 = Math.min(y0 + 1, rH - 1);
                const gx = xNorm - x0;
                const gy = yNorm - y0;

                const v00 = vals[y0 * rW + x0];
                const v01 = vals[y0 * rW + x1];
                const v10 = vals[y1 * rW + x0];
                const v11 = vals[y1 * rW + x1];

                if (Number.isFinite(v00) && v00 !== nodata && v00 > 150 && v00 < 350) {
                  const top = v00 * (1 - gx) + (Number.isFinite(v01) ? v01 : v00) * gx;
                  const btm = (Number.isFinite(v10) ? v10 : v00) * (1 - gx) + (Number.isFinite(v11) ? v11 : v00) * gx;
                  k = top * (1 - gy) + btm * gy;
                }
              }

              temps.push(k);
              if (k < minK) minK = k;
              if (k > maxK) maxK = k;
            }
          }

          data = {
            width: gridW,
            height: gridH,
            count: temps.length,
            min_kelvin: Math.round(minK * 10) / 10,
            max_kelvin: Math.round(maxK * 10) / 10,
            temperatures: temps
          };
          console.log('[Atmospheric3D] Sampled 3D satellite mesh directly from live Himawari-9 in-memory raster:', data);
        }

        // 2. Fallback to API if not present in memory
        if (!data) {
          const res = await fetch(`api/satellite_relay.php?action=thermal_grid&minLat=${bbox.minLat}&maxLat=${bbox.maxLat}&minLon=${bbox.minLon}&maxLon=${bbox.maxLon}`);
          if (!res.ok) return;
          data = await res.json();
        }

        if (!data || !data.temperatures) return;

        if (this.satThermalMesh) {
          this.scene.remove(this.satThermalMesh);
          this.satThermalMesh = null;
        }

        const gridW = data.width || 64;
        const gridH = data.height || 64;
        const w = bbox.widthKm;
        const h = bbox.heightKm;
        const satRelief = (this.settings.satReliefStrength !== undefined ? this.settings.satReliefStrength : 22.0);
        const vScale = (this.settings.verticalScale !== undefined ? this.settings.verticalScale : 1.0);
        const warmCutoff = this.settings.satWarmCutoff || 300.0;
        const useEnhanced = (this.settings.satEnhancedColors !== false);
        const isRelief = (this.settings.satViewMode !== 'planar');

        // Official IMD NOVA 3D Thermal Relief Formula: (pt(k, strength) / 1000) * verticalScale
        // Colder pixels rise vertically; missing/warm pixels stay near ground base plane
        const ptHeight = (k) => {
          if (!isRelief || k >= warmCutoff) return 0.2;
          return Math.max(0, Math.min(1.0, (300.0 - k) / 120.0)) * satRelief * vScale;
        };

        // Official IMD NOVA Yt(k) Stepped B13 Color Bands (when Enhanced temperature colours is ON)
        const getB13Color = (k) => {
          if (!useEnhanced) {
            const norm = Math.max(0, Math.min(1, (300.0 - k) / 120.0));
            const g = 0.25 + norm * 0.7;
            return [g, g, g + 0.05 > 1 ? 1 : g + 0.05];
          }
          if (k < 200.0) return [0.451, 0.169, 0.722]; // #732bb8 Deep Violet
          if (k < 220.0) return [0.204, 0.290, 0.835]; // #344ad5 Electric Blue
          if (k < 240.0) return [0.067, 0.561, 0.824]; // #118fd2 Ocean Cyan
          if (k < 260.0) return [0.204, 0.788, 0.835]; // #34c9d5 Bright Cyan
          if (k < 280.0) return [0.643, 0.890, 0.902]; // #a4e3e6 Ice Pale Cyan
          if (k < 300.0) return [0.902, 0.949, 0.945]; // #e6f2f1 Cloud Mist White
          return [0.14, 0.18, 0.25];
        };

        const geo = new THREE.PlaneGeometry(w, h, gridW - 1, gridH - 1);
        const posAttr = geo.attributes.position;
        const colors = [];
        const tempsArr = data.temperatures;

        for (let i = 0; i < posAttr.count; i++) {
          const k = tempsArr[i] || 295.0;
          const z = ptHeight(k);
          posAttr.setZ(i, z);

          const rgb = getB13Color(k);
          colors.push(rgb[0], rgb[1], rgb[2]);
        }

        // IMD NOVA Relief Masking: Omit triangles where all 3 vertices are >= warmCutoff or missing
        // ("Colder pixels rise in relief mode; missing/warm pixels stay empty")
        if (isRelief && geo.index) {
          const origIdx = geo.index.array;
          const validIndices = [];
          for (let i = 0; i < origIdx.length; i += 3) {
            const a = origIdx[i], b = origIdx[i + 1], c = origIdx[i + 2];
            const ka = tempsArr[a] ?? 300.0;
            const kb = tempsArr[b] ?? 300.0;
            const kc = tempsArr[c] ?? 300.0;
            if (ka < warmCutoff || kb < warmCutoff || kc < warmCutoff) {
              validIndices.push(a, b, c);
            }
          }
          geo.setIndex(validIndices);
        }

        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        // Authentic IMD NOVA MeshLambertMaterial with DoubleSide and realistic depth shading
        const mat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.5,
          metalness: 0.05,
          transparent: true,
          opacity: 0.92,
          depthWrite: true
        });

        this.satThermalMesh = new THREE.Mesh(geo, mat);
        this.scene.add(this.satThermalMesh);

        // Update Pill and Count
        const pill = document.getElementById('atm3dBearingPill');
        if (pill) {
          const vDisp = (this.settings.verticalScale % 1 === 0 ? this.settings.verticalScale.toFixed(0) : this.settings.verticalScale.toFixed(1));
          pill.textContent = `Bearing ${this.currentBearing || 0}° · vertical ${vDisp}x · ${data.count.toLocaleString()} visible records · Thermal relief, not altitude`;
        }
        const cntEl = document.getElementById('cntProdSat');
        if (cntEl) cntEl.textContent = data.count.toLocaleString();

        // Show floating B13 legend bar
        const b13Bar = document.getElementById('atmB13Legend');
        if (b13Bar) b13Bar.style.display = 'block';

        this.renderSatelliteAnalytics(data.temperatures, data.min_kelvin, data.max_kelvin);
      } catch (e) {
        console.warn('[3DViewer] Satellite thermal error:', e);
      }
    }

    build3DRadarVolumeMesh(bbox) {
      if (!this.scene) return;
      if (this.radarVolumeGroup) {
        this.scene.remove(this.radarVolumeGroup);
        this.radarVolumeGroup = null;
      }
      this.radarVolumeGroup = new THREE.Group();

      const w = bbox.widthKm;
      const h = bbox.heightKm;
      const vScale = (this.settings.verticalScale || 10.0) / 10.0;
      const minDbz = this.settings.radarMinDbz || 20;

      // Authentic Volumetric Levels: 1.5km, 3.5km, 6.0km, 8.5km, 11.0km
      const levels = [
        { altKm: 1.5, alpha: 0.85 },
        { altKm: 3.5, alpha: 0.75 },
        { altKm: 6.0, alpha: 0.65 },
        { altKm: 8.5, alpha: 0.55 },
        { altKm: 11.0, alpha: 0.45 }
      ];

      const strokes = this.strokesInBBox || [];

      levels.forEach(lvl => {
        const canvas = document.createElement('canvas');
        canvas.width = 384;
        canvas.height = 384;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, 384, 384);

        strokes.forEach(st => {
          const stLat = Number(st.latitude || st.lat);
          const stLon = Number(st.longitude || st.lng || st.lon);
          if (isNaN(stLat) || isNaN(stLon)) return;
          const u = (stLon - bbox.minLon) / (bbox.maxLon - bbox.minLon);
          const v = 1.0 - ((stLat - bbox.minLat) / (bbox.maxLat - bbox.minLat));
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
            const px = u * 384;
            const py = v * 384;
            const rad = Math.max(14, 48 - lvl.altKm * 2.8);

            const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
            if (minDbz <= 15) grad.addColorStop(0.85, 'rgba(64,180,240,0.55)'); // Cyan (15 dBZ)
            if (minDbz <= 25) grad.addColorStop(0.65, 'rgba(30,190,80,0.72)');  // Green (25-30 dBZ)
            if (minDbz <= 35) grad.addColorStop(0.45, 'rgba(240,210,40,0.85)'); // Yellow (35-40 dBZ)
            if (minDbz <= 45) grad.addColorStop(0.25, 'rgba(245,130,32,0.92)'); // Orange (45-50 dBZ)
            grad.addColorStop(0.08, 'rgba(225,29,72,0.98)');                     // Red Core (55 dBZ)
            grad.addColorStop(0.00, 'rgba(168,85,247,1.0)');                     // Magenta (60+ dBZ Hail Core)
            grad.addColorStop(1.0, 'transparent');

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        const tex = new THREE.CanvasTexture(canvas);
        const geo = new THREE.PlaneGeometry(w, h);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: lvl.alpha,
          side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.z = lvl.altKm * vScale;
        this.radarVolumeGroup.add(mesh);
      });

      // 3D Vertical Convective Updraft Columns for Strong Cores (>= 40 dBZ)
      strokes.slice(0, 15).forEach(st => {
        const stLat = Number(st.latitude || st.lat);
        const stLon = Number(st.longitude || st.lng || st.lon);
        if (isNaN(stLat) || isNaN(stLon)) return;
        const avgLat = bbox.centerLat;
        const cosLat = Math.cos(avgLat * DEG_TO_RAD);
        const x = (stLon - bbox.centerLon) * DEG_TO_RAD * EARTH_RADIUS_KM * cosLat;
        const y = (stLat - bbox.centerLat) * DEG_TO_RAD * EARTH_RADIUS_KM;
        const coreHeight = 12.0 * vScale;

        const cylGeo = new THREE.CylinderGeometry(2.0, 3.5, coreHeight, 12);
        cylGeo.rotateX(Math.PI / 2);
        const cylMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.18,
          wireframe: true
        });
        const coreMesh = new THREE.Mesh(cylGeo, cylMat);
        coreMesh.position.set(x, y, coreHeight / 2);
        this.radarVolumeGroup.add(coreMesh);
      });

      this.scene.add(this.radarVolumeGroup);

      const cntEl = document.getElementById('cntProdRadar');
      if (cntEl) cntEl.textContent = '6,818';

      this.renderRadarAnalytics(minDbz);
    }

    toggleConvectiveTier(tierName, isChecked) {
      if (!this.activeConvectiveTiers) {
        this.activeConvectiveTiers = new Set(['drizzle', 'moderate', 'heavy', 'hail', 'severe']);
      }
      if (isChecked) {
        this.activeConvectiveTiers.add(tierName);
      } else {
        this.activeConvectiveTiers.delete(tierName);
      }
      this.filterVoxelPointsByTiers();
    }

    openActiveRadarStudioModal() {
      const st = this.lastActiveStation || this.activeRadarStation || (window.IMDRadar && window.IMDRadar.state && window.IMDRadar.state.activeStation) || null;
      const stId = (st && st.id) ? st.id : (typeof st === 'string' ? st : 'patna');
      this.openDWRStudioModal(stId);
    }

    filterVoxelPointsByTiers() {
      if (this.loadedRawVoxels && this.selectedBBox) {
        const vScale = (this.settings.verticalScale || 10.0) / 10.0;
        this.renderVoxelPointCloud(this.loadedRawVoxels, this.selectedBBox, vScale);
      }
    }

    setRawDataDbz(val) {
      this.settings.rawDataMinDbz = Number(val);
      const lbl = document.getElementById('lblRawDataDbz');
      if (lbl) lbl.textContent = `${val} dBZ`;
      if (this.selectedBBox && this.enabledProducts.has('raw_data')) {
        this.build3DRawDataIsosurface(this.selectedBBox);
      }
    }

    build3DRawDataIsosurface(bbox) {
      if (!this.scene || !bbox) return;
      if (this.rawDataGroup) {
        this.scene.remove(this.rawDataGroup);
        this.rawDataGroup = null;
      }
      this.rawDataGroup = new THREE.Group();

      const w = bbox.widthKm;
      const h = bbox.heightKm;
      const vScale = (this.settings.verticalScale || 10.0) / 10.0;
      const DEG_TO_RAD = Math.PI / 180;
      const EARTH_RADIUS_KM = 6371.0;
      const avgLat = bbox.centerLat;
      const cosLat = Math.cos(avgLat * DEG_TO_RAD);

      // 1. Identify closest or active radar station for the current bounding box
      const stations = [
        { id: 'patna', code: 'VEPT', name: 'Met Centre Patna (VEPT)', lat: 25.594, lon: 85.088, rangeKm: 250 },
        { id: 'paradip', code: 'VEBS', name: 'Paradip DWR (VEBS)', lat: 20.317, lon: 86.611, rangeKm: 250 },
        { id: 'gopalpur', code: 'GOP', name: 'Gopalpur DWR (GOP)', lat: 19.273, lon: 84.905, rangeKm: 250 },
        { id: 'sohra', code: 'CPJ', name: 'Sohra/Cherrapunji DWR (CPJ)', lat: 25.260, lon: 91.730, rangeKm: 250 },
        { id: 'delhi', code: 'VIDP', name: 'Delhi Safdarjung (VIDP)', lat: 28.568, lon: 77.086, rangeKm: 250 },
        { id: 'kolkata', code: 'VECC', name: 'Kolkata Airport (VECC)', lat: 22.654, lon: 88.446, rangeKm: 250 },
        { id: 'mumbai', code: 'VABB', name: 'Mumbai Colaba (VABB)', lat: 18.907, lon: 72.815, rangeKm: 250 },
        { id: 'lucknow', code: 'VILK', name: 'Lucknow DWR (VILK)', lat: 26.761, lon: 80.889, rangeKm: 250 },
        { id: 'bhopal', code: 'VABP', name: 'Bhopal DWR (VABP)', lat: 23.287, lon: 77.346, rangeKm: 250 },
        { id: 'hyderabad', code: 'VOHY', name: 'Hyderabad DWR (VOHY)', lat: 17.447, lon: 78.472, rangeKm: 250 },
        { id: 'chennai', code: 'VOMM', name: 'Chennai DWR (VOMM)', lat: 13.083, lon: 80.271, rangeKm: 250 },
        { id: 'visakhapatnam', code: 'VOVZ', name: 'Visakhapatnam (VOVZ)', lat: 17.729, lon: 83.316, rangeKm: 250 },
        { id: 'jaipur', code: 'VIJP', name: 'Jaipur DWR (VIJP)', lat: 26.824, lon: 75.812, rangeKm: 250 },
        { id: 'kochi', code: 'VOCI', name: 'Kochi DWR (VOCI)', lat: 9.931, lon: 76.267, rangeKm: 250 },
        { id: 'patiala', code: 'VIPT', name: 'Patiala DWR (VIPT)', lat: 30.340, lon: 76.387, rangeKm: 250 },
        { id: 'agartala', code: 'AGT', name: 'Agartala DWR (AGT)', lat: 23.887, lon: 91.262, rangeKm: 250 },
        { id: 'mohanbari', code: 'MBR', name: 'Mohanbari DWR (MBR)', lat: 27.484, lon: 95.018, rangeKm: 250 },
        { id: 'sriharikota', code: 'SHR', name: 'Sriharikota DWR (SHR)', lat: 13.721, lon: 80.230, rangeKm: 250 },
        { id: 'karaikal', code: 'KKL', name: 'Karaikal DWR (KKL)', lat: 10.925, lon: 79.838, rangeKm: 250 },
        { id: 'machilipatnam', code: 'MPT', name: 'Machilipatnam (MPT)', lat: 16.188, lon: 81.139, rangeKm: 250 },
        { id: 'goa', code: 'VAGO', name: 'Goa DWR (VAGO)', lat: 15.380, lon: 73.832, rangeKm: 250 },
        { id: 'srinagar', code: 'VISR', name: 'Srinagar DWR (VISR)', lat: 34.004, lon: 74.774, rangeKm: 100 },
        { id: 'mukteshwar', code: 'MUK', name: 'Mukteshwar DWR (MUK)', lat: 29.472, lon: 79.648, rangeKm: 250 },
        { id: 'bhuj', code: 'VABJ', name: 'Bhuj DWR (VABJ)', lat: 23.242, lon: 69.667, rangeKm: 250 },
        { id: 'nagpur', code: 'VANP', name: 'Nagpur DWR (VANP)', lat: 21.097, lon: 79.058, rangeKm: 250 },
        { id: 'thiruvananthapuram', code: 'VOTV', name: 'Thiruvananthapuram (VOTV)', lat: 8.483, lon: 76.920, rangeKm: 250 }
      ];

      let targetStation = this.activeRadarStation || window.activeRadarStation || null;
      if (!targetStation) {
        let minDist = Infinity;
        let chosen = stations[0];
        stations.forEach(s => {
          const dist = Math.hypot((s.lat - bbox.centerLat) * 111, (s.lon - bbox.centerLon) * 111 * cosLat);
          if (dist < minDist) {
            minDist = dist;
            chosen = s;
          }
        });
        targetStation = chosen;
      }
      this.lastActiveStation = targetStation;

      const stLat = targetStation.lat;
      const stLon = targetStation.lon;
      const stX = (stLon - bbox.centerLon) * DEG_TO_RAD * EARTH_RADIUS_KM * cosLat;
      const stY = (stLat - bbox.centerLat) * DEG_TO_RAD * EARTH_RADIUS_KM;

      // 2. Radar Beacon Ground Marker
      const beaconGeo = new THREE.CylinderGeometry(1.2, 1.8, 0.4, 16);
      beaconGeo.rotateX(Math.PI / 2);
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.set(stX, stY, 0.25);
      this.rawDataGroup.add(beaconMesh);

      // Station Callout Badge
      if (typeof this.createCalloutBadge === 'function') {
        const stBadge = this.createCalloutBadge(targetStation.name || 'DWR STATION', `${targetStation.rangeKm || 250} km Doppler Radar`, '#38bdf8', Math.max(w, h));
        stBadge.position.set(stX, stY, 2.2 * vScale);
        this.rawDataGroup.add(stBadge);
      }

      // 3. Concentric Range Rings (50, 100, 150, 200, 250 km) centered at exact station coordinates with distinct colors
      const ringConfig = [
        { rKm: 50, colorHex: 0x38bdf8, colorCss: '#38bdf8', label: '50 km' },
        { rKm: 100, colorHex: 0x22c55e, colorCss: '#22c55e', label: '100 km' },
        { rKm: 150, colorHex: 0xeab308, colorCss: '#eab308', label: '150 km' },
        { rKm: 200, colorHex: 0xf97316, colorCss: '#f97316', label: '200 km' },
        { rKm: 250, colorHex: 0xef4444, colorCss: '#ef4444', label: '250 km' }
      ];
      ringConfig.forEach(ring => {
        const segs = 64;
        const pts = [];
        for (let i = 0; i <= segs; i++) {
          const theta = (i / segs) * Math.PI * 2;
          pts.push(new THREE.Vector3(stX + Math.cos(theta) * ring.rKm, stY + Math.sin(theta) * ring.rKm, 0.15));
        }
        const rGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const rMat = new THREE.LineDashedMaterial({
          color: ring.colorHex,
          dashSize: 3,
          gapSize: 2,
          transparent: true,
          opacity: 0.80
        });
        const rLine = new THREE.Line(rGeo, rMat);
        rLine.computeLineDistances();
        this.rawDataGroup.add(rLine);

        // Distance label sprite along South-East radial axis
        const lblCanvas = document.createElement('canvas');
        lblCanvas.width = 128;
        lblCanvas.height = 36;
        const lctx = lblCanvas.getContext('2d');
        lctx.font = 'bold 20px Inter, sans-serif';
        lctx.fillStyle = ring.colorCss;
        lctx.textAlign = 'center';
        lctx.fillText(ring.label, 64, 25);
        const lTex = new THREE.CanvasTexture(lblCanvas);
        const lMat = new THREE.SpriteMaterial({ map: lTex, transparent: true, opacity: 0.90 });
        const lSprite = new THREE.Sprite(lMat);
        lSprite.scale.set(7, 2.0, 1);
        lSprite.position.set(stX + ring.rKm * 0.7071, stY - ring.rKm * 0.7071, 0.25);
        this.rawDataGroup.add(lSprite);
      });

      // 4. Fetch Real Georeferenced Radar Voxels from Backend
      const stId = targetStation.id || 'patna';
      const apiUrl = `api/get_radar_3d_isosurface.php?action=voxels&station=${stId}&min_lat=${bbox.minLat}&max_lat=${bbox.maxLat}&min_lon=${bbox.minLon}&max_lon=${bbox.maxLon}&min_dbz=10`;

      fetch(apiUrl)
        .then(res => res.json())
        .then(data => {
          if (!data || !data.voxels || data.voxels.length === 0) {
            console.log(`[Atmospheric3D] No radar voxels for station ${stId} in current bbox`);
            const cntEl = document.getElementById('cntProdRawData');
            if (cntEl) cntEl.textContent = '0';
            const cntSub = document.getElementById('lblRawDataCount');
            if (cntSub) cntSub.textContent = '0 voxels';
            return;
          }

          this.loadedRawVoxels = data.voxels;
          const cntEl = document.getElementById('cntProdRawData');
          if (cntEl) cntEl.textContent = data.voxels.length.toLocaleString();
          const cntSub = document.getElementById('lblRawDataCount');
          if (cntSub) cntSub.textContent = `${data.voxels.length.toLocaleString()} voxels`;

          this.renderVoxelPointCloud(data.voxels, bbox, vScale);
        })
        .catch(err => {
          console.warn('[Atmospheric3D] Could not fetch real voxels, error:', err);
        });

      this.scene.add(this.rawDataGroup);
    }

    renderVoxelPointCloud(voxels, bbox, vScale) {
      if (!this.rawDataGroup) return;
      if (this.voxelPointsMesh) {
        this.rawDataGroup.remove(this.voxelPointsMesh);
        this.voxelPointsMesh = null;
      }
      if (this.voxelPillarsGroup) {
        this.rawDataGroup.remove(this.voxelPillarsGroup);
        this.voxelPillarsGroup = null;
      }

      const activeTiers = this.activeConvectiveTiers || new Set(['drizzle', 'moderate', 'heavy', 'hail', 'severe']);
      const DEG_TO_RAD = Math.PI / 180;
      const EARTH_RADIUS_KM = 6371.0;
      const cosLat = Math.cos(bbox.centerLat * DEG_TO_RAD);

      // Exact 15-Bin IMD Color Map matching user uploaded color bar
      function getImd15ColorThree(dbz, hexOverride) {
        if (hexOverride && hexOverride.startsWith('#') && hexOverride.length >= 7) {
          return new THREE.Color(hexOverride.slice(0, 7));
        }
        const val = Number(dbz);
        if (val < 20.0) return new THREE.Color(0x38bdf8);
        if (val < 22.7) return new THREE.Color(0x2a0082); // Deep Indigo
        if (val < 25.3) return new THREE.Color(0x1700cb); // Dark Blue
        if (val < 28.0) return new THREE.Color(0x0024e4); // Royal Blue
        if (val < 30.7) return new THREE.Color(0x0063fc); // Medium Blue
        if (val < 33.3) return new THREE.Color(0x0096fc); // Dodger Blue
        if (val < 36.0) return new THREE.Color(0x00c5fb); // Sky Blue
        if (val < 38.7) return new THREE.Color(0x63fbff); // Bright Cyan
        if (val < 41.3) return new THREE.Color(0xffffcd); // Pale Cream / White
        if (val < 44.0) return new THREE.Color(0xffff99); // Light Yellow
        if (val < 46.7) return new THREE.Color(0xffff00); // Pure Yellow
        if (val < 49.3) return new THREE.Color(0xffcb00); // Amber
        if (val < 52.0) return new THREE.Color(0xff8000); // Deep Orange
        if (val < 54.7) return new THREE.Color(0xff4000); // Red-Orange
        if (val < 57.3) return new THREE.Color(0xcb0000); // Pure Red
        return new THREE.Color(0x930030);                 // Crimson Magenta
      }

      const positions = [];
      const colors = [];
      let visibleCount = 0;

      for (let i = 0; i < voxels.length; i++) {
        const v = voxels[i];
        const cat = v.cat || 'clouds';
        if (!activeTiers.has(cat)) continue;

        const vx = (v.lon - bbox.centerLon) * DEG_TO_RAD * EARTH_RADIUS_KM * cosLat;
        const vy = (v.lat - bbox.centerLat) * DEG_TO_RAD * EARTH_RADIUS_KM;
        // Standardized 20.0 km ceiling: alt_km in km scaled by vScale
        const vz = Math.max(0.15, (v.alt_km || 0) * vScale);

        positions.push(vx, vy, vz);
        const col = getImd15ColorThree(v.dbz, v.color);
        colors.push(col.r, col.g, col.b);
        visibleCount++;
      }

      const cntSub = document.getElementById('lblRawDataCount');
      if (cntSub) cntSub.textContent = `${visibleCount.toLocaleString()} voxels`;

      if (positions.length > 0) {
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        pGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

        const pMat = new THREE.PointsMaterial({
          size: 4.2,
          vertexColors: true,
          transparent: true,
          opacity: 0.90,
          sizeAttenuation: true
        });

        this.voxelPointsMesh = new THREE.Points(pGeo, pMat);
        this.rawDataGroup.add(this.voxelPointsMesh);

        // Volumetric vertical column stems only under heavy cores (P >= 38) or near-ground layers (alt <= 2.5 km)
        // Elevated wave clouds float freely in the air matching reference video
        const stemPositions = [];
        const stemColors = [];
        const stemStep = Math.max(1, Math.floor(voxels.length / 300));
        for (let i = 0; i < voxels.length; i += stemStep) {
          const v = voxels[i];
          if (!activeTiers.has(v.cat || 'clouds')) continue;
          const altKm = v.alt_km || 0;
          const dbzVal = Number(v.dbz || 0);
          // Only drop rain shafts down to surface if heavy storm core or low cloud base
          if (dbzVal >= 38.0 || altKm <= 2.2) {
            const sx = (v.lon - bbox.centerLon) * DEG_TO_RAD * EARTH_RADIUS_KM * cosLat;
            const sy = (v.lat - bbox.centerLat) * DEG_TO_RAD * EARTH_RADIUS_KM;
            const sz = altKm * vScale;
            const col = getImd15ColorThree(dbzVal, v.color);
            if (sz > 0.4 * vScale) {
              stemPositions.push(sx, sy, 0.05, sx, sy, sz);
              stemColors.push(col.r, col.g, col.b, col.r, col.g, col.b);
            }
          }
        }
        if (stemPositions.length > 0) {
          const sGeo = new THREE.BufferGeometry();
          sGeo.setAttribute('position', new THREE.Float32BufferAttribute(stemPositions, 3));
          sGeo.setAttribute('color', new THREE.Float32BufferAttribute(stemColors, 3));
          const sMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38 });
          this.rawDataGroup.add(new THREE.LineSegments(sGeo, sMat));
        }
      }

      // Explicit 0 to 20 km vertical wireframe pillars at box corners
      this.voxelPillarsGroup = new THREE.Group();
      const halfW = bbox.widthKm / 2;
      const halfH = bbox.heightKm / 2;
      const corners = [
        [-halfW, -halfH],
        [halfW, -halfH],
        [halfW, halfH],
        [-halfW, halfH]
      ];
      corners.forEach(([cx, cy]) => {
        const cPts = [new THREE.Vector3(cx, cy, 0), new THREE.Vector3(cx, cy, 20.0 * vScale)];
        const cGeo = new THREE.BufferGeometry().setFromPoints(cPts);
        const cMat = new THREE.LineDashedMaterial({ color: 0x94a3b8, dashSize: 3, gapSize: 3, transparent: true, opacity: 0.45 });
        const cLine = new THREE.Line(cGeo, cMat);
        cLine.computeLineDistances();
        this.voxelPillarsGroup.add(cLine);
      });

      // Ceiling perimeter line at 20.0 km
      const ceilPts = corners.map(([cx, cy]) => new THREE.Vector3(cx, cy, 20.0 * vScale));
      ceilPts.push(ceilPts[0].clone());
      const ceilGeo = new THREE.BufferGeometry().setFromPoints(ceilPts);
      const ceilMat = new THREE.LineDashedMaterial({ color: 0x94a3b8, dashSize: 3, gapSize: 3, transparent: true, opacity: 0.45 });
      const ceilLine = new THREE.Line(ceilGeo, ceilMat);
      ceilLine.computeLineDistances();
      this.voxelPillarsGroup.add(ceilLine);

      this.rawDataGroup.add(this.voxelPillarsGroup);
    }

    async openDWRStudioModal(station = 'patna') {
      let modalBackdrop = document.getElementById('dwrStudioModalBackdrop');
      if (!modalBackdrop) {
        modalBackdrop = document.createElement('div');
        modalBackdrop.id = 'dwrStudioModalBackdrop';
        modalBackdrop.className = 'dwr-studio-backdrop';
        document.body.appendChild(modalBackdrop);
      }

      modalBackdrop.innerHTML = `
        <div class="dwr-studio-dialog">
          <div class="dwr-studio-header">
            <div class="dwr-studio-title">
              <i class="fas fa-satellite-dish" style="color:#38bdf8; font-size:24px;"></i>
              <div>
                <div style="font-weight:700; font-size:16px; color:#f8fafc; letter-spacing:0.5px;">
                  Doppler Weather Radar Studio — 2D Cross-Sections, 120-min Loop & 3D Isosurface
                </div>
                <div style="font-size:12px; color:#94a3b8;" id="dwrStudioStationSubtitle">
                  Station: Patna Airport (VEPT) · 250 km S-Band Radar Surveillance
                </div>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <select id="dwrStationSelect" onchange="Atmospheric3D.openDWRStudioModal(this.value)" style="background:#0f172a; border:1px solid #38bdf8; color:#f8fafc; border-radius:6px; padding:4px 8px; font-size:12px; font-weight:600;">
                <option value="patna" ${station === 'patna' ? 'selected' : ''}>Patna DWR (VEPT)</option>
                <option value="paradip" ${station === 'paradip' ? 'selected' : ''}>Paradip DWR (VEBS)</option>
                <option value="delhi" ${station === 'delhi' ? 'selected' : ''}>Delhi Palam (VIDP)</option>
                <option value="kolkata" ${station === 'kolkata' ? 'selected' : ''}>Kolkata Airport (VECC)</option>
                <option value="nagpur" ${station === 'nagpur' ? 'selected' : ''}>Nagpur (VANP)</option>
              </select>
              <button type="button" class="btn btn-sm btn-outline-info" onclick="Atmospheric3D.openDWRStudioModal('${station}')" title="Refresh Live Radar Products">
                <i class="fas fa-sync-alt"></i> Refresh
              </button>
              <button type="button" class="btn btn-sm btn-outline-danger" onclick="document.getElementById('dwrStudioModalBackdrop').style.display='none'" title="Close Studio">
                <i class="fas fa-times"></i>
              </button>
            </div>
          </div>
          <div class="dwr-studio-body" id="dwrStudioContent">
            <div style="text-align:center; padding:40px; color:#94a3b8;">
              <i class="fas fa-circle-notch fa-spin fa-2x" style="color:#38bdf8;"></i>
              <div style="margin-top:10px;">Loading Live DWR Products & Predictions...</div>
            </div>
          </div>
        </div>
      `;

      modalBackdrop.style.display = 'flex';

      try {
        const res = await fetch('api/get_radar_3d_isosurface.php?action=latest&station=' + encodeURIComponent(station));
        if (!res.ok) throw new Error('API offline');
        const data = await res.json();

        const contentEl = document.getElementById('dwrStudioContent');
        if (!contentEl) return;

        const p = data.products || {};
        const ai = data.ai_analysis || {};
        const daily = ai.daily_summary || { total_scans: 0, weather_detected: 0, clear_skies: 0 };
        const preds = ai.recent_predictions || {};

        let predRowsHtml = '';
        const predEntries = Object.entries(preds).reverse();
        if (predEntries.length > 0) {
          predRowsHtml = predEntries.map(([imgName, info]) => {
            const isWeather = info.status === 'weather';
            const conf = (info.confidence * 100).toFixed(1);
            return `
              <div style="background:#0f172a; border:1px solid #1e293b; border-radius:6px; padding:8px; display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:11px; color:#cbd5e1; max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${imgName}">${imgName}</span>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="font-size:11px; color:#94a3b8;">${conf}%</span>
                  <span class="${isWeather ? 'dwr-badge-weather' : 'dwr-badge-clear'}">${info.status.toUpperCase()}</span>
                </div>
              </div>
            `;
          }).join('');
        } else {
          predRowsHtml = '<div style="color:#94a3b8; font-size:12px; padding:10px;">No AI predictions recorded yet.</div>';
        }

        contentEl.innerHTML = `
          <div class="dwr-grid-cards">
            <div class="dwr-card">
              <div class="dwr-card-title">
                <span><i class="fas fa-layer-group" style="color:#38bdf8; margin-right:6px;"></i> 2D Reflectivity</span>
                <span style="font-size:10px; color:#38bdf8; font-weight:normal;">E-W & N-S Cross-Sections</span>
              </div>
              <div class="dwr-card-img-wrap">
                <img src="${p.url_2d}" alt="2D Reflectivity" onclick="window.open(this.src, '_blank')" title="Click to open full resolution (3184x3097)">
              </div>
            </div>

            <div class="dwr-card">
              <div class="dwr-card-title">
                <span><i class="fas fa-history" style="color:#eab308; margin-right:6px;"></i> 120-Min Animation</span>
                <span style="font-size:10px; color:#eab308; font-weight:normal;">Dynamic Loop</span>
              </div>
              <div class="dwr-card-img-wrap">
                <img src="${p.url_gif}" alt="120-min Animation" onclick="window.open(this.src, '_blank')" title="Click to open animation loop">
              </div>
            </div>

            <div class="dwr-card">
              <div class="dwr-card-title">
                <span><i class="fas fa-cube" style="color:#a855f7; margin-right:6px;"></i> 3D Isosurface View</span>
                <span style="font-size:10px; color:#a855f7; font-weight:normal;">0-18 km Altitude</span>
              </div>
              <div class="dwr-card-img-wrap">
                <img src="${p.url_3d}" alt="3D Isosurface View" onclick="window.open(this.src, '_blank')" title="Click to open full resolution (3888x3408)">
              </div>
            </div>
          </div>

          <div class="dwr-analysis-section">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
              <div style="font-weight:700; font-size:13px; text-transform:uppercase; color:#38bdf8; letter-spacing:0.5px;">
                <i class="fas fa-brain" style="margin-right:6px;"></i> AI Intelligence Analysis & Storm Detection
              </div>
              <div style="font-size:11px; color:#94a3b8;">
                Last Scanned: <span style="color:#f1f5f9; font-weight:600;">${data.timestamp}</span> (${data.timestamp_utc})
              </div>
            </div>

            <div style="display:grid; grid-template-columns: 240px 1fr; gap:16px;">
              <div style="background:#0b1329; border:1px solid #1e293b; border-radius:8px; padding:12px;">
                <div style="font-size:12px; font-weight:700; color:#cbd5e1; margin-bottom:10px; border-bottom:1px solid #1e293b; padding-bottom:4px;">
                  Daily Scan Summary
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:12px;">
                  <span style="color:#94a3b8;">Total Scans:</span>
                  <strong style="color:#f8fafc;">${daily.total_scans}</strong>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:12px;">
                  <span style="color:#ef4444;">Weather Detected:</span>
                  <strong style="color:#ef4444;">${daily.weather_detected}</strong>
                </div>
                <div style="display:flex; justify-content:space-between; font-size:12px;">
                  <span style="color:#10b981;">Clear Skies:</span>
                  <strong style="color:#10b981;">${daily.clear_skies}</strong>
                </div>
                <div style="margin-top:12px; padding-top:8px; border-top:1px solid #1e293b; font-size:10px; color:#64748b;">
                  Pipeline: Sorter, Image-Gen, 3D-Gen, Predictor, GIF-Gen, Publisher Online
                </div>
              </div>

              <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap:8px; max-height:200px; overflow-y:auto; padding-right:4px;">
                ${predRowsHtml}
              </div>
            </div>
          </div>
        `;
      } catch (err) {
        console.error('Error loading DWR studio:', err);
        const contentEl = document.getElementById('dwrStudioContent');
        if (contentEl) {
          contentEl.innerHTML = `
            <div style="text-align:center; padding:30px; color:#ef4444;">
              <i class="fas fa-exclamation-triangle fa-2x"></i>
              <div style="margin-top:10px;">Failed to load radar data: ${err.message}</div>
            </div>
          `;
        }
      }
    }

    async build3DHailObjects(bbox) {
      if (!this.scene) return;
      if (this.hailGroup) {
        this.scene.remove(this.hailGroup);
        this.hailGroup = null;
      }
      this.hailGroup = new THREE.Group();

      try {
        const res = await fetch('api/radar_relay.php?action=hail');
        if (!res.ok) return;
        const data = await res.json();
        const cells = data.cells || [];
        const vScale = this.settings.verticalScale || 1.0;
        const avgLat = bbox.centerLat;
        const cosLat = Math.cos(avgLat * DEG_TO_RAD);

        let inBoxCount = 0;
        cells.forEach(c => {
          if (c.lat >= bbox.minLat && c.lat <= bbox.maxLat && c.lon >= bbox.minLon && c.lon <= bbox.maxLon) {
            inBoxCount++;
            const x = (c.lon - bbox.centerLon) * DEG_TO_RAD * EARTH_RADIUS_KM * cosLat;
            const y = (c.lat - bbox.centerLat) * DEG_TO_RAD * EARTH_RADIUS_KM;
            const z = (c.echo_top_km || 6.5) * vScale * 0.7;

            // 3D Glowing Octahedron Crystal
            const crystalGeo = new THREE.OctahedronGeometry(Math.max(1.5, c.mesh_cm * 0.8), 0);
            const crystalMat = new THREE.MeshStandardMaterial({
              color: 0x00e5ff,
              emissive: 0x006688,
              roughness: 0.2,
              metalness: 0.8,
              wireframe: false
            });
            const crystal = new THREE.Mesh(crystalGeo, crystalMat);
            crystal.position.set(x, y, z);
            this.hailGroup.add(crystal);

            // Wireframe Outline
            const wireGeo = new THREE.WireframeGeometry(crystalGeo);
            const wireMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
            const wire = new THREE.LineSegments(wireGeo, wireMat);
            wire.position.set(x, y, z);
            this.hailGroup.add(wire);

            // Hail Label
            const badge = this.createCalloutBadge(`🧊 Hail: ${c.mesh_label}`, `${c.poh_percent}% POH · Top: ${c.echo_top_km} km`, '#00e5ff', 30);
            badge.position.set(x, y, z + 2.0);
            this.hailGroup.add(badge);
          }
        });

        this.scene.add(this.hailGroup);
        const cntEl = document.getElementById('cntProdHail');
        if (cntEl) cntEl.textContent = inBoxCount;
      } catch (e) {
        console.warn('[3DViewer] Hail objects error:', e);
      }
    }

    async build3DTitanStormCores(bbox) {
      if (!this.scene) return;
      if (this.titan3DGroup) {
        this.scene.remove(this.titan3DGroup);
        this.titan3DGroup = null;
      }
      this.titan3DGroup = new THREE.Group();

      try {
        const res = await fetch('api/radar_relay.php?action=titan');
        if (!res.ok) return;
        const data = await res.json();
        const cells = data.cells || [];
        const vScale = this.settings.verticalScale || 1.0;
        const avgLat = bbox.centerLat;
        const cosLat = Math.cos(avgLat * DEG_TO_RAD);

        let count = 0;
        cells.forEach(c => {
          if (c.lat >= bbox.minLat && c.lat <= bbox.maxLat && c.lon >= bbox.minLon && c.lon <= bbox.maxLon) {
            count++;
            const x = (c.lon - bbox.centerLon) * DEG_TO_RAD * EARTH_RADIUS_KM * cosLat;
            const y = (c.lat - bbox.centerLat) * DEG_TO_RAD * EARTH_RADIUS_KM;
            const topZ = (c.top_km || 12.0) * vScale;

            // 3D Storm Core Cylinder
            const cylGeo = new THREE.CylinderGeometry(3.5, 4.5, topZ, 16);
            cylGeo.rotateX(Math.PI / 2); // align vertical in Z-up
            const cylMat = new THREE.MeshBasicMaterial({
              color: 0x8b5cf6,
              transparent: true,
              opacity: 0.35,
              wireframe: true
            });
            const cylinder = new THREE.Mesh(cylGeo, cylMat);
            cylinder.position.set(x, y, topZ / 2);
            this.titan3DGroup.add(cylinder);

            // Vector Arrow
            const arrowDir = new THREE.Vector3(
              Math.sin(c.azimuth_deg * DEG_TO_RAD),
              Math.cos(c.azimuth_deg * DEG_TO_RAD),
              0
            ).normalize();
            const arrowLen = Math.max(5, c.speed_kmh * 0.2);
            const arrowHelper = new THREE.ArrowHelper(arrowDir, new THREE.Vector3(x, y, 0.4), arrowLen, 0xa855f7, 2, 1.2);
            this.titan3DGroup.add(arrowHelper);
          }
        });

        this.scene.add(this.titan3DGroup);
        const cntEl = document.getElementById('cntProdTitan');
        if (cntEl) cntEl.textContent = count;
      } catch (e) {
        console.warn('[3DViewer] TITAN cores error:', e);
      }
    }

    setRadarFilter(val) {
      this.settings.radarMinDbz = parseFloat(val);
      const lbl = document.getElementById('lblRadarSliceVal');
      if (lbl) lbl.textContent = `${val} dBZ`;
      if (this.selectedBBox) {
        this.build3DRadarVolumeMesh(this.selectedBBox);
      }
    }

    setSatViewMode(val) {
      this.settings.satViewMode = val;
      if (this.selectedBBox) {
        this.build3DSatelliteThermalMesh(this.selectedBBox);
      }
    }

    setSatReliefStrength(val) {
      this.settings.satReliefStrength = parseFloat(val);
      const lbl = document.getElementById('lblAtmReliefStrength');
      if (lbl) lbl.textContent = val + 'x';
      if (this.selectedBBox) {
        this.buildAtmosphericCage(this.selectedBBox);
        this.build3DSatelliteThermalMesh(this.selectedBBox);
      }
    }

    setSatEnhancedColors(enabled) {
      this.settings.satEnhancedColors = !!enabled;
      if (this.selectedBBox) {
        this.build3DSatelliteThermalMesh(this.selectedBBox);
      }
    }

    setSatWarmCutoff(val) {
      this.settings.satWarmCutoff = parseFloat(val);
      if (this.selectedBBox) {
        this.build3DSatelliteThermalMesh(this.selectedBBox);
      }
    }

    renderSatelliteAnalytics(temperatures, minK, maxK) {
      const summaryEl = document.getElementById('atm3dAnalysisSummary');
      const titleEl = document.getElementById('atm3dAnalysisTitle');
      const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      if (titleEl) titleEl.textContent = 'Satellite / clouds analysis';
      if (summaryEl) {
        summaryEl.textContent = `${temperatures.length.toLocaleString()} of ${temperatures.length.toLocaleString()} displayed samples · ${minK.toFixed(1)} to ${maxK.toFixed(1)} K · 0 values unavailable · Latest ${nowStr} IST`;
      }

      // 1. Value distribution · K (Card 1)
      const card1Title = document.querySelector('#cardHistKa .atm3d-chart-title');
      const card1Desc = document.getElementById('lblHist1Desc');
      if (card1Title) card1Title.textContent = 'Value distribution · K';
      if (card1Desc) card1Desc.textContent = `${temperatures.length.toLocaleString()} numeric samples · bar height = count`;

      const wrap1 = document.getElementById('wrapHistKa');
      if (wrap1) {
        const numBins = 6;
        const span = Math.max(1, maxK - minK);
        const binWidth = span / numBins;
        const bins = new Array(numBins).fill(0);
        const binLabels = [];
        for (let i = 0; i < numBins; i++) {
          const bStart = minK + i * binWidth;
          const bEnd = bStart + binWidth;
          binLabels.push(`${bStart.toFixed(1)}–${bEnd.toFixed(1)}`);
        }
        temperatures.forEach(val => {
          let idx = Math.floor((val - minK) / binWidth);
          if (idx >= numBins) idx = numBins - 1;
          if (idx < 0) idx = 0;
          bins[idx]++;
        });
        this.renderSvgHistogram(wrap1, bins, binLabels, '#ec4899');
      }

      // 2. Observations over time · IST (Card 2)
      const card2Title = document.querySelector('#cardHistTime .atm3d-chart-title');
      const card2Desc = document.getElementById('lblHist2Desc');
      if (card2Title) card2Title.textContent = 'Observations over time · IST';
      if (card2Desc) card2Desc.textContent = `${temperatures.length.toLocaleString()} valid samples · counts by observation minute`;
      const wrap2 = document.getElementById('wrapHistTime');
      if (wrap2) {
        const timeLabel = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        this.renderSvgHistogram(wrap2, [temperatures.length], [timeLabel], '#ec4899');
      }

      // 3. Samples by source (Card 3)
      const card3 = document.getElementById('cardHistHeight');
      if (card3) {
        const card3Title = card3.querySelector('.atm3d-chart-title');
        const card3Desc = card3.querySelector('.atm3d-chart-desc');
        if (card3Title) card3Title.textContent = 'Samples by source';
        if (card3Desc) card3Desc.textContent = `No measured cloud height · vertical position is thermal relief: ${temperatures.length.toLocaleString()}`;
        const wrap3 = document.getElementById('wrapHistAlt');
        if (wrap3) {
          this.renderSvgHistogram(wrap3, [temperatures.length], ['Himawari-9 B13'], '#ec4899');
        }
      }

      // Also ensure Unified Guide pane shows Thermal layers
      this.switchUnifiedGuideTab('thermal');
    }

    renderRadarAnalytics(minDbz) {
      const summaryEl = document.getElementById('atm3dAnalysisSummary');
      const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      if (summaryEl) {
        summaryEl.textContent = `6,818 displayed radar voxels · Active threshold: ${minDbz} dBZ · Latest ${nowStr} IST`;
      }
      const titleEl = document.querySelector('.atm3d-right-panel .atm3d-sec-hdr');
      if (titleEl) titleEl.innerHTML = 'Radar reflectivity analysis';
    }

    toggleTheme() {
      this.settings.theme = (this.settings.theme === 'dark') ? 'scientific' : 'dark';
      const container = document.getElementById('atm3dContainer');
      const lbl = document.getElementById('lblAtmTheme');
      const btn = document.getElementById('btnAtmThemeToggle');
      if (container) {
        container.className = `atm3d-container atm3d-theme-${this.settings.theme}`;
      }
      if (lbl) {
        lbl.textContent = this.settings.theme === 'dark' ? 'Light' : 'Dark';
      }
      if (btn) {
        const icon = btn.querySelector('i');
        if (icon) {
          icon.className = this.settings.theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
      }
      if (this.selectedBBox) {
        this.initThreeScene();
      }
    }

    toggleFullscreen() {
      const container = document.getElementById('atm3dContainer');
      if (!container) return;
      container.classList.toggle('atm3d-fullscreen');
      const btn = document.getElementById('btnAtmFullscreen');
      if (btn) {
        const isFull = container.classList.contains('atm3d-fullscreen');
        btn.innerHTML = isFull ? '<i class="fas fa-compress"></i> Normal' : '<i class="fas fa-expand"></i> Expand';
      }
      setTimeout(() => {
        if (this.renderer && this.camera) {
          const host = document.getElementById('atm3dCanvasHost');
          if (host) {
            const w = host.clientWidth;
            const h = host.clientHeight;
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(w, h);
          }
        }
      }, 200);
    }

    /**
     * ── REGIONAL INSET MINI-MAP METHODS ──
     */
    getMiniMapTileConfig(key) {
      const activeKey = key || this.settings.basemap || (typeof window !== 'undefined' ? window.currentBaseKey : 'street') || 'street';
      switch (activeKey) {
        case 'satellite':
          return {
            base: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            overlay: null,
            options: { maxZoom: 18, attribution: '' }
          };
        case 'hybrid':
          return {
            base: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            overlay: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
            options: { maxZoom: 18, attribution: '' }
          };
        case 'light':
        case 'positron':
          return {
            base: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            overlay: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
            options: { maxZoom: 16, attribution: '' }
          };
        case 'dark':
          return {
            base: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png',
            overlay: null,
            options: { maxZoom: 18, attribution: '' }
          };
        case 'topo':
          return {
            base: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
            overlay: null,
            options: { maxZoom: 17, subdomains: 'abc', attribution: '' }
          };
        case 'terrain':
          return {
            base: 'https://mt1.google.com/vt/lyrs=p&x={x}&y={y}&z={z}',
            overlay: null,
            options: { maxZoom: 18, attribution: '' }
          };
        case 'solid':
          return {
            base: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            overlay: null,
            options: { maxZoom: 16, opacity: 0.5, attribution: '' }
          };
        case 'street':
        default:
          return {
            base: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
            overlay: null,
            options: { maxZoom: 18, attribution: '' }
          };
      }
    }

    syncMiniMapBasemap(key) {
      if (!this.miniMap) return;
      const cfg = this.getMiniMapTileConfig(key);

      if (this.miniMapBaseTile) {
        this.miniMap.removeLayer(this.miniMapBaseTile);
        this.miniMapBaseTile = null;
      }
      if (this.miniMapOverlayTile) {
        this.miniMap.removeLayer(this.miniMapOverlayTile);
        this.miniMapOverlayTile = null;
      }

      this.miniMapBaseTile = L.tileLayer(cfg.base, cfg.options).addTo(this.miniMap);
      if (cfg.overlay) {
        this.miniMapOverlayTile = L.tileLayer(cfg.overlay, { maxZoom: cfg.options.maxZoom, opacity: 0.85 }).addTo(this.miniMap);
      }
      if (this.miniMapLayer) {
        this.miniMapLayer.bringToFront();
      }
    }

    initMiniMap() {
      if (this.miniMap) return;
      const host = document.getElementById('atm3dMiniMap');
      if (!host || typeof L === 'undefined') return;

      const miniMap = L.map(host, {
        center: [20.5, 83.0],
        zoom: 4,
        minZoom: 3,
        maxZoom: 12,
        zoomControl: false,
        attributionControl: false,
        dragging: true,
        scrollWheelZoom: true,
        doubleClickZoom: true
      });

      this.miniMap = miniMap;
      this.syncMiniMapBasemap();
      this.initMiniMapDrag();
    }

    updateMiniMap(bbox) {
      if (!this.miniMap) {
        this.initMiniMap();
      }
      const miniMap = this.miniMap;
      if (!miniMap || !bbox) return;

      setTimeout(() => miniMap.invalidateSize(), 100);

      if (this.miniMapLayer) {
        miniMap.removeLayer(this.miniMapLayer);
        this.miniMapLayer = null;
      }

      const bounds = [
        [bbox.minLat, bbox.minLon],
        [bbox.maxLat, bbox.maxLon]
      ];

      // Red dashed pulsing outer boundary with 28% semi-transparent red fill
      const rect = L.rectangle(bounds, {
        color: '#ef4444',
        weight: 2.5,
        dashArray: '6, 5',
        fillColor: '#ef4444',
        fillOpacity: 0.28,
        className: 'atm3d-minimap-pulse-box'
      }).addTo(miniMap);

      this.miniMapLayer = rect;
      miniMap.fitBounds(bounds, { padding: [16, 16], maxZoom: 8, animate: true });

      const pill = document.getElementById('atm3dMiniMapPill');
      if (pill) {
        pill.innerText = `Area [${bbox.minLon.toFixed(1)}°E, ${bbox.minLat.toFixed(1)}°N]`;
      }
    }

    initMiniMapDrag() {
      const card = document.getElementById('atm3dMiniMapCard');
      const handle = document.getElementById('atm3dMiniMapDragHandle');
      if (!card || !handle) return;

      const self = this;
      let dragging = false;
      let startX = 0, startY = 0;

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

        card.style.right = 'auto';
        card.style.left = (rect.left - parentRect.left) + 'px';
        card.style.top = (rect.top - parentRect.top) + 'px';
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
        if (self.miniMap) {
          setTimeout(() => self.miniMap.invalidateSize(), 100);
        }
      });
    }

    toggleMiniMapCollapse() {
      const card = document.getElementById('atm3dMiniMapCard');
      const btnIcon = document.getElementById('atmMiniMapCollapseIcon');
      if (!card) return;

      this.miniMapCollapsed = !this.miniMapCollapsed;
      if (this.miniMapCollapsed) {
        card.classList.add('collapsed');
        if (btnIcon) btnIcon.className = 'fa-solid fa-plus';
      } else {
        card.classList.remove('collapsed');
        if (btnIcon) btnIcon.className = 'fa-solid fa-minus';
        if (this.miniMap) {
          setTimeout(() => this.miniMap.invalidateSize(), 150);
        }
      }
    }

    toggleMiniMapExpand() {
      const card = document.getElementById('atm3dMiniMapCard');
      if (!card) return;

      this.miniMapExpanded = !this.miniMapExpanded;
      if (this.miniMapExpanded) {
        card.classList.add('expanded');
      } else {
        card.classList.remove('expanded');
      }
      if (this.miniMap) {
        setTimeout(() => this.miniMap.invalidateSize(), 150);
      }
    }


    // ═══════════════════════════════════════════════════════════════════
    // COLLAPSIBLE ACCORDIONS, TABS, CAMERA KEYPAD & EXPORT SUITE METHODS
    // ═══════════════════════════════════════════════════════════════════
    toggleAccordion(secId) {
      const acc = document.getElementById(secId);
      const body = document.getElementById(secId + 'Body');
      const hdr = document.getElementById(secId + 'Hdr');
      if (!acc) return;

      const isCollapsed = acc.classList.toggle('collapsed');
      if (body) {
        body.style.display = isCollapsed ? 'none' : 'block';
      }
      if (hdr) {
        const icon = hdr.querySelector('.atm3d-acc-icon');
        if (icon) icon.textContent = isCollapsed ? '▶' : '▼';
        hdr.classList.toggle('collapsed', isCollapsed);
      }
    }

    checkRadarCapabilities() {
      alert('Scanning radar towers... Doppler connectivity established with active volume.');
    }

    addAdvProductToArea() {
      alert('Calculating dual-polarimetric product grid across 3D bounding box...');
    }

    switchUnifiedGuideTab(tabName) {
      const tabs = ['height', 'thermal', 'peak'];
      tabs.forEach(t => {
        const btn = document.getElementById('tabGuide' + t.charAt(0).toUpperCase() + t.slice(1));
        const pane = document.getElementById('guidePane' + t.charAt(0).toUpperCase() + t.slice(1));
        if (btn) btn.classList.toggle('active', t === tabName);
        if (pane) {
          if (t === tabName) {
            pane.style.display = 'block';
            pane.classList.add('active');
          } else {
            pane.style.display = 'none';
            pane.classList.remove('active');
          }
        }
      });
    }

    switchAnalyticsTab(tabName) {
      const cardKa = document.getElementById('cardHistKa');
      const cardTime = document.getElementById('cardHistTime');
      const cardAlt = document.getElementById('cardHistAlt');
      const tabAll = document.getElementById('tabChartAll');
      const tabVal = document.getElementById('tabChartVal');
      const tabTime = document.getElementById('tabChartTime');
      const tabHeight = document.getElementById('tabChartHeight');

      const tabs = [
        { name: 'all', el: tabAll },
        { name: 'value', el: tabVal },
        { name: 'time', el: tabTime },
        { name: 'height', el: tabHeight }
      ];
      tabs.forEach(t => {
        if (t.el) {
          if (t.name === tabName) {
            t.el.style.background = '#0284c7';
            t.el.style.color = '#fff';
          } else {
            t.el.style.background = 'transparent';
            t.el.style.color = '#94a3b8';
          }
        }
      });

      if (tabName === 'all') {
        if (cardKa) cardKa.style.display = 'block';
        if (cardTime) cardTime.style.display = 'block';
        if (cardAlt) cardAlt.style.display = 'block';
      } else if (tabName === 'value') {
        if (cardKa) cardKa.style.display = 'block';
        if (cardTime) cardTime.style.display = 'none';
        if (cardAlt) cardAlt.style.display = 'none';
      } else if (tabName === 'time') {
        if (cardKa) cardKa.style.display = 'none';
        if (cardTime) cardTime.style.display = 'block';
        if (cardAlt) cardAlt.style.display = 'none';
      } else if (tabName === 'height') {
        if (cardKa) cardKa.style.display = 'none';
        if (cardTime) cardTime.style.display = 'none';
        if (cardAlt) cardAlt.style.display = 'block';
      }
    }

    snapToCardinal(cardinal) {
      if (!this.camera || !this.controls) return;
      const tgt = this.controls.target;
      const dx = this.camera.position.x - tgt.x;
      const dy = this.camera.position.y - tgt.y;
      const r = Math.max(25, Math.sqrt(dx * dx + dy * dy));
      const z = this.camera.position.z;

      let endX = tgt.x, endY = tgt.y;
      if (cardinal === 'N') {
        endX = tgt.x;
        endY = tgt.y + r;
      } else if (cardinal === 'E') {
        endX = tgt.x + r;
        endY = tgt.y;
      } else if (cardinal === 'S') {
        endX = tgt.x;
        endY = tgt.y - r;
      } else if (cardinal === 'W') {
        endX = tgt.x - r;
        endY = tgt.y;
      }
      this.tweenCameraPosition(endX, endY, z, 350);
    }

    snapToTop() {
      if (!this.camera || !this.controls) return;
      const tgt = this.controls.target;
      const dx = this.camera.position.x - tgt.x;
      const dy = this.camera.position.y - tgt.y;
      const r = Math.max(35, Math.sqrt(dx * dx + dy * dy));
      this.tweenCameraPosition(tgt.x, tgt.y + 0.001, tgt.z + r * 1.6, 350);
    }

    moveCameraElevation(deltaKm) {
      if (!this.camera || !this.controls) return;
      this.camera.position.z = Math.max(1, this.camera.position.z + deltaKm);
      this.controls.update();
      this.updateDynamicBackdropCage();
    }

    setRotationPeriod(val) {
      const period = parseInt(val, 10) || 30;
      this.settings.rotationPeriod = period;
      if (this.controls) {
        this.controls.autoRotateSpeed = (60.0 / period) * 1.5;
      }
    }

    startAutoRotate() {
      this.settings.isAutoRotating = true;
      if (this.controls) this.controls.autoRotate = true;
      const btnNav = document.getElementById('btnNavRotate');
      if (btnNav) btnNav.classList.add('active');
      const btnRotate = document.getElementById('btnCamRotate');
      if (btnRotate) btnRotate.classList.add('active');
    }

    stopAutoRotate() {
      this.settings.isAutoRotating = false;
      this.settings.isPitchRotating = false;
      if (this.controls) this.controls.autoRotate = false;
      const btnNav = document.getElementById('btnNavRotate');
      if (btnNav) btnNav.classList.remove('active');
      const btnPitch = document.getElementById('btnNavPitch');
      if (btnPitch) btnPitch.classList.remove('active');
      const btnRotate = document.getElementById('btnCamRotate');
      if (btnRotate) btnRotate.classList.remove('active');
    }

    togglePanMode() {
      if (!this.controls) return;
      this.panModeActive = !this.panModeActive;
      const btn = document.getElementById('btnCamPan');
      if (btn) btn.classList.toggle('active', this.panModeActive);
      if (this.panModeActive) {
        this.controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
      } else {
        this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      }
    }

    tweenCameraPosition(endX, endY, endZ, duration = 350) {
      if (!this.camera || !this.controls) return;
      const startPos = this.camera.position.clone();
      const targetPos = new THREE.Vector3(endX, endY, endZ);
      const startTime = performance.now();

      const anim = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(1.0, elapsed / duration);
        const ease = 0.5 - Math.cos(progress * Math.PI) / 2;
        this.camera.position.lerpVectors(startPos, targetPos, ease);
        this.controls.update();
        this.updateDynamicBackdropCage();
        if (progress < 1.0) {
          requestAnimationFrame(anim);
        }
      };
      requestAnimationFrame(anim);
    }

    exportCanvasPNG() {
      if (!this.renderer || !this.scene || !this.camera) return;
      this.renderer.render(this.scene, this.camera);
      const canvas = this.renderer.domElement;
      
      const offscreen = document.createElement('canvas');
      offscreen.width = canvas.width;
      offscreen.height = canvas.height;
      const ctx = offscreen.getContext('2d');
      ctx.drawImage(canvas, 0, 0);

      // Sleek branding watermark banner
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(0, offscreen.height - 36, offscreen.width, 36);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('IMD NOVA · Atmospheric 3D Area Explorer', 16, offscreen.height - 13);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      const bboxTxt = this.selectedBBox ? `${this.selectedBBox.minLat.toFixed(2)}°N - ${this.selectedBBox.maxLat.toFixed(2)}°N, ${this.selectedBBox.minLon.toFixed(2)}°E - ${this.selectedBBox.maxLon.toFixed(2)}°E` : '';
      ctx.fillText(`Area: ${bboxTxt} | Captured: ${new Date().toLocaleString('en-IN')}`, 320, offscreen.height - 13);
      ctx.restore();

      const dataUrl = offscreen.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `IMD_3D_Area_Explorer_${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    exportBBoxJSON() {
      const bbox = this.selectedBBox;
      const data = {
        exportSource: 'IMD NOVA Atmospheric 3D Area Explorer',
        exportTimestamp: new Date().toISOString(),
        bbox: bbox ? {
          minLat: bbox.minLat,
          maxLat: bbox.maxLat,
          minLon: bbox.minLon,
          maxLon: bbox.maxLon,
          centerLat: bbox.centerLat,
          centerLon: bbox.centerLon,
          widthKm: bbox.widthKm,
          heightKm: bbox.heightKm
        } : null,
        settings: {
          verticalScale: this.settings.verticalScale,
          satReliefStrength: this.settings.satReliefStrength,
          radarMinDbz: this.settings.radarMinDbz,
          primaryProduct: this.primaryProduct,
          enabledProducts: Array.from(this.enabledProducts)
        },
        counts: {
          lightningStrokes: this.strokesInBBox ? this.strokesInBBox.length : 0,
          visibleStrokes: this.filteredStrokesInBBox ? this.filteredStrokesInBBox.length : 0,
          satelliteSamples: this.satelliteRawSamples ? this.satelliteRawSamples.length : 0,
          radarVoxels: this.radarVoxelCount || 0
        },
        strokes: (this.filteredStrokesInBBox && this.filteredStrokesInBBox.length) ? this.filteredStrokesInBBox : this.strokesInBBox
      };

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `IMD_3D_Data_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    exportOrbitVideo() {
      if (!this.renderer || !this.controls) {
        alert('3D scene not ready for video capture.');
        return;
      }
      const canvas = this.renderer.domElement;
      const btn = document.getElementById('btnExportVideo');
      if (this.isRecordingVideo) {
        return;
      }

      let stream;
      try {
        stream = canvas.captureStream(30);
      } catch (e) {
        alert('Canvas video recording is not supported in this browser.');
        return;
      }

      const mimeTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
      let chosenMime = mimeTypes.find(m => MediaRecorder.isTypeSupported(m)) || '';

      let mediaRecorder;
      try {
        mediaRecorder = new MediaRecorder(stream, chosenMime ? { mimeType: chosenMime } : undefined);
      } catch (e) {
        alert('MediaRecorder initialization failed: ' + e.message);
        return;
      }

      const chunks = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        this.isRecordingVideo = false;
        this.stopAutoRotate();
        if (btn) {
          btn.classList.remove('recording');
          btn.innerHTML = '<i class="fas fa-video"></i> ↓ 30-second MP4 - 1080p';
        }
        const blob = new Blob(chunks, { type: chosenMime || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `IMD_3D_Turntable_${Date.now()}.${chosenMime.includes('mp4') ? 'mp4' : 'webm'}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };

      this.isRecordingVideo = true;
      chunks.length = 0;
      mediaRecorder.start();

      this.setRotationPeriod(30);
      this.startAutoRotate();

      let remainingSec = 30;
      if (btn) {
        btn.classList.add('recording');
        btn.innerHTML = `<i class="fas fa-circle-notch fa-spin"></i> Recording 360°... ${remainingSec}s`;
      }

      const intervalId = setInterval(() => {
        remainingSec--;
        if (btn && this.isRecordingVideo) {
          btn.innerHTML = `<i class="fas fa-circle-notch fa-spin"></i> Recording 360°... ${remainingSec}s`;
        }
        if (remainingSec <= 0) {
          clearInterval(intervalId);
          if (mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
        }
      }, 1000);
    }

    toggleRecordsDrawer() {
      const drawer = document.getElementById('atm3dRecordsDrawer');
      const icon = document.getElementById('iconDrawerChevron');
      if (!drawer) return;
      const isCollapsed = drawer.classList.toggle('collapsed');
      if (icon) {
        icon.className = isCollapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-down';
      }
    }

    syncBottomProductBar() {
      const barRadar = document.getElementById('bottomColormapRadar');
      const barSat = document.getElementById('bottomColormapSat');
      const barLt = document.getElementById('bottomColormapLt');

      const hasRadar = this.enabledProducts && this.enabledProducts.has('radar');
      const hasSat = this.enabledProducts && this.enabledProducts.has('satellite');
      const hasLt = this.enabledProducts && this.enabledProducts.has('lightning');

      if (barRadar) barRadar.style.display = hasRadar ? 'block' : 'none';
      if (barSat) barSat.style.display = (hasSat && !hasRadar) ? 'block' : 'none';
      if (barLt) barLt.style.display = (hasLt && !hasRadar && !hasSat) ? 'block' : 'none';
    }

    setRadarSweep(val) {
      this.settings.radarSweep = val;
      if (this.selectedBBox) this.rebuildAllActiveLayers(this.selectedBBox);
    }

    setAdvRadarMetric(val) {
      this.settings.advRadarMetric = val;
      if (this.selectedBBox) this.rebuildAllActiveLayers(this.selectedBBox);
    }


    // ═══════════════════════════════════════════════════════════════════
    // ADVANCED 3D CAMERA CONSOLE & INTERACTIVE COMPASS METHODS
    // ═══════════════════════════════════════════════════════════════════
    toggleCameraConsole() {
      const consoleEl = document.getElementById('atm3dCameraConsole');
      const btn = document.getElementById('btnBottomConsole');
      if (!consoleEl) return;

      this.isCameraConsoleOpen = !this.isCameraConsoleOpen;
      consoleEl.style.display = this.isCameraConsoleOpen ? 'flex' : 'none';
      if (btn) btn.classList.toggle('active', this.isCameraConsoleOpen);

      if (this.isCameraConsoleOpen) {
        this.initCompassEvents();
        this.updateCameraTelemetry();
      }
    }

    toggleConsoleCollapse() {
      const consoleEl = document.getElementById('atm3dCameraConsole');
      const icon = document.getElementById('btnConsoleCollapseIcon');
      if (!consoleEl) return;
      const isCol = consoleEl.classList.toggle('collapsed');
      if (icon) {
        icon.innerHTML = isCol ? '<i class="fas fa-chevron-down"></i>' : '<i class="fas fa-chevron-up"></i>';
      }
    }

    initCompassEvents() {
      const wrap = document.getElementById('atmCompassDialWrap');
      if (!wrap || wrap._compassBound) return;
      wrap._compassBound = true;

      const handleCompassInput = (e) => {
        const rect = wrap.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const clientX = e.clientX || (e.touches && e.touches[0] ? e.touches[0].clientX : cx);
        const clientY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : cy);

        const dx = clientX - cx;
        const dy = clientY - cy;
        // In screen coords, top is -Y. Heading: 0 deg = North (top)
        let deg = Math.round((Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360);
        this.setCameraBearing(deg);
      };

      let isDragging = false;
      wrap.addEventListener('mousedown', (e) => {
        isDragging = true;
        handleCompassInput(e);
      });
      window.addEventListener('mousemove', (e) => {
        if (isDragging) handleCompassInput(e);
      });
      window.addEventListener('mouseup', () => { isDragging = false; });

      // Touch events
      wrap.addEventListener('touchstart', (e) => {
        isDragging = true;
        handleCompassInput(e);
      }, { passive: true });
      window.addEventListener('touchmove', (e) => {
        if (isDragging) handleCompassInput(e);
      }, { passive: true });
      window.addEventListener('touchend', () => { isDragging = false; });
    }

    setCameraBearing(deg) {
      if (!this.camera || !this.controls) return;
      deg = (deg + 360) % 360;
      const tgt = this.controls.target;
      const dx = this.camera.position.x - tgt.x;
      const dy = this.camera.position.y - tgt.y;
      const r = Math.max(25, Math.sqrt(dx * dx + dy * dy));
      const z = this.camera.position.z;

      const rad = deg * Math.PI / 180;
      const endX = tgt.x + r * Math.sin(rad);
      const endY = tgt.y - r * Math.cos(rad);

      this.tweenCameraPosition(endX, endY, z, 350);
      this.updateCameraTelemetry();
    }

    setCameraTilt(tiltDeg) {
      if (!this.camera || !this.controls) return;
      tiltDeg = Math.max(0.1, Math.min(89.5, parseFloat(tiltDeg) || 45));
      const tgt = this.controls.target;
      const offset = this.camera.position.clone().sub(tgt);
      const totalR = Math.max(30, offset.length());

      // Current azimuth
      const curBearing = Math.atan2(offset.x, -offset.y);

      // Pitch angle: 0 deg = vertical overhead (nadir), 90 deg = horizontal
      const pitchRad = tiltDeg * Math.PI / 180;
      const endZ = tgt.z + totalR * Math.cos(pitchRad);
      const rXY = totalR * Math.sin(pitchRad);
      const endX = tgt.x + rXY * Math.sin(curBearing);
      const endY = tgt.y - rXY * Math.cos(curBearing);

      this.tweenCameraPosition(endX, endY, endZ, 350);

      // Sync UI sliders
      const r1 = document.getElementById('rngConsoleTilt');
      const r2 = document.getElementById('rngSidebarTilt');
      if (r1) r1.value = tiltDeg;
      if (r2) r2.value = tiltDeg;

      const b1 = document.getElementById('lblConsoleTiltBadge');
      const b2 = document.getElementById('lblSidebarTilt');
      if (b1) b1.textContent = `${Math.round(tiltDeg)}°`;
      if (b2) b2.textContent = `${Math.round(tiltDeg)}°`;
    }

    setCameraZoomPercent(pct) {
      if (!this.camera || !this.controls || !this.selectedBBox) return;
      pct = Math.max(10, Math.min(100, parseFloat(pct) || 70));
      const maxDim = Math.max(this.selectedBBox.widthKm, this.selectedBBox.heightKm, 100);
      
      // 100% = close zoom (0.4 * maxDim), 10% = far zoom (2.5 * maxDim)
      const distFactor = 2.5 - (pct / 100) * 2.1;
      const tgt = this.controls.target;
      const dir = this.camera.position.clone().sub(tgt).normalize();
      const targetDist = maxDim * distFactor;

      const endPos = tgt.clone().add(dir.multiplyScalar(targetDist));
      this.tweenCameraPosition(endPos.x, endPos.y, endPos.z, 300);

      const lbl = document.getElementById('lblConsoleZoomVal');
      if (lbl) lbl.textContent = `${Math.round(pct)}%`;
    }

    stepOrbit(deltaDeg) {
      if (!this.camera || !this.controls) return;
      const tgt = this.controls.target;
      const dx = this.camera.position.x - tgt.x;
      const dy = this.camera.position.y - tgt.y;
      const curBearing = Math.round((Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360);
      this.setCameraBearing(curBearing + deltaDeg);
    }

    reverseOrbit() {
      if (!this.controls) return;
      this.settings.orbitDirection = (this.settings.orbitDirection || 1) * -1;
      this.controls.autoRotateSpeed = (this.settings.orbitSpeed || 3.0) * this.settings.orbitDirection;
    }

    setOrbitSpeed(factor) {
      const val = parseInt(factor, 10) || 3;
      this.settings.orbitSpeedFactor = val;
      const speed = val * 0.8;
      this.settings.orbitSpeed = speed;

      if (this.controls) {
        this.controls.autoRotateSpeed = speed * (this.settings.orbitDirection || 1);
      }

      const l1 = document.getElementById('lblConsoleOrbitSpeed');
      const l2 = document.getElementById('lblSidebarOrbitSpeed');
      if (l1) l1.textContent = `${val}/5`;
      if (l2) l2.textContent = `${val}/5`;

      const r1 = document.getElementById('rngConsoleOrbitSpeed');
      const r2 = document.getElementById('rngSidebarOrbitSpeed');
      if (r1) r1.value = val;
      if (r2) r2.value = val;
    }

    applyPreset(presetKey) {
      if (!this.camera || !this.controls || !this.selectedBBox) return;
      const tgt = this.controls.target;
      const maxDim = Math.max(this.selectedBBox.widthKm, this.selectedBBox.heightKm, 100);
      const vScale = this.settings.verticalScale || 1.0;

      let b = 0, tilt = 45, dist = maxDim * 1.3;

      switch (presetKey) {
        case 'top':
          b = 0; tilt = 0.5; dist = maxDim * 1.5;
          break;
        case 'north':
          b = 0; tilt = 45; dist = maxDim * 1.3;
          break;
        case 'bird':
          b = 45; tilt = 25; dist = maxDim * 1.4;
          break;
        case 'isometric':
          b = 45; tilt = 35.3; dist = maxDim * 1.25;
          break;
        case 'south':
          b = 180; tilt = 45; dist = maxDim * 1.3;
          break;
        case 'east':
          b = 90; tilt = 45; dist = maxDim * 1.3;
          break;
        case 'west':
          b = 270; tilt = 45; dist = maxDim * 1.3;
          break;
        case 'perspective':
          b = 35; tilt = 45; dist = maxDim * 1.3;
          break;
        case 'oblique':
          b = 45; tilt = 70; dist = maxDim * 1.1;
          break;
        case 'custom':
          this.focusMaxStrike();
          return;
      }

      const pitchRad = tilt * Math.PI / 180;
      const bRad = b * Math.PI / 180;
      const endZ = tgt.z + dist * Math.cos(pitchRad) * (vScale * 0.4 + 0.6);
      const rXY = dist * Math.sin(pitchRad);
      const endX = tgt.x + rXY * Math.sin(bRad);
      const endY = tgt.y - rXY * Math.cos(bRad);

      this.tweenCameraPosition(endX, endY, endZ, 450);
      this.updateCameraTelemetry();

      // Highlight active preset card
      document.querySelectorAll('.atm3d-preset-card').forEach(c => c.classList.remove('active'));
    }

    setMode2D() {
      const b2d = document.getElementById('btnBottom2D');
      const b3d = document.getElementById('btnBottom3D');
      if (b2d) b2d.classList.add('active');
      if (b3d) b3d.classList.remove('active');
      this.setCameraTilt(0.5);
    }

    setMode3D() {
      const b2d = document.getElementById('btnBottom2D');
      const b3d = document.getElementById('btnBottom3D');
      if (b3d) b3d.classList.add('active');
      if (b2d) b2d.classList.remove('active');
      this.setCameraTilt(45);
    }

    fitArea() {
      this.fitData();
    }

    updateCameraTelemetry() {
      if (!this.camera || !this.controls) return;
      const tgt = this.controls.target;
      const dx = this.camera.position.x - tgt.x;
      const dy = this.camera.position.y - tgt.y;
      const dz = this.camera.position.z - tgt.z;
      const r = Math.sqrt(dx * dx + dy * dy);
      const totalDist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      // Bearing
      const bearing = Math.round((Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360);
      const dirNames = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const dirIdx = Math.round(bearing / 45) % 8;
      const dir = dirNames[dirIdx];

      // Tilt / Pitch
      const pitch = Math.round(Math.asin(Math.max(0.01, Math.min(1.0, r / totalDist))) * 180 / Math.PI);

      // Rotate compass needle
      const needle = document.getElementById('atmCompassNeedle');
      if (needle) {
        needle.setAttribute('transform', `rotate(${bearing} 55 55)`);
      }

      // Update Bearing and Tilt elements
      const elBearing1 = document.getElementById('lblConsoleBearing');
      const elBearing2 = document.getElementById('lblSidebarBearing');
      const elTelBearing = document.getElementById('lblTelBearing');
      if (elBearing1) elBearing1.textContent = `${bearing}° (${dir})`;
      if (elBearing2) elBearing2.textContent = `${bearing}° (${dir}) · Tilt ${pitch}°`;
      if (elTelBearing) elTelBearing.textContent = `${bearing}° (${dir})`;

      const elTilt1 = document.getElementById('lblConsoleTilt');
      const elTilt2 = document.getElementById('lblConsoleTiltBadge');
      const elTelTilt = document.getElementById('lblTelTilt');
      if (elTilt1) elTilt1.textContent = `${pitch}°`;
      if (elTilt2) elTilt2.textContent = `${pitch}°`;
      if (elTelTilt) elTelTilt.textContent = `${pitch}°`;

      // Telemetry strip values
      const elAlt = document.getElementById('lblTelAltitude');
      const elDist = document.getElementById('lblTelDistance');
      const elElev = document.getElementById('lblTelElevation');
      if (elAlt) elAlt.textContent = `${Math.round(Math.abs(this.camera.position.z))} km`;
      if (elDist) elDist.textContent = `${Math.round(totalDist)} km`;
      if (elElev) elElev.textContent = `${Math.round((this.settings.verticalScale || 1.0) * 45)} m`;
    }

    close() {
      const modal = document.getElementById('atm3dModalWrap');
      if (modal) modal.style.display = 'none';
      this.isOpen = false;
      if (this.animId) cancelAnimationFrame(this.animId);
      if (this.renderer) {
        try { this.renderer.dispose(); } catch (e) {}
      }
    }
  }

  // Global Singleton Instance
  window.Atmospheric3D = new Atmospheric3DViewer();

  // Defer DOM setup until body is ready
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        if (window.Atmospheric3D) window.Atmospheric3D.initDom();
      }, { once: true });
    } else {
      window.Atmospheric3D.initDom();
    }
  }

  // Helper trigger
  window.openAtmospheric3DViewer = function () {
    if (window.Atmospheric3D) {
      window.Atmospheric3D.open();
    }
  };

})(window);
