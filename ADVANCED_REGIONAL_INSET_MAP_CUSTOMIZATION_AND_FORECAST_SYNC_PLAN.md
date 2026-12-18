# Advanced Regional Inset Map Customization & Forecast Weather Overlay Implementation Plan

## 1. Executive Summary & Root Cause Analysis

Based on your uploaded screenshots and request, we performed a deep architectural and visual analysis across three key areas:

### 1.1 Issue Analysis from Screenshot 1 (`media_1794910488297_36e030e2.jpg`):
- **Carto API Key Watermark**: The regional inset map displays a heavy watermark saying `"API KEY REQUIRED carto.com/basemaps/apikey"`. 
- **Cause**: The previous tile source `https://{s}.basemaps.cartocdn.com/dark_all/...` has enforced strict API key authentication.
- **Obstructive Placement**: The card was positioned at `top: 14px; right: 14px;`, which partially overlays the Hodograph diagram and upper-level shear statistics.

### 1.2 User Requirement Analysis from Screenshot 2 (`media_1794910573158_58162d24.png`):
- The user's application features an extensive **"MAP CUSTOMIZATION"** panel with 9 distinct basemap modes:
  1. **Street** (OpenStreetMap)
  2. **Satellite** (Esri World Imagery)
  3. **Hybrid** (Esri World Imagery + World Boundaries & Places)
  4. **Light Theme** (Esri Canvas World Light Gray Base)
  5. **Dark Matter** (Stadia / Carto Dark with clean non-watermarked fallback)
  6. **Positron** (Carto Light with clean OSM/Esri fallback)
  7. **OpenTopoMap** (Topographic contours and relief)
  8. **Google Terrain** (Google mountain relief & terrain shading)
  9. **Solid / Clear** (Custom background hex color)
- **Goal**: The Regional Inset Mini-Map must **automatically inherit and sync with the active basemap selected in "MAP CUSTOMIZATION"**!

### 1.3 User Requirement Analysis from Screenshot 3 (`media_1794910715452_43782820.jpg`):
- In the reference website (Tropical Tidbits), when an area sounding is probed, the inset map displays the **actual Forecast Weather Map screenshot of India** (showing MSLP isobars, cyclone circulations, and precipitation colors) with the **red selection rectangle** placed directly on top of the weather features.
- **Goal**: In our Sounding Viewer Regional Inset, when probing from the Forecast window:
  - Display the **live Forecast Weather Model Map of India** (MSLP + Precipitation, SBCAPE, Wind, etc.) georeferenced inside the mini-map with the red dashed bounding box and pulsing marker!
  - Provide a one-click **Layer Switcher Toggle** in the mini-map header:
    - 🌦️ **Forecast Weather** (Displays the live NWP forecast weather chart with rain/pressure bands)
    - 🗺️ **Basemap** (Displays the active map from MAP CUSTOMIZATION: Satellite, Street, Terrain, etc.)
    - 🌓 **Hybrid / 50% Blend** (Blends the forecast weather layer over the satellite/street basemap)
  - Make the mini-map card **freely draggable** across the modal window with memory persistence, so it never obscures the Skew-T curve or Hodograph.

---

## 2. System Architecture & Information Flow

```mermaid
flowchart TD
    A["User probes Point or Area on Forecast Map"] --> B["Open Sounding Modal"]
    B --> C["Detect Active Basemap from MAP CUSTOMIZATION"]
    C --> D["window.currentBaseKey (Street, Satellite, Terrain, Topo...)"]
    D --> E["Load Matching Tile Layer into Sounding Mini-Map"]
    
    B --> F["Fetch Live NWP Forecast Chart for Current Runtime & Fh"]
    F --> G["L.imageOverlay on India NWP Domain [0°N, 50°E] to [37°N, 107°E]"]
    G --> H["Overlay Red Selection Box / Marker on Weather Chart"]
    
    E & H --> I["Regional Inset Mini-Map Display"]
    I --> J1["🌦️ Forecast View (Like Tropical Tidbits)"]
    I --> J2["🗺️ Map Customization Basemap View"]
    I --> J3["🌓 Blended Satellite + Forecast View"]
    
    I --> K["Draggable Window Handle: User can freely reposition card"]
```

---

## 3. Detailed Implementation Steps

### Step 1: Replace Carto Tile & Build Map Customization Sync Engine
In `js/numericalModelForecastEngine.js`:
Create a basemap registry for the mini-map that perfectly matches `India_Lightning.html`:
```javascript
getMiniMapTileConfig: function () {
  const activeKey = window.currentBaseKey || 'street';
  const configs = {
    street: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: { maxZoom: 18, attribution: '© OpenStreetMap' }
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      options: { maxZoom: 18, attribution: 'Tiles © Esri' }
    },
    hybrid: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      overlayUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      options: { maxZoom: 18, attribution: 'Tiles © Esri' }
    },
    light: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      options: { maxZoom: 16, attribution: 'Tiles © Esri' }
    },
    dark: {
      // Clean, unwatermarked dark tiles via Stadia or Esri Dark Canvas
      url: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png',
      fallbackUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      options: { maxZoom: 18, attribution: '© OpenStreetMap & Stadia' }
    },
    positron: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      options: { maxZoom: 16, attribution: 'Tiles © Esri' }
    },
    topo: {
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      options: { maxZoom: 17, attribution: '© OpenTopoMap' }
    },
    terrain: {
      url: 'https://{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}',
      options: { maxZoom: 18, subdomains: ['mt0', 'mt1', 'mt2', 'mt3'], attribution: 'Google' }
    },
    solid: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      options: { maxZoom: 16, opacity: 0.35 }
    }
  };
  return configs[activeKey] || configs['street'];
}
```

Method to dynamically update the mini-map basemap whenever opened or when the user changes Map Customization:
```javascript
syncMiniMapBasemap: function () {
  if (!this.soundingMiniMap) return;
  const config = this.getMiniMapTileConfig();
  
  if (this.soundingMiniMapBaseTile) {
    this.soundingMiniMap.removeLayer(this.soundingMiniMapBaseTile);
  }
  if (this.soundingMiniMapOverlayTile) {
    this.soundingMiniMap.removeLayer(this.soundingMiniMapOverlayTile);
    this.soundingMiniMapOverlayTile = null;
  }

  this.soundingMiniMapBaseTile = L.tileLayer(config.url, config.options).addTo(this.soundingMiniMap);
  this.soundingMiniMapBaseTile.bringToBack();

  if (config.overlayUrl) {
    this.soundingMiniMapOverlayTile = L.tileLayer(config.overlayUrl, { maxZoom: 18, opacity: 0.9 }).addTo(this.soundingMiniMap);
  }
}
```

---

### Step 2: Live Forecast Weather Overlay (Tropical Tidbits Screenshot Mode)
In `NumericalModelEngine`:
1. When a sounding is opened, retrieve the current active forecast synoptic chart URL:
   ```javascript
   const forecastImgUrl = this.getImageUrl(this.soundingState.fh);
   ```
2. The India NWP domain covers:
   - Latitude: `0.0°N` to `37.0°N`
   - Longitude: `50.0°E` to `107.0°E`
   ```javascript
   const indiaBounds = [[0.0, 50.0], [37.0, 107.0]];
   ```
3. Attach an `L.imageOverlay` to `this.soundingMiniMap`:
   ```javascript
   updateSoundingForecastOverlay: function () {
     if (!this.soundingMiniMap) return;
     const forecastUrl = this.getImageUrl(this.soundingState.fh);
     const bounds = [[0.0, 50.0], [37.0, 107.0]];

     if (this.soundingMiniMapForecastLayer) {
       this.soundingMiniMap.removeLayer(this.soundingMiniMapForecastLayer);
       this.soundingMiniMapForecastLayer = null;
     }

     if (this.miniMapDisplayMode === 'forecast' || this.miniMapDisplayMode === 'blend') {
       const opacity = (this.miniMapDisplayMode === 'blend') ? 0.65 : 0.95;
       this.soundingMiniMapForecastLayer = L.imageOverlay(forecastUrl, bounds, {
         opacity: opacity,
         interactive: false
       }).addTo(this.soundingMiniMap);

       if (this.soundingMiniMapLayer) {
         this.soundingMiniMapLayer.bringToFront();
       }
     }
   }
   ```
4. This delivers the **exact visual effect shown in Screenshot 3**:
   Inside the Regional Inset, the user sees the actual high-resolution weather forecast map (with rain colors, pressure contours, and storms) with the red rectangle cleanly centered on top!

---

### Step 3: Layer Switcher & Draggable Header in Mini-Map Card
Update the `#nwpSoundingMiniMapCard` HTML:
```html
<div id="nwpSoundingMiniMapCard" class="nwp-sounding-minimap-card">
  <!-- Draggable Header -->
  <div class="nwp-sounding-minimap-hdr" id="nwpSoundingMiniMapHdr">
    <div class="nwp-sounding-minimap-title" style="cursor:grab;">
      <i class="fa-solid fa-grip-vertical" style="opacity:0.5; margin-right:2px;"></i>
      <i class="fa-solid fa-map-location-dot"></i>
      <span>Regional Inset</span>
    </div>

    <!-- Mode Toggle Buttons -->
    <div class="nwp-minimap-mode-group">
      <button type="button" class="nwp-minimap-mode-btn active" id="btnNwpMiniMapModeForecast" onclick="NumericalModelEngine.setMiniMapMode('forecast')" title="Show Forecast Weather Map (Tropical Tidbits Mode)">
        🌦️ Forecast
      </button>
      <button type="button" class="nwp-minimap-mode-btn" id="btnNwpMiniMapModeBase" onclick="NumericalModelEngine.setMiniMapMode('base')" title="Show Basemap (from MAP CUSTOMIZATION)">
        🗺️ Map
      </button>
    </div>

    <!-- Window Actions -->
    <div class="nwp-sounding-minimap-actions">
      <button type="button" class="nwp-sounding-minimap-btn" onclick="NumericalModelEngine.toggleSoundingMiniMapExpand()" title="Expand / Shrink Inset Map">
        <i class="fas fa-up-right-and-down-left-from-center"></i>
      </button>
      <button type="button" class="nwp-sounding-minimap-btn" onclick="NumericalModelEngine.toggleSoundingMiniMapCollapse()" title="Minimize / Restore">
        <i class="fas fa-minus" id="nwpMiniMapCollapseIcon"></i>
      </button>
    </div>
  </div>

  <div class="nwp-sounding-minimap-body">
    <div id="nwpSoundingMiniMap" class="nwp-sounding-minimap-map"></div>
    <div id="nwpSoundingMiniMapPill" class="nwp-sounding-minimap-pill">India Domain</div>
  </div>
</div>
```

---

### Step 4: Draggable Window Movement
Implement smooth drag-and-drop on `#nwpSoundingMiniMapHdr`:
- The user can drag the card anywhere within the sounding modal viewport (e.g., move it to the bottom-right, top-left, or top-center).
- This guarantees it never covers the Hodograph or Skew-T curves.

---

### Step 5: Incorporate Previous Approved Features
Along with these updates, this plan includes:
1. **Watermark Removal**: Client-side HTML5 canvas sanitizes `TROPICALTIDBITS.COM` (`X: 879..1070, Y: 7..18`) so both the modal view and downloaded PNG are watermark-free.
2. **Interactive Model Portals Dropdown**: Replaces `link to this sounding` with an interactive button with rich icons for Tropical Tidbits, Windy, Open-Meteo, IMD, and 1-click link copying.

---

## 4. Verification & Testing Matrix

| Test Case | Steps | Expected Result |
|---|---|---|
| **Basemap Sync** | Select "Satellite" in Map Customization, then open Sounding | Inset mini-map loads Esri World Imagery (Satellite) with zero Carto watermarks. |
| **Street Basemap** | Select "Street" in Map Customization, open Sounding | Inset mini-map loads OpenStreetMap tiles cleanly. |
| **Forecast Weather View** | Click `🌦️ Forecast` button in mini-map header | Mini-map displays the actual India forecast precipitation/MSLP chart with the red selection rectangle on top (Screenshot 3 style). |
| **Basemap Toggle** | Click `🗺️ Map` button in mini-map header | Mini-map smoothly switches back to the Map Customization basemap. |
| **Card Dragging** | Drag mini-map by its header | Moves freely to any position inside the sounding window without obstructing the diagram. |
| **Watermark Removal** | Inspect top-right of Skew-T diagram & download PNG | `TROPICALTIDBITS.COM` is completely erased; pure white background `#FFFFFF`. |
| **Model Portals Menu** | Click "Model Portals & Links" button | Glassmorphic popup opens with Tropical Tidbits, Windy, Open-Meteo, IMD, and Copy Link. |

---

## 5. Recommendation & Next Step

- **Option 1 (Recommended)**: Implement the full dual-mode Inset Mini-Map (Map Customization sync + Live Forecast Weather overlay) with draggable positioning + Watermark removal + Interactive Portals dropdown.
  - Fixes all Carto API key watermarks permanently.
  - Matches Tropical Tidbits visual fidelity 1:1.
  - Gives the user complete flexibility to choose between Map Customization basemaps and Forecast weather charts.
