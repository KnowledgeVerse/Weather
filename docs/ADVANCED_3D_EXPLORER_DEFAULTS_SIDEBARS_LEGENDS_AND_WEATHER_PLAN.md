# Master Implementation Plan: 3D Area Explorer Defaults, Dual-Sidebar Toggles, Dynamic Legends & 2D Weather Projection

---

## 📌 Executive Summary & User Objectives

Based on the user's latest feedback and uploaded screenshots (`media_1794397429043_8e6cbb63.jpg` and `media_1794397664885_2959cba0.jpg`), this implementation plan enhances the **3D Area Explorer** across five core pillars:

1. **Auto-Inherit 2D Active Basemap from Draw Area**:
   - The 3D ground canvas automatically adopts the exact basemap active on the 2D map at the moment the area was drawn (resolving `undefined` initial states and fixing button clipping in `#atm3dBasemapCard`).
2. **Preset Defaults for Marker Settings**:
   - **Dot / Symbol Size**: Default to **XXS (3px)** (`symbolSize = 3`, slider set to `3`, `szBtn_3` active).
   - **Coloring Mode**: Default to **"Height Guide (6 Levels)"** (`colorMode = 'height'`, matching the standard 2 - 12 km atmospheric layers).
3. **Dual Collapsible Sidebars & Immersive 3D View**:
   - Interactive glassmorphic toggle buttons (`‹` / `›`) on **both sides** of the 3D viewport to smoothly collapse/expand the left controls and right analytics sidebars independently.
   - An **"Immersive 3D"** one-click toggle in the header bar that hides both sidebars at once, expanding the 3D rotating canvas to 100% full screen width.
   - Real-time Three.js viewport and camera aspect-ratio auto-resize on toggle transitions.
4. **Dynamic Dual Legends (Height Guide Default + Peak kA Spectrum)**:
   - Floating **Height Guide** legend remains active by default (matching the default `'height'` coloring mode).
   - A new companion floating **Peak Current (kA) Spectrum Guide** card displays the 8 standard kA ranges with their exact color spectrum (< 5 kA cyan to > 100 kA superbolt purple).
   - Displays dynamically when the user selects the "Peak (kA)" filter tab or "⚡ kA Gradient" coloring mode, with a quick toggle between Height and Peak.
5. **2D Active Weather Layers Projection onto 3D Ground (Satellite Himawari-9 / Radar)**:
   - When the user draws an area while 2D weather layers (e.g., Himawari-9 Cloud-top temperature BD Curve IR layer in Image 2) are active, an option allows projecting this exact multi-spectral satellite cloud-top imagery directly onto the 3D ground canvas.
   - Vector boundaries, grid lines, and city pins are composited cleanly on top of the satellite clouds, providing a multi-sensor atmospheric view.

---

## 🏗️ Architecture & Component Design

```mermaid
flowchart TD
    A["2D Leaflet Map (India / Bihar)"] -->|"Draw BBox Area"| B["Atmospheric3D.openWithBBox(bbox)"]
    
    subgraph S1["1. Automatic Settings & Basemap Inheritance"]
        B --> C["Inherit window.currentBaseKey (Street/Satellite/Hybrid/etc.)"]
        B --> D["Set default symbolSize = 3 (XXS 3px)"]
        B --> E["Set default colorMode = 'height' (Height Guide 6 Levels)"]
        B --> F["Detect active 2D Weather (HimawariSatelliteEngine.isActive)"]
    end
    
    subgraph S2["2. 3D Ground Plane Engine (buildBasemapGround)"]
        C --> G["Async Slippy Tile Fetcher (Esri/OSM/Carto/Topo)"]
        F --> H["Satellite IR Cloud-Top Raster Compositor (if enabled)"]
        G --> I["Draw Basemap Tiles onto 2048x2048 Canvas"]
        H --> J["Composite Satellite Layer (globalAlpha = 0.8)"]
        I --> K["Draw Vector Overlays (Boundaries, Grids, Cities, Compass)"]
        J --> K
        K --> L["Update Three.js groundTexture.needsUpdate = true"]
    end

    subgraph S3["3. Interactive Viewport & Dual Sidebars"]
        M["Left Sidebar Collapse Toggle (‹ / ›)"] --> O["Toggle .atm3d-left-col.collapsed"]
        N["Right Sidebar Collapse Toggle (› / ‹)"] --> P["Toggle .atm3d-right-col.collapsed"]
        Q["Header 'Immersive 3D' Button"] --> R["Toggle Both Sidebars Simultaneously"]
        O --> S["Three.js onWindowResize() (Canvas auto-expand)"]
        P --> S
        R --> S
    end

    subgraph S4["4. Dynamic Legends HUD"]
        T["Height Guide Legend (Default, Top-Left)"]
        U["Peak kA Spectrum Legend (Top-Right / Swappable)"]
        E --> T
        V["User clicks 'Peak (kA)' tab or 'kA Gradient' mode"] --> U
    end
```

---

## 📋 Detailed Specification & Implementation Plan

### Phase 1: 2D Active Basemap Inheritance & Basemap Card Fix

#### 1.1 Global State Export in 2D Map Scripts
- In `India_Lightning.html` & `Bihar_Lightning.html`:
  - Initialize immediately at script load:
    ```javascript
    window.currentBaseKey = currentBaseKey || 'street';
    ```
  - In `selectBaseMap(key)`:
    ```javascript
    window.currentBaseKey = key;
    ```
- In `Atmospheric3D.openWithBBox()`:
  - Read `window.currentBaseKey`:
    ```javascript
    if (typeof window !== 'undefined' && window.currentBaseKey) {
      const keyMap = { terrain: 'topo' };
      const mapped = keyMap[window.currentBaseKey] || window.currentBaseKey;
      const valid = ['satellite', 'hybrid', 'street', 'light', 'dark', 'positron', 'topo', 'solid'];
      if (valid.includes(mapped)) {
        this.settings.basemap = mapped;
      }
    }
    ```

#### 1.2 Basemap Customization Card Layout Fix
- In `css/atmospheric_3d_viewer.css`:
  - In Image 1, the top row buttons ("Satellite", "Hybrid", "Street", "Theme") were vertically clipped.
  - Fix:
    ```css
    .atm3d-marker-card#atm3dBasemapCard {
      margin-top: 4px;
      overflow: visible;
    }
    .atm3d-basemap-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 5px;
      margin-top: 6px;
      padding: 2px;
    }
    .atm3d-bm-btn {
      min-height: 48px;
      padding: 5px 2px;
      font-size: 10px;
    }
    ```

---

### Phase 2: Preset Defaults for Marker Settings (XXS 3px & Height Guide)

#### 2.1 Settings Initialization
- In `Atmospheric3D` constructor:
  ```javascript
  this.settings = {
    ...
    symbolSize: 3,             // XXS 3px default
    colorMode: 'height',       // Height Guide (6 Levels) default
    styleMode: 'dots',         // Tiny Dots default
    showValues: false,         // Clean dots without badge clutter
    basemap: 'satellite',      // Replaced by window.currentBaseKey on open
    overlayWeather: true       // Project active 2D weather layers
  };
  ```

#### 2.2 UI Synchronization on Open
- In `Atmospheric3D.openWithBBox()`:
  - Force `this.settings.symbolSize = 3;`
  - Force `this.settings.colorMode = 'height';`
  - Force `this.settings.showValues = false;`
- In `Atmospheric3D.syncSettingsUI()`:
  - Select preset button `szBtn_3.classList.add('active')`.
  - Slider `rngSymbolSize.value = 3`.
  - Label `lblAtmSymbolSize.textContent = '3 px'`.
  - Dropdown `selAtmColorMode.value = 'height'`.

---

### Phase 3: Dual Collapsible Sidebars & Immersive 3D Viewport

#### 3.1 Markup Additions
- Inside `.atm3d-center-col` (the 3D canvas viewport container):
  ```html
  <!-- Left Sidebar Toggle Button -->
  <button type="button" class="atm3d-pane-toggle atm3d-toggle-left" id="btnAtmToggleLeft" onclick="Atmospheric3D.toggleSidebar('left')" title="Toggle Controls Sidebar">
    <i class="fas fa-chevron-left" id="iconAtmToggleLeft"></i>
  </button>

  <!-- Right Sidebar Toggle Button -->
  <button type="button" class="atm3d-pane-toggle atm3d-toggle-right" id="btnAtmToggleRight" onclick="Atmospheric3D.toggleSidebar('right')" title="Toggle Analytics Sidebar">
    <i class="fas fa-chevron-right" id="iconAtmToggleRight"></i>
  </button>
  ```
- In `.atm3d-header-right`:
  ```html
  <button type="button" class="atm3d-btn" id="btnAtmImmersive" onclick="Atmospheric3D.toggleImmersive()" title="Toggle Immersive 3D Mode (Hide Sidebars)">
    <i class="fas fa-arrows-alt"></i> <span id="lblAtmImmersive">Immersive</span>
  </button>
  ```

#### 3.2 CSS Styling & Transitions
```css
/* Sidebar Collapse Transition */
.atm3d-left-col, .atm3d-right-col {
  transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1),
              min-width 0.3s cubic-bezier(0.4, 0, 0.2, 1),
              max-width 0.3s cubic-bezier(0.4, 0, 0.2, 1),
              opacity 0.25s ease,
              padding 0.3s ease;
}

.atm3d-left-col.collapsed {
  width: 0 !important;
  min-width: 0 !important;
  max-width: 0 !important;
  opacity: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  border-right: none !important;
}

.atm3d-right-col.collapsed {
  width: 0 !important;
  min-width: 0 !important;
  max-width: 0 !important;
  opacity: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  border-left: none !important;
}

/* Floating Glassmorphic Pane Toggle Buttons */
.atm3d-pane-toggle {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 100;
  width: 24px;
  height: 52px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid #cbd5e1;
  color: #0284c7;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12);
  backdrop-filter: blur(8px);
  transition: all 0.2s ease;
  font-size: 13px;
}
.atm3d-pane-toggle:hover {
  background: #0284c7;
  color: #ffffff;
  border-color: #0284c7;
  box-shadow: 0 4px 16px rgba(2, 132, 199, 0.35);
}
.atm3d-toggle-left {
  left: 0;
  border-radius: 0 8px 8px 0;
}
.atm3d-toggle-right {
  right: 0;
  border-radius: 8px 0 0 8px;
}
.atm3d-theme-dark .atm3d-pane-toggle {
  background: rgba(15, 23, 42, 0.88);
  border-color: #334155;
  color: #38bdf8;
}
.atm3d-theme-dark .atm3d-pane-toggle:hover {
  background: #0284c7;
  color: #ffffff;
}
```

#### 3.3 Methods in Atmospheric3D
```javascript
toggleSidebar(side) {
  if (side === 'left') {
    const col = document.querySelector('.atm3d-left-col');
    const icon = document.getElementById('iconAtmToggleLeft');
    if (!col) return;
    const isCollapsed = col.classList.toggle('collapsed');
    if (icon) icon.className = isCollapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
  } else if (side === 'right') {
    const col = document.querySelector('.atm3d-right-col');
    const icon = document.getElementById('iconAtmToggleRight');
    if (!col) return;
    const isCollapsed = col.classList.toggle('collapsed');
    if (icon) icon.className = isCollapsed ? 'fas fa-chevron-left' : 'fas fa-chevron-right';
  }
  // Smoothly trigger Three.js resize during and after transition
  setTimeout(() => this.onWindowResize(), 150);
  setTimeout(() => this.onWindowResize(), 320);
}

toggleImmersive() {
  const leftCol = document.querySelector('.atm3d-left-col');
  const rightCol = document.querySelector('.atm3d-right-col');
  if (!leftCol || !rightCol) return;
  const bothCollapsed = leftCol.classList.contains('collapsed') && rightCol.classList.contains('collapsed');
  
  if (bothCollapsed) {
    // Restore both
    leftCol.classList.remove('collapsed');
    rightCol.classList.remove('collapsed');
    document.getElementById('iconAtmToggleLeft').className = 'fas fa-chevron-left';
    document.getElementById('iconAtmToggleRight').className = 'fas fa-chevron-right';
    document.getElementById('lblAtmImmersive').textContent = 'Immersive';
  } else {
    // Collapse both
    leftCol.classList.add('collapsed');
    rightCol.classList.add('collapsed');
    document.getElementById('iconAtmToggleLeft').className = 'fas fa-chevron-right';
    document.getElementById('iconAtmToggleRight').className = 'fas fa-chevron-left';
    document.getElementById('lblAtmImmersive').textContent = 'Restore Panels';
  }
  setTimeout(() => this.onWindowResize(), 150);
  setTimeout(() => this.onWindowResize(), 320);
}
```

---

### Phase 4: Dynamic Floating Legends (Height Guide Default + Peak kA Spectrum)

#### 4.1 Peak kA Spectrum Guide Card Markup
- Inside `.atm3d-center-col` right alongside `#atm3dHeightLegend`:
```html
<!-- Peak Current (kA) Spectrum Legend Card -->
<div class="atm3d-legend-card atm3d-peak-legend" id="atm3dPeakLegend" style="display:none;">
  <div class="atm3d-legend-title" style="display:flex; justify-content:space-between; align-items:center;">
    <span>⚡ Peak Current · kA Spectrum</span>
    <button type="button" class="atm3d-legend-switch-btn" onclick="Atmospheric3D.switchLegend('height')" title="Switch to Height Legend">📏 Height</button>
  </div>
  <div class="atm3d-legend-sub">Colour matches kA amplitude. Click to filter.</div>
  <div class="atm3d-legend-items">
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('under_5')"><span class="atm3d-legend-bar" style="background:#38bdf8;"></span> &lt; 5 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Ultra-low</span></div>
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('c_5_10')"><span class="atm3d-legend-bar" style="background:#0284c7;"></span> 5–10 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Low</span></div>
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('c_10_15')"><span class="atm3d-legend-bar" style="background:#10b981;"></span> 10–15 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Mod-Low</span></div>
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('c_15_30')"><span class="atm3d-legend-bar" style="background:#eab308;"></span> 15–30 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Standard</span></div>
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('c_30_50')"><span class="atm3d-legend-bar" style="background:#f97316;"></span> 30–50 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Moderate</span></div>
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('c_50_75')"><span class="atm3d-legend-bar" style="background:#f43f5e;"></span> 50–75 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">High</span></div>
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('c_75_100')"><span class="atm3d-legend-bar" style="background:#dc2626;"></span> 75–100 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Severe</span></div>
    <div class="atm3d-legend-item" onclick="Atmospheric3D.setPeakFilterPreset('over_100')"><span class="atm3d-legend-bar" style="background:#a855f7;"></span> &gt; 100 kA <span style="font-size:9px; color:#94a3b8; margin-left:auto;">Superbolt</span></div>
  </div>
</div>
```

#### 4.2 Switch Button on Height Legend
- Add switch button to `#atm3dHeightLegend`:
  `<button type="button" class="atm3d-legend-switch-btn" onclick="Atmospheric3D.switchLegend('peak')" title="Switch to Peak kA Legend">⚡ Peak kA</button>`

#### 4.3 Dynamic Legend Controller
- When user switches filter tab (`setFilterTab('peak')` or `'height'`):
  Automatically display the corresponding legend.
- When user changes coloring mode (`setColorMode('intensity')` or `'height'`):
  Automatically activate the matching legend card.

---

### Phase 5: 2D Active Weather Layers (Satellite Himawari-9 / Radar) Projection onto 3D Ground

#### 5.1 Weather Layer Toggle in Basemap Card
- Add an interactive switch under Basemap Customization:
  ```html
  <div class="atm3d-form-row" style="margin-top:6px; padding-top:6px; border-top:1px dashed #cbd5e1;">
    <label class="atm3d-chk-label">
      <input type="checkbox" id="chkAtmOverlayWeather" checked onchange="Atmospheric3D.toggleWeatherOverlay(this.checked)">
      <span style="font-weight:700; color:#0284c7;">🛰️ Overlay 2D Weather (Satellite / Cloud Tops)</span>
    </label>
  </div>
  ```

#### 5.2 Satellite Raster Compositing in `buildBasemapGround(bbox)`
- If `this.settings.overlayWeather` is true and `window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.isActive`:
  1. Retrieve active raster from `HimawariSatelliteEngine.activeRaster || HimawariSatelliteEngine.generateSynopticRaster()`.
  2. Compute the pixel coordinates in the 2048x2048 canvas corresponding to the local `bbox`.
  3. Sample raster temperatures and apply `prodConfig.colourizer` (BD Curve IR colormap).
  4. Composite over the basemap tiles with `ctx.globalAlpha = HimawariSatelliteEngine.opacity || 0.8`.
  5. Draw the vector borders, coordinates, cities, and compass on top so all geography stays clear and legible.

---

## 📂 Files in Scope

| File Path | Nature of Changes |
|---|---|
| `js/atmospheric_3d_viewer.js` | Update constructor settings defaults (`symbolSize: 3`, `colorMode: 'height'`). Add dual-sidebar collapse & immersive mode methods. Add Peak kA legend markup & dynamic switching. Add 2D satellite weather layer raster compositor in `buildBasemapGround`. |
| `css/atmospheric_3d_viewer.css` | Add sidebar collapse animations (`.collapsed`), floating glassmorphic collapse toggle buttons (`.atm3d-pane-toggle`), Peak legend styles, and basemap grid layout fixes. |
| `India_Lightning.html` | Export `window.currentBaseKey` immediately on script load. |
| `Bihar_Lightning.html` | Export `window.currentBaseKey` immediately on script load. |

---

## 🔍 Verification & Acceptance Criteria

1. **2D Basemap Auto-Inheritance**:
   - Select "Satellite" or "Dark Matter" on 2D map -> Draw BBox -> Open 3D -> 3D ground immediately renders the selected basemap.
   - All 8 buttons in `#atm3dBasemapCard` render without any vertical clipping or scroll cut-off.
2. **Default Marker Settings**:
   - Open 3D -> Dot Size is 3px (XXS), slider is at 3, `szBtn_3` has `.active`.
   - Coloring mode dropdown defaults to "Height Guide (6 Levels)" with strikes color-coded across the 6 height tiers.
3. **Dual Collapsible Sidebars & Immersive 3D**:
   - Click left toggle `‹` -> Left sidebar collapses to 0 width smoothly; 3D viewport expands leftwards.
   - Click right toggle `›` -> Right sidebar collapses to 0 width smoothly; 3D viewport expands rightwards.
   - Click "Immersive" in header -> Both sidebars collapse at once; 3D canvas fills the entire modal.
   - Click "Restore Panels" -> Both sidebars smoothly re-open.
   - Orbit/zoom controls continue operating smoothly during and after collapse.
4. **Dynamic Floating Legends**:
   - Height Guide is visible by default at top-left.
   - Selecting "Peak (kA)" filter tab or "⚡ kA Gradient" coloring mode brings up the Peak kA Spectrum Guide.
   - Clicking between "📏 Height" and "⚡ Peak kA" switches the active guide smoothly.
5. **2D Weather Overlay Projection**:
   - When Himawari-9 Satellite is ON in 2D (`India_Lightning.html`), drawing a BBox renders the satellite cloud-top IR BD Curve layer directly on the 3D ground canvas with the strikes flashing over it.
   - Toggling the "Overlay 2D Weather" checkbox dynamically enables/disables the satellite overlay texture.

