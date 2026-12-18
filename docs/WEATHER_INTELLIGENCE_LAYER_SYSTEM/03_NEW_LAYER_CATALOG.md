# 03. New Layer Catalog & Scientific Feasibility Evaluation

Every proposed layer from Part 3 of the specification is evaluated below for real data availability, India/Bihar coverage, API access, and scientific validity.

---

## Category 01 — Storm & Hazards
| Layer | Parameters / Features | Verified Data Provider | Feasibility | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **Severe Weather Intelligence** | CAPE, CIN, Lifted Index, K-Index, Showalter, Total Totals, SRH, Wind Shear | **Open-Meteo GFS/ECMWF** (`cape`, `lifted_index`, `convective_inhibition`, pressure-level winds) | **Verified (100%)** | CAPE, CIN, LI, and multi-level wind shear are directly available via free Open-Meteo hourly/grid APIs. Showalter/Total Totals can be derived from 850/500 hPa T & Td. |
| **Cyclone Intelligence** | Tracks, Forecast Cone, Wind Radii, Central Pressure, Max Wind, Surge | **Existing DeepMind WeatherLab + JTWC / IMD RSMC** | **Verified (Partial Live)** | Existing `deepmindWeatherLabEngine.js` already provides 64-member tracks & 70% cones. Live JTWC/IMD bulletin parser can augment active storms. |
| **Thunderstorm Analysis** | Convective Initiation, Lightning Potential, Storm Development | **Composite: Existing IITM/ILDN + CAPE + Radar** | **Verified (100%)** | Best implemented as a **Preset / Composite** combining existing Lightning + Radar + CAPE, avoiding redundant standalone fetches. |

## Category 02 — Observation
| Layer | Parameters / Features | Verified Data Provider | Feasibility | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **Wind Field** | 10m/50m/80m/100m Wind, Gusts, Direction, Animated Streamlines | **Open-Meteo GFS / ICON** (`wind_speed_10m`, `80m`, `100m`, `wind_gusts_10m`) | **Verified (100%)** | Reuses `wls_aqi_engine.js` IDW canvas + animated particle streamlines! |
| **Fog & Visibility** | Visibility (m), Low Cloud Cover, Night-time Fog (B13–B07) | **Open-Meteo** (`visibility`, `cloud_cover_low`) + **Himawari B07/B13** | **Verified (100%)** | Critical for Bihar/IGP winter fog monitoring; both NWP visibility and satellite night-fog product are feasible. |
| **Cloud Intelligence** | Cloud Top Temp (CTT), Cloud Height, Optical Thickness, Motion Vectors | **Existing Himawari-9 B13/B11/B06** + **Open-Meteo** (`cloud_cover_high/mid/low`) | **Verified (100%)** | Reuses `himawariSatelliteEngine.js` B13 IR window + 3D thermal relief. |
| **Precipitation Intelligence** | 1h/3h/6h/24h Rainfall, Accumulation, QPF, Basin Rainfall | **Existing Radar SRI/PAC** + **Open-Meteo** (`precipitation`, `rain`, `showers`) | **Verified (100%)** | Combines live IMD Radar SRI/PAC with Open-Meteo QPF. |

## Category 03 — Atmosphere
| Layer | Parameters / Features | Verified Data Provider | Feasibility | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **Atmospheric Instability** | CAPE, CIN, LI, K-Index, Total Totals | **Open-Meteo GFS** (Surface + 850/700/500 hPa) | **Verified (100%)** | Merge UI with **Severe Weather Intelligence** to avoid duplicate CAPE/CIN layers. |
| **Upper Air** | Skew-T Log-P, T/Td/Wind Profile, LCL, LFC, EL, Freezing Level | **Open-Meteo Pressure Levels** (1000–100 hPa) + **Existing Sounding Viewer** | **Verified (100%)** | Point-click modal rendering interactive Skew-T diagram + `freezing_level_height` map layer. |
| **Atmospheric Moisture** | Total Precipitable Water (TPW), RH, Specific Humidity, Dew Point, Moisture Flux | **Open-Meteo** (`relative_humidity_2m`, `dew_point_2m`, `total_column_integrated_water_vapour`) | **Verified (100%)** | Fully supported via Open-Meteo GFS/ECMWF grids. |
| **Dynamic Atmosphere** | Vorticity, Divergence, Vertical Velocity (Omega), Geopotential Height | **Open-Meteo Pressure Levels** (`geopotential_height_500hPa`, `vertical_velocity_500hPa`, u/v winds) | **Verified (Partial)** | 500 hPa Geopotential Height & Omega are direct; Vorticity/Divergence are computed client/server-side via finite differences on the u/v grid. |

## Category 04 — Environment
| Layer | Parameters / Features | Verified Data Provider | Feasibility | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **Air Quality (AQI)** | CPCB AQI, PM2.5, PM10, NO₂, SO₂, O₃, CO, Dust, AOD | **Existing `wls_aqi_engine.js`** (CPCB + CAMS + 717 Cities) | **Live Now (100%)** | Already built and verified! Only NH₃ requires a future CPCB-station parser add-on. |
| **Flood Intelligence** | River Discharge, Runoff, River Basins, Flood Forecast | **Open-Meteo Flood API (GloFAS v4)** (`river_discharge`) | **Verified (100%)** | Free GloFAS 5km river discharge & 7-month forecast! Ideal for Ganga, Kosi, Gandak, Bagmati basins in Bihar. |
| **Soil & Drought** | Soil Moisture (0–28cm), Soil Temp, Evapotranspiration (ET₀), VPD | **Open-Meteo** (`soil_moisture_0_to_7cm`, `soil_temperature_0cm`, `et0_fao_evapotranspiration`) | **Verified (100%)** | Free, high-resolution agricultural & drought intelligence for Bihar/India. |
| **Thermal Stress** | Heat Index, Wet Bulb Temp, Apparent Temp, Heatwave/Cold Wave | **Open-Meteo** (`apparent_temperature`, `temperature_2m`, `wet_bulb_temperature_2m`) | **Verified (100%)** | Directly available in Open-Meteo; enables IMD Heatwave/Cold Wave thresholds. |
| **Fire & Hotspots** | Active Fire, Thermal Anomalies, FRP, Smoke Plume | **NASA FIRMS API** (VIIRS/MODIS) | **Conditional (Free Key)** | Requires free `MAP_KEY` from NASA FIRMS; 100% feasible once key is configured in PHP proxy. |
| **Solar & Radiation** | UV Index, Shortwave Radiation, Direct/Diffuse, Sunshine Duration | **Open-Meteo** (`uv_index`, `shortwave_radiation`, `sunshine_duration`) | **Verified (100%)** | 100% free and real-time. |

## Category 05 — Forecast & AI
| Layer | Parameters / Features | Verified Data Provider | Feasibility | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **Ensemble Intelligence** | GEFS, ECMWF Ensemble, Probability of Rain/Wind, Spread | **Open-Meteo Ensemble API** (`ensemble-api.open-meteo.com`) | **Verified (100%)** | Free access to GFS Ensemble (31 members) and ECMWF IFS Ensemble (51 members) for spread & probability! |
| **Advanced Weather Analysis** | Composite Severe/Heavy Rain/Hail/Fog/Cyclone | **Layer Combination Studio Presets** | **Verified (100%)** | Implemented via Preset Manager activating compatible existing & new layers. |
| **Layer Combination Studio** | Multi-layer presets, opacity profiles, z-index, saved configs | **Frontend State & Registry Engine** | **Verified (100%)** | Stores user presets in `localStorage` + built-in scientific presets. |
