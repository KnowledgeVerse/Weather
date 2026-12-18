# ⚡ Master Implementation Plan & Architectural Blueprint
## 2D Lightning Filter (Height & Discharge Parity) & 3D Area Explorer Map/Viewport Recovery

**Document Version:** 2.0  
**Status:** Approved & Saved for Implementation Reference  
**Scope:** `js/lightningFilterEngine.js`, `India_Lightning.html`, `Bihar_Lightning.html`, `js/atmospheric_3d_viewer.js`, `css/atmospheric_3d_viewer.css`  
**Created:** November 2026  

---

## 1. Executive Summary & Forensic Analysis

This master plan document preserves the complete architectural design, mathematical models, and file-by-file blueprints required to achieve 1:1 functional parity between the 2D Lightning Filter and the 3D Area Explorer, as well as the complete recovery of the 3D cartographic terrain viewport.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. 2D LIGHTNING FILTER TAB INTERCEPTION & SELECTION FIX                     │
├─────────────────────────────────────────────────────────────────────────────┤
│ Issue: When clicking "Height" or "Type" tabs in the floating 2D panel,      │
│ nothing opens and tabs do not activate.                                     │
│ Root Cause: `js/lightningFilterEngine.js` exports `window.setLtFilterMode`, │
│ which intercepts clicks but historically only handled 'slots', 'slider',   │
│ 'ka', and 'satellite', dropping 'height' and 'discharge' entirely.          │
│ Fix: Fully integrate all 5 tabs into `setLtFilterMode`, activate matching   │
│ views, dynamically switch marker coloring modes, and update live counts.    │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 2. 3D AREA EXPLORER BLANK CANVAS & VIEWPORT RECOVERY                        │
├─────────────────────────────────────────────────────────────────────────────┤
│ Issue: Drawing a rectangle on the map displays telemetry and counts, but   │
│ the 3D canvas is 100% blank white.                                          │
│ Root Causes:                                                                │
│   a) Exponential Fog Extinction: `THREE.FogExp2(0xf1f5f9, 0.001)` washes    │
│      out ground planes and thin cage lines into white at 500 km distances.  │
│   b) Dead-on Camera (X = 0): Camera looks straight North-South, causing the │
│      12 km vertical atmosphere to collapse into a microscopic 35px stripe   │
│      in 300+ km domains.                                                    │
│   c) Missing Geographic Detail: Ground plane canvas was filled with light   │
│      grey (#f8fafc) and had only 10 South Indian cities, leaving northern   │
│      and eastern domains (Odisha, Jharkhand, Bihar, WB) completely empty.   │
│   d) Sub-pixel Dot Geometry: Strike meshes shrink below perceptual scale.   │
│ Fix: Eliminate fog, set isometric corner angle (Bearing ~40°), apply        │
│ 3.0x Profile Focus for domains > 150 km, and generate a 2048x2048 high-     │
│ contrast basemap with 1° Lat/Lon grid, state vectors, and 70+ cities.       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. 2D Lightning Filter Architecture & Parity Specifications

### 2.1 Tab Layout & Mode Routing
The floating 2D panel (`#lightningTimePanel`) supports 5 primary modes:
1. **Time Slots** (`'slots'`): Preset observation windows (Last 5m, 10m, 15m, 30m, 60m, 90m, 180m, All).
2. **Slider** (`'slider'`): Granular recency time slider (0–180 minutes).
3. **Peak kA** (`'ka'`): Peak current amplitude tiers (<5 kA, 5–10, 10–15, 15–30, 30–50, 50–75, 75–100, >100 kA).
4. **Height** (`'height'`): 7 Source-reported altitude tiers with color guides and 0–25 km range slider.
5. **Type** (`'discharge'`): Physical discharge classification (● CG Ground vs ▲ IC Cloud vs ◆ ILDN).

### 2.2 Height (Altitude) 7-Tier Palette Specification
Matches the 3D Area Explorer and atmospheric radar levels:
| Altitude Tier | Color Hex | Color Name | Convective Description | Dot Marker |
| :--- | :--- | :--- | :--- | :---: |
| **< 2 km** | `#06b6d4` | Cyan | Ground / Low convective base | ● Cyan |
| **2 – 4 km** | `#64748b` | Slate | Lower troposphere (Warm rain) | ● Slate |
| **4 – 6 km** | `#4f46e5` | Indigo | Freezing level / Mid troposphere | ● Indigo |
| **6 – 8 km** | `#16a34a` | Green | Mixed-phase charging zone | ● Green |
| **8 – 10 km** | `#dc2626` | Red | Deep convective core | ● Red |
| **10 – 12 km** | `#0284c7` | Sky Blue | Anvil / Upper storm canopy | ● Sky Blue |
| **> 12 km** | `#a855f7` | Purple | Overshooting tops / Tropopause | ● Purple |

### 2.3 Discharge Classification (Physical Stroke Type)
| Discharge Type | Color Hex | Symbol Shape | Physical Mechanism |
| :--- | :--- | :---: | :--- |
| **● CG (Cloud-to-Ground)** | `#ef4444` | Circle / Sphere | Direct ground attachment strike |
| **▲ IC (Intra-Cloud / CC)** | `#f59e0b` | Triangle / Cone | Elevated intra-cloud sheet discharge |
| **◆ ILDN Network** | `#38bdf8` | Diamond | Multi-station TOA network strike |

### 2.4 Live Count Badges Engine
In `updateLtSlotCounts()`:
```javascript
// Height (Altitude) Categories counts (7 Tiers)
const hCounts = { under_2: 0, c_2_4: 0, c_4_6: 0, c_6_8: 0, c_8_10: 0, c_10_12: 0, over_12: 0 };
// Discharge (Classification) counts
const disCounts = { cg: 0, ic: 0, ildn: 0 };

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

// Update DOM count badges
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
```

---

## 3. 3D Area Explorer Architecture & Cartographic Engine

```mermaid
flowchart TD
    subgraph Selection_Phase ["1. Selection & Initialization"]
        A["User draws rectangle on map"] --> B["Atmospheric3D.openWithBBox(bbox)"]
        B --> C["Filter strokes strictly inside BBox"]
        C --> D["Init 3-Column Modal (Products, WebGL, Analytics)"]
    end

    subgraph Scene_Phase ["2. High-Contrast WebGL Scene Setup"]
        D --> E["Scene Background (#f8fafc Light / #090d16 Dark)"]
        E --> F["Eliminate FogExp2 (Zero Extinction)"]
        F --> G["Position Camera at Isometric Corner: (maxDim*0.85, -maxDim*1.05, maxDim*0.80)"]
        G --> H["Adaptive Convective Scale: Default 3.0x Profile Focus for Domains > 150 km"]
    end

    subgraph Basemap_Phase ["3. 2048x2048 Basemap Generator"]
        H --> I["Crisp Ground Fill (#e2e8f0 Light / #0b1120 Dark) + Frame Border"]
        I --> J["1.0° / 0.5° Lat/Lon Dashed Coordinate Grid with Degree Labels"]
        J --> K["State & District Vector Outlines (indiaStatesData)"]
        K --> L["70+ Major Indian Cities & District HQs with Contrast Pins"]
        L --> M["North Arrow Compass Rose at Top-Right"]
    end

    subgraph Strike_Phase ["4. 3D Strike Rendering"]
        M --> N["Adaptive Scaling (Sphere & Cone) based on Domain Width"]
        N --> O["CG Strikes on Ground Plane (z = 0.2 km)"]
        N --> P["IC Strikes Elevated at Source Height (z = altKm * vScale)"]
        P --> Q["Glowing Dashed Leader Lines Connecting IC to Ground"]
    end
```

### 3.1 Cartographic Basemap Specifications
- **Canvas Resolution:** $2048 \times 2048$ pixels for ultra-sharp rendering on high-DPI displays.
- **Double Bounding Frame:** Outer 6px stroke (`#0284c7` / `#38bdf8`) + Inner 2px accent (`#cbd5e1` / `#1e293b`).
- **Coordinate Grid:** Auto-calculated step ($1.0^\circ$ for domains $> 4^\circ$, $0.5^\circ$ for $1.8^\circ - 4^\circ$, $0.25^\circ$ for smaller). Dashed grid lines with bold monospace labels (`21° N`, `85° E`).
- **Regional Coverage Database:** Includes all major regional hubs across Odisha, Jharkhand, West Bengal, Bihar, Chhattisgarh, UP, MP, Maharashtra, Andhra Pradesh, Telangana, Karnataka, Tamil Nadu, Kerala, Gujarat, Rajasthan, Punjab, and Northeast.
- **North Compass Rose:** Modern navigational compass circle with red North needle, grey South needle, and bold "N" glyph.

### 3.2 3D Atmospheric Wireframe Cage
- **Corner Boundary Pillars:** Vertical columns extending from $z = 0$ to $z = 16 \times \text{verticalScale}$.
- **Horizontal Height Guide Levels:** 6 colored rectangular rings at $2\text{ km}$, $4\text{ km}$, $6\text{ km}$, $8\text{ km}$, $10\text{ km}$, and $12\text{ km}$ matching the Height Guide palette.

### 3.3 360° Omnidirectional Orbit & Pitch
- **Horizontal Orbit:** Full $360^\circ$ continuous azimuth rotation without dead zones.
- **Pitch Flip Navigation:** Pitch rotation safely clamped between $0.05\text{ rad}$ and $\pi - 0.05\text{ rad}$ to prevent matrix singularity.
- **Auto-Orbit & Auto-Pitch Toggles:** Smooth automated demonstration mode.

---

## 4. Code Implementation Blueprints

### 4.1 `js/lightningFilterEngine.js` — Universal Mode Setter
```javascript
function setLtFilterMode(mode) {
  if (window.LT_FILTER_STATE) {
    window.LT_FILTER_STATE.mode = mode;
  }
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
    syncKaFilterUI();
    if (window.STATE && window.STATE.markerColorMode !== 'intensity') {
      window.setMarkerColorMode?.('intensity');
    }
  } else if (mode === 'height') {
    tabHeight?.classList.add('active');
    if (viewHeight) viewHeight.style.display = 'block';
    if (badge) badge.textContent = 'Height';
    window.syncHeightFilterUI?.();
    if (window.STATE && window.STATE.markerColorMode !== 'height') {
      window.setMarkerColorMode?.('height');
    }
  } else if (mode === 'discharge') {
    tabDischarge?.classList.add('active');
    if (viewDischarge) viewDischarge.style.display = 'block';
    if (badge) badge.textContent = 'Type';
    window.syncDischargeFilterUI?.();
    if (window.STATE && window.STATE.markerColorMode !== 'classification') {
      window.setMarkerColorMode?.('classification');
    }
  } else if (mode === 'satellite') {
    tabSat?.classList.add('active');
    if (viewSat) viewSat.style.display = 'block';
    if (badge) badge.textContent = 'Satellite';
    if (window.HimawariSatelliteEngine && !window.HimawariSatelliteEngine.isActive) {
      window.HimawariSatelliteEngine.toggle(true, true);
    }
    syncSatelliteTabUI();
  }

  window.applyFiltersAndRender?.();
}
```

### 4.2 `js/atmospheric_3d_viewer.js` — Scene Setup & Adaptive Camera
```javascript
initThreeScene() {
  const container = document.getElementById('atm3dCanvasHost');
  if (!container) return;

  const width = container.clientWidth || 800;
  const height = container.clientHeight || 550;

  if (this.renderer) {
    if (this.animId) cancelAnimationFrame(this.animId);
    if (this.renderer.domElement && this.renderer.domElement.parentNode === container) {
      container.removeChild(this.renderer.domElement);
    }
    try { this.renderer.dispose(); } catch (e) {}
    this.renderer = null;
  }

  const isDark = (this.settings.theme === 'dark');

  // Scene setup without FogExp2 extinction
  this.scene = new THREE.Scene();
  this.scene.background = new THREE.Color(isDark ? 0x090d16 : 0xf8fafc);
  this.scene.fog = null;

  // Perspective camera with wide view frustum
  this.camera = new THREE.PerspectiveCamera(45, width / height, 1, 10000);
  this.camera.up.set(0, 0, 1);

  const bbox = this.selectedBBox;
  const maxDim = Math.max(bbox.widthKm, bbox.heightKm, 100);

  // Auto-adapt vertical scale: 3x Profile Focus for domains > 150 km
  if (maxDim > 150 && (!this.settings.verticalScale || this.settings.verticalScale === 1)) {
    this.settings.verticalScale = 3;
    const vScaleSel = document.getElementById('atm3dVerticalScale');
    if (vScaleSel) vScaleSel.value = '3';
  }

  // 3D Isometric corner angle (Bearing ~40°)
  this.camera.position.set(maxDim * 0.85, -maxDim * 1.05, maxDim * 0.80);

  this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  this.renderer.setSize(width, height);
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.appendChild(this.renderer.domElement);

  this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
  this.controls.enableDamping = true;
  this.controls.dampingFactor = 0.08;
  this.controls.target.set(0, 0, 5 * this.settings.verticalScale);
  this.controls.minPolarAngle = 0.05;
  this.controls.maxPolarAngle = Math.PI - 0.05;
  this.controls.enableRotate = true;
  this.controls.rotateSpeed = 1.0;
  this.controls.update();
}
```

---

## 5. Verification Checklist & Testing Protocol

When executing or validating this plan, test the following sequence:

1. **2D Filter Tab Selection:**
   - [ ] Click **Height** tab: Verify view opens, badge displays "Height", 7 colored tiers appear with live count numbers, and map strikes recolor to the 6-level altitude palette.
   - [ ] Click **Type** tab: Verify view opens, badge displays "Type", CG/IC/ILDN rows appear with live counts, and map strikes recolor to ● CG (red) and ▲ IC (amber).
   - [ ] Click **Peak (kA)**, **Slider**, and **Time Slots**: Verify instant switching without layout shifting or tab freeze.

2. **2D Quick Action Buttons:**
   - [ ] In Height mode, click **All**: All 7 checkboxes check, all strikes display.
   - [ ] Click **None**: All 7 checkboxes uncheck, map strikes clear.
   - [ ] Click **Range Slider**: Slider view displays with range presets (`< 2km`, `2–6km`, `6–10km`, `> 10km`, `All`).

3. **3D Area Explorer Recovery:**
   - [ ] Click **"Draw Area on Map · Explore in 3D"** and select a domain in Odisha, Jharkhand, West Bengal, or Bihar.
   - [ ] Verify modal opens: Header displays clean **"3D Area Explorer"** with coordinates and jurisdiction metadata (no legacy text).
   - [ ] Verify 3D Canvas: Center scene displays high-contrast basemap (`#e2e8f0` Light / `#0b1120` Dark) with $1^\circ$ Lat/Lon coordinate grid, state/district borders, regional cities with contrast pins, and North compass rose.
   - [ ] Verify 3D Strikes: Strikes render with adaptive scaling, elevated IC strikes display dashed leader lines down to ground, and camera is oriented at isometric diagonal angle.
   - [ ] Verify 360° Navigation: Canvas rotates smoothly in all directions; **360° Orbit** and **360° Pitch** animate properly.
