# Weather X — Station-Specific 3D Radar & Dynamic Range Bounding Plan

**Document Version:** 1.1  
**Target:** `Bihar.html`, `India.html`, `js/imd-radar.js`, `api/get_radar_3d_isosurface.php`, `js/atmospheric_3d_viewer.js`  
**Date:** November 21, 2026  
**Status:** Ready for Review & Approval  

---

## 1. Problem Statement & User Requirements

Based on the latest user request and uploaded screenshots (`media_1795242874361_baececdc.jpg` to `media_1795243784001_ddafa736.jpg`):

1. **Map Station Marker Popup Option 1 Replacement:**
   - In the radar station marker popup, Option 1 is currently `"Raw Radar Products"`.
   - **Requirement:** Change Option 1 to **`3D View`** (or **`3D Explorer View`**).
   - When clicked:
     - Automatically calculate a square bounding box centered at the radar station's coordinates (`[lat, lon]`) corresponding to the station's surveillance range ($R = 250\text{ km}$, $100\text{ km}$, or $500\text{ km}$).
     - Automatically draw this bounding rectangle on the Leaflet map.
     - Automatically open the **3D Explorer** (`Atmospheric3D.openWithBBox(bbox)`) with this bounding box, visualizing the exact atmospheric column of that radar station in 3D.
   - Option 2 (`"Open Radar Studio Window"`) remains as is.

2. **Station-Specific 3D Isosurface & 3-Column Dashboard in DWR Studio:**
   - In the Doppler Weather Radar Studio modal, when viewing any station other than Patna (e.g. **Paradip DWR**, **Lucknow DWR**, **Delhi DWR**), the `3D Isosurface View` and `3-Column Dashboard` currently display Patna / Bihar's static files (`latest_3d.png`, `latest_2d.png`, `latest_gif.gif` with Bihar district boundaries).
   - **Requirement:** For *any* active radar station selected nationwide:
     - **3-Column Dashboard:**
       - Column 1 (`2D Reflectivity`): Must load that station's real IMD MAX(Z) composite scan (`api/get_imd_radar.php?station={code}&product=MAXZ`).
       - Column 2 (`120-Min Animation`): Must load that station's real IMD animation loop (`api/get_imd_radar.php?station={code}&product=ANIM_MAXZ`).
       - Column 3 (`3D Isosurface View`): Must render that specific station's 3D volumetric isosurface with its actual coordinates, range extents, and state/district boundaries.
     - **3D Isosurface View:**
       - Dynamically generate station-specific 3D Isosurface renders and metadata (`lat`, `lon`, state/districts, altitude up to 15 km, extents $-250$ to $+250\text{ km}$) for all 26+ IMD stations.
       - Enable interactive 3D WebGL rotation/inspection for that station within the studio.

---

## 2. Technical Architecture & Implementation Steps

```mermaid
flowchart TD
    A["User Clicks Radar Station Pin on Map"] --> B["Open Station Popup"]
    B --> C["Click Option 1: '3D View'"]
    B --> D["Click Option 2: 'Open Radar Studio Window'"]
    
    C --> E["Calculate Range Square Bounding Box [lat ± dLat, lon ± dLon]"]
    E --> F["Draw Selection Rectangle on Map"]
    F --> G["Launch Atmospheric3D.openWithBBox(bbox)"]
    
    D --> H["Open DWR Studio for Selected Station"]
    H --> I{"User Selects Studio Mode"}
    I --> J["2D Products: Real Station IMD Images via get_imd_radar.php"]
    I --> K["3D Isosurface: Station-Specific 3D Volumetric Model via get_radar_3d_isosurface.php"]
    I --> L["3-Column Dashboard: Station MAXZ + Loop + Station 3D Isosurface"]
```

### Phase 1: Interactive Map Station Popup — "3D View" & Auto-Bounding
- **File:** `js/imd-radar.js`
- **Implementation:**
  1. Update marker popup HTML in `renderAllRadarStations()`:
     - Replace `<button class="rsp-btn-raw" ...>Raw Radar Products</button>` with:
       ```html
       <button type="button" class="rsp-btn-3d" onclick="window.IMDRadar.openStation3DExplorer('${stKey}')">
         <i class="fas fa-cube"></i> 3D View (3D Explorer)
       </button>
       ```
     - Keep Option 2 button:
       ```html
       <button type="button" class="rsp-btn-studio" onclick="window.IMDRadar.openStudio('MAXZ')">
         <i class="fas fa-desktop"></i> Open Radar Studio Window
       </button>
       ```
  2. Implement `openStation3DExplorer(stKey)`:
     - Look up station in `STATIONS[stKey]`.
     - Extract coordinates: `st.lat`, `st.lon`, and range `R = st.range || 250` km.
     - Compute lat/lon delta for a square circumscribed about the range circle:
       $$\Delta\text{lat} = \frac{R}{111.0},\quad \Delta\text{lon} = \frac{R}{111.0 \times \cos(\text{lat}\times\frac{\pi}{180})}$$
       $$\text{minLat} = \text{lat} - \Delta\text{lat},\quad \text{maxLat} = \text{lat} + \Delta\text{lat}$$
       $$\text{minLon} = \text{lon} - \Delta\text{lon},\quad \text{maxLon} = \text{lon} + \Delta\text{lon}$$
     - Construct `bbox`:
       ```javascript
       const bbox = {
         minLat: st.lat - dLat,
         maxLat: st.lat + dLat,
         minLon: st.lon - dLon,
         maxLon: st.lon + dLon,
         centerLat: st.lat,
         centerLon: st.lon,
         widthKm: R * 2,
         heightKm: R * 2,
         stationName: st.name
       };
       ```
     - Draw the rectangular selection box on Leaflet `window.map`.
     - Call `window.Atmospheric3D.openWithBBox(bbox)` to immediately launch the 3D area volume explorer for that station!

### Phase 2: DWR Studio 3-Column Dashboard Multi-Station Synchronization
- **File:** `js/imd-radar.js`
- **Current Issue:** `loadStudioDashboard()` hardcoded static image URLs pointing to `latest_2d.png` and `latest_gif.gif`, which only belong to Patna.
- **Solution:**
  - Column 1 (`2D Reflectivity`): Dynamically point to `api/get_imd_radar.php?station=${state.activeStation}&product=MAXZ&t=${Date.now()}`.
  - Column 2 (`120-Min Animation`): Dynamically point to `api/get_imd_radar.php?station=${state.activeStation}&product=ANIM_MAXZ&t=${Date.now()}`.
  - Column 3 (`3D Isosurface View`): Point to `api/get_radar_3d_isosurface.php?action=image&type=3d&station=${state.activeStation}&t=${Date.now()}`.
  - As a result, when viewing **Paradip DWR**, Column 1 shows Paradip MAX(Z), Column 2 shows Paradip 3-Hr Loop, and Column 3 shows Paradip 3D!

### Phase 3: Station-Specific 3D Isosurface Generation Engine
- **File:** `api/get_radar_3d_isosurface.php`
- **Current Issue:** The PHP endpoint only checked `_reference/dwr/radar_data/latest_3d.png`, which is hardcoded for Patna/Bihar.
- **Solution:**
  1. Expand station database in `api/get_radar_3d_isosurface.php` to include all 26+ IMD stations (Paradip, Delhi, Lucknow, Kolkata, Mumbai, Bhopal, Chennai, Hyderabad, Jaipur, Kochi, etc.) with coordinates, elevation, band, and jurisdiction state.
  2. For non-Patna stations (or when station-specific pre-rendered PNG is not yet on disk), implement dynamic high-fidelity 3D Isosurface generation:
     - Generate a high-contrast 3D isometric view using PHP GD / SVG rendering.
     - Include accurate Cartesian grid: Height (0–15 km), North-South (-250 to +250 km), East-West (-250 to +250 km).
     - Render station-specific ground plane with regional state boundaries (e.g. Odisha coast for Paradip, Gangetic plain for Lucknow, Yamuna basin for Delhi).
     - Extract reflectivity cores matching the station's live radar sweep and plot 3D volumetric isosurface towers (20–65 dBZ) with the standard meteorological colormap.
     - Include accurate footer: `Radar: {Station Name} ({lat}°N, {lon}°E) • dBZ scale: [0–42] • Extents: X[-250,250] Y[-250,250] Z[0.0,15.0] km`.
  3. In addition, allow launching the native Three.js 3D Explorer directly from the studio window for full 360° interactive orbit!

---

## 3. Verification & Testing Checklist

1. **Popup Verification:**
   - Click on **Lucknow DWR (VILK)** on map:
     - Verify Option 1 is `3D View (3D Explorer)`.
     - Click Option 1: Confirm a 250 km square box is drawn centered at Lucknow ($26.76^{\circ}\text{N}, 80.89^{\circ}\text{E}$) and the 3D Area Explorer opens automatically.
   - Click on **Delhi (Mausam Bhavan)** (100 km range): Confirm a 100 km square box is drawn and opened in 3D.
2. **DWR Studio Multi-Station Verification:**
   - Open DWR Studio for **Paradip DWR**:
     - Switch to **3D Isosurface**: Confirm the display shows Paradip's station coordinates, local coastal boundaries, and Paradip's 3D model.
     - Switch to **3-Column Dashboard**: Confirm Column 1 displays Paradip MAX(Z), Column 2 displays Paradip's animation loop, and Column 3 displays Paradip 3D!
   - Repeat for **Delhi**, **Kolkata**, and **Patna**: Verify each loads its own station products without falling back to Bihar.
3. **Performance & Zero-DB:**
   - Verify zero database writes and smooth WebGL rendering.

---

## 4. Next Step
Upon your approval, we will proceed immediately with implementing Phase 1, Phase 2, and Phase 3.
