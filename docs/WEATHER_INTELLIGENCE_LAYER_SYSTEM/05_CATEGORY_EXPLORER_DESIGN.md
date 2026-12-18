# 05. Category Explorer Design & Navigation Comparison

## 1. Comparison of 5 Navigation Approaches (Part 2 Requirement)

| Navigation Approach | Pros | Cons | Verdict for SWFC WeatherX |
| :--- | :--- | :--- | :--- |
| **1. Expandable Category Accordions** | Fits naturally inside `#weatherLayersSidebar` (`320–360px` width); preserves map visibility; works identically on mobile & desktop. | Requires scrolling if all 5 categories are expanded at once. | **RECOMMENDED (Primary)** — Best match for SWFC's existing compact sidebar! Auto-collapse other accordions when one opens. |
| **2. Category Tabs** | Fast switching between 5 categories. | 5 tabs (`Storm`, `Obs`, `Atmo`, `Env`, `AI`) wrap awkwardly on `320px` sidebar width. | Use as compact icon-filter chips above accordions, not heavy tabs. |
| **3. Sidebar Category Navigation** | Good for wide multi-column layouts. | Would require widening the sidebar and covering 40% of the map. | **Rejected** — Violates map-first principle. |
| **4. Full-Height Layer Explorer** | Plenty of room for descriptions & settings. | Covers the entire map while browsing; user cannot see layer changes live on map. | **Optional Modal** only for **Layer Combination Studio** presets. |
| **5. Search-First Layer Selection** | Fastest for power users who know parameter names (`CAPE`, `TPW`). | Poor discoverability for general users browsing categories. | **RECOMMENDED (Hybrid)** — Combine **Search Bar at top + Expandable Category Accordions below**. |

---

## 2. Final Recommended Hybrid Structure
Combine **Search-First Top Bar** + **Quick Filter Chips (`All | Active | ★ Fav | Presets`)** + **5 Expandable Category Accordions**:

1. **CATEGORY 01 — STORM & HAZARDS**
   - Lightning *(Shared Ref → Priority)*
   - TITAN Storm Objects *(Shared Ref → Priority)*
   - Hail Detection *(Shared Ref → Priority)*
   - Severe Weather Intelligence *(CAPE, CIN, LI, K-Index, Shear)*
   - Cyclone Intelligence *(Shared Ref → DeepMind + RSMC)*
   - Thunderstorm Analysis *(Composite Preset)*
2. **CATEGORY 02 — OBSERVATION**
   - Doppler Radar *(Shared Ref → Priority)*
   - Satellite Himawari-9 *(Shared Ref → Priority)*
   - Rainfall Observation *(Shared Ref → Priority)*
   - Wind Field *(10m/50m/80m/100m, Gusts, Streamlines)*
   - Fog & Visibility *(Visibility, Low Cloud, Night-Fog)*
   - Cloud Intelligence *(CTT, Cloud Height, Optical Thickness)*
   - Precipitation QPF & Accumulation *(1h/3h/6h/24h)*
3. **CATEGORY 03 — ATMOSPHERE**
   - Upper Air & Sounding *(Skew-T Log-P, LCL, LFC, Freezing Level)*
   - Atmospheric Moisture *(TPW, RH, Dew Point, Moisture Flux)*
   - Dynamic Atmosphere *(500hPa Geopotential, Omega, Vorticity)*
   *(Note: Atmospheric Instability merged with Severe Weather Intelligence to eliminate duplication!)*
4. **CATEGORY 04 — ENVIRONMENT**
   - Air Quality (AQI) *(Shared Ref → Priority + 10 CAMS Params)*
   - Flood Intelligence *(GloFAS River Discharge, Runoff, Bihar Basins)*
   - Soil & Drought *(Soil Moisture, Soil Temp, ET₀)*
   - Thermal Stress *(Heat Index, Wet Bulb, Heatwave/Cold Wave)*
   - Fire & Hotspots *(NASA FIRMS Active Fires, FRP)*
   - Solar & Radiation *(UV Index, Shortwave Radiation, Sunshine)*
5. **CATEGORY 05 — FORECAST & AI**
   - Numerical Weather Forecast *(Shared Ref → Priority)*
   - Ensemble Intelligence *(GEFS & ECMWF Probability / Spread)*
   - DeepMind WeatherLab AI *(Shared Ref → Priority)*
   - 3D Weather Explorer *(Shared Ref → Priority)*
   - Layer Combination Studio *(Multi-Layer Presets & Custom Combos)*
