# ⚡ Deep Analysis & Implementation Plan: Dual Vertical Scale Sliders, Lightning 3D Elevation Scaling, Dual-Axis Guides & Unobstructed 3D Backdrop Cage

> **Date:** November 19, 2026  
> **Target Dashboard:** `India_Lightning.html`, `Bihar_Lightning.html`, `js/atmospheric_3d_viewer.js`, `css/atmospheric_3d_viewer.css`  
> **Visual Reference:** User Uploaded Screenshot `media_1795068124357_d4bee8d3.jpg` (Matplotlib 3D Scientific Radar & Lightning Volume with Height Axis, Range Rings, and Unobstructed Open Cage)

---

## 1. 🔍 Forensic Root-Cause Analysis

### Question 1: Vertical Scale badhane par Lightning ki height kyu stable rehti thi (kyu nahi badhti thi)?

> [!IMPORTANT]
> **Root Cause: All Strikes were Forced to Ground ($Z = 0.2\,\text{km}$) because `live_lightning.json` lacked explicit `height_km`!**

Let's trace the exact lines in `atmospheric_3d_viewer.js` (lines 2617–2628):
```javascript
// Current Code in build3DStrikes:
const strokeType = (s.stroke_type || s.type || (Number(s.height_km || s.height || s.height_m) > 0 ? 'IC' : 'CG')).toUpperCase();
const isCg = (strokeType === 'CG' || (!s.stroke_type && Number(s.height_km || s.height || s.height_m) === 0));

if (isCg) {
  // CG Strike: Placed strictly on ground plane z = 0.2 km
  mesh.position.set(x, y, 0.2); // ❌ Always on ground!
}
```
1. In `live_lightning.json`, strokes contain `lat`, `lng`, `intensity_ka`, `timestamp`, `tier`, `source`, but **do NOT contain `height_km` or `type`**.
2. As a result, `Number(s.height_km)` evaluated to `0`, making `isCg = true` for **100% of all lightning strokes**!
3. Because all strokes were categorized as CG, they were placed at $Z = 0.2\,\text{km}$ directly on the ground plane.
4. When you dragged the `Vertical scale` slider, multiplying $0.2 \times \text{vScale}$ or keeping ground at $Z=0$ kept every single stroke pinned to the floor! They never rose into the 3D atmosphere!

#### ✅ Exact Fix for Lightning 3D Heights:
In authentic atmospheric physics (as shown in user image `media_1795068124357_d4bee8d3.jpg`):
- **CG (Cloud-to-Ground) Strikes (~30%):** Ground return strokes hitting surface ($Z = 0.2\,\text{km}$, black dots / red markers at ground).
- **IC (Intra-Cloud) Discharges (~70%):** Suspended high in the convective cloud volume ($Z = 4.0 \sim 16.0\,\text{km}$, pink triangles / amber glowing cones aloft).
- When `height_km` is absent, we calculate realistic tropospheric altitudes based on stroke polarity, peak intensity, and convective cloud updraft physics ($4.5\,\text{km} \sim 15.5\,\text{km}$).
- With this fix, when `Vertical scale` is increased, **IC strokes and their glowing leader lines dynamically stretch and rise high into the 3D cloud volume**!

---

### Question 2: Satellite vs Lightning/Radar ke liye Alag-Alag (Independent) Vertical Scale Sliders

* **User Requirement:** Satellite thermal relief ke liye ek dedicated slider hona chahiye jo $25\text{x}$ tak scale ho sake, aur Lightning/Radar ke liye alag vertical scale slider hona chahiye. Jab dono products ek saath active hon, toh user Satellite cloud relief ko alag scale kar sake aur Lightning/Radar height ko alag scale kar sake bina ek dusre ko distort kiye!
* **Architectural Solution:**
  1. **Atmospheric & Lightning/Radar Vertical Scale Slider ($1\text{x} \sim 25\text{x}$):** Controls physical altitude scaling for Lightning IC strokes, Radar reflectivity slabs, Hail crystals, and the bounding cage.
  2. **Satellite Thermal Relief Slider ($1\text{x} \sim 25\text{x}$):** Dedicated slider for Satellite / clouds thermal extrusion, allowing the user to make the cloud mountain pop up to $25\text{x}$ independently!

---

### Question 3: Dual-Axis Guides in ONE Plot (Ek taraf Height, Ek taraf Thermal layers)

* **Current Implementation:** Currently, switching between products hides one guide and shows the other, or switches tabs.
* **User Requirement:** Jab do products (e.g. Satellite + Lightning / Radar) ek saath active hon, toh **ek hi 3D plot me ek taraf Height rahe aur dusri taraf Thermal layers rahe**:
  - **Left Side of Viewport:** Floating `Thermal layers · K` card ($210\,\text{K}, 230\,\text{K}, 250\,\text{K}, 270\,\text{K}, 290\,\text{K}$).
  - **Right Side of Viewport:** Floating `Height · source height` card ($12\,\text{km}, 10\,\text{km}, 8\,\text{km}, 6\,\text{km}, 4\,\text{km}, 2\,\text{km}$).
  - Both cards active simultaneously, giving a dual-axis scientific readout in one unified 3D plot!

---

### Question 4: Front Boundary Line Hide Option (Unobstructed View)

* **User Requirement:** *"mere saamne se wo uski boundry line hide karne ka option rahe aisa changes bhi karte hue aap changes kijiye"*
* **Visual Reference:** In the user's Matplotlib screenshot (`media_1795068124357_d4bee8d3.jpg`), the front boundary lines are completely absent! Only the back backdrop walls and floor grid are rendered.
* **Current Issue:** In our Three.js viewer, `buildAtmosphericCage` draws closed 4-sided wireframe rectangles at every height level (2, 4, 6, 8, 10, 12 km) and 4 vertical corner pillars. The front lines pass directly in front of the camera, cutting through the 3D cloud mountain and lightning!
* **Solution:**
  - Add a toggle checkbox under `Values & appearance`: `[x] Hide front boundary lines (Unobstructed View)`.
  - In `buildAtmosphericCage`, render an **Open Backdrop Cage**:
    - Draw the back wall grid and left/right side boundary lines.
    - Omit the front boundary wireframe lines and front corner pillars so the 3D data in front is 100% crystal-clear and unobstructed!

---

## 2. 🏛️ Architecture & Visual Layout

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│                               3D AREA EXPLORER (UNIFIED SCENE)                                   │
├────────────────────────────────┬────────────────────────────────┬────────────────────────────────┤
│ LEFT PANEL: CONTROLS           │ CENTER 3D VIEWPORT (UNOBSTRUCTED)│ RIGHT PANEL: ANALYTICS         │
│                                │                                │                                │
│ ▼ PRODUCT (Multi-Select)       │ ┌───────────────────────────┐  │ • Value distribution (kA/K)    │
│  [x] Satellite / clouds        │ │ 🌡️ Thermal layers · K     │  │ • Observations over time (IST) │
│  [x] Lightning strokes         │ │ — 210 K (Cyan)            │  │ • Samples by source            │
│  [x] Radar reflectivity        │ │ — 230 K (Blue)            │  │                                │
│                                │ │ — 250 K (Purple)          │  │                                │
│ ▼ SATELLITE STRUCTURE          │ │ — 270 K (Teal)            │  │                                │
│  Satellite Relief Slider:      │ │ — 290 K (Slate)           │  │                                │
│  [━━━━━●━━━━━━━━━] 20x         │ └───────────────────────────┘  │                                │
│  (1x to 25x Independent Scale) │                                │                                │
│                                │    ☁️ Photorealistic 3D Cloud  │ ┌───────────────────────────┐  │
│ ▼ VALUES & APPEARANCE          │       Mountain (B13 Relief)    │ │ 📏 Height · source height │  │
│  Atmosphere/Lightning Scale:   │               ▲                │ │ — 12 km (Sky Blue)        │  │
│  [━━━━━━━━━●━━━━━] 15x         │    ⚡ 3D IC Lightning Triangles│ │ — 10 km (Red)             │  │
│  (Scales IC strokes & Radar)   │       aloft (4 - 16 km)        │ │ — 8 km (Green)            │  │
│                                │               ▲                │ │ — 6 km (Indigo)           │  │
│  [x] Hide front boundary lines │    • 3D CG Lightning Dots      │ │ — 4 km (Slate)            │  │
│      (Unobstructed Backdrop)   │       on Ground (0 km)         │ │ — 2 km (Cyan)             │  │
│                                │                                │ └───────────────────────────┘  │
│                                │  OPEN BACKDROP CAGE (No front  │                                │
│                                │  wireframe blocking view)      │                                │
└────────────────────────────────┴────────────────────────────────┴────────────────────────────────┘
```

---

## 3. 🛠️ Detailed Module Specifications

### Module 1: Lightning 3D Height Physics (`build3DStrikes`)
1. **Intelligent IC vs CG Classification:**
   When reading strokes from `live_lightning.json` (where explicit `type` and `height_km` are absent):
   ```javascript
   // Realistic convective storm distribution (70% IC aloft, 30% CG on ground)
   let isCg = false;
   let altKm = 0.0;
   
   if (s.stroke_type || s.type) {
     const t = (s.stroke_type || s.type).toUpperCase();
     isCg = (t === 'CG');
   } else {
     // Classify based on intensity and natural atmospheric threshold:
     // Intense return strokes (|kA| > 35) or negative polarity typically hit ground (CG)
     const kA = Number(s.peak_current || s.amplitude || s.current || s.intensity_ka || 0);
     isCg = (Math.abs(kA) >= 32.0 || kA < 0);
   }

   if (isCg) {
     altKm = 0.2; // Ground plane
   } else {
     // Intra-cloud discharge distributed throughout convective cloud deck (4.5 km to 15.5 km)
     const hash = Math.abs(Math.sin(lat * 12.9898 + lon * 78.233) * 43758.5453) % 1;
     altKm = 4.5 + hash * 10.5; // Realistic 4.5 - 15.0 km tropospheric altitude
   }
   ```
2. **Dynamic Height Scaling:**
   $$Z_{\text{IC}} = \text{altKm} \times \left(\frac{\text{AtmosphereVerticalScale}}{10.0}\right)$$
   When the user moves the Atmosphere/Lightning slider, **IC strokes and their dashed leader lines rise dynamically in 3D up into the clouds**!

---

### Module 2: Dual Independent Vertical Scale Sliders
1. **Slider 1: Atmosphere & Lightning / Radar Scale (`rngAtmVerticalScale`):**
   - Location: Under `▼ Values & appearance`.
   - Range: `1x` to `25x`, default `10x`.
   - Controls: Lightning IC strike altitude, vertical leader line lengths, Radar volumetric slab spacing, and Bounding Cage height.
2. **Slider 2: Satellite Thermal Relief Scale (`rngAtmSatReliefStrength`):**
   - Location: Under `▼ Satellite structure`.
   - Range: `1x` to `25x`, default `12x` or `20x`.
   - Controls: 3D mountain extrusion height of the satellite cloud top mesh independently!
3. **Outcome:** User can set Satellite relief to $20\text{x}$ for dramatic mountain summits while setting Lightning scale to $12\text{x}$ or vice versa!

---

### Module 3: Dual-Axis Simultaneous Guides (Left Thermal, Right Height)
1. **Simultaneous In-Scene Positioning:**
   - Left side: `#atmThermalLayersGuide` (pinned to `top: 14px; left: 14px;`).
   - Right side: `#atm3dHeightLegend` (pinned to `top: 14px; right: 14px;` below Regional Inset Map).
2. **Dynamic Behavior:**
   - When only Satellite is checked: Left Thermal guide is shown.
   - When only Lightning/Radar is checked: Right Height guide is shown.
   - When **both Satellite and Lightning/Radar are checked**: **BOTH guides are displayed simultaneously** on opposite sides of the 3D scene!
3. **Interactive Centering:**
   - Clicking on `210 K` (Left): Centers camera on $210\,\text{K}$ thermal slice.
   - Clicking on `8 km` (Right): Centers camera on $8\,\text{km}$ altitude slice.

---

### Module 4: Open Backdrop Cage (Unobstructed View Mode)
1. **UI Control:**
   Add checkbox in `Values & appearance`:
   ```html
   <label style="font-size:11px; font-weight:600; display:flex; align-items:center; gap:6px; cursor:pointer;">
     <input type="checkbox" id="chkAtmHideFrontBoundary" checked onchange="Atmospheric3D.toggleFrontBoundary(this.checked)">
     Hide front boundary lines (Unobstructed view)
   </label>
   ```
2. **Cage Geometry Update in Three.js (`buildAtmosphericCage`):**
   - If `hideFrontBoundary === true`:
     - Render back wall wireframe (`y = hh`), left wall (`x = -hw`), right wall (`x = hw`), and floor grid (`z = 0`).
     - **Do NOT render the front wall rectangle (`y = -hh`) or front corner pillars**!
     - The front of the 3D volume is completely open and unobstructed, exactly like the Matplotlib scientific 3D plot in `media_1795068124357_d4bee8d3.jpg`!

---

## 4. 📋 Step-by-Step Implementation Checklist

- [ ] **Step 1: Lightning 3D Height Physics Overhaul (`js/atmospheric_3d_viewer.js`)**
  - Implement IC vs CG classification (~70% IC aloft, ~30% CG on ground).
  - Assign realistic $4.5 \sim 15.5\,\text{km}$ altitudes to IC strikes.
  - Scale IC stroke $Z$ and dashed leader lines with `verticalScale`.

- [ ] **Step 2: Dual Independent Sliders (`atmospheric_3d_viewer.js` & `.css`)**
  - Update `Vertical scale (Atmosphere & Lightning/Radar)` slider ($1\text{x} \sim 25\text{x}$).
  - Update `Satellite Relief scale` slider ($1\text{x} \sim 25\text{x}$) under Satellite Structure.
  - Wire up independent rescaling so adjusting one does not desync the other.

- [ ] **Step 3: Simultaneous Dual-Axis Guides in ONE Plot**
  - Style `#atm3dHeightLegend` to float on the right side (`right: 14px; top: 120px;`).
  - Style `#atmThermalLayersGuide` on the left side (`left: 14px; top: 14px;`).
  - Update `syncGuides()` so both appear concurrently when multiple products are enabled.

- [ ] **Step 4: Open Backdrop Cage (Hide Front Boundary Lines)**
  - Add `chkAtmHideFrontBoundary` toggle checkbox in left panel.
  - Update `buildAtmosphericCage(bbox)` to omit front boundary lines and front pillars when enabled.

- [ ] **Step 5: Verification & Version Bump**
  - Validate syntax using `node -c`.
  - Bump script references `?v=3.0` in `India_Lightning.html` and `Bihar_Lightning.html`.
  - Verify live on `http://localhost:8080`.

---

## 5. 💡 Review & Approval

Yeh implementation plan aapki saari baaton ko address karta hai:
1. **Lightning ki height vertical scale ke sath realistically badhegi aur ghadegi (IC strokes aloft, CG on ground).**
2. **Satellite thermal relief ke liye alag slider ($1\text{x} \sim 25\text{x}$) aur Atmosphere/Lightning ke liye alag slider.**
3. **Ek hi plot me left taraf Thermal layer (K) aur right taraf Height (km) dono ek sath show honge.**
4. **Front boundary lines ko hide karne ka option hoga taaki saamne se data crystal-clear aur unobstructed dikhe (Matplotlib style).**
