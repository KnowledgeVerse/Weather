# Master Implementation Plan: Model Sounding Viewer & Interactive Skew-T Soundings Integration

> **Target Integration:** `India_Lightning.html`, `Bihar_Lightning.html`, `js/numericalModelForecastEngine.js`, and `api/model_forecast_relay.php`  
> **Reference System:** Tropical Tidbits GFS / ECMWF Model Analysis (`https://www.tropicaltidbits.com/analysis/models/?model=gfs&region=india&pkg=mslp_pcpn&runtime=2026111700&fh=6`)  
> **Key Capabilities:** Map Crosshair Pointer (`+`), Point-and-Click / Area-Drag Sounding Selection, Dedicated "Model Sounding Viewer" Modal (Skew-T Log-P, Hodograph, CAPE/CIN/SRH Parameters, Forecast Hour Stepper, Run Selector).  
> **Status:** Pending User Review & Approval  

---

## 1. Deep Architecture & Workflow Analysis (Tropical Tidbits Analysis)

Tropical Tidbits ke live network aur frontend source code ke deep reverse-engineering se spasht hua ki **Model Sounding Viewer** nimnlikhit do-tarfa (2-tier) architecture par kaam karta hai:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        TROPICAL TIDBITS SOUNDING MECHANISM                             │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 1. MAP SELECTION (User Interaction):                                                   │
│    • Cursor: Changes to precision crosshair (+) on forecast map.                      │
│    • Point Click: Single click captures { lat: 20.50, lon: 85.00 }.                   │
│    • Area Drag: Click & Drag creates a red bounding box (<div id="drag-sounding-box">) │
│      and captures domain: [lon1, lon2, lat1, lat2] (e.g., [82.81, 85.61, 19.05, 21.44])│
│                                                                                        │
│ 2. QUERY ENDPOINT (HTTP GET Snippet):                                                  │
│    • URL: /analysis/models/sounding/?model=gfs&runtime=2026111700&fh=6                 │
│           &domain=82.81,85.61,19.05,21.44&stationID=&tc=&mode=                         │
│    • Returns HTML payload containing the dynamically generated image URL:              │
│      <img id="sounding-image"                                                          │
│           src="/analysis/models/sounding/images/gfs_..._82.81E,85.61E,19.05N,21.44N.png">│
│                                                                                        │
│ 3. SOUNDING DIAGRAM CONTENTS (Image 2 Analysis):                                       │
│    • Primary Skew-T Log-P Plot: 100 hPa to 1000 hPa isobaric levels.                  │
│    • Temperature (Red) & Dewpoint (Green) lapse rate curves.                           │
│    • Wetbulb curve (Blue) & DGZ (Dendritic Growth Zone, -12°C to -18°C).               │
│    • Wind Barbs: Vertical wind shear profile.                                          │
│    • Hodograph (Top Right): Wind direction & speed (kt) up to 10+ km height.           │
│    • Convective Metrics Table: SRH (0-1km, 0-3km), SBCAPE, MLCAPE, MUCAPE, SBCIN,     │
│      MLCIN, DCAPE, Bulk Wind Shear (200-850mb), RH (300-850mb), PWAT (Precip. Water).  │
│    • Locator Inset Map: High-contrast Indian subcontinent thumbnail highlighting the   │
│      exact probed red box.                                                             │
│    • Equivalent Potential Temperature (θe) profile (Bottom Right).                     │
│                                                                                        │
│ 4. "MODEL SOUNDING VIEWER" MODAL DIALOG (Image 3 Analysis):                            │
│    • Floating Modal Window with dark background.                                       │
│    • Header: "Model Sounding Viewer" with Close [X] button.                            │
│    • Subheader: "Save or modify the link to this sounding" & [Save/Download Image].   │
│    • Interactive Bottom Control Toolbar:                                               │
│      [ Model Dropdown: ECMWF / GFS ]                                                   │
│      [ Run Dropdown: 00z / 06z / 12z / 18z Cycle ]                                     │
│      [ Hour Stepper: ◀ F066 ▶ ]                                                        │
│      [ Domain Coordinates Input: lon1, lon2, lat1, lat2 ]                              │
│      [ Submit / Refresh Button ]                                                       │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Proposed Architecture & Feature Comparison

| Criteria | Option 1: Native High-Performance NWP Sounding Viewer (Recommended) | Option 2: Iframe Embed of Tropical Tidbits | Option 3: External Popup Window |
| :--- | :--- | :--- | :--- |
| **User Experience** | **Seamless In-App Experience:** Sleek dark modal dialog, smooth animations, zero redirection | Blocked by `X-Frame-Options: SAMEORIGIN` / CSP | Opens new browser tab, disrupts dashboard |
| **Map Interactivity** | **Leaflet Native Crosshair:** Point click & box drag directly on India/Bihar Live Map | None (separate page interaction) | None |
| **Performance & Caching**| **Disk-Cached Relay:** Sounding PNGs cached in `data/model_cache/soundings/` (< 150ms load) | Heavy full page load with ads | Dependent on external network |
| **Branding & Cleanliness**| **Pure SWFC Clean UI:** Ads-free, clean meteorological layout matching IMD/NOAA standards | External banner ads & clutter | External banner ads |
| **Recommendation** | **Rank 1 (Option 1 - Best Standards as per AGENTS.md)** | Non-functional | Suboptimal |

---

## 3. Technical Specifications (Option 1 - Recommended)

```mermaid
sequenceDiagram
    autonumber
    actor User as Meteorologist / Forecaster
    participant UI as Leaflet Map & Forecast HUD
    participant Engine as NumericalModelEngine (JS)
    participant Relay as api/model_forecast_relay.php
    participant TT as Tropical Tidbits Model Service

    User->>UI: Toggle "Forecast (GFS/ECMWF)" in Priority Layers
    UI->>Engine: Activate Sounding Crosshair Mode
    Note over UI: Mouse pointer switches to Crosshair (+)<br/>Hover displays live Lat/Lon coordinates
    User->>UI: Click on Map Point or Drag Area Rectangle
    UI->>Engine: onMapSoundingTrigger(bounds or lat/lon)
    Engine->>UI: Open "Model Sounding Viewer" Modal (Show Spinner)
    Engine->>Relay: GET api/model_forecast_relay.php?action=sounding&model=gfs&runtime=...&fh=6&lat=...&lon=...
    alt Cached on Disk
        Relay-->>Engine: Serve cached Sounding Image (<100ms)
    else Live Query
        Relay->>TT: Query /analysis/models/sounding/?model=gfs...
        TT-->>Relay: HTML snippet with image src
        Relay->>TT: Fetch & Cache Sounding PNG
        Relay-->>Engine: Return local cached URL & Convective Meta
    end
    Engine->>UI: Render High-Res Skew-T, Hodograph & Convective Parameters
    User->>UI: Step Forecast Hour [ ◀ F12 ▶ ] or Switch Model [ ECMWF ]
    UI->>Engine: updateSoundingView() (Instant frame transition)
```

---

## 4. Key Components to Implement

### 4.1. Backend Relay Extension (`api/model_forecast_relay.php`)
Add a dedicated `action === 'sounding'` handler:
- Accepts: `model` (`gfs`, `ecmwf`), `runtime`, `fh`, `lat`, `lon`, `domain` (`lon1,lon2,lat1,lat2`).
- Cache directory: `data/model_cache/soundings/{model}/{runtime}/`.
- Connects to Tropical Tidbits with required headers (`Referer`, `User-Agent`).
- Downloads and caches the sounding PNG locally.
- Returns JSON payload with the local cached image URL and metadata.

### 4.2. Map Interaction & Crosshair Mode (`js/numericalModelForecastEngine.js`)
- **Crosshair Activation:** When the `Forecast` layer is active, the cursor on the Leaflet map and Synoptic HUD becomes `crosshair`.
- **Coordinate Tooltip HUD:** Floating pill near mouse showing current `Lat, Lon` coordinates.
- **Selection Mechanics:**
  - **Single Click:** Captures clicked coordinate and generates Point Sounding.
  - **Click & Drag (Box Selection):** Draws a sleek semi-transparent red box (`rgba(239, 68, 68, 0.25)`) with dashed red border (`#ef4444`). On release, triggers Area-Average Sounding.

### 4.3. "Model Sounding Viewer" Modal Dialog (`#modelSoundingModal`)
An ultra-modern, responsive modal dialog designed with dark glassmorphism:
- **Header:**
  - Title: `⚡ Model Sounding Viewer` (with pulsing radar badge).
  - Sub-actions: `Save / Download Image` (PNG export) & `Close` (Esc or [X]).
- **Body Area:**
  - Centered high-resolution Sounding Image (Skew-T, Hodograph, CAPE/CIN table, locator thumbnail).
  - Smooth loading spinner & error fallback message.
  - Quick-zoom & pan buttons for deep thermodynamic analysis.
- **Interactive Control Footer (Matching Image 3):**
  - **Model Dropdown:** `GFS (NOAA 0.25°)` | `ECMWF (0.4° High-Res)`.
  - **Run Dropdown:** Automatically populates available synoptic runs (`00z`, `06z`, `12z`, `18z`).
  - **Hour Stepper:** `[ ◀ ]` Current Hour Badge (e.g. `F066 · +66h`) `[ ▶ ]`.
  - **Domain Coordinates Box:** Editable inputs for `lon1, lon2, lat1, lat2` or `lat, lon`.
  - **Submit Button:** `[ Apply / Refresh Sounding ]`.

### 4.4. Priority Layers Integration
- In the top-right **"Priority Layers"** panel (`#wlsCardModelForecast`):
  - Add a quick action button: `[ 🎯 Point-and-Click Sounding: ON/OFF ]`.
  - Provides instant user feedback and quick access to sounding inspection.

---

## 5. Step-by-Step Implementation Workflows

```
┌────────────────────────────────────────────────────────────────────────┐
│                        EXECUTION ROADMAP                               │
├────────────────────────────────────────────────────────────────────────┤
│ Step 1: Extend api/model_forecast_relay.php with action=sounding       │
│         and disk caching under data/model_cache/soundings/             │
│ Step 2: Build HTML & CSS for #modelSoundingModal Dialog in             │
│         js/numericalModelForecastEngine.js & India_Lightning.html       │
│ Step 3: Implement Point Click & Box Drag Selection on Leaflet Map     │
│         with crosshair cursor and dynamic red selection rectangle      │
│ Step 4: Wire up the bottom toolbar controls (Model, Run, Hour, Domain) │
│         for seamless frame stepping and model switching                │
│ Step 5: Mirror and sync all functionality to Bihar_Lightning.html       │
│ Step 6: Verify end-to-end with live GFS and ECMWF soundings             │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Verification & Quality Assurance Checklist

- [ ] **Crosshair Cursor Verification:** Confirm mouse cursor switches to `+` when Forecast mode / Sounding probe is active.
- [ ] **Point Sounding Test:** Click anywhere in India (e.g. Odisha, Bihar, Bay of Bengal); verify modal opens with exact Skew-T diagram for that coordinate.
- [ ] **Area-Average Sounding Test:** Drag a rectangle across a storm cell; verify locator thumbnail shows the red box and calculates area-averaged thermodynamic parameters.
- [ ] **Hour Stepper Test:** Click `[ ▶ ]` to step from F06 to F12, F18, F24...; verify sounding updates smoothly without modal closing.
- [ ] **Model Switch Test:** Switch between GFS and ECMWF; verify respective sounding profiles load correctly.
- [ ] **Download Image Test:** Verify `Save / Download Image` saves the high-resolution sounding PNG directly to user's computer.
- [ ] **Cross-Page Parity:** Verify complete functionality on both `India_Lightning.html` and `Bihar_Lightning.html`.

