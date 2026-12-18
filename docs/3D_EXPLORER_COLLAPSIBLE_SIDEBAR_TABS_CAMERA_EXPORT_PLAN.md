# 3D Area Explorer: Tabbed Multi-Product Guides, Collapsible Sidebar Accordions, Camera & Compass Rotation, and Export Suite Plan

## 1. Executive Summary & Design Overview

Based on your uploaded reference screenshots (`media_1795073089690_9b884016.png`, `media_1795073153652_59e63909.jpg`, `media_1795073338680_404f63df.jpg`, `media_1795073461929_bca94fed.png`, `media_1795073681372_33107bc5.png`), this plan resolves screen clutter, unifies multi-product guides with tabbed controls, implements the IMD NOVA 6-section collapsible sidebar, and adds the interactive **Camera & Rotation** and **Export** suites.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        3D AREA EXPLORER ENHANCEMENT ARCHITECTURE                       │
├───────────────────────────────┬───────────────────────────────┬────────────────────────┤
│ 1. Unified Tabbed Guides      │ 2. 6 Collapsible Accordions   │ 3. Camera & Export     │
│    (Zero Screen Waste)        │    (Left Sidebar)             │    (Interactive Suite) │
├───────────────────────────────┼───────────────────────────────┼────────────────────────┤
│ • Clean Pill Tabs matching    │ • ▼ Product                   │ • Cardinal snaps:      │
│   "MAP CUSTOMIZATION":        │ • ▼ Values & appearance       │   [ N ] [ E ] [ S ] [W]│
│   [ 📏 Height ]               │ • ▼ Radar sampling            │ • Orbit matrix & speeds│
│   [ 🌡️ Thermal ]              │ • ▼ Advanced radar products   │ • [ PNG image ]        │
│   [ ⚡ Peak kA ]              │ • ▼ Camera & rotation         │ • [ JSON data ]        │
│ • Eliminates separate cards!  │ • ▼ Export                    │ • [ 30s MP4 Recording ]│
└───────────────────────────────┴───────────────────────────────┴────────────────────────┘
```

---

## 2. Key Architecture & Feature Modules

### Module A: Unified Tabbed In-Scene Guide (Map-Customization Style)
Currently, `Thermal layers · K` floats on the top-left while `Height · source height` floats on the right, cluttering the 3D scene.

**New Tabbed Design (Matching `media_1795073089690_9b884016.png`):**
- A single, compact floating glassmorphic card pinned at `top: 14px; left: 14px; z-index: 120;`.
- Header with segmented pill tabs:
  `[ 📏 Height ]` `[ 🌡️ Thermal ]` `[ ⚡ Peak kA ]`
- Clicking any tab smoothly toggles the content without taking extra screen space:
  - **Height Tab:** 2 km to 12 km color-coded levels with 1-click camera altitude centering.
  - **Thermal Tab:** 210 K to 290 K Himawari-9 B13 thermal isotherms with 1-click cloud-top centering.
  - **Peak kA Tab:** Micro-ampere to Superbolt (>100 kA) intensity color spectrum.
- Smart auto-selection: Defaults to active product (e.g. Satellite $\to$ Thermal, Lightning/Radar $\to$ Height).

---

### Module B: Left Sidebar 6-Section Accordions (Hide/Show Sections)
Matches IMD NOVA `media_1795073338680_404f63df.jpg` with interactive `▼ / ▶` collapsible headers:

1. **▼ Product (One or Multi-Product at a time):**
   - Radar reflectivity, Lightning strokes, Rainfall, TITAN cells, Satellite / clouds, Hail guidance, Advanced radar products.
2. **▼ Values & appearance:**
   - Dynamic Vertical Scale slider (Atmosphere & Lightning 1x–25x)
   - Satellite 3D relief slider (1x–25x)
   - "Hide front boundary lines (Unobstructed View)" toggle
   - Symbol sizes (Tiny Dots, Icons, kA Badges) and Max peak labels slider
   - Basemap customization tiles
3. **▼ Radar sampling:**
   - Elevation sweep selection (0.5°, 1.5°, 2.5°, 3.5°, 4.5°, etc.)
   - Minimum reflectivity cut-off slider (5 to 65 dBZ)
   - Voxel resolution controls
4. **▼ Advanced radar products:**
   - Echo Top height (km), Vertically Integrated Liquid (VIL), Hail Risk Guidance
5. **▼ Camera & rotation (Exact Match to `media_1795073681372_33107bc5.png`):**
   - Detailed in Module C below.
6. **▼ Export (Exact Match to `media_1795073338680_404f63df.jpg`):**
   - Detailed in Module D below.

---

### Module C: Interactive Camera & Compass Rotation Suite
Matches `media_1795073681372_33107bc5.png` with a 12-button interactive keypad:

```
┌───────────┬───────────┬───────────┬───────────┐
│  Zoom +   │  Zoom -   │    Top    │ Fit data  │
├───────────┼───────────┼───────────┼───────────┤
│     N     │     E     │     S     │     W     │
├───────────┼───────────┼───────────┼───────────┤
│  Move up  │ Move down │ Pan mode  │Reset area │
├───────────┴───────────┼───────────┴───────────┤
│      ▶ Rotate         │        ■ Stop         │
└───────────────────────┴───────────────────────┘
Rotation period: [ Normal · 30 s ▼ ] (Fast 15s | Normal 30s | Slow 60s)
```

- **Top View:** Tweens camera straight overhead looking down at $90^\circ$ nadir angle.
- **Cardinal Snaps (N, E, S, W):** Smooth Three.js tweens aligning camera to exact bearings:
  - `N`: Looking directly North ($0^\circ$)
  - `E`: Looking directly East ($90^\circ$)
  - `S`: Looking directly South ($180^\circ$)
  - `W`: Looking directly West ($270^\circ$)
  Together with our dynamic cage back-face culling, snapping to any cardinal direction automatically hides that face!
- **Move Up / Move Down:** Smoothly translates target elevation up or down.
- **Rotate / Stop:** Continuous 360° turntable spin with selectable period (15s, 30s, 60s).

---

### Module D: Interactive Export Suite (PNG / JSON / Video)
1. **PNG Image Export:**
   - Captures Three.js WebGL canvas with `preserveDrawingBuffer: true`.
   - Adds crisp watermark banner: Region coordinates, time (IST), active products.
   - Automatically downloads as `3D_Atmospheric_Explorer_{Timestamp}.png`.
2. **JSON Data Export:**
   - Bundles all strokes, radar voxels, and thermal cell stats within the active Bounding Box into a standard GeoJSON file.
   - Automatically downloads as `3D_Atmospheric_Data_{Timestamp}.json`.
3. **30-Second MP4/WebM Video Recording:**
   - Uses modern HTML5 `canvas.captureStream(30)` and `MediaRecorder`.
   - Rotates the 3D scene smoothly for 30 seconds, encodes to `.mp4` / `.webm`, and triggers instant download!

---

### Module E: Bottom Dynamic Product Legend Bar & Collapsible Drawer
Matches `media_1795073338680_404f63df.jpg` and `media_1795073461929_bca94fed.png`:
- Positioned below the 3D viewport above the footer:
  - If **Radar** is active: Shows calibrated IMD 16-color dBZ bar (`7 · 12 · 18 · 22 · 28 ... 66 dBZ`).
  - If **Satellite** is active: Shows calibrated Himawari-9 B13 continuous gradient bar (`180 · 200 · 220 · 240 ... 300 K`).
  - If **Lightning** is active: Shows Peak Current intensity spectrum + Polarity summary.
- **Collapsible Drawer (`▶ Values & observation times · {N} records`):**
  - Click to expand/collapse full observation table with search, sorting, and pagination.

---

## 3. Step-by-Step Implementation Roadmap

```mermaid
flowchart TD
    A["User Request & Design Approval"] --> B["Step 1: Build Unified Tabbed In-Scene Guide"]
    B --> C["Step 2: Implement 6 Collapsible Accordions in Left Sidebar"]
    C --> D["Step 3: Implement Camera & Cardinal Snaps Keypad (N, E, S, W, Top)"]
    D --> E["Step 4: Implement High-Res Export Suite (PNG / JSON / Video)"]
    E --> F["Step 5: Implement Dynamic Bottom Legend Bar & Records Drawer"]
    F --> G["Step 6: Version Bump v=3.2 & Verification"]
```

### Detailed Steps:
1. **Unified Tabbed Guide (`css/atmospheric_3d_viewer.css` & `js/atmospheric_3d_viewer.js`):**
   - Create `#atm3dUnifiedGuide` with Map-Customization pill tab headers.
   - Remove obsolete scattered float cards.
2. **Left Sidebar Accordions:**
   - Refactor left panel into 6 collapsible `atm3d-accordion-group` sections with expand/collapse chevron toggles.
3. **Camera & Rotation Matrix:**
   - Add tween methods: `snapToCardinal('N' | 'E' | 'S' | 'W')`, `snapToTop()`, `adjustTargetElevation(deltaKm)`.
   - Connect rotation speed selector to `controls.autoRotateSpeed`.
4. **Export Engine:**
   - Add `exportCanvasPNG()`, `exportBBoxJSON()`, `exportOrbitVideo()`.
5. **Bottom Legend Bar & Drawer:**
   - Render product-specific colormap gradient bars dynamically based on active product.
   - Style collapsible data drawer matching IMD NOVA.
6. **Testing & Validation:**
   - Syntax validation (`node -c`, `php -l`).
   - Version bump to `?v=3.2` across `India_Lightning.html` & `Bihar_Lightning.html`.

---

## 4. Verification & Testing Matrix

| Feature | Test Case | Success Criteria |
| :--- | :--- | :--- |
| **Tabbed Guide** | Click `[ 📏 Height ]`, `[ 🌡️ Thermal ]`, `[ ⚡ Peak kA ]` | Active tab switches instantly inside single compact card with zero scene obstruction. |
| **Accordions** | Click any of the 6 headers (`Product`, `Camera`, `Export`, etc.) | Smoothly collapses or expands section with chevron flip. |
| **Camera Snaps** | Click `[ N ]`, `[ E ]`, `[ S ]`, `[ W ]`, `[ Top ]` | Camera smoothly pivots to exact orientation; dynamic cage culls front wall automatically. |
| **Export PNG** | Click `[ PNG image ]` | Downloads high-res snapshot of 3D canvas with transparent/themed backdrop. |
| **Export JSON** | Click `[ JSON data ]` | Downloads valid JSON file of all data records in active domain. |
| **Bottom Bar** | Switch between Satellite, Radar, Lightning | Bottom colormap bar dynamically switches to matching product colormap. |

---

## 5. Recommendation & Confirmation

- **Option 1 (Recommended):** Proceed with the full implementation of the Unified Tabbed Guide, 6-Section Collapsible Sidebar, Interactive Camera & Compass Matrix, Export Suite, and Dynamic Bottom Colormap Bar.
