# 📡 IMD NOVA Radar, Satellite Thermal Relief & Convective Storm 3D/2D Integration Architecture & Plan

> **Date:** November 18, 2026  
> **Source Platform:** [IMD NOVA Tracking Portal](https://nova.imd.gov.in/nova/tracking/) (IMD NOVA - MULTISENSOR VIEW · 3D Area Explorer)  
> **Target Dashboards:** `India_Lightning.html`, `Bihar_Lightning.html`, `js/atmospheric_3d_viewer.js`, `css/atmospheric_3d_viewer.css`, `api/radar_relay.php`, `api/satellite_relay.php`  
> **Credentials Stored:** 🔒 `api/imd_credentials.php` & `data/nova_credentials.json` (`IMDNowcast` / `IMdN)wCAst@!@#`)  

---

## 1. Executive Summary & New Insights from User Screenshots

Based on the newly provided screenshots from `https://nova.imd.gov.in/nova/tracking/`:
- **Screenshot 1 (`media_1795005160767_efd17c53.jpg`):**
  - Displays the active **"Satellite / clouds"** product rendered in **"3D thermal relief"** mode inside the 3D bounding box.
  - Colder cloud tops (convective towers at $185\,\text{K} \sim 220\,\text{K}$ / $-88^\circ\text{C} \sim -53^\circ\text{C}$) rise high like 3D mountain summits above warmer ground surface ($280\,\text{K} \sim 300\,\text{K}$).
  - Shows left-panel controls:
    - **"▼ Satellite structure"**: View (`3D thermal relief`), Relief strength slider (`12`), Warm cutoff input (`300 K`).
    - **"Thermal layers - K"** guide: $210\,\text{K}$ (Cyan), $230\,\text{K}$ (Brown), $250\,\text{K}$ (Purple), $270\,\text{K}$ (Green), $290\,\text{K}$ (Red).
    - Status badge: *"Bearing 357° · vertical 10x · 13,965 visible records · Thermal relief; not altitude"*.
    - Bottom legend: *"B13 thermal relief - K - not cloud altitude · 180 - 200 - 220 - 240 - 260 - 280 - 300 K"*.
    - Right panel analytics: **"Satellite / clouds analysis"**, sample count ($13,965$), Kelvin histogram distribution, observations over time.
- **Screenshot 2 (`media_1795005264522_dea261ac.png`):**
  - **"▼ Product - One product at a time"** with real-time record count badges:
    1. 🔘 **Radar reflectivity** (`6,818` records) with interactive height/dBZ slider directly beneath it.
    2. 🔘 **Lightning strokes** (`6` records)
    3. 🔘 **Rainfall** (`0` records)
    4. 🔘 **TITAN** (`0` records)
    5. 🔘 **Satellite / clouds** (`14,960` records)
    6. 🔘 **Hail guidance** (`0` records)
    7. 🔘 **Advanced radar** (`0` records)

### The Core Gap in Current Implementation:
Currently in our `js/atmospheric_3d_viewer.js`, only **Lightning strokes** generates 3D geometry (`build3DStrikes()`). Selecting **Radar reflectivity** or **Satellite / clouds** merely toggles active CSS classes without rendering the 3D thermal relief mountain mesh or radar volumetric slabs.

---

## 2. Multi-Sensor Architecture & Data Flow

```mermaid
flowchart TD
    subgraph IMD_NOVA_Portal ["IMD NOVA Portal (nova.imd.gov.in)"]
        AUTH["Auth & Session Relay<br>(IMDNowcast / IMdN)wCAst@!@#)"]
        SAT_B13["Himawari-9 Band 13 (10.4µm)<br>Thermal IR GeoTIFF / NetCDF"]
        RADAR_MOSAIC["Radar B-Scan & C-Scan<br>Max-Z & Multi-tilt Reflectivity (dBZ)"]
        HAIL_DATA["Hail Risk Vectors<br>(MESH mm & POH %)"]
        TITAN_DATA["TITAN Storm Objects & Vectors"]
    end

    subgraph SWFC_Relay_Backend ["SWFC Local Relay (api/)"]
        CREDS["imd_credentials.php & nova_credentials.json"]
        SAT_RELAY["api/satellite_relay.php<br>(B13 Crop & Kelvin Calibration)"]
        RADAR_RELAY["api/radar_relay.php<br>(B-Scan / C-Scan / Hail / TITAN)"]
    end

    subgraph 3D_Area_Explorer ["3D Area Explorer (atmospheric_3d_viewer.js)"]
        PROD_RADIO["▼ Product Selector with Count Badges<br>(Radar slider, Sat, Lightning, Rain, Hail, TITAN)"]
        
        subgraph ThreeJS_Render_Engines ["Three.js 3D Render Engines"]
            ENGINE_SAT["build3DSatelliteThermalMesh()<br>• Inverted Kelvin to Height Relief<br>• Cold convective towers rise up to 16km<br>• 180-300K Thermal Shading Ramp"]
            ENGINE_RADAR["build3DRadarVolumeMesh()<br>• 3D Reflectivity Slabs (0-65 dBZ)<br>• Height & dBZ Slicing with Slider<br>• Multi-level convective core voxels"]
            ENGINE_LIGHTNING["build3DStrikes()<br>• Existing 3D IC/CG Lightning Pillars"]
            ENGINE_HAIL["build3DHailObjects()<br>• 3D Glowing Crystalline Hail Meshes<br>• Altitude-mapped MESH size markers"]
            ENGINE_TITAN["build3DTitanStormCores()<br>• 3D Cylindrical Storm Cores<br>• 3D Kinematic Velocity Arrow Cones"]
        end

        ANALYTICS["Dynamic Right Analytics Suite<br>• Sat: Kelvin Distribution Histogram<br>• Radar: dBZ Distribution Histogram<br>• Lightning: Peak kA / Altitude<br>• Hail: Size Breakdown (cm)"]
    end

    AUTH --> CREDS
    CREDS --> SAT_RELAY & RADAR_RELAY
    SAT_B13 --> SAT_RELAY
    RADAR_MOSAIC & HAIL_DATA & TITAN_DATA --> RADAR_RELAY
    SAT_RELAY --> ENGINE_SAT
    RADAR_RELAY --> ENGINE_RADAR & ENGINE_HAIL & ENGINE_TITAN
    PROD_RADIO --> ThreeJS_Render_Engines
    ThreeJS_Render_Engines --> ANALYTICS
```

---

## 3. Product Breakdown & Mathematical Specifications

### A. Satellite / Clouds — 3D Thermal Relief Engine

#### 1. Mathematical Physical Model
Himawari-9 Band 13 ($10.4\,\mu\text{m}$ Clean Infrared) measures top-of-atmosphere radiance $L_\lambda$. Brightness temperature $T_B$ in Kelvin is given by the Planck function inversion:
$$T_B = \frac{c_2 \cdot \nu}{\ln\left(1 + \frac{c_1 \cdot \nu^3}{L_\lambda}\right)}$$
Where $c_1, c_2$ are Planck radiation constants, and $\nu$ is the central wavenumber for Band 13.

In convective clouds:
- Warm ground surface / ocean: $T_B \approx 285\,\text{K} \sim 305\,\text{K}$
- Mid-level stratus: $T_B \approx 250\,\text{K} \sim 270\,\text{K}$
- Severe cumulonimbus tops (overshooting tops): $T_B \approx 180\,\text{K} \sim 215\,\text{K}$ ($-93^\circ\text{C} \sim -58^\circ\text{C}$)

#### 2. Thermal Elevation Transformation
Because colder cloud tops correspond to higher tropospheric altitudes, the 3D displacement vertex height $Z(x, y)$ inside the 3D cage is calculated as:
$$Z(x, y) = \max\left(0, \frac{T_{\text{warm\_cutoff}} - T_B(x, y)}{T_{\text{warm\_cutoff}} - T_{\text{cold\_min}}}\right) \times H_{\text{max\_cage}} \times \left(\frac{\text{ReliefStrength}}{10}\right)$$
- When $T_B \ge T_{\text{warm\_cutoff}}$ ($300\,\text{K}$), $Z = 0$ (stays flat on the basemap).
- When $T_B = 190\,\text{K}$ (intense thunderstorm summit), $Z$ rises to the top of the atmospheric bounding box (equivalent to $14 \sim 18\,\text{km}$ altitude).

#### 3. Shading & Color Palette
Vertex or fragment coloring maps directly to the official IMD NOVA thermal scale:
- $\le 195\,\text{K}$: Deep White / Violet (Overshooting convective top)
- $195\,\text{K} - 210\,\text{K}$: Bright Cyan (`#00e5ff`)
- $210\,\text{K} - 230\,\text{K}$: Ochre / Amber (`#d97706`)
- $230\,\text{K} - 250\,\text{K}$: Purple / Magenta (`#8b5cf6`)
- $250\,\text{K} - 270\,\text{K}$: Blue-Green (`#10b981`)
- $270\,\text{K} - 290\,\text{K}$: Crimson / Red (`#ef4444`)
- $\ge 300\,\text{K}$: Ground surface (semi-transparent or basemap texture)

#### 4. UI Controls in 3D Viewer (`▼ Satellite structure`):
- **View Mode:** Dropdown: `3D thermal relief` (default) vs `Planar surface`.
- **Relief Strength:** Range slider ($1 \sim 30$, default $12$).
- **Warm Cutoff - K:** Number input ($270 \sim 320\,\text{K}$, default $300\,\text{K}$).
- **Thermal layers - K Guide:** Visual lines indicating $210\,\text{K}, 230\,\text{K}, 250\,\text{K}, 270\,\text{K}, 290\,\text{K}$.

---

### B. Radar Reflectivity — 3D Volumetric Slicing & Core Engine

#### 1. Radar Mosaic Geometry
- Volume B-Scan data contains composite reflectivity $Z_e$ in decibels relative to $1\,\text{mm}^6/\text{m}^3$ ($\text{dBZ}$).
- Range: $0\,\text{dBZ}$ (light drizzle/noise) to $65+\,\text{dBZ}$ (heavy rain and giant hail).

#### 2. 3D Representation in Three.js
1. **Interactive Slider:** Directly below `Radar reflectivity`, a smooth slider controls either:
   - **Height Slicing:** Sweeping elevation planes from $0.5\,\text{km} \rightarrow 15\,\text{km}$ (CAPPI mode).
   - **dBZ Isosurface Threshold:** Hiding echoes below threshold (e.g. dragging to $40\,\text{dBZ}$ isolates convective storm cores).
2. **Volumetric Slabs:** Three.js generates 4 stacked textured planes ($1.5\,\text{km}, 3.5\,\text{km}, 6\,\text{km}, 9\,\text{km}$) or extruded column meshes where each cell's height and color is driven by radar reflectivity.
3. **IMD Standard 16-Color dBZ Colormap:**
   - $0-15\,\text{dBZ}$: Transparent light cyan (drizzle)
   - $20-30\,\text{dBZ}$: Light to dark green (moderate rain)
   - $35-45\,\text{dBZ}$: Yellow to orange (heavy rain)
   - $50-60\,\text{dBZ}$: Bright red to crimson (severe storm core / hail risk)
   - $>60\,\text{dBZ}$: Magenta / purple (extreme thunderstorm / hail core)

---

### C. Hail Guidance — 3D Crystalline Risk Engine

- **MESH Algorithm:** Maximum Estimated Size of Hail calculated from reflectivity aloft above the $0^\circ\text{C}$ freezing level ($H_{0^\circ\text{C}} \approx 4.5\,\text{km}$ over India).
- **3D Render Object:**
  - Floating 3D octahedron / icosahedron crystal meshes with cyan/ice-white glowing edges (`THREE.OctahedronGeometry`).
  - Positioned at the storm core's centroid between $4\,\text{km}$ and $9\,\text{km}$ altitude.
  - Scale proportional to MESH diameter ($1\,\text{cm} \sim 6\,\text{cm}$).
  - Tooltip on hover/click: `🧊 Hail Risk: 3.5 cm (Severe) · 88% POH · Cell #12`.

---

### D. TITAN (Thunderstorm Identification, Tracking, Analysis & Nowcast)

- **3D Storm Cores:** Cylindrical wireframe / translucent volume bounding the convective cell.
- **Motion Vectors:** 3D directional arrow cones indicating storm movement direction and ground speed ($\text{km/h}$), with 30-min and 60-min projected cone footprints on the ground map.

---

## 4. UI Implementation Plan in `js/atmospheric_3d_viewer.js`

### A. Updating the Product Selector (`atm3d-prod-list`)
Replace the current buttons with the exact radio + badge + slider structure from IMD NOVA:

```html
<div class="atm3d-sec-hdr">▼ Product <span style="font-size:9.5px; opacity:0.7;">One product at a time</span></div>
<div class="atm3d-prod-list">
  
  <!-- 1. Radar Reflectivity with Slider -->
  <div class="atm3d-prod-group">
    <label class="atm3d-prod-item" onclick="Atmospheric3D.selectProduct('radar')">
      <input type="radio" name="atm3d_prod_radio" id="radProdRadar" value="radar">
      <span class="atm3d-prod-label"><i class="fas fa-broadcast-tower" style="color:#0284c7;"></i> Radar reflectivity</span>
      <span class="atm3d-prod-cnt" id="cntProdRadar">0</span>
    </label>
    <div class="atm3d-prod-subslider" id="subsliderRadar" style="padding:0 8px 6px 26px; display:none;">
      <input type="range" id="rngRadarSlice" min="10" max="65" value="20" 
             oninput="Atmospheric3D.setRadarFilter(this.value)" 
             title="Filter minimum dBZ threshold / height slice">
      <div style="display:flex; justify-content:space-between; font-size:9px; opacity:0.7;">
        <span>10 dBZ</span><span id="lblRadarSliceVal">20 dBZ</span><span>65 dBZ</span>
      </div>
    </div>
  </div>

  <!-- 2. Lightning Strokes -->
  <label class="atm3d-prod-item active" onclick="Atmospheric3D.selectProduct('lightning')">
    <input type="radio" name="atm3d_prod_radio" id="radProdLightning" value="lightning" checked>
    <span class="atm3d-prod-label"><i class="fas fa-bolt" style="color:#f59e0b;"></i> Lightning strokes</span>
    <span class="atm3d-prod-cnt" id="cntProdLightning">0</span>
  </label>

  <!-- 3. Rainfall -->
  <label class="atm3d-prod-item" onclick="Atmospheric3D.selectProduct('rain')">
    <input type="radio" name="atm3d_prod_radio" id="radProdRain" value="rain">
    <span class="atm3d-prod-label"><i class="fas fa-cloud-showers-heavy" style="color:#06b6d4;"></i> Rainfall</span>
    <span class="atm3d-prod-cnt" id="cntProdRain">0</span>
  </label>

  <!-- 4. TITAN -->
  <label class="atm3d-prod-item" onclick="Atmospheric3D.selectProduct('titan')">
    <input type="radio" name="atm3d_prod_radio" id="radProdTitan" value="titan">
    <span class="atm3d-prod-label"><i class="fas fa-crosshairs" style="color:#8b5cf6;"></i> TITAN</span>
    <span class="atm3d-prod-cnt" id="cntProdTitan">0</span>
  </label>

  <!-- 5. Satellite / Clouds -->
  <label class="atm3d-prod-item" onclick="Atmospheric3D.selectProduct('satellite')">
    <input type="radio" name="atm3d_prod_radio" id="radProdSat" value="satellite">
    <span class="atm3d-prod-label"><i class="fas fa-satellite" style="color:#ec4899;"></i> Satellite / clouds</span>
    <span class="atm3d-prod-cnt" id="cntProdSat">0</span>
  </label>

  <!-- 6. Hail Guidance -->
  <label class="atm3d-prod-item" onclick="Atmospheric3D.selectProduct('hail')">
    <input type="radio" name="atm3d_prod_radio" id="radProdHail" value="hail">
    <span class="atm3d-prod-label"><i class="fas fa-snowflake" style="color:#64748b;"></i> Hail guidance</span>
    <span class="atm3d-prod-cnt" id="cntProdHail">0</span>
  </label>

  <!-- 7. Advanced Radar -->
  <label class="atm3d-prod-item" onclick="Atmospheric3D.selectProduct('advanced_radar')">
    <input type="radio" name="atm3d_prod_radio" id="radProdAdvRadar" value="advanced_radar">
    <span class="atm3d-prod-label"><i class="fas fa-compass" style="color:#10b981;"></i> Advanced radar</span>
    <span class="atm3d-prod-cnt" id="cntProdAdvRadar">0</span>
  </label>

</div>
```

### B. Dynamic Sub-Panels on Left
1. **When `Satellite / clouds` is active:**
   - Show `#secAtmSatStructure`:
     - Dropdown: `3D thermal relief` | `Planar texture`
     - Slider: `Relief strength` (default 12)
     - Input: `Warm cutoff - K` (default 300 K)
     - Thermal layers legend: $210\,\text{K}, 230\,\text{K}, 250\,\text{K}, 270\,\text{K}, 290\,\text{K}$
2. **When `Radar reflectivity` is active:**
   - Reveal the slider under the radar radio item.
   - Show `#secAtmRadarControls`:
     - Slicing mode (CAPPI altitude vs dBZ filter)
     - dBZ Colorbar scale
3. **When `Lightning` is active:**
   - Show `#secAtmLightningFilters` (existing height & peak discharge sliders).

---

## 5. Three.js Implementation Algorithms

### A. Satellite 3D Thermal Relief Generator (`build3DSatelliteThermalMesh`)
```javascript
build3DSatelliteThermalMesh(bbox, rasterData) {
  // 1. Remove previous satellite meshes
  if (this.satThermalMesh) this.scene.remove(this.satThermalMesh);

  const gridW = rasterData.width;
  const gridH = rasterData.height;
  const geometry = new THREE.PlaneGeometry(
    this.cageWidth, this.cageDepth, gridW - 1, gridH - 1
  );
  geometry.rotateX(-Math.PI / 2); // Orient horizontal

  const posAttr = geometry.attributes.position;
  const colors = [];
  const warmCutoff = this.settings.satWarmCutoff || 300.0;
  const reliefStrength = this.settings.satReliefStrength || 12.0;

  for (let i = 0; i < posAttr.count; i++) {
    const kelvin = rasterData.temperatures[i];
    let elevation = 0;
    if (kelvin < warmCutoff) {
      // Colder temperature produces higher relief peak
      const deltaT = warmCutoff - kelvin; // e.g. 300 - 195 = 105 K
      elevation = (deltaT / 110.0) * (this.cageHeight * 0.95) * (reliefStrength / 10.0);
    }
    posAttr.setY(i, elevation);

    // Color mapping by brightness temperature
    const color = getKelvinColor(kelvin);
    colors.push(color.r, color.g, color.b);
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.65,
    metalness: 0.1,
    side: THREE.DoubleSide
  });

  this.satThermalMesh = new THREE.Mesh(geometry, material);
  this.scene.add(this.satThermalMesh);
}
```

### B. Radar 3D Reflectivity Volume Generator (`build3DRadarVolumeMesh`)
```javascript
build3DRadarVolumeMesh(bbox, radarGrid) {
  if (this.radarVolumeGroup) this.scene.remove(this.radarVolumeGroup);
  this.radarVolumeGroup = new THREE.Group();

  const minDbz = this.settings.radarMinDbz || 20;
  const levels = [
    { altKm: 2.0, y: (2.0 / 25.0) * this.cageHeight },
    { altKm: 5.0, y: (5.0 / 25.0) * this.cageHeight },
    { altKm: 8.0, y: (8.0 / 25.0) * this.cageHeight }
  ];

  levels.forEach(lvl => {
    // Canvas texture populated with radar scan values >= minDbz
    const canvas = createRadarLevelCanvas(radarGrid, lvl.altKm, minDbz);
    const texture = new THREE.CanvasTexture(canvas);
    const planeGeo = new THREE.PlaneGeometry(this.cageWidth, this.cageDepth);
    planeGeo.rotateX(-Math.PI / 2);
    const planeMat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(planeGeo, planeMat);
    mesh.position.y = lvl.y;
    this.radarVolumeGroup.add(mesh);
  });

  this.scene.add(this.radarVolumeGroup);
}
```

---

## 6. Comprehensive Implementation Steps for Tomorrow

| Step | Target File | Action Description |
| :---: | :--- | :--- |
| **1** | `api/radar_relay.php` | Implement relay with `IMDNowcast`/`IMdN)wCAst@!@#` auth, proxying B-Scan, C-Scan, Hail, TITAN, and 50km DWR rings with local caching. |
| **2** | `api/satellite_relay.php` | Add regional BBOX sub-grid extraction endpoint returning exact Kelvin array for 3D Thermal Relief mesh generation. |
| **3** | `js/atmospheric_3d_viewer.js` | 1. Replace product list with radio buttons + counts + radar slider.<br>2. Add `build3DSatelliteThermalMesh()` for 3D thermal mountain clouds.<br>3. Add `build3DRadarVolumeMesh()` for 3D reflectivity slabs.<br>4. Add `build3DHailObjects()` for 3D glowing hail octahedrons.<br>5. Connect product selection to dynamically render each 3D engine.<br>6. Update right-side analytics suite for Kelvin and dBZ histograms. |
| **4** | `css/atmospheric_3d_viewer.css` | Add styling for radio buttons, radar subslider, thermal legend bar, and product count badges. |
| **5** | `India_Lightning.html` & `Bihar_Lightning.html` | Add `#wlsCardRadar` in Priority Layers (`wlsLayerSwitcher`), `#wlsSecRadar` sub-panel, and link new scripts. |
| **6** | `js/radarLayerEngine.js` | Main 2D Leaflet controller for radar animation loop, B-scan vs C-scan switcher, and hail vector overlays. |
| **7** | Verification & QA | Test all product modes in 3D (Satellite Thermal Relief, Radar Reflectivity with slider, Lightning, Hail) and verify 2D Priority Layer tabs. |

---

## 7. Status & File Locations

- **Workspace Documentation Copy:** [docs/IMD_RADAR_AND_HAIL_INTEGRATION_PLAN.md](file:///d:/Lal%20Kamal%20Project/SWFC/Lightning/docs/IMD_RADAR_AND_HAIL_INTEGRATION_PLAN.md)
- **Artifact Viewer Copy:** [IMD_RADAR_AND_HAIL_INTEGRATION_PLAN.md](file:///C:/Users/HP/.gemini/antigravity/brain/137a99f6-f416-4b67-a904-3a1bb30f02c4/IMD_RADAR_AND_HAIL_INTEGRATION_PLAN.md)
- **Saved Credentials:** [api/imd_credentials.php](file:///d:/Lal%20Kamal%20Project/SWFC/Lightning/api/imd_credentials.php) & [data/nova_credentials.json](file:///d:/Lal%20Kamal%20Project/SWFC/Lightning/data/nova_credentials.json)
