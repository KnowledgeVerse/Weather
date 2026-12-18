# 09. Layer Combination Studio (Multi-Layer Presets & Compatibility Engine)

## 1. Purpose
The **Layer Combination Studio** allows meteorologists and users to activate scientifically compatible multi-layer stacks in 1 click, with automatic **Z-index ordering**, **opacity balancing**, and **conflict resolution**.

---

## 2. Scientific Evaluation of Proposed Presets

| Preset | Included Layers | Compatibility & Z-Index Stack | Data & Time Sync Notes |
| :--- | :--- | :--- | :--- |
| **1. Severe Thunderstorm Analysis** | Satellite CTT (B13) + Radar Reflectivity + Lightning + CAPE + Wind Shear | `Z=200` CAPE Canvas (`0.45`) → `Z=300` Satellite (`0.55`) → `Z=400` Radar (`0.80`) → `Z=500` Lightning Vectors | CAPE/Shear use nearest hourly GFS run; Radar/Lightning use live 10m obs. |
| **2. Heavy Rainfall Analysis** | Radar + Rainfall Estimate + QPF + TPW + Vertical Velocity (Omega) | `Z=200` TPW Canvas (`0.50`) → `Z=300` QPF (`0.55`) → `Z=400` Radar/Rain (`0.85`) | Syncs QPF forecast hour to timeline scrubber. |
| **3. Hail Environment** | Radar + Hail Guidance (MESH) + Freezing Level + CAPE | `Z=200` CAPE (`0.45`) → `Z=300` Freezing Level Contours → `Z=450` Radar & Hail Cores | Highlights regions where CAPE > 1500 J/kg & Freezing Level < 4.5 km. |
| **4. Cyclone Monitoring** | Satellite + Radar + Wind Field (Streamlines) + MSLP + DeepMind Cyclone Track | `Z=200` Wind Canvas (`0.60`) → `Z=300` Satellite (`0.50`) → `Z=450` Particle Streamlines → `Z=600` Cyclone Track | Automatically disables conflicting standalone NWP rasters. |
| **5. Fog Monitoring** | Satellite (B13–B07) + Visibility + Low Cloud + Dew Point | `Z=200` Visibility Canvas (`0.65`) → `Z=300` Low Cloud (`0.45`) → `Z=450` Station Visibility | Optimized for Indo-Gangetic & Bihar winter radiation fog. |
| **6. Flood Analysis** | Rainfall + QPF + GloFAS River Discharge + Bihar River Basins | `Z=200` QPF (`0.50`) → `Z=350` Basin Polygons → `Z=500` GloFAS Discharge Stations | Shows river gauge discharge alongside upstream basin rainfall. |
| **7. Air Quality Analysis** | AQI Stations + PM2.5/PM10 Canvas + 10m Wind Particles + Boundary Layer Height | `Z=200` AQI IDW Canvas (`0.68`) → `Z=450` Wind Streamlines → `Z=550` City AQI Badges | Already partially live in `wls_aqi_engine.js`! |

---

## 3. Conflict & Opacity Rules
1. **Raster Stacking Guard**: Never allow more than **2 opaque raster canvas layers** simultaneously at `opacity > 0.65` (auto-dims background raster to `0.45`).
2. **Saved Custom Configurations**: Users can save their current active layer stack + opacities into `localStorage` (`swfc_custom_presets_v1`).
