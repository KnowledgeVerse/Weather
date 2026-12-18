# Doppler Radar Hub & All-India Radar Layer Integration Plan

## 1. Executive Summary & Architecture Overview

This plan details the integration of the **Doppler Radar Hub** from `_reference\Nowcast_Warning_SWFC\maps.html` into both [India_Lightning.html](file:///d:/Lal%20Kamal%20Project/SWFC/Lightning/India_Lightning.html) and [Bihar_Lightning.html](file:///d:/Lal%20Kamal%20Project/SWFC/Lightning/Bihar_Lightning.html). This feature allows users to view live radar products as a **seamless georeferenced map layer covering all of India** as well as regional Doppler Weather Radars.

```
┌───────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                       DOPPLER RADAR HUB ARCHITECTURE                                   │
├─────────────────────────────────────────────────┬─────────────────────────────────────────────────────┤
│ PROVIDER TAB 1: 🇮🇳 IMD DOPPLER RADAR            │ PROVIDER TAB 2: 🌐 GLOBAL / ALL-INDIA MOSAIC         │
│ • Live IMD NOVA Tracking Overlay                │ • RainViewer Seamless All-India Precipitation Tile  │
│ • Station Selection (Patna in Bihar, all India) │   Layer (real-time tilecache, smooth rendering)     │
│ • 7 Official Raw DWR Products + 2 Loops         │ • RainViewer Satellite IR Cloud Tracking Layer      │
│ • 50–450 km Concentric Range Rings + Badges     │ • Overlay Opacity Control (0–100% interactive)      │
│ • ⛶ Full Radar Studio Window Modal              │ • Live animation loop of All-India radar footprints │
└─────────────────────────────────────────────────┴─────────────────────────────────────────────────────┘
```

---

## 2. Core Components from `_reference\Nowcast_Warning_SWFC\maps.html`

Based on source inspection of `_reference\Nowcast_Warning_SWFC\maps.html`, `js/imd-radar.js`, and `js/nowcast.js`, the Doppler Radar Hub consists of 4 main subsystems:

1. **Header Split-Dropdown & Hub Panel (`#radarSourceMenu`)**:
   - Master Radar Toggle switch (`#radarMasterSwitch`) with live status badge.
   - Provider Tabs:
     - In **Bihar Dashboard**: `[ 🇮🇳 IMD Patna (Default) ]` vs `[ 🌐 Others (Global Mosaic) ]`.
     - In **India Dashboard**: `[ 🇮🇳 IMD DWR Network (All-India) ]` vs `[ 🌐 Global RainViewer Mosaic ]`.

2. **Live Map Overlay Modes**:
   - **Mode A: All-India Continuous Radar Mosaic (RainViewer API)**:
     - Connects to `https://api.rainviewer.com/public/weather-maps.json` to retrieve the latest real-time radar timestamp path.
     - Adds a dynamic Leaflet `L.tileLayer` (`https://tilecache.rainviewer.com/v2/radar/{ts}/256/{z}/{x}/{y}/2/1_1.png`) covering all of India at zoom levels 3–18.
   - **Mode B: IMD Local DWR Georeferenced Raster Overlay**:
     - Projects the calibrated radar raster (e.g. `caz_ptn.gif`, `caz_delhi.gif`, etc.) directly onto Leaflet coordinates using `L.imageOverlay` with exact bounding boxes (`BOUNDS_250KM` / `BOUNDS_150KM`).
   - **Mode C: IMD NOVA Live Tracking Overlay**:
     - Connects to `window.NOVATracking` for pySTEPS rainfall extrapolation, TITAN storm objects, and velocity vectors.

3. **DWR Studio Products Grid**:
   - Instant switching between:
     - `MAX (Z)`: Maximum Reflectivity (Storm cores, hail potential)
     - `PPI (150 km)`: Close-range high-resolution reflectivity
     - `SRI (Rain Rate)`: Calibrated surface rain intensity (mm/h)
     - `PPZ (Surveillance)`: 250 km surveillance scan
     - `PAC (Accumulation)`: Total accumulated precipitation depth (mm)
     - `PPV (Velocity)`: Radial Doppler wind velocity (wind shear detection)
     - `🎬 3-Hr MAX(Z)`: 3-hour thunderstorm loop
     - `🎬 3-Hr SRI`: 3-hour rainfall progression loop

4. **Action Strip & Radar Studio Modal**:
   - `🎬 Launch Radar Animation Studio`
   - `🧊 Launch 3D Radar Volume Studio`
   - `🌐 Open Live GeoJSON API Hub`
   - `⛶ Open Doppler Weather Radar Studio Window` (matching user screenshot `media_1795170352731_e36a5944.png`)

---

## 3. Implementation Workflow

```mermaid
flowchart TD
    UserAction["User toggles 'Radar' in Priority Layers or clicks Radar Hub in Toolbar"]
    
    subgraph Hub["Doppler Radar Hub Panel"]
        TabSelect{"Select Provider Tab"}
        TabIMD["🇮🇳 IMD Doppler Radar (Local Station / NOVA)"]
        TabGlobal["🌐 Global / All-India Mosaic (RainViewer)"]
    end
    
    subgraph OverlayEngine["js/imd-radar.js Map Layer Engine"]
        RenderIMD["Project Station BBox Raster Overlay + 450km Concentric Rings"]
        RenderRainViewer["Fetch RainViewer API -> Add All-India L.tileLayer (z/x/y)"]
        RenderNOVA["Activate window.NOVATracking (pySTEPS + TITAN)"]
    end

    subgraph StudioModal["Full Radar Studio Modal"]
        StudioView["High-Res Product Display + Zoom + Pan + Download + Meteorological Legend"]
    end

    UserAction --> Hub
    Hub --> TabSelect
    TabSelect -->|IMD Tab| TabIMD --> RenderIMD
    TabSelect -->|IMD NOVA Button| RenderNOVA
    TabSelect -->|Others Tab| TabGlobal --> RenderRainViewer
    TabIMD -->|Click Product / Studio Btn| StudioModal
```

---

## 4. Step-by-Step Execution Plan

### Step 1: Upgrade `js/imd-radar.js` with All-India RainViewer Mosaic Engine
- Implement `initRainViewer()`:
  - Fetches `https://api.rainviewer.com/public/weather-maps.json` to get the latest radar and satellite infrared paths.
  - Caches the host and latest frame timestamps.
- Implement `renderAllIndiaMosaicLayer(opacity)`:
  - Creates and adds `L.tileLayer` from `https://tilecache.rainviewer.com/v2/radar/{timestamp}/256/{z}/{x}/{y}/2/1_1.png` with configurable opacity and smooth tile transitions.
- Implement `toggleSource(source)`:
  - Smoothly toggles between `imd` (station raster + NOVA) and `others` (All-India RainViewer tile mosaic).
- Implement `updateRadarOpacity(val)`:
  - Dynamically adjusts layer opacity in real time.

### Step 2: Embed the Doppler Radar Hub UI in Both Dashboards
- **Location 1 (Top Action Toolbar)**:
  - Add the split-button `<div class="radar-btn-group" id="radarDropdownGroup">` with main button and dropdown chevron in the top bar.
- **Location 2 (Radar Sidebar Section `#wlsRadarSection`)**:
  - Integrate the full **Doppler Radar Hub card** with:
    - Provider Tabs: `🇮🇳 IMD DWR` vs `🌐 All-India / Global Mosaic`
    - Live IMD NOVA Tracking card with pulsing ONLINE badge and power toggle
    - DWR Studio Products grid with interactive pills
    - All-India RainViewer map overlay toggle with opacity slider
    - Quick Action buttons (`🎬 Radar Animation Studio`, `🧊 3D Radar Studio`, `⛶ Open Studio Window`)

### Step 3: Synchronize State Across All UI Elements
- Ensure toggling radar from:
  1. Priority Layers card (`#wlsCardRadar`),
  2. Top bar Radar Hub dropdown (`#radarMasterSwitch`),
  3. Sidebar Doppler Radar Hub, or
  4. Station click on Leaflet map
  ...keeps all checkboxes, active classes, map layers, and 3D explorer in perfect synchronization.

### Step 4: Verification & Quality Assurance
- Test live RainViewer All-India radar tile rendering on both India and Bihar maps.
- Test IMD DWR station overlay and range rings.
- Test studio modal open/close, product switching, and download buttons.
- Run `node -c` syntax check on all JS files.
- Verify zero console errors and clean DOM structure.
