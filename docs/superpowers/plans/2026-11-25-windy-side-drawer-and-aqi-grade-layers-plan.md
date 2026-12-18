# Windy-Style Side-Out Layer Drawer & AQI-Grade Interactive Layers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the `MORE LAYERS` experience in `India.html` to match Windy.com's iconic **Side-by-Side Flyout Mega-Drawer** (opening directly adjacent to the right sidebar with Windy's exact visual category tile grid: *Weather Now*, *Wind*, *Temperature*, *Rain & Thunder*, *Clouds & Aviation*, *Waves & Sea*, *Air Quality*, *Drought & Warnings*), and upgrade **every single weather layer** to provide the **exact same AQI-grade interactive experience** (Dedicated Sidebar Control Panel with all related sub-parameters + 717-city Zoom-LOD numeric markers + smooth IDW canvas + animated particles + persistent bottom legend & 72h timeline).

**Architecture:**
1. **Side-by-Side Flyout Mega-Drawer (`#wlsWindySideDrawer`)**:
   - Positioned fixed immediately to the **left of `#weatherLayersSidebar`** (`right: 356px` on desktop, full-width overlay drawer on mobile) so the user keeps both the Priority Layers sidebar AND the full Categorized Visual Tile Grid open simultaneously — just like Windy.com!
   - Clicking `MORE LAYERS` toggles this side-out drawer open/closed; clicking any tile activates that layer and shows its dedicated control panel in the main sidebar.
2. **Windy-Exact 8-Category Visual Tile Grid**:
   - Organized into Windy's 8 visual sections with custom mini-gradient preview thumbnails, pin (`📌`) badges for Priority Layers, and active highlight rings.
3. **AQI-Grade Universal Layer Experience (`#wlsDynamicLayerSection` + `WeatherGridRenderer`)**:
   - Every layer clicked (e.g., *Wind*, *Temperature*, *Rain & Thunder*, *Clouds & Aviation*, *Waves & Sea*, *Drought & Warnings*) opens a dedicated **Layer Intelligence Panel** in the sidebar mirroring `#wlsAQISection`:
     - **Zoom-LOD City Markers** (using our 717-city database `data/india_all_cities_aqi.json` + interpolated grid values so Zoom < 5 shows compact numeric circles, Zoom 5 shows collision-free State pills, Zoom 6–7 shows Tier-1 cities, and Zoom 8+ shows all 717 cities with parameter values like `32°C`, `18 km/h`, `65%`, `1450 J/kg`!).
     - **Display Toggles**: `🏷️ Show Numbers (On/Off)` + `🌬️ Particles Animation (On/Off)` + `Visualization Mode (Both | Numbers | Pure Color)`.
     - **Related Sub-Parameters Grid**: Clicking *Wind* shows `10m Wind`, `Wind Gusts`, `80m Wind`, `100m Wind`, `Pressure (MSLP)`; clicking *Temperature* shows `Temp 2m`, `Dew Point`, `Humidity`, `Wet-Bulb`, `Heat Index`, `Solar`, `UV`; clicking *Drought* shows `Soil Moisture`, `Moisture Anomaly`, `ET₀`, `Fire Danger`.
     - **Persistent Bottom Floating Legend & 72h Timeline HUD** (`#wlsIntelBottomHud`).
4. **New Marine & Surface Parameters (`api/weather_intel_relay.php`)**:
   - Expand `action=grid` with `surface_pressure`, `wet_bulb_temperature_2m`, `cloud_cover`, `cloud_cover_mid`, `cloud_cover_high`, `snow_depth`.
   - Add `action=marine_grid` querying Open-Meteo Marine API (`marine-api.open-meteo.com`) for Bay of Bengal, Arabian Sea & Indian Ocean (`wave_height`, `swell_wave_height`, `wind_wave_height`, `sea_surface_temperature`).

**Tech Stack:** Vanilla JS, Leaflet.js 1.9.4, HTML5 Canvas 2D (IDW + Particles), Open-Meteo Forecast/Marine/Flood APIs, PHP 8.2 Disk Cache.

---

## Global Constraints

- **11 Priority Layers Untouched**: All existing Priority Layer cards remain in `.wls-priority-segment` unchanged.
- **Side-by-Side Drawer Placement**: Opens directly adjacent to `#weatherLayersSidebar` (`right: calc(var(--wls-width, 340px) + 16px)`), never covering the Priority Layers column.
- **Responsive Mobile Fallback**: On viewports `< 768px`, the drawer overlays cleanly as a full-height sheet with a `✕ Close` header.
- **Zero-Cost Data**: All new parameters (MSLP, Wet-Bulb, Cloud levels, Marine Waves/Swell/SST) sourced from free Open-Meteo APIs with 30-min PHP disk caching.

---

## Windy Category & Tile Mapping (All 8 Categories)

| Category | Visual Tiles Included | Related Sub-Parameters Shown When Clicked | Data Source |
| :--- | :--- | :--- | :--- |
| **1. Weather now & new layers** | Weather Radar*, Satellite*, Cyclone Tracker* | Shared Priority Controllers | IMD / Himawari-9 / DeepMind |
| **2. Wind** | Wind, Wind Gusts, Wind 80/100m, Pressure (MSLP) | `10m Wind`, `Wind Gusts`, `80m Wind`, `100m Wind`, `MSLP (hPa)` + Streamlines | Open-Meteo GFS/ECMWF |
| **3. Temperature** | Temperature, Dew Point, Humidity, Wet-Bulb, Solar Power, UV Index, Heat Index | `2m Temp`, `Dew Point`, `RH %`, `Wet-Bulb`, `Heat Index`, `Solar W/m²`, `UV` | Open-Meteo Biomet/Rad |
| **4. Rain, snow** | Rain & Thunder*, Rain Accumulation (QPF), Thunderstorms (CAPE), Freezing Altitude | `Hourly QPF`, `CAPE`, `Lifted Index`, `CIN`, `Freezing Level (m)` | Open-Meteo + Radar |
| **5. Clouds, aviation** | Clouds, High Clouds, Medium Clouds, Low Clouds, Fog, Visibility, CAPE Index | `Total Cloud %`, `High %`, `Mid %`, `Low %`, `Fog`, `Visibility (km)` | Open-Meteo Aviation |
| **6. Waves, sea** *(Indian Ocean)* | Waves, Swell, Wind Waves, Sea Temperature (SST) | `Wave Height (m)`, `Swell (m)`, `Wind Waves (m)`, `Sea Surface Temp (°C)` | Open-Meteo Marine API |
| **7. Air quality** | Air Quality (AQI)* | Opens `#wlsAQISection` with all 10 CAMS params + 717 cities | CPCB + CAMS *(Live)* |
| **8. Drought and warnings** | Drought Monitoring, Fire Danger, Weather Warnings*, Flood Discharge | `Soil Moisture %`, `ET₀`, `VPD / Fire Risk`, `GloFAS River m³/s` | Open-Meteo + GloFAS + IMD |

*(Items marked `*` wrap existing Priority engines via `ExistingEngineAdapter` — zero duplication!)*

---

## Implementation Tasks

### Task 1: Backend API Expansion (`api/weather_intel_relay.php`)
- [ ] **Step 1**: Add `surface_pressure`, `wet_bulb_temperature_2m`, `cloud_cover`, `cloud_cover_mid`, `cloud_cover_high` to `action=grid`.
- [ ] **Step 2**: Add `action=marine_grid` fetching Indian Ocean / Bay of Bengal / Arabian Sea grid (`0°N–24°N, 62°E–96°E`) from `https://marine-api.open-meteo.com/v1/marine` (`wave_height`, `swell_wave_height`, `wind_wave_height`, `sea_surface_temperature`) cached 60 min in `data/cache/intel_cache/india_marine_grid_v1.json`.

### Task 2: AQI-Grade Universal Layer Renderer (`js/weather_grid_renderer.js`)
- [ ] **Step 1**: Add `PARAM_SCALES` entries for all new parameters (`mslp`, `wet_bulb`, `cloud_tot`, `cloud_mid`, `cloud_high`, `wave_h`, `swell_h`, `wind_wave_h`, `sst`).
- [ ] **Step 2**: Add **717-City Zoom-LOD Numeric Markers** to `WeatherGridRenderer`!
  - Uses IDW interpolation from the 49-node GFS/ECMWF grid onto our 717 Indian cities (`WeatherXAQIEngine.citiesData` / `data/india_all_cities_aqi.json`), rendering Zoom-LOD colored numeric circles (`24°C`, `14 km/h`, `1012`, `68%`) with click popups — giving **every single layer the exact same interactive city-level richness as AQI**!
- [ ] **Step 3**: Add `toggleNumbers(show)` and `toggleParticles(show)` on `WeatherGridRenderer` + bottom HUD mini-buttons.

### Task 3: Windy-Style Side-Out Mega-Drawer & Dynamic Layer Panel (`India.html`, `js/weather_category_explorer.js`, `js/weather_layer_registry.js`)
- [ ] **Step 1**: Update `js/weather_layer_registry.js` with Windy's exact 8 categories, mini-preview gradient colors, and related sub-parameter groups.
- [ ] **Step 2**: Transform `#wlsMoreLayersPanel` into `#wlsWindySideDrawer` — a sleek side-by-side flyout drawer opening immediately to the left of `#weatherLayersSidebar` with Windy-style square/rounded visual tiles (`3–4` columns), search bar, `📌` pinned indicators, and `✕` close button.
- [ ] **Step 3**: Add `#wlsDynamicLayerSection` inside `#weatherLayersSidebar` (mirroring `#wlsAQISection`): whenever a user clicks any layer in the Windy drawer (e.g. *Wind*, *Temperature*, *Clouds*, *Waves*, *Drought*), the sidebar displays all related sub-parameters as interactive tiles, `🏷️ Show Numbers` / `🌬️ Particles` toggles, State Quick-Jump dropdown, Opacity slider, and Color Scale Legend!

### Task 4: Verification & Automated Tests
- [ ] **Step 1**: Verify `api/weather_intel_relay.php?action=marine_grid` and expanded `action=grid` return HTTP 200 with all new fields.
- [ ] **Step 2**: Verify `#wlsWindySideDrawer` renders outside the narrow sidebar width (side-by-side flyout) and `#wlsDynamicLayerSection` shows sub-parameters for clicked layers.
- [ ] **Step 3**: Run full regression test suite ensuring all 11 Priority Layers and AQI remain 100% functional.
