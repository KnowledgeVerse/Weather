# Google DeepMind WeatherLab UI/UX & Engine Implementation Plan

> **Goal:** Reconstruct the complete, pixel-accurate Google DeepMind WeatherLab (`https://deepmind.google.com/science/weatherlab`) interface and multi-model forecasting engine in `India_Lightning.html` and `Bihar_Lightning.html`.  
> **Key Capabilities:** Floating Left "Controls" Drawer, Floating Right Cyclone Inspector HUD ("IN-FA" style with Max Wind Speed, Intensity Distribution, and MSLP charts), Bottom Floating Capsule Timeline Player with step beads and loop, and "Init time" modal dialogue.

---

## 📸 1. Detailed Analysis of User Uploaded Screenshots

Based on the uploaded screenshots (`media_1793854784579_1a4ec8e2.jpg` and `media_1793854971102_fa8736a6.jpg`), Google Weather Lab features a distinct, ultra-modern dark meteorologist workspace with 4 core architectural components:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│  🌐 Google Weather Lab [Experimental]                       [⤢] [🔗] [⬇] [ⓘ] [💬]     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│  ┌──────────────┐                                                    ┌──────────────┐  │
│  │ Controls  [✕]│                                                    │ ← IN-FA [Live]│  │
│  ├──────────────┤                   🗺️ MAP CANVAS                    ├──────────────┤  │
│  │ 🌧️ Weather 🔘│                                                    │ Dates: ...   │  │
│  │  • Model:    │           • MetNet Precipitation Radar             │ ☑Mean ☑Ens ☑Sp│  │
│  │    WeatherNext3          • Multi-Model Spaghetti Tracks           │ 📈 Wind Speed│  │
│  │    MetNet        │       • 70% Confidence Uncertainty Cone        │   [Cat 1-5]  │  │
│  │  • Layers:   │           • Cyclone Eye Glyphs (L)                 │ 📊 Intensity │  │
│  │    Precip    │                                                    │ 📉 MSLP hPa  │  │
│  │ 🌀 Cyclones🔘│                                                    └──────────────┘  │
│  │  ☑ Observed  │                                                                      │
│  │  ☑ WN Cyclones                                                                      │
│  │  ☑ ECMWF ENS │                                                                      │
│  │  ☑ ECMWF HRES│                                                                      │
│  └──────────────┘                                                                      │
│                                                                                        │
│                               ┌─────────────────────────────┐         ┌──────────────┐ │
│                               │ [▶] ──⚪────────── [15m▶] [🔁]│         │ 🌀 💧 [Color]│ │
│  [Lat, Lon]                   │  📅  ◀ Init. 00:00 UTC ▶ ⏭  │         └──────────────┘ │
│                               └─────────────────────────────┘                          │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Component Breakdown:

#### 1. Left Drawer: "Controls" Panel
- **Weather Section (Toggleable Switch):**
  - Radio group for Foundation Models:
    - `WeatherNext 3` (Primary Global 0.25°)
    - `MetNet Global` (High-frequency nowcasting)
    - `Other models` (collapsible dropdown): `WeatherNext 2`
  - Atmospheric Layers:
    - `Precipitation Rate` (with dynamic colormap scale)
    - `10m Wind Speed & Streamlines`
    - `2m Surface Temperature`
- **Cyclones Section (Toggleable Switch):**
  - Model Selection Checklist with colored identification swatches, operational status badges, and warning badges:
    - `Observed` (Grey swatch, Warning icon, Checkbox)
    - `WeatherNext Cyclones` (Blue swatch `#2563eb`, Checkbox)
    - `WeatherNext Cyclones: All models` (Accordion):
      - `WN3 r0` (Cyan `#06b6d4`, `[Experimental]`, Checkbox)
      - `WN2 r2` (Green `#10b981`, `[Operational]`, Warning icon, Checkbox)
      - `WN2 r1` (Light Blue `#38bdf8`, `[Operational]`, Warning icon, Checkbox)
    - `Other models` (Accordion):
      - `ECMWF ENS` (Red `#ef4444`, `[Operational]`, Warning icon, Checkbox)
      - `ECMWF HRES` (Yellow `#eab308`, `[Operational]`, Warning icon, Checkbox)

#### 2. Right Drawer: Storm Inspector HUD ("IN-FA" / Active Storm Telemetry)
- **Header:** Back arrow `←`, Storm Name e.g. `IN-FA` / `Cyclone SHAKTI (02B)`, Live badge `🔴 Live`, Pop-out `⤢`, Close `✕`.
- **Date Range Indicator:** e.g. `Dates: Wed 04 Nov, 2026 - Sat 07 Nov, 2026`.
- **Ensemble Control Toggles:** `[✓] Mean` `[✓] Ensemble` `[✓] Spread`.
- **Chart 1: Max Wind Speed (kt):**
  - Time-series chart with Saffir-Simpson / IMD thresholds (`Cat 5`, `Cat 4`, `Cat 3`, `Cat 2`, `Cat 1`, `TS`).
  - Shaded probability spread envelopes (blue and orange bands).
  - Multi-ensemble trajectory spaghetti curves.
  - Active vertical cursor line synchronized with the bottom playback timeline.
- **Model Comparison Selector:** Dropdown (e.g. `ECMWF ENS ▾`, `WeatherNext Cyclones ▾`, `NOAA GFS ▾`).
- **Chart 2: Intensity Distribution:**
  - Area chart displaying member distribution over time.
- **Chart 3: Sea Level Pressure (hPa):**
  - Minimum central pressure drop curves over time with Mean, Ensemble, Spread toggles.

#### 3. Bottom Center: Floating Capsule Player & Timeline Controller
- **Main Bar:**
  - Play / Pause button `[▶ / ⏸]`.
  - Micro-bead timeline scrubber track with draggable thumb.
  - Step buttons: `[◀ 15m]` (or `[◀ 6h]`), live forecast timestamp e.g. `Thu 5 Nov 2026, 10:45 UTC` (with local IST conversion), `[15m ▶]`.
  - Loop animation toggle button `[🔁]`.
- **Sub-Bar (Init Cycle Controller):**
  - Calendar icon `📅` (opens the "Init time" modal dialogue).
  - Previous cycle step `◀`.
  - Clickable Init label: `Init. Thu 5 Nov 2026, 00:15 UTC`.
  - Next cycle step `▶`.
  - Jump to latest / live cycle `⏭`.

#### 4. "Init time" Modal Dialogue (Image 2)
- Clean dark modal centered over the view:
  - Header: `Init time`
  - Input 1: `Date` field with box `YYYY-MM-DD` and `[📅]` calendar icon.
  - Input 2: `Time (UTC)` field with box `HH:MM` and `[🕒]` clock icon.
  - Action Buttons: `Cancel` (flat text) and `Confirm` (pill blue button `#1a73e8`).

---

## 🗂️ 2. Architectural Design & File Structure

```
d:\Lal Kamal Project\SWFC\Lightning\
├── api\
│   └── deepmind_weather_relay.php       # Backend model cycle manager, cyclone feeds & grid synthesizer
├── js\
│   ├── deepmindWeatherLabEngine.js     # Master WebGL/Canvas visualizer, cyclone spaghetti, particle streamlines
│   ├── deepmindWeatherLabUI.js         # Dedicated UI controller for Left Controls, Right HUD & Bottom Player
│   └── activeLayersMetricsPanel.js     # Left-side multi-layer telemetry integration
├── css\
│   └── deepmindWeatherLab.css          # Pixel-accurate Google Weather Lab styling
├── India_Lightning.html                 # Updated to include WeatherLab workspace (India focus)
└── Bihar_Lightning.html                 # Updated to include WeatherLab workspace (Bihar 38-district focus)
```

---

## 📋 3. Step-by-Step Task Breakdown

### Phase 1: CSS & Design System (`css/deepmindWeatherLab.css`)
- [ ] **Task 1.1:** Build Google Weather Lab dark theme variables (`--gwl-bg: #131314`, `--gwl-surface: #1e1f20`, `--gwl-blue: #1a73e8`, `--gwl-text: #e3e3e3`).
- [ ] **Task 1.2:** Style the Left Floating "Controls" Drawer with custom toggles, accordion groups, radio buttons, and model swatches.
- [ ] **Task 1.3:** Style the Right Floating Cyclone Inspector HUD with tab controls, dark chart canvas containers, and threshold badges.
- [ ] **Task 1.4:** Style the Bottom Floating Capsule Player with timeline scrubber beads, step arrows, and sub-bar cycle controls.
- [ ] **Task 1.5:** Style the "Init time" modal dialogue with Google Material-style inputs, date/time pickers, and confirm button.

### Phase 2: Backend API Enhancement (`api/deepmind_weather_relay.php`)
- [ ] **Task 2.1:** Expand `action=meta` to return all models matching the screenshot:
  - `weathernext3`, `metnet_global`, `weathernext2`
  - `observed`, `wn3_r0` (Experimental), `wn2_r2` (Operational), `wn2_r1` (Operational), `ecmwf_ens`, `ecmwf_hres`
- [ ] **Task 2.2:** Expand `action=cyclones` to return complete time-series curves for:
  - `wind_speed_series` (Mean, 64 Ensemble members, Spread min/max, Cat 1-5 markers)
  - `intensity_distribution_series` (Member distribution over forecast hours)
  - `mslp_series` (Pressure drop curves for Mean, Ensemble, Spread)
- [ ] **Task 2.3:** Implement `action=set_init_time` to allow historical and recent cycle selection via the `Init time` dialog (`YYYY-MM-DD` and `HH:MM UTC`).

### Phase 3: WeatherLab UI Controller (`js/deepmindWeatherLabUI.js`)
- [ ] **Task 3.1:** Construct the Left "Controls" drawer DOM with two master sections: `Weather` and `Cyclones`.
- [ ] **Task 3.2:** Construct the Right Cyclone Inspector HUD with interactive SVG/Canvas charts for:
  1. `Max Wind Speed (kt)` with Cat 1-5 lines & synchronized vertical scrub cursor.
  2. `Intensity Distribution` area chart.
  3. `Sea Level Pressure (hPa)` curve.
- [ ] **Task 3.3:** Construct the Bottom Floating Capsule Player with Play/Pause, step beads, time indicator, loop button, and cycle sub-bar.
- [ ] **Task 3.4:** Construct the "Init time" modal dialogue with live Date & Time picker and Confirm/Cancel handlers.
- [ ] **Task 3.5:** Wire click events: clicking any cyclone vortex glyph `(L)` on the map smoothly opens the Right Inspector HUD populated with that storm's telemetry.

### Phase 4: Core Engine Synchronization (`js/deepmindWeatherLabEngine.js`)
- [ ] **Task 4.1:** Render multi-model spaghetti tracks simultaneously based on checked models in the Controls drawer:
  - Blue tracks for `WeatherNext Cyclones`
  - Cyan tracks for `WN3 r0`
  - Green tracks for `WN2 r2`
  - Red tracks for `ECMWF ENS`
  - Yellow track for `ECMWF HRES`
  - Grey track with warning icon for `Observed`
- [ ] **Task 4.2:** Render 70% Confidence Cone of Uncertainty with translucent gradient.
- [ ] **Task 4.3:** Render MetNet radar-style precipitation contours on the Leaflet map canvas.
- [ ] **Task 4.4:** Synchronize time scrub cursor across:
  - Map cyclone eye positions
  - Wind particle streamlines
  - Right HUD charts vertical time cursor line

### Phase 5: India & Bihar Integration
- [ ] **Task 5.1:** Update `India_Lightning.html`:
  - Replace legacy sidebar forecast buttons with the new WeatherLab workspace when DeepMind mode is active.
  - Set default geographic center to Indian Subcontinent (`[20.5, 84.5]`, zoom 5).
  - Target Bay of Bengal & Arabian Sea tropical systems.
- [ ] **Task 5.2:** Update `Bihar_Lightning.html`:
  - Integrate matching WeatherLab Controls, Player, and Inspector.
  - Set default geographic center to Bihar (`[25.65, 85.5]`, zoom 8).
  - Adapt storm inspector to display Bihar remnant track approach and localized MetNet convective rainfall nowcasting.

---

## 🧪 4. Verification & Testing Protocol

1. **Controls Drawer Test:** Toggle Weather and Cyclones sections; verify radio selection of WeatherNext 3 vs MetNet Global; check and uncheck individual model swatches (ECMWF, WN2, WN3).
2. **Storm Inspector Test:** Click cyclone center icon `(L)` on map; confirm Right Inspector HUD opens with storm name (`IN-FA` / `SHAKTI`), wind speed graph with Cat 1-5 levels, intensity distribution, and MSLP graph.
3. **Player Bar Test:** Press Play `▶`; verify smooth animation across forecast steps; test `◀ 15m` and `15m ▶` step buttons; test loop toggle.
4. **Init Time Modal Test:** Click `📅` calendar icon on bottom sub-bar; confirm "Init time" dialog appears; select custom date and UTC hour; press Confirm; verify data reloads for selected cycle.
5. **Cross-Page Verification:** Test on `http://localhost:8080/India_Lightning.html?deepmind=1` and `http://localhost:8080/Bihar_Lightning.html?deepmind=1`.

