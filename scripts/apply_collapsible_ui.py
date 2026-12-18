# -*- coding: utf-8 -*-
"""
Script to apply:
1. 6 Collapsible Accordions in Left Panel
2. Unified Tabbed In-Scene Guide (Height, Thermal, Peak kA)
3. Dynamic Colormap Bottom Legend Bar + Collapsible Records Drawer
4. 12-Button Camera & Rotation Matrix + Speed Select
5. Interactive Export Suite (PNG, JSON, 30s MP4 turntable video)
6. Tabbed Histogram Charts in Right Panel
"""
import sys

with open('js/atmospheric_3d_viewer.js', 'r', encoding='utf-8') as f:
    js = f.read()

# 1. Extract values body content between <div class="atm3d-sec-hdr">▼ Values & appearance</div> and <!-- Collapsible Table Drawer -->
val_hdr_str = '<div class="atm3d-sec-hdr">▼ Values & appearance</div>'
val_start = js.find(val_hdr_str)
if val_start == -1:
    val_hdr_str = '<div class="atm3d-sec-hdr">â–¼ Values & appearance</div>'
    val_start = js.find(val_hdr_str)

table_drawer_str = '<!-- Collapsible Table Drawer -->'
val_end = js.find(table_drawer_str)

if val_start == -1 or val_end == -1:
    print(f"Error: could not locate values block: val_start={val_start}, val_end={val_end}")
    sys.exit(1)

# Inside the values block, find the inner container
inner_start = js.find('<div style="display:flex; flex-direction:column; gap:8px;">', val_start)
# Find the end of this inner div (just before the closing </div></div> of the section)
values_inner_content = js[inner_start:val_end].strip()
# Remove the trailing </div></div> if present
if values_inner_content.endswith('</div>\n                </div>'):
    values_inner_content = values_inner_content[:-len('</div>\n                </div>')]
elif values_inner_content.endswith('</div>\r\n                </div>'):
    values_inner_content = values_inner_content[:-len('</div>\r\n                </div>')]

# 2. Extract product list content
prod_hdr_str = '<!-- Product Selector (1:1 with IMD NOVA Multi-Sensor View) -->'
prod_start = js.find(prod_hdr_str)
prod_list_start = js.find('<div class="atm3d-prod-list">', prod_start)
prod_list_end = js.find('<!-- Values & Appearance -->', prod_list_start)
# Find the closing </div> of prod-list
prod_inner_end = js.rfind('</div>', prod_list_start, prod_list_end)
prod_inner_content = js[prod_list_start:prod_inner_end + 6]

# 3. Locate the whole block to replace inside initDom():
# From '<!-- LEFT COLUMN: PRODUCTS & VISUAL CONTROLS -->' to the end of right panel before:
# '</div>\n          </div>\n        </div>\n      `;'
grid_start_str = '<div class="atm3d-body-grid">'
grid_start = js.find(grid_start_str)

grid_end_str = '<!-- RIGHT COLUMN: STATISTICAL & HISTOGRAM SUITE -->'
grid_end = js.find(grid_end_str)
# Find end of right panel: closing of atm3d-right-panel, atm3d-body-grid, atm3d-container, atm3d-modal-wrap
modal_end_marker = '`;\n\n      const div = document.createElement(\'div\');'
if modal_end_marker not in js:
    modal_end_marker = '`;\r\n\r\n      const div = document.createElement(\'div\');'

modal_close_idx = js.find(modal_end_marker, grid_end)

if grid_start == -1 or grid_end == -1 or modal_close_idx == -1:
    print(f"Error: grid_start={grid_start}, grid_end={grid_end}, modal_close_idx={modal_close_idx}")
    sys.exit(1)

# Now construct the replacement for the body grid:
new_body_grid = f"""<div class="atm3d-body-grid">
              
              <!-- LEFT COLUMN: PRODUCTS & VISUAL CONTROLS -->
              <div class="atm3d-left-panel">
                <div class="atm3d-left-actions">
                  <button type="button" class="atm3d-tool-btn" onclick="Atmospheric3D.startRectangleDraw(); Atmospheric3D.close();" title="Draw New Area on Map">
                    <i class="fas fa-vector-square" style="color:#0284c7;"></i> Redraw
                  </button>
                  <button type="button" class="atm3d-tool-btn" onclick="Atmospheric3D.refreshData()" title="Reload Lightning and Radar Data">
                    <i class="fas fa-sync-alt" style="color:#10b981;"></i> Refresh
                  </button>
                </div>

                <!-- ACCORDION 1: PRODUCT -->
                <div class="atm3d-accordion">
                  <div class="atm3d-accordion-header" id="accSecProductHdr" onclick="Atmospheric3D.toggleAccordion('accSecProduct')">
                    <span><span class="atm3d-acc-icon">▼</span> Product</span>
                    <span style="font-size:9.5px; opacity:0.8; color:#38bdf8; font-weight:600;">Multi-Sensor 3D</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecProductBody">
                    {prod_inner_content}
                  </div>
                </div>

                <!-- ACCORDION 2: VALUES & APPEARANCE -->
                <div class="atm3d-accordion">
                  <div class="atm3d-accordion-header" id="accSecValuesHdr" onclick="Atmospheric3D.toggleAccordion('accSecValues')">
                    <span><span class="atm3d-acc-icon">▼</span> Values & appearance</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecValuesBody">
                    {values_inner_content}
                  </div>
                </div>

                <!-- ACCORDION 3: RADAR SAMPLING -->
                <div class="atm3d-accordion">
                  <div class="atm3d-accordion-header" id="accSecRadarHdr" onclick="Atmospheric3D.toggleAccordion('accSecRadar')">
                    <span><span class="atm3d-acc-icon">▼</span> Radar sampling</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecRadarBody">
                    <div class="atm3d-form-row">
                      <label>Elevation sweep</label>
                      <select class="atm3d-select" id="selRadarSweep" onchange="Atmospheric3D.setRadarSweep(this.value)">
                        <option value="0.5" selected>0.5° Base tilt · Lowest beam</option>
                        <option value="1.5">1.5° Mid tilt · Mid core</option>
                        <option value="3.0">3.0° High tilt · Updrafts</option>
                        <option value="5.0">5.0° Severe core</option>
                        <option value="max">Composite · Max column dBZ</option>
                      </select>
                    </div>
                    <div class="atm3d-form-row" style="margin-top:6px;">
                      <div style="display:flex; justify-content:space-between; align-items:center;">
                        <label>Threshold filter</label>
                        <span id="lblMinDbzVal" style="font-weight:700; color:#0284c7;">20 dBZ</span>
                      </div>
                      <input type="range" class="atm3d-slider" id="rngMinDbz" min="10" max="65" step="5" value="20" oninput="Atmospheric3D.setRadarFilter(this.value)" style="accent-color:#0284c7; width:100%;">
                    </div>
                    <div style="font-size:10px; color:#94a3b8; margin-top:6px;">
                      Volume snapshot: <span id="lblRadarVolTime" style="color:#38bdf8;">Latest Doppler Sweep</span>
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 4: ADVANCED RADAR PRODUCTS -->
                <div class="atm3d-accordion">
                  <div class="atm3d-accordion-header" id="accSecRadarAdvHdr" onclick="Atmospheric3D.toggleAccordion('accSecRadarAdv')">
                    <span><span class="atm3d-acc-icon">▼</span> Advanced radar products</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecRadarAdvBody">
                    <div class="atm3d-form-row">
                      <label>Hydrometeor / Metric</label>
                      <select class="atm3d-select" id="selAdvRadarMetric" onchange="Atmospheric3D.setAdvRadarMetric(this.value)">
                        <option value="echo_tops" selected>Echo tops (km)</option>
                        <option value="vil">Vertically Integrated Liquid (VIL kg/m²)</option>
                        <option value="posh">Probability of Severe Hail (POSH %)</option>
                        <option value="zdr">Differential Reflectivity (ZDR dB)</option>
                      </select>
                    </div>
                    <div style="font-size:9.5px; color:#64748b; margin-top:4px;">
                      Calculated from dual-pol 3D volume grids.
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 5: CAMERA & ROTATION (12-BUTTON MATRIX) -->
                <div class="atm3d-accordion">
                  <div class="atm3d-accordion-header" id="accSecCameraHdr" onclick="Atmospheric3D.toggleAccordion('accSecCamera')">
                    <span><span class="atm3d-acc-icon">▼</span> Camera & rotation</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecCameraBody">
                    <div class="atm3d-camera-grid">
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.zoom(1)"><i class="fas fa-search-plus"></i> Zoom +</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.zoom(-1)"><i class="fas fa-search-minus"></i> Zoom -</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.snapToTop()"><i class="fas fa-arrows-to-dot"></i> Top</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.fitData()"><i class="fas fa-expand-arrows-alt"></i> Fit data</button>
                      
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.snapToCardinal('N')">N</button>
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.snapToCardinal('E')">E</button>
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.snapToCardinal('S')">S</button>
                      <button type="button" class="atm3d-cam-btn atm3d-cam-cardinal" onclick="Atmospheric3D.snapToCardinal('W')">W</button>
                      
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.moveCameraElevation(4)"><i class="fas fa-arrow-up"></i> Move up</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.moveCameraElevation(-4)"><i class="fas fa-arrow-down"></i> Move down</button>
                      <button type="button" class="atm3d-cam-btn" id="btnCamPan" onclick="Atmospheric3D.togglePanMode()"><i class="fas fa-hand-paper"></i> Pan mode</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.fitData()"><i class="fas fa-redo"></i> Reset area</button>
                    </div>

                    <div class="atm3d-cam-actions">
                      <button type="button" class="atm3d-cam-btn" id="btnCamRotate" onclick="Atmospheric3D.startAutoRotate()"><i class="fas fa-play" style="color:#10b981;"></i> Rotate</button>
                      <button type="button" class="atm3d-cam-btn" id="btnCamStop" onclick="Atmospheric3D.stopAutoRotate()"><i class="fas fa-stop" style="color:#ef4444;"></i> Stop</button>
                    </div>

                    <div class="atm3d-form-row" style="margin-top:8px;">
                      <label style="font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase;">Rotation period</label>
                      <select class="atm3d-select" id="selRotationPeriod" onchange="Atmospheric3D.setRotationPeriod(this.value)">
                        <option value="15">Fast · 15 s</option>
                        <option value="30" selected>Normal · 30 s</option>
                        <option value="60">Slow · 60 s</option>
                      </select>
                    </div>
                  </div>
                </div>

                <!-- ACCORDION 6: EXPORT SUITE -->
                <div class="atm3d-accordion">
                  <div class="atm3d-accordion-header" id="accSecExportHdr" onclick="Atmospheric3D.toggleAccordion('accSecExport')">
                    <span><span class="atm3d-acc-icon">▼</span> Export</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecExportBody">
                    <div class="atm3d-export-grid">
                      <button type="button" class="atm3d-export-btn" onclick="Atmospheric3D.exportCanvasPNG()"><i class="fas fa-camera"></i> PNG image</button>
                      <button type="button" class="atm3d-export-btn" onclick="Atmospheric3D.exportBBoxJSON()"><i class="fas fa-file-code"></i> JSON data</button>
                    </div>
                    <button type="button" class="atm3d-export-video-btn" id="btnExportVideo" onclick="Atmospheric3D.exportOrbitVideo()"><i class="fas fa-video"></i> ↓ 30-second MP4 - 1080p</button>
                  </div>
                </div>

              </div>

              <!-- CENTER COLUMN: THREE.JS 3D VIEWPORT -->
              <div class="atm3d-center-panel">
                <div id="atm3dCanvasHost">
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
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(210)" style="color:#0284c7;"><span class="atm3d-hg-dash" style="background:#0284c7;"></span> — 210 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(230)" style="color:#b45309;"><span class="atm3d-hg-dash" style="background:#b45309;"></span> — 230 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(250)" style="color:#6366f1;"><span class="atm3d-hg-dash" style="background:#6366f1;"></span> — 250 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(270)" style="color:#10b981;"><span class="atm3d-hg-dash" style="background:#10b981;"></span> — 270 K</div>
                      <div class="atm3d-hg-row" onclick="Atmospheric3D.focusOnThermalLayer(290)" style="color:#dc2626;"><span class="atm3d-hg-dash" style="background:#dc2626;"></span> — 290 K</div>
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

                <!-- Floating Navigation Buttons (Bottom Right) -->
                <div class="atm3d-float-nav">
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.zoom(1)" title="Zoom In">+</button>
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.zoom(-1)" title="Zoom Out">−</button>
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.fitData()" title="Fit View to Data">Fit data</button>
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.setPerspective3D()" title="Default 3D Angle">3D view</button>
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.focusMaxStrike()" title="Focus on Peak Stroke">Focus point</button>
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.toggleAutoRotate()" id="btnNavRotate" title="360° Horizontal Orbit">360° Orbit</button>
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.togglePitchRotate()" id="btnNavPitch" title="360° Vertical Pitch Tumbling">360° Pitch</button>
                  <button type="button" class="atm3d-nav-btn" onclick="Atmospheric3D.flipPerspective()" id="btnNavFlip" title="Flip Above / Underneath View">Flip View</button>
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
      """

# Replace in js
js = js[:grid_start] + new_body_grid + js[modal_close_idx:]

# 4. Update populateDataTable
pop_target = """    populateDataTable(strokes) {
      const tbody = document.getElementById('atm3dTableBody');
      const cntEl = document.getElementById('lblTableCount');
      if (cntEl) cntEl.textContent = strokes.length;
      if (!tbody) return;

      if (strokes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#94a3b8;">No records in area</td></tr>';
        return;
      }

      const rows = strokes.slice(0, 50).map(s => {
        const kA = Number(s.peak_current || s.amplitude || s.current || 0);
        const isCg = (s.type === 'CG' || kA < 0);
        const typeStr = isCg ? '<span style="color:#dc2626; font-weight:bold;">CG</span>' : '<span style="color:#f59e0b; font-weight:bold;">IC</span>';
        const altKm = isCg ? '0.0' : (s.height || (3.5 + (Math.abs(kA) % 7))).toFixed(1);
        const timeStr = (s.timestamp || s.time || '').toString().slice(-8) || '--:--';
        return `<tr><td>${timeStr}</td><td>${typeStr}</td><td>${kA.toFixed(1)}</td><td>${altKm} km</td></tr>`;
      }).join('');

      tbody.innerHTML = rows;
    }"""

pop_replacement = """    populateDataTable(strokes) {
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
    }"""

if pop_target in js:
    js = js.replace(pop_target, pop_replacement, 1)
else:
    print("Warning: pop_target not found verbatim, checking normalized...")
    # fallback replace
    start_p = js.find('populateDataTable(strokes) {')
    end_p = js.find('\n    }', start_p)
    if start_p != -1 and end_p != -1:
        js = js[:start_p] + pop_replacement.strip() + js[end_p+6:]

# 5. Append new methods to the class before `close() {`
close_marker = '    close() {'
close_idx = js.rfind(close_marker)
if close_idx == -1:
    print("Error: close() not found!")
    sys.exit(1)

new_methods = """
    // ═══════════════════════════════════════════════════════════════════
    // COLLAPSIBLE ACCORDIONS, TABS, CAMERA KEYPAD & EXPORT SUITE METHODS
    // ═══════════════════════════════════════════════════════════════════
    toggleAccordion(secId) {
      const body = document.getElementById(secId + 'Body');
      const hdr = document.getElementById(secId + 'Hdr');
      if (!body) return;
      const isCollapsed = body.classList.toggle('collapsed');
      if (hdr) {
        const icon = hdr.querySelector('.atm3d-acc-icon');
        if (icon) icon.textContent = isCollapsed ? '▶' : '▼';
        hdr.classList.toggle('collapsed', isCollapsed);
      }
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

"""

js = js[:close_idx] + new_methods + js[close_idx:]

# Update syncGuides()
old_sync_guides = """    syncGuides() {
      const hasSat = this.enabledProducts.has('satellite');
      const hasLtOrRadar = this.enabledProducts.has('lightning') || this.enabledProducts.has('radar');

      const guideSat = document.getElementById('atmThermalLayersGuide');
      const guideHeight = document.getElementById('atm3dHeightLegend');
      const btnToHeight = document.getElementById('btnSwitchToHeight');
      const btnToThermal = document.getElementById('btnSwitchToThermal');

      if (btnToHeight) btnToHeight.style.display = 'none';
      if (btnToThermal) btnToThermal.style.display = 'none';

      if (this.guideMode === 'thermal') {
        if (guideSat) guideSat.style.display = hasSat ? 'block' : 'none';
        if (guideHeight) guideHeight.style.display = 'none';
      } else if (this.guideMode === 'height') {
        if (guideHeight) guideHeight.style.display = hasLtOrRadar ? 'block' : 'none';
        if (guideSat) guideSat.style.display = 'none';
      } else {
        // Dual-Axis Guide View in ONE Unified Plot:
        // Left viewport side: Thermal layers · K (210 K to 290 K)
        if (guideSat) guideSat.style.display = hasSat ? 'block' : 'none';
        // Right viewport side: Height · source height (2 km to 12 km)
        if (guideHeight) guideHeight.style.display = hasLtOrRadar ? 'block' : 'none';
      }
    }"""

new_sync_guides = """    syncGuides() {
      const hasSat = this.enabledProducts && this.enabledProducts.has('satellite');
      const hasLtOrRadar = this.enabledProducts && (this.enabledProducts.has('lightning') || this.enabledProducts.has('radar'));

      if (hasSat && !hasLtOrRadar) {
        this.switchUnifiedGuideTab('thermal');
      } else if (hasLtOrRadar) {
        this.switchUnifiedGuideTab('height');
      }
      this.syncBottomProductBar();
    }"""

if old_sync_guides in js:
    js = js.replace(old_sync_guides, new_sync_guides, 1)

# In syncProductUI, add this.syncBottomProductBar();
old_sync_prod = "this.syncProductUI = function" # check how syncProductUI starts
if "syncProductUI() {" in js:
    js = js.replace("syncProductUI() {", "syncProductUI() {\n      this.syncBottomProductBar();", 1)

# Save updated js
with open('js/atmospheric_3d_viewer.js', 'w', encoding='utf-8') as f:
    f.write(js)

print("Successfully updated js/atmospheric_3d_viewer.js!")
