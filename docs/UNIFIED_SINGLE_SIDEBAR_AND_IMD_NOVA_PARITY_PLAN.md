# Implementation Plan: Unified Single-Sidebar 3D Area Explorer & IMD NOVA Parity

## Executive Summary
During the previous update, an extra set of closing `</div>` tags inside the Product section caused the `.atm3d-left-panel` container to close prematurely. As a result, the subsequent section (`Values & appearance` and all following accordions) was ejected into the main flex grid as a second, unconstrained column, causing:
1. **Two duplicate/side-by-side left sidebars** instead of one continuous panel.
2. **Loss of scrolling** on the second column, pushing the 3D canvas off-screen.
3. **Failure of accordions to collapse/hide** because the JavaScript toggled classes on child elements rather than the parent container selector expected by the CSS.

This plan details the exact architectural fix to unify everything into a single, high-performance, scrollable left sidebar matching **IMD NOVA** 1:1 (`media_1795076242226_af61f74c.png`), restore full accordion collapse/expand interactions, and synchronize the 2D map "Explore a weather area" card (`media_1795076341055_69639a17.png`).

---

## 1. Deep Root Cause Analysis (RCA)

### 1.1 The HTML DOM Tag Mismatch (Early Closure)
In `js/atmospheric_3d_viewer.js` lines 448–454:
```html
                    <!-- 7. Advanced Radar -->
                    <label class="atm3d-prod-item" id="itemProdAdv">
                      <span style="display:flex; align-items:center;">
                        <input type="checkbox" id="chkProdAdv" ...>
                        <i class="fas fa-compass" ...></i> Advanced radar
                      </span>
                      <span class="atm3d-prod-cnt" id="cntProdAdv">0</span>
                    </label>
                  </div> <!-- Closes atm3d-prod-list -->
                </div>   <!-- Closes extra wrapper -->
                  </div> <!-- Closes accSecProductBody -->
                </div>   <!-- Closes .atm3d-accordion -->
              </div>     <!-- PREMATURELY CLOSES .atm3d-left-panel! -->
            </div>       <!-- PREMATURELY CLOSES .atm3d-body-grid! -->
```
Because of the two extra closing tags:
- `.atm3d-left-panel` ended immediately after the Product accordion.
- The remaining sections (`Values & appearance`, `Radar sampling`, `Advanced radar products`, `Camera & rotation`, `Export`) were rendered into the flex container as an independent second column (`media_1795076115163_7521543f.png`).

### 1.2 The Scrolling Failure
`.atm3d-left-panel` has `overflow-y: auto; width: 260px; max-height: calc(100vh - 90px);`. Because the second column was outside this container, it had no fixed width, no scroll container, and overflowed straight past the bottom of the viewport without scrollbars.

### 1.3 The Accordion Hide/Collapse Inconsistency
In `css/atmospheric_3d_viewer.css` line 1807:
```css
.atm3d-accordion.collapsed .atm3d-accordion-body {
  display: none !important;
}
```
However, `Atmospheric3D.toggleAccordion(secId)` applied `.collapsed` to `secId + 'Body'` and `secId + 'Hdr'`, but never to `#` + `secId` (the parent `.atm3d-accordion`). As a result, the CSS selector never matched, and clicking the header did not hide the accordion contents.

---

## 2. Target Design Architecture (1:1 with IMD NOVA)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ 3D Area Explorer Header & Coordinates Bar                                               │
├──────────────────────────┬─────────────────────────────────────────────────────────────┤
│ SINGLE LEFT PANEL (285px)│ THREE.JS 3D VIEWPORT                                        │
│ [ ▧ Redraw ] [ ↺ Refresh]│ ┌───────────────────────┐                                   │
│                          │ │ [Height][Thermal][kA] │ (Unified Tabbed Guide)            │
│ ▼ Product                │ └───────────────────────┘                                   │
│   (●) Radar reflect. [===] │                                                             │
│   ( ) Lightning strokes  │                    3D Atm Cage                              │
│   ( ) Rainfall           │                 (Dynamic Culling)                           │
│   ( ) TITAN              │                                                             │
│   ( ) Satellite / clouds │                                                             │
│   ( ) Hail guidance      │                                                             │
│   ( ) Advanced radar     │                                                             │
│                          │                                                             │
│ ▼ Values & appearance    │                                                             │
│   [✓] Values + heights   │                                                             │
│   Peak labels: 6 [====]  │                                                             │
│   Label size: Normal     │                                                             │
│   Min/Max height km      │                                                             │
│   Vertical scale: 1x-25x │                                                             │
│   Symbol size: 4px       │                                                             │
│   [✓] Basemap  [✓] Grid  │                                                             │
│                          │                                                             │
│ ▼ Radar sampling         │                                                             │
│   Detail / Display / Min │                                                             │
│                          │                                                             │
│ ▼ Advanced radar         │                                                             │
│   Scans / Metrics        │                                                             │
│                          │                                                             │
│ ▼ Camera & rotation      │                                                             │
│   12-button keypad + snaps│                                                             │
│                          │ ┌─────────────────────────────────────────────────────────┐ │
│ ▼ Export                 │ │ Dynamic Colormap Bar (dBZ / Kelvin / kA)                │ │
│   PNG / JSON / 30s MP4   │ ├─────────────────────────────────────────────────────────┤ │
│                          │ │ ▶ Values & observation times (Drawer)                   │ │
│ 💬 Keyboard Navigation   │ └─────────────────────────────────────────────────────────┘ │
│    Hotkeys Info Footer   │                                                             │
└──────────────────────────┴─────────────────────────────────────────────────────────────┘
```

---

## 3. Detailed Implementation Steps

### Phase 1: Fix HTML DOM Tree in `js/atmospheric_3d_viewer.js`
1. Re-nest all 6 accordions inside one single `<div class="atm3d-left-panel" id="atm3dLeftPanel">`:
   - `[ ▧ Redraw ] [ ↺ Refresh ]`
   - `#accSecProduct` (`▼ Product`)
   - `#accSecValues` (`▼ Values & appearance`)
   - `#accSecRadar` (`▼ Radar sampling`)
   - `#accSecRadarAdv` (`▼ Advanced radar products`)
   - `#accSecCamera` (`▼ Camera & rotation`)
   - `#accSecExport` (`▼ Export`)
   - `#atm3dNavHintFooter` (IMD NOVA keyboard hotkeys legend note)
2. Ensure strict matching of opening and closing `<div>` tags:
   - Exactly 1 `.atm3d-left-panel` wrapping all left content.
   - Exactly 1 `.atm3d-center-panel` for the 3D viewport.
   - Exactly 1 `.atm3d-right-panel` for the analytics charts.

### Phase 2: Accordion Collapse Engine Correction
1. In `js/atmospheric_3d_viewer.js`:
   ```javascript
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
     }
   }
   ```
2. In `css/atmospheric_3d_viewer.css`:
   - Add `.atm3d-accordion.collapsed .atm3d-accordion-body { display: none !important; }`
   - Add `.atm3d-accordion.collapsed .atm3d-accordion-header { border-bottom: none; }`
   - Ensure `.atm3d-left-panel` has:
     ```css
     .atm3d-left-panel {
       width: 290px;
       min-width: 290px;
       max-width: 290px;
       overflow-y: auto;
       overflow-x: hidden;
       height: 100%;
       display: flex;
       flex-direction: column;
       gap: 8px;
       padding: 10px;
       scrollbar-width: thin;
     }
     ```

### Phase 3: IMD NOVA Exact Control Matching
1. **Product Section**:
   - Single-radio/toggle style matching `media_1795076242226_af61f74c.png`:
     - `Radar reflectivity` with inline dBZ slider
     - `Lightning strokes` with count pill
     - `Rainfall`
     - `TITAN`
     - `Satellite / clouds`
     - `Hail guidance`
     - `Advanced radar`
2. **Values & Appearance Section**:
   - `[✓] Values + heights in scene`
   - `Maximum peak labels` slider (1 to 20, default 6)
   - `Label size` select (`Small · 11 px`, `Normal · 14 px`, `Large · 18 px`)
   - `0 strongest value + height labels · Other points remain clickable.`
   - `Min height · km` (-1) | `Max height · km` (25)
   - `Vertical scale` continuous slider (1x to 25x)
   - `Symbol size` slider (2px to 16px, default 4px)
   - `[✓] Basemap` toggle
   - `[✓] Grid` toggle
   - Clean nested sub-cards for Basemap themes, Marker styles, and Lightning filters.
3. **Radar Sampling Section**:
   - `Detail`: `Normal · 2 rays / 4 gates`
   - `Display`: `Gates + bounded interpolation`
   - `Reflectivity minimum`: `20 dBZ`
4. **Advanced Radar Products Section**:
   - Radar scan status: `NAGPUR-RADAR · 19/11/2026, 12:12:20 IST`
   - `[ Check available products ]` button
   - Product: `Check radar capabilities first`
   - Sweep: 0
   - Accumulation duration: 60 min
   - Storm speed: 0 km/h | Direction: 0°
   - `[ Add product to area ]` button
5. **Keyboard Hotkeys Footer**:
   - Pinned at the bottom of the left sidebar:
     `"Drag to rotate · Shift/right-drag to pan · wheel/pinch to zoom toward the pointer. Double-click a point to focus it. Click any symbol, gate or object for full details. Automatic labels show high values only. F focuses the selected point; Home restores the 3D view."`

### Phase 4: 2D Map "Explore a weather area" Card (`media_1795076341055_69639a17.png`)
In `India_Lightning.html` and `Bihar_Lightning.html`:
- Card Title: **Explore a weather area**
- Subtext: *Enable layers above, then draw a rectangle to inspect their values together in 3D.*
- 3 distinct action buttons:
  - `[ ▧ Draw area · Explore in 3D ]` (Primary active blue button)
  - `[ Use map extent ]`
  - `[ Clear area ]`
- Hint footer: *Draw on the map: drag a rectangle, or click two opposite corners. Esc cancels.*

---

## 4. Verification & Testing Protocol

| Test Item | Verification Action | Expected Result |
| :--- | :--- | :--- |
| **Single Sidebar Inspection** | Inspect DOM via browser DevTools | Exactly 1 `.atm3d-left-panel` containing all 6 accordions; zero rogue columns |
| **Scroll Functionality** | Scroll left panel with mousewheel/touch | Smooth scrolling from Product down to Export and instructions note |
| **Accordion Collapse/Expand** | Click on each accordion header | Section collapses and expands cleanly with chevron rotation `▼ ↔ ▶` |
| **3D Canvas Resizing** | Observe 3D viewport width | Canvas fills entire center space without being pushed right |
| **Product Toggling** | Select Radar, Satellite, or Lightning | 3D scene, colormap bar, and unified guide switch appropriately |
| **Camera Pivots & Video Export** | Click Cardinal N/E/S/W, Top, and MP4 Export | Smooth camera tweens; 30-second recording with active timer |
| **2D Map Card Alignment** | Inspect 2D floating card on Leaflet map | Matches `media_1795076341055_69639a17.png` 1:1 |
