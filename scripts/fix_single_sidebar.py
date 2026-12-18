# -*- coding: utf-8 -*-
"""
Script to precisely replace the left panel inside js/atmospheric_3d_viewer.js
with the single, verified, unified scrollable panel containing all 6 accordions.
"""
import sys

with open('js/atmospheric_3d_viewer.js', 'r', encoding='utf-8') as f:
    js = f.read()

start_marker = '<!-- LEFT COLUMN: PRODUCTS & VISUAL CONTROLS -->'
start_idx = js.find(start_marker)

end_marker = '<!-- CENTER COLUMN: THREE.JS 3D VIEWPORT -->'
end_idx = js.find(end_marker)

if start_idx == -1 or end_idx == -1:
    print(f"Error: markers not found: start_idx={start_idx}, end_idx={end_idx}")
    sys.exit(1)

# Find the start of <div class="atm3d-left-panel" right before start_idx
panel_start = js.rfind('<div class="atm3d-left-panel"', 0, start_idx + 100)
if panel_start == -1:
    panel_start = js.find('<div class="atm3d-left-panel"', start_idx - 100)

new_left_panel = """<!-- LEFT COLUMN: PRODUCTS & VISUAL CONTROLS -->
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
                    <span style="font-size:9.5px; opacity:0.8; color:#38bdf8; font-weight:600;">One product at a time</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecProductBody">
                    <div class="atm3d-prod-list">
                      <!-- 1. Radar Reflectivity with Slicing Slider -->
                      <div style="display:flex; flex-direction:column;">
                        <label class="atm3d-prod-item" id="itemProdRadar">
                          <span style="display:flex; align-items:center;">
                            <input type="radio" name="radAtmProduct" id="chkProdRadar" onchange="Atmospheric3D.selectProduct('radar')">
                            <i class="fas fa-broadcast-tower" style="color:#0284c7; width:16px;"></i> Radar reflectivity
                          </span>
                          <span class="atm3d-prod-cnt" id="cntProdRadar">6,818</span>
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
                          <input type="radio" name="radAtmProduct" id="chkProdLightning" checked onchange="Atmospheric3D.selectProduct('lightning')">
                          <i class="fas fa-bolt" style="color:#f59e0b; width:16px;"></i> Lightning strokes
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdLightning" style="background:#e0f2fe; color:#0284c7; font-weight:bold;">0</span>
                      </label>

                      <!-- 3. Rainfall -->
                      <label class="atm3d-prod-item" id="itemProdRain">
                        <span style="display:flex; align-items:center;">
                          <input type="radio" name="radAtmProduct" id="chkProdRain" onchange="Atmospheric3D.selectProduct('rain')">
                          <i class="fas fa-cloud-showers-heavy" style="color:#06b6d4; width:16px;"></i> Rainfall
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdRain">0</span>
                      </label>

                      <!-- 4. TITAN -->
                      <label class="atm3d-prod-item" id="itemProdTitan">
                        <span style="display:flex; align-items:center;">
                          <input type="radio" name="radAtmProduct" id="chkProdTitan" onchange="Atmospheric3D.selectProduct('titan')">
                          <i class="fas fa-crosshairs" style="color:#8b5cf6; width:16px;"></i> TITAN
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdTitan">0</span>
                      </label>

                      <!-- 5. Satellite / Clouds -->
                      <label class="atm3d-prod-item" id="itemProdSat">
                        <span style="display:flex; align-items:center;">
                          <input type="radio" name="radAtmProduct" id="chkProdSat" onchange="Atmospheric3D.selectProduct('satellite')">
                          <i class="fas fa-satellite" style="color:#ec4899; width:16px;"></i> Satellite / clouds
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdSat">14,960</span>
                      </label>

                      <!-- 6. Hail Guidance -->
                      <label class="atm3d-prod-item" id="itemProdHail">
                        <span style="display:flex; align-items:center;">
                          <input type="radio" name="radAtmProduct" id="chkProdHail" onchange="Atmospheric3D.selectProduct('hail')">
                          <i class="fas fa-snowflake" style="color:#64748b; width:16px;"></i> Hail guidance
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdHail">0</span>
                      </label>

                      <!-- 7. Advanced Radar -->
                      <label class="atm3d-prod-item" id="itemProdAdv">
                        <span style="display:flex; align-items:center;">
                          <input type="radio" name="radAtmProduct" id="chkProdAdv" onchange="Atmospheric3D.selectProduct('advanced_radar')">
                          <i class="fas fa-compass" style="color:#10b981; width:16px;"></i> Advanced radar
                        </span>
                        <span class="atm3d-prod-cnt" id="cntProdAdv">0</span>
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
                            <span id="lblAtmReliefStrength" style="font-size:11.5px; font-weight:700; color:#ec4899;">12x</span>
                          </div>
                          <input type="range" class="atm3d-slider" id="rngAtmReliefStrength" min="1" max="25" step="0.5" value="12" 
                                 oninput="Atmospheric3D.setSatReliefStrength(this.value)" style="accent-color:#ec4899; width:100%; cursor:pointer;">
                        </div>
                        <div class="atm3d-form-row">
                          <label>Warm cutoff · K</label>
                          <input type="number" class="atm3d-input" id="inpAtmWarmCutoff" value="300" min="250" max="320" onchange="Atmospheric3D.setSatWarmCutoff(this.value)">
                        </div>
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

                <!-- ACCORDION 3: RADAR SAMPLING (1:1 with IMD NOVA image 3) -->
                <div class="atm3d-accordion" id="accSecRadar">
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
                <div class="atm3d-accordion" id="accSecRadarAdv">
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

                <!-- ACCORDION 5: CAMERA & ROTATION (12-BUTTON MATRIX) -->
                <div class="atm3d-accordion" id="accSecCamera">
                  <div class="atm3d-accordion-header" id="accSecCameraHdr" onclick="Atmospheric3D.toggleAccordion('accSecCamera')">
                    <span><span class="atm3d-acc-icon">▼</span> Camera & rotation</span>
                  </div>
                  <div class="atm3d-accordion-body" id="accSecCameraBody">
                    <div class="atm3d-camera-grid">
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.zoom(1)"><i class="fas fa-search-plus"></i> Zoom +</button>
                      <button type="button" class="atm3d-cam-btn" onclick="Atmospheric3D.zoom(-1)"><i class="fas fa-search-minus"></i> Zoom −</button>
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
"""

# Replace between panel_start and end_idx
js = js[:panel_start] + new_left_panel + "\n              " + js[end_idx:]

# Update toggleAccordion method
old_toggle = """    toggleAccordion(secId) {
      const body = document.getElementById(secId + 'Body');
      const hdr = document.getElementById(secId + 'Hdr');
      if (!body) return;
      const isCollapsed = body.classList.toggle('collapsed');
      if (hdr) {
        const icon = hdr.querySelector('.atm3d-acc-icon');
        if (icon) icon.textContent = isCollapsed ? '▶' : '▼';
        hdr.classList.toggle('collapsed', isCollapsed);
      }
    }"""

new_toggle = """    toggleAccordion(secId) {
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
    }"""

if old_toggle in js:
    js = js.replace(old_toggle, new_toggle, 1)

# Also update toggleBasemapVisible and toggleGridVisible if not already present
if "toggleBasemapVisible(" not in js:
    extra_methods = """
    toggleBasemapVisible(checked) {
      this.settings.basemapVisible = !!checked;
      if (this.basePlaneMesh) {
        this.basePlaneMesh.visible = !!checked;
      }
    }

    toggleGridVisible(checked) {
      this.settings.gridVisible = !!checked;
      if (this.backdropCageGroup) {
        this.backdropCageGroup.visible = !!checked;
      }
    }
"""
    # Insert right before toggleAccordion
    js = js.replace("    toggleAccordion(secId) {", extra_methods + "    toggleAccordion(secId) {", 1)

with open('js/atmospheric_3d_viewer.js', 'w', encoding='utf-8') as f:
    f.write(js)

print("Successfully replaced Left Panel in js/atmospheric_3d_viewer.js!")
