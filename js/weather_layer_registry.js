/**
 * js/weather_layer_registry.js
 * SWFC WeatherX — Central Declarative Layer Registry
 * Maps Windy's 8 Categories, all 11 Existing Priority Layers (via Shared Adapters - zero duplication),
 * all Marine & Atmospheric Grid Layers, and 7 Combination Studio Presets.
 */

(function (window) {
  'use strict';

  var CATEGORIES = [
    { id: 'weather_now',      name: 'Weather now & new layers', icon: 'fa-satellite-dish', emoji: '🛰️', color: '#38bdf8' },
    { id: 'wind',             name: 'Wind',                     icon: 'fa-wind',           emoji: '🍃', color: '#22d3ee' },
    { id: 'temperature',      name: 'Temperature',              icon: 'fa-temperature-high', emoji: '🌡️', color: '#f97316' },
    { id: 'rain_snow',        name: 'Rain, snow',               icon: 'fa-cloud-showers-heavy', emoji: '💧', color: '#3b82f6' },
    { id: 'clouds_aviation',  name: 'Clouds, aviation',         icon: 'fa-cloud',          emoji: '✈️', color: '#94a3b8' },
    { id: 'waves_sea',        name: 'Waves, sea',               icon: 'fa-water',          emoji: '🚢', color: '#06b6d4' },
    { id: 'air_quality',      name: 'Air quality',              icon: 'fa-leaf',           emoji: '🍂', color: '#10b981' },
    { id: 'drought_warnings', name: 'Drought and warnings',      icon: 'fa-triangle-exclamation', emoji: '⚠️', color: '#eab308' }
  ];

  var LAYERS = [
    // ════════════════════════════════════════════════════════
    // 1. WEATHER NOW & NEW LAYERS 🛰️
    // ════════════════════════════════════════════════════════
    {
      id: 'radar', name: 'Weather radar', category: 'weather_now', isPriority: true,
      priorityToggleId: 'wlsToggleRadar', icon: 'fa-satellite-dish', accentColor: '#0ea5e9',
      provider: 'IMD DWR Network', dataType: 'observation', availability: 'live',
      description: 'Live 250km DWR station scans (MAX-Z, SRI, PPZ, Velocity) & 3-hr loops.',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'satellite', name: 'Satellite', category: 'weather_now', isPriority: true,
      priorityToggleId: 'wlsToggleSatellite', icon: 'fa-satellite', accentColor: '#38bdf8',
      provider: 'JMA Himawari-9 / IMD NOVA', dataType: 'observation', availability: 'live',
      description: 'Real-time GeoTIFF spectral bands B01–B16 (Visible, WV, Clean IR, Cloud Phase).',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'deepmind', name: 'Hurricane tracker', category: 'weather_now', isPriority: true,
      priorityToggleId: 'wlsToggleDeepMind', icon: 'fa-hurricane', accentColor: '#a855f7',
      provider: 'Google DeepMind WeatherNext', dataType: 'numerical_forecast', availability: 'live',
      description: 'AI cyclone tracks, 64-member spaghetti ensembles, and 70% uncertainty cones.',
      badge: '4 active', adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'lightning', name: 'Lightning strikes', category: 'weather_now', isPriority: true,
      priorityToggleId: 'wlsToggleLightning', icon: 'fa-bolt', accentColor: '#facc15',
      provider: 'IITM / ILDN Live Network', dataType: 'observation', availability: 'live',
      description: 'Real-time cloud-to-ground & intra-cloud lightning strikes with kA intensity.',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'titan', name: 'TITAN Storms', category: 'weather_now', isPriority: true,
      priorityToggleId: 'wlsToggleTitan', icon: 'fa-crosshairs', accentColor: '#f43f5e',
      provider: 'IMD DWR TITAN Engine', dataType: 'observation', availability: 'live',
      description: 'Convective storm cell centroids, severity tracking, and extrapolated motion tracks.',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'rainfall', name: 'IMD Rainfall Estimate', category: 'weather_now', isPriority: true,
      priorityToggleId: 'wlsToggleRainfall', icon: 'fa-cloud-showers-heavy', accentColor: '#3b82f6',
      provider: 'IMD DWR SRI / PAC', dataType: 'observation', availability: 'live',
      description: 'Instantaneous surface rain intensity (mm/h) from IMD Doppler radar composite.',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'explorer_3d', name: '3D Explorer', category: 'weather_now', isPriority: true,
      priorityToggleId: null, icon: 'fa-cube', accentColor: '#38bdf8',
      provider: 'SWFC Three.js Volumetric Engine', dataType: 'derived', availability: 'live',
      description: 'Interactive 3D volume inspection of satellite thermal relief & radar echoes.',
      adapter: 'ExistingEngineAdapter'
    },

    // ════════════════════════════════════════════════════════
    // 2. WIND 🍃
    // ════════════════════════════════════════════════════════
    {
      id: 'wind_field', name: 'Wind', category: 'wind', isPriority: true,
      priorityToggleId: 'wlsToggleWind', priorityCardId: 'wlsCardWind',
      icon: 'fa-wind', accentColor: '#22d3ee',
      provider: 'Open-Meteo GFS / ECMWF', dataType: 'numerical_forecast', availability: 'live',
      description: 'Multi-level wind speed (10m, 80m, 100m) and animated streamlines across India.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'wind_10m', unit: 'km/h',
      parameters: [
        { id: 'wind_10m', label: '10m Wind', unit: 'km/h' },
        { id: 'wind_80m', label: '80m Wind', unit: 'km/h' },
        { id: 'wind_100m', label: '100m Wind', unit: 'km/h' },
        { id: 'gust_10m', label: 'Wind Gusts', unit: 'km/h' },
        { id: 'mslp', label: 'Surface Pressure', unit: 'hPa' }
      ]
    },
    {
      id: 'wind_gusts', name: 'Wind gusts', category: 'wind', isPriority: false,
      icon: 'fa-flag', accentColor: '#38bdf8',
      provider: 'Open-Meteo GFS Gusts', dataType: 'numerical_forecast', availability: 'live',
      description: 'Peak surface wind gusts at 10m height.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'gust_10m', unit: 'km/h',
      parameters: [
        { id: 'gust_10m', label: 'Wind Gusts', unit: 'km/h' },
        { id: 'wind_10m', label: '10m Wind', unit: 'km/h' }
      ]
    },
    {
      id: 'wind_accum', name: 'Wind accumulation', category: 'wind', isPriority: false,
      icon: 'fa-compass', accentColor: '#0ea5e9',
      provider: 'Open-Meteo Integrated Wind', dataType: 'numerical_forecast', availability: 'live',
      description: 'Integrated multi-level kinetic wind energy accumulation.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'wind_100m', unit: 'km/h',
      parameters: [
        { id: 'wind_100m', label: '100m Jet Wind', unit: 'km/h' },
        { id: 'wind_80m', label: '80m Wind', unit: 'km/h' }
      ]
    },
    {
      id: 'pressure', name: 'Pressure', category: 'wind', isPriority: false,
      icon: 'fa-gauge-high', accentColor: '#a855f7',
      provider: 'Open-Meteo MSLP', dataType: 'numerical_forecast', availability: 'live',
      description: 'Mean Sea Level Pressure (MSLP) and synoptic barometric isobars.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'mslp', unit: 'hPa',
      parameters: [
        { id: 'mslp', label: 'MSLP Pressure', unit: 'hPa' },
        { id: 'z500', label: '500 hPa Height', unit: 'gpm' }
      ]
    },

    // ════════════════════════════════════════════════════════
    // 3. TEMPERATURE 🌡️
    // ════════════════════════════════════════════════════════
    {
      id: 'temperature', name: 'Temperature', category: 'temperature', isPriority: true,
      priorityToggleId: 'wlsToggleTemperature', priorityCardId: 'wlsCardTemperature',
      icon: 'fa-temperature-half', accentColor: '#f97316',
      provider: 'Open-Meteo 2m Screen Level', dataType: 'numerical_forecast', availability: 'live',
      description: '2m Ambient Air Temperature across 717 Indian cities with heat contours.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'temp_2m', unit: '°C',
      parameters: [
        { id: 'temp_2m', label: '2m Air Temp', unit: '°C' },
        { id: 'dew_2m', label: 'Dew Point', unit: '°C' },
        { id: 'rh_2m', label: 'Relative Humidity', unit: '%' },
        { id: 'wet_bulb', label: 'Wet-Bulb Temp', unit: '°C' },
        { id: 'heat_idx', label: 'Heat Index', unit: '°C' }
      ]
    },
    {
      id: 'dew_point', name: 'Dew point', category: 'temperature', isPriority: false,
      icon: 'fa-droplet-degree', accentColor: '#38bdf8',
      provider: 'Open-Meteo Moisture', dataType: 'numerical_forecast', availability: 'live',
      description: 'Surface dew point temperature indicating moisture saturation.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'dew_2m', unit: '°C',
      parameters: [
        { id: 'dew_2m', label: 'Dew Point', unit: '°C' },
        { id: 'rh_2m', label: 'Relative Humidity', unit: '%' }
      ]
    },
    {
      id: 'humidity', name: 'Humidity', category: 'temperature', isPriority: false,
      icon: 'fa-water', accentColor: '#06b6d4',
      provider: 'Open-Meteo Relative Humidity', dataType: 'numerical_forecast', availability: 'live',
      description: 'Surface Relative Humidity (%) with full city LOD interpolation.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'rh_2m', unit: '%',
      parameters: [
        { id: 'rh_2m', label: 'Relative Humidity', unit: '%' },
        { id: 'dew_2m', label: 'Dew Point', unit: '°C' }
      ]
    },
    {
      id: 'wet_bulb', name: 'Wet-bulb temperature', category: 'temperature', isPriority: false,
      icon: 'fa-temperature-arrow-up', accentColor: '#ef4444',
      provider: 'Open-Meteo Stull Equation', dataType: 'numerical_forecast', availability: 'live',
      description: 'Wet-bulb temperature (°C) indicating physiological human survivability limit.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'wet_bulb', unit: '°C',
      parameters: [
        { id: 'wet_bulb', label: 'Wet-Bulb Temp', unit: '°C' },
        { id: 'heat_idx', label: 'Heat Index', unit: '°C' }
      ]
    },
    {
      id: 'solar_power', name: 'Solar power', category: 'temperature', isPriority: false,
      icon: 'fa-sun', accentColor: '#eab308',
      provider: 'Open-Meteo Surface Radiation', dataType: 'numerical_forecast', availability: 'live',
      description: 'Direct and Downward Shortwave Solar Radiation (W/m²).',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'sw_rad', unit: 'W/m²',
      parameters: [
        { id: 'sw_rad', label: 'Shortwave Rad.', unit: 'W/m²' },
        { id: 'uv', label: 'UV Index', unit: 'idx' }
      ]
    },
    {
      id: 'uv_index', name: 'UV Index', category: 'temperature', isPriority: false,
      icon: 'fa-sun-plant-wilt', accentColor: '#f59e0b',
      provider: 'Open-Meteo Solar UV', dataType: 'numerical_forecast', availability: 'live',
      description: 'Ultraviolet Index scale (1-11+) for erythemal solar exposure danger.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'uv', unit: 'idx',
      parameters: [
        { id: 'uv', label: 'UV Index', unit: 'idx' },
        { id: 'sw_rad', label: 'Shortwave Rad.', unit: 'W/m²' }
      ]
    },
    {
      id: 'city_heatmaps', name: 'City heatmaps', category: 'temperature', isPriority: false,
      badge: 'MBLUE', icon: 'fa-city', accentColor: '#ec4899',
      provider: 'SWFC Urban Heat Index', dataType: 'derived', availability: 'live',
      description: 'Urban Heat Island (UHI) temperature disparity across Indian metro cities.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'heat_idx', unit: '°C',
      parameters: [
        { id: 'heat_idx', label: 'Heat Index', unit: '°C' },
        { id: 'temp_2m', label: '2m Air Temp', unit: '°C' }
      ]
    },

    // ════════════════════════════════════════════════════════
    // 4. RAIN, SNOW 💧 (6 Windy Layers)
    // ════════════════════════════════════════════════════════
    {
      id: 'rain_thunder', windySlug: 'rain', name: 'Rain, thunder', category: 'rain_snow', isPriority: false,
      swatchClass: 'wls-swatch-rain', icon: 'fa-droplet', accentColor: '#38bdf8',
      provider: 'Open-Meteo QPF + Lightning', dataType: 'numerical_forecast', availability: 'live',
      description: 'Precipitation rate (mm/h) combined with convective thunder flashes across India & Globe.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'precip', unit: 'mm/h',
      parameters: [
        { id: 'precip', label: 'Rain Rate (mm/h)', unit: 'mm/h' },
        { id: 'thunder_idx', label: 'Storm Activity', unit: 'idx' }
      ]
    },
    {
      id: 'precip_accum', windySlug: 'rainAccu', name: 'Rain accumulation', category: 'rain_snow', isPriority: true,
      priorityToggleId: 'wlsToggleRainSnow', priorityCardId: 'wlsCardRainSnow',
      swatchClass: 'wls-swatch-rainaccu', icon: 'fa-cloud-rain', accentColor: '#2563eb',
      provider: 'Open-Meteo Accumulated QPF', dataType: 'numerical_forecast', availability: 'live',
      description: 'Cumulative rainfall totals over 12h, 24h, 3d, 5d, and 10d forecast windows.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      windyHorizonMode: 'rainAccu', defaultParam: 'rain_24h', unit: 'mm',
      parameters: [
        { id: 'rain_12h', label: '12 hours', unit: 'mm' },
        { id: 'rain_24h', label: '24 hours', unit: 'mm' },
        { id: 'rain_3d',  label: 'Next 3 days', unit: 'mm' },
        { id: 'rain_5d',  label: 'Next 5 days', unit: 'mm' },
        { id: 'rain_10d', label: 'Next 10 days', unit: 'mm' },
        { id: 'tpw',      label: 'Total Water', unit: 'kg/m²' }
      ]
    },
    {
      id: 'new_snow', windySlug: 'snowAccu', name: 'New snow', category: 'rain_snow', isPriority: false,
      swatchClass: 'wls-swatch-newsnow', icon: 'fa-snowflake', accentColor: '#a855f7',
      provider: 'Open-Meteo Fresh Snowfall', dataType: 'numerical_forecast', availability: 'live',
      description: 'Forecast fresh snowfall accumulation (cm) across Himalayas & high latitudes.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      windyHorizonMode: 'snowAccu', defaultParam: 'snow_24h', unit: 'cm',
      parameters: [
        { id: 'snow_12h', label: 'Next 12h', unit: 'cm' },
        { id: 'snow_24h', label: 'Next 24h', unit: 'cm' },
        { id: 'snow_3d',  label: 'Next 3 days', unit: 'cm' },
        { id: 'snow_5d',  label: 'Next 5 days', unit: 'cm' }
      ]
    },
    {
      id: 'snow_depth', windySlug: 'snowcover', name: 'Snow depth', category: 'rain_snow', isPriority: false,
      swatchClass: 'wls-swatch-snowdepth', icon: 'fa-mountain', accentColor: '#e879f9',
      provider: 'Open-Meteo Snowpack Model', dataType: 'numerical_forecast', availability: 'live',
      description: 'Existing snowpack depth on ground (cm) globally and in Himalayan basins.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'snow_depth', unit: 'cm',
      parameters: [
        { id: 'snow_depth', label: 'Snow Depth', unit: 'cm' }
      ]
    },
    {
      id: 'precip_type', windySlug: 'ptype', name: 'Precipitation type', category: 'rain_snow', isPriority: false,
      swatchClass: 'wls-swatch-ptype', icon: 'fa-temperature-quarter', accentColor: '#22d3ee',
      provider: 'Open-Meteo Microphysics', dataType: 'numerical_forecast', availability: 'live',
      description: 'Categorical precipitation phase: Rain, Thunder, Freezing Rain, Wet Snow/Sleet, Snow.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'ptype_code', unit: 'cat',
      parameters: [
        { id: 'ptype_code', label: 'Precip Phase Type', unit: 'cat' },
        { id: 'precip', label: 'Rain Intensity', unit: 'mm/h' }
      ]
    },
    {
      id: 'thunderstorms', windySlug: 'thunder', name: 'Thunderstorms', category: 'rain_snow', isPriority: false,
      swatchClass: 'wls-swatch-thunder', icon: 'fa-cloud-bolt', accentColor: '#f43f5e',
      provider: 'Open-Meteo Convective Storm Index', dataType: 'numerical_forecast', availability: 'live',
      description: 'Convective thunderstorm probability, CAPE instability, Lifted Index & storm cores.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'thunder_idx', unit: 'idx',
      parameters: [
        { id: 'thunder_idx', label: 'Storm Severity', unit: 'idx' },
        { id: 'cape', label: 'CAPE Energy', unit: 'J/kg' },
        { id: 'li', label: 'Lifted Index', unit: '°C' }
      ]
    },

    // ════════════════════════════════════════════════════════
    // 5. CLOUDS, AVIATION ✈️ (14 Windy Layers)
    // ════════════════════════════════════════════════════════
    {
      id: 'flight_dangers', windySlug: 'flightDangers', name: 'Flight dangers', category: 'clouds_aviation', isPriority: false,
      badge: 'NEW', swatchClass: 'wls-swatch-flightdanger', icon: 'fa-plane-circle-exclamation', accentColor: '#ef4444',
      provider: 'SWFC Multi-Hazard Aviation Engine', dataType: 'derived', availability: 'live',
      description: 'Composite aviation risk: Clear Air Turbulence, Airframe Icing, Convection & Low Ceiling.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      windyLevelMode: 'flightLevel', defaultParam: 'flight_danger_300', unit: 'risk',
      parameters: [
        { id: 'flight_danger_700', label: 'FL100 (3000m / 700hPa)', unit: 'risk', fl: 'FL100 · 3000m' },
        { id: 'flight_danger_600', label: 'FL140 (4200m / 600hPa)', unit: 'risk', fl: 'FL140 · 4200m' },
        { id: 'flight_danger_500', label: 'FL180 (5500m / 500hPa)', unit: 'risk', fl: 'FL180 · 5500m' },
        { id: 'flight_danger_300', label: 'FL300 (9000m / 300hPa)', unit: 'risk', fl: 'FL300 · 9000m' }
      ]
    },
    {
      id: 'clouds_total', windySlug: 'clouds', name: 'Clouds', category: 'clouds_aviation', isPriority: true,
      priorityToggleId: 'wlsToggleCloudsAviation', priorityCardId: 'wlsCardCloudsAviation',
      swatchClass: 'wls-swatch-clouds', icon: 'fa-cloud', accentColor: '#94a3b8',
      provider: 'Open-Meteo Cloud Cover', dataType: 'numerical_forecast', availability: 'live',
      description: 'Total integrated cloud cover percentage worldwide and across India.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'cloud_tot', unit: '%',
      parameters: [
        { id: 'cloud_tot', label: 'Total Clouds', unit: '%' },
        { id: 'low_cloud', label: 'Low Clouds', unit: '%' },
        { id: 'cloud_mid', label: 'Medium Clouds', unit: '%' },
        { id: 'cloud_high', label: 'High Clouds', unit: '%' }
      ]
    },
    {
      id: 'clouds_high', windySlug: 'hclouds', name: 'High clouds', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-hclouds', icon: 'fa-cloud-sun', accentColor: '#38bdf8',
      provider: 'Open-Meteo High Cirrus (>6km)', dataType: 'numerical_forecast', availability: 'live',
      description: 'High cirrus and anvil cloud deck above 6,000m / FL200.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'cloud_high', unit: '%',
      parameters: [{ id: 'cloud_high', label: 'High Clouds', unit: '%' }]
    },
    {
      id: 'clouds_medium', windySlug: 'mclouds', name: 'Medium clouds', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-mclouds', icon: 'fa-cloud', accentColor: '#cbd5e1',
      provider: 'Open-Meteo Altostratus (2–6km)', dataType: 'numerical_forecast', availability: 'live',
      description: 'Mid-level altocumulus and altostratus clouds (2,000m–6,000m).',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'cloud_mid', unit: '%',
      parameters: [{ id: 'cloud_mid', label: 'Medium Clouds', unit: '%' }]
    },
    {
      id: 'clouds_low', windySlug: 'lclouds', name: 'Low clouds', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-lclouds', icon: 'fa-cloud-meatball', accentColor: '#94a3b8',
      provider: 'Open-Meteo Stratus (<2km)', dataType: 'numerical_forecast', availability: 'live',
      description: 'Low stratiform and boundary-layer clouds below 2,000m.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'low_cloud', unit: '%',
      parameters: [{ id: 'low_cloud', label: 'Low Clouds', unit: '%' }]
    },
    {
      id: 'fog', windySlug: 'fog', name: 'Fog', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-fog', icon: 'fa-smog', accentColor: '#e2e8f0',
      provider: 'Open-Meteo Radiation & Advection Fog', dataType: 'numerical_forecast', availability: 'live',
      description: 'Surface fog likelihood (%) from visibility, T-Td depression & calm winds.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'fog_pct', unit: '%',
      parameters: [
        { id: 'fog_pct', label: 'Fog Likelihood', unit: '%' },
        { id: 'vis_km', label: 'Visibility', unit: 'km' }
      ]
    },
    {
      id: 'cloud_tops', windySlug: 'cloudtop', name: 'Cloud tops', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-cloudtop', icon: 'fa-plane-up', accentColor: '#f97316',
      provider: 'Open-Meteo Echo & Deck Top Height', dataType: 'derived', availability: 'live',
      description: 'Estimated cloud top altitude (meters AMSL / Flight Level) for IFR cruise planning.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'cloud_top_m', unit: 'm',
      parameters: [
        { id: 'cloud_top_m', label: 'Cloud Top Height', unit: 'm' }
      ]
    },
    {
      id: 'cloud_base', windySlug: 'cbase', name: 'Cloud base', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-cloudbase', icon: 'fa-helicopter', accentColor: '#c084fc',
      provider: 'Open-Meteo LCL Cloud Ceiling', dataType: 'derived', availability: 'live',
      description: 'VFR/IFR cloud ceiling base altitude (meters AGL) computed via Lifting Condensation Level.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'cloud_base_m', unit: 'm',
      parameters: [
        { id: 'cloud_base_m', label: 'Cloud Base (AGL)', unit: 'm' }
      ]
    },
    {
      id: 'visibility', windySlug: 'visibility', name: 'Visibility', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-visibility', icon: 'fa-eye', accentColor: '#ec4899',
      provider: 'Open-Meteo Surface Visibility', dataType: 'numerical_forecast', availability: 'live',
      description: 'Horizontal meteorological visibility (km) for airport VFR/MVFR/IFR operations.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'vis_km', unit: 'km',
      parameters: [
        { id: 'vis_km', label: 'Visibility', unit: 'km' }
      ]
    },
    {
      id: 'cape_index', windySlug: 'cape', name: 'CAPE Index', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-cape', icon: 'fa-bolt-lightning', accentColor: '#f59e0b',
      provider: 'Open-Meteo GFS Convective', dataType: 'numerical_forecast', availability: 'live',
      description: 'Convective Available Potential Energy (J/kg) for thunderstorm updraft intensity.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'cape', unit: 'J/kg',
      parameters: [
        { id: 'cape', label: 'CAPE', unit: 'J/kg' },
        { id: 'li', label: 'Lifted Index', unit: '°C' },
        { id: 'cin', label: 'CIN', unit: 'J/kg' }
      ]
    },
    {
      id: 'thermals', windySlug: 'ccl', name: 'Thermals', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-thermals', icon: 'fa-feather-pointed', accentColor: '#fb923c',
      provider: 'Open-Meteo PBL Buoyancy & Soaring', dataType: 'derived', availability: 'live',
      description: 'Glider & paragliding thermal updraft velocity (m/s) and Convective Boundary Layer height.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'thermal_ms', unit: 'm/s',
      parameters: [
        { id: 'thermal_ms', label: 'Thermal Lift (m/s)', unit: 'm/s' },
        { id: 'pbl_m', label: 'Thermal Top / PBL', unit: 'm' }
      ]
    },
    {
      id: 'icing', windySlug: 'icing', name: 'Icing', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-icing', icon: 'fa-plane-slash', accentColor: '#3b82f6',
      provider: 'Open-Meteo SLW Multi-Level Icing', dataType: 'derived', availability: 'live',
      description: 'Supercooled liquid water airframe icing severity (Light / Moderate / Severe) by altitude.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      windyLevelMode: 'flightLevel', defaultParam: 'icing_600', unit: 'idx',
      parameters: [
        { id: 'icing_850', label: 'FL050 (1500m / 850hPa)', unit: 'idx', fl: 'FL050 · 1500m' },
        { id: 'icing_700', label: 'FL100 (3000m / 700hPa)', unit: 'idx', fl: 'FL100 · 3000m' },
        { id: 'icing_600', label: 'FL140 (4200m / 600hPa)', unit: 'idx', fl: 'FL140 · 4200m' },
        { id: 'icing_500', label: 'FL180 (5500m / 500hPa)', unit: 'idx', fl: 'FL180 · 5500m' },
        { id: 'icing_400', label: 'FL240 (7200m / 400hPa)', unit: 'idx', fl: 'FL240 · 7200m' }
      ]
    },
    {
      id: 'freezing_altitude', windySlug: 'deg0', name: 'Freezing altitude', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-deg0', icon: 'fa-icicles', accentColor: '#67e8f9',
      provider: 'Open-Meteo 0°C Isotherm', dataType: 'numerical_forecast', availability: 'live',
      description: 'Zero-degree Celsius freezing level altitude (meters AMSL).',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'freeze_m', unit: 'm',
      parameters: [
        { id: 'freeze_m', label: 'Freezing Level', unit: 'm' }
      ]
    },
    {
      id: 'turbulence', windySlug: 'turbulence', name: 'Clear air turbulence', category: 'clouds_aviation', isPriority: false,
      swatchClass: 'wls-swatch-turbulence', icon: 'fa-plane', accentColor: '#84cc16',
      provider: 'SWFC Ellrod 2D Shear Turbulence', dataType: 'derived', availability: 'live',
      description: 'Upper-level Clear Air Turbulence (Light / Moderate / Severe / Extreme) across FL100–FL340.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      windyLevelMode: 'flightLevel', defaultParam: 'cat_500', unit: 'cat',
      parameters: [
        { id: 'cat_700', label: 'FL100 (3000m / 700hPa)', unit: 'cat', fl: 'FL100 · 3000m' },
        { id: 'cat_600', label: 'FL140 (4200m / 600hPa)', unit: 'cat', fl: 'FL140 · 4200m' },
        { id: 'cat_500', label: 'FL180 (5500m / 500hPa)', unit: 'cat', fl: 'FL180 · 5500m' },
        { id: 'cat_400', label: 'FL240 (7200m / 400hPa)', unit: 'cat', fl: 'FL240 · 7200m' },
        { id: 'cat_300', label: 'FL300 (9000m / 300hPa)', unit: 'cat', fl: 'FL300 · 9000m' }
      ]
    },

    // ════════════════════════════════════════════════════════
    // 6. WAVES, SEA 🚢
    // ════════════════════════════════════════════════════════
    {
      id: 'waves', name: 'Waves, sea', category: 'waves_sea', isPriority: true,
      priorityToggleId: 'wlsToggleWavesSea', priorityCardId: 'wlsCardWavesSea',
      icon: 'fa-water', accentColor: '#06b6d4',
      provider: 'Copernicus Marine / Open-Meteo', dataType: 'numerical_forecast', availability: 'live',
      description: 'Significant Wave Height (m) across Arabian Sea, Bay of Bengal & Indian Ocean.',
      adapter: 'GridFieldAdapter', isMarine: true, supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'wave_h', unit: 'm',
      parameters: [
        { id: 'wave_h', label: 'Significant Wave Height', unit: 'm' },
        { id: 'swell_h', label: 'Swell Wave Height', unit: 'm' },
        { id: 'wind_wave_h', label: 'Wind Wave Height', unit: 'm' },
        { id: 'sst', label: 'Sea Surface Temp', unit: '°C' }
      ]
    },
    {
      id: 'swell', name: 'Swell', category: 'waves_sea', isPriority: false,
      icon: 'fa-person-snowboarding', accentColor: '#0284c7',
      provider: 'Copernicus Marine', dataType: 'numerical_forecast', availability: 'live',
      description: 'Primary swell wave height (meters) and swell period.',
      adapter: 'GridFieldAdapter', isMarine: true, supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'swell_h', unit: 'm',
      parameters: [
        { id: 'swell_h', label: 'Swell Height', unit: 'm' },
        { id: 'wave_h', label: 'Total Waves', unit: 'm' }
      ]
    },
    {
      id: 'wind_waves', name: 'Wind waves', category: 'waves_sea', isPriority: false,
      icon: 'fa-wind', accentColor: '#38bdf8',
      provider: 'Copernicus Marine', dataType: 'numerical_forecast', availability: 'live',
      description: 'Local wind-driven wave height component (meters).',
      adapter: 'GridFieldAdapter', isMarine: true, supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'wind_wave_h', unit: 'm',
      parameters: [
        { id: 'wind_wave_h', label: 'Wind Wave Height', unit: 'm' }
      ]
    },
    {
      id: 'sea_temperature', name: 'Sea temperature', category: 'waves_sea', isPriority: false,
      icon: 'fa-thermometer', accentColor: '#f59e0b',
      provider: 'Copernicus Marine SST', dataType: 'numerical_forecast', availability: 'live',
      description: 'Sea Surface Temperature (°C) for cyclone genesis tracking in Bay of Bengal & Arabian Sea.',
      adapter: 'GridFieldAdapter', isMarine: true, supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'sst', unit: '°C',
      parameters: [
        { id: 'sst', label: 'Sea Surface Temp', unit: '°C' }
      ]
    },

    // ════════════════════════════════════════════════════════
    // 7. AIR QUALITY 🍂
    // ════════════════════════════════════════════════════════
    {
      id: 'aqi', name: 'Air quality index', category: 'air_quality', isPriority: true,
      priorityToggleId: 'wlsToggleAQI', icon: 'fa-leaf', accentColor: '#10b981',
      provider: 'CPCB + Copernicus CAMS (717 Cities)', dataType: 'observation', availability: 'live',
      description: 'Pan-India 717-city CPCB NAQI + 10 CAMS parameters (PM2.5, NO2, SO2, O3, Dust).',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'aqi_no2', name: 'NO₂', category: 'air_quality', isPriority: false,
      icon: 'fa-mask-ventilator', accentColor: '#38bdf8',
      provider: 'Copernicus CAMS', dataType: 'numerical_forecast', availability: 'live',
      description: 'Nitrogen Dioxide surface concentration (µg/m³) from traffic & industrial emissions.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'aqi_index', unit: 'µg/m³',
      parameters: [
        { id: 'aqi_index', label: 'AQI Index', unit: 'NAQI' }
      ]
    },
    {
      id: 'aqi_pm25', name: 'PM2.5', category: 'air_quality', isPriority: false,
      icon: 'fa-head-side-mask', accentColor: '#ef4444',
      provider: 'CPCB & Copernicus CAMS', dataType: 'numerical_forecast', availability: 'live',
      description: 'Fine Particulate Matter PM2.5 (µg/m³) hazardous respirable dust concentration.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'aqi_index', unit: 'µg/m³',
      parameters: [
        { id: 'aqi_index', label: 'PM2.5 Conc.', unit: 'µg/m³' }
      ]
    },
    {
      id: 'aqi_aerosol', name: 'Aerosol', category: 'air_quality', isPriority: false,
      icon: 'fa-smog', accentColor: '#eab308',
      provider: 'Copernicus CAMS AOD', dataType: 'numerical_forecast', availability: 'live',
      description: 'Aerosol Optical Depth at 550nm indicating total atmospheric turbidity.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'aqi_index', unit: 'AOD',
      parameters: [
        { id: 'aqi_index', label: 'Aerosol Optical Depth', unit: 'AOD' }
      ]
    },
    {
      id: 'aqi_ozone', name: 'Ozone layer', category: 'air_quality', isPriority: false,
      icon: 'fa-circle-radiation', accentColor: '#10b981',
      provider: 'Copernicus CAMS Stratosphere', dataType: 'numerical_forecast', availability: 'live',
      description: 'Total column ozone thickness in Dobson Units (DU).',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'aqi_index', unit: 'DU',
      parameters: [
        { id: 'aqi_index', label: 'Ozone Column', unit: 'DU' }
      ]
    },
    {
      id: 'aqi_so2', name: 'SO₂', category: 'air_quality', isPriority: false,
      icon: 'fa-volcano', accentColor: '#f97316',
      provider: 'Copernicus CAMS', dataType: 'numerical_forecast', availability: 'live',
      description: 'Sulfur Dioxide surface concentration (µg/m³) from power plants & volcanoes.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'aqi_index', unit: 'µg/m³',
      parameters: [
        { id: 'aqi_index', label: 'SO₂ Conc.', unit: 'µg/m³' }
      ]
    },
    {
      id: 'aqi_co', name: 'CO concentration', category: 'air_quality', isPriority: false,
      icon: 'fa-industry', accentColor: '#64748b',
      provider: 'Copernicus CAMS', dataType: 'numerical_forecast', availability: 'live',
      description: 'Carbon Monoxide concentration (µg/m³) from biomass burning & vehicle exhaust.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'aqi_index', unit: 'µg/m³',
      parameters: [
        { id: 'aqi_index', label: 'CO Conc.', unit: 'µg/m³' }
      ]
    },
    {
      id: 'aqi_dust', name: 'Dust mass', category: 'air_quality', isPriority: false,
      icon: 'fa-wind', accentColor: '#d97706',
      provider: 'Copernicus CAMS Dust', dataType: 'numerical_forecast', availability: 'live',
      description: 'Desert dust particulate concentration from Thar & Middle East plumes.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'aqi_index', unit: 'µg/m³',
      parameters: [
        { id: 'aqi_index', label: 'Dust Mass', unit: 'µg/m³' }
      ]
    },

    // ════════════════════════════════════════════════════════
    // 8. DROUGHT AND WARNINGS ⚠️
    // ════════════════════════════════════════════════════════
    {
      id: 'drought_mon', name: 'Drought & warnings', category: 'drought_warnings', isPriority: true,
      priorityToggleId: 'wlsToggleDroughtWarnings', priorityCardId: 'wlsCardDroughtWarnings',
      icon: 'fa-seedling', accentColor: '#84cc16',
      provider: 'Open-Meteo Land Surface', dataType: 'numerical_forecast', availability: 'live',
      description: 'Topsoil moisture (0-7cm) & Reference Evapotranspiration ET₀ agricultural drought index.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'soil_m', unit: '%',
      parameters: [
        { id: 'soil_m', label: 'Soil Moisture (0-7cm)', unit: '%' },
        { id: 'et0', label: 'Evapotranspiration ET₀', unit: 'mm' }
      ]
    },
    {
      id: 'fire_danger', name: 'Fire danger', category: 'drought_warnings', isPriority: false,
      icon: 'fa-fire-flame-curved', accentColor: '#ef4444',
      provider: 'SWFC Wildfire Hazard Index', dataType: 'derived', availability: 'live',
      description: 'Canadian Fire Weather Index (FWI) computed from RH, Temp, and Wind.',
      adapter: 'GridFieldAdapter', supportsOpacity: true, supportsTimeline: true,
      defaultParam: 'heat_idx', unit: 'idx',
      parameters: [
        { id: 'heat_idx', label: 'Fire Weather Index', unit: 'idx' }
      ]
    },
    {
      id: 'district_warnings', name: 'Weather warnings', category: 'drought_warnings', isPriority: true,
      priorityToggleId: 'wlsToggleDistrictWarnings', icon: 'fa-bell', accentColor: '#f59e0b',
      provider: 'IMD Official Portal', dataType: 'observation', availability: 'live',
      description: 'Official colour-coded district weather alerts (Green, Yellow, Orange, Red).',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'hail', name: 'Hail detection (MESH)', category: 'drought_warnings', isPriority: true,
      priorityToggleId: 'wlsToggleHail', icon: 'fa-icicles', accentColor: '#67e8f9',
      provider: 'IMD Radar / MESH Guidance', dataType: 'derived', availability: 'live',
      description: 'Maximum Expected Size of Hail (MESH) & Probability of Hail (POH) cores.',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'model_forecast', name: 'Extreme forecast', category: 'drought_warnings', isPriority: true,
      priorityToggleId: 'wlsToggleModelForecast', icon: 'fa-triangle-exclamation', accentColor: '#f43f5e',
      provider: 'NOAA GFS / ECMWF', dataType: 'numerical_forecast', availability: 'live',
      description: 'Synoptic NWP charts, MSLP, precipitation, and vertical sounding profiles.',
      adapter: 'ExistingEngineAdapter'
    },
    {
      id: 'flood_glofas', name: 'River Flood Gauges', category: 'drought_warnings', isPriority: false,
      icon: 'fa-house-flood-water', accentColor: '#0284c7',
      provider: 'Copernicus GloFAS v4', dataType: 'numerical_forecast', availability: 'live',
      description: 'Live & 7-day river discharge (m³/s) for Ganga, Kosi, Gandak, Bagmati, Son & Brahmaputra.',
      adapter: 'FloodGaugeAdapter', supportsOpacity: false, supportsTimeline: false
    }
  ];

  // 7 Scientific Layer Combination Studio Presets
  var PRESETS = [
    {
      id: 'severe_tstorm', name: '⛈️ Severe Thunderstorm Analysis',
      desc: 'CAPE Instability + Doppler Radar + Lightning Strikes',
      layers: ['thunderstorms', 'radar', 'lightning']
    },
    {
      id: 'heavy_rain', name: '🌧️ Heavy Rainfall & Moisture',
      desc: 'Precipitable Water + Rain Accumulation + Radar Rainfall',
      layers: ['precip_accum', 'rainfall']
    },
    {
      id: 'hail_env', name: '❄️ Hail Environment',
      desc: 'Freezing Level + Radar + Hail MESH Guidance',
      layers: ['freezing_altitude', 'radar', 'hail']
    },
    {
      id: 'cyclone_mon', name: '🌀 Cyclone Monitoring',
      desc: 'Wind Streamlines + Satellite + Hurricane Tracker',
      layers: ['wind_field', 'satellite', 'deepmind']
    },
    {
      id: 'fog_mon', name: '🌫️ Winter Fog & Visibility',
      desc: 'Visibility / Fog + Satellite IR',
      layers: ['fog', 'satellite']
    },
    {
      id: 'marine_safety', name: '🌊 Marine Coastal Safety',
      desc: 'Waves + Swell + Wind Streamlines + SST',
      layers: ['waves', 'wind_field']
    },
    {
      id: 'aqi_dispersion', name: '💨 Air Quality & Wind Dispersion',
      desc: 'Pan-India AQI Stations + 10m Wind Streamlines',
      layers: ['aqi', 'wind_field']
    }
  ];

  window.WeatherLayerRegistry = {
    CATEGORIES: CATEGORIES,
    LAYERS: LAYERS,
    PRESETS: PRESETS,
    getLayer: function (id) {
      return LAYERS.find(function (l) { return l.id === id; }) || null;
    },
    getLayerByWindySlug: function (slug) {
      if (!slug) return null;
      return LAYERS.find(function (l) { return l.windySlug === slug || l.id === slug; }) || null;
    },
    getByCategory: function (catId) {
      return LAYERS.filter(function (l) { return l.category === catId; });
    },
    getAdditionalLayers: function () {
      return LAYERS.filter(function (l) { return !l.isPriority; });
    }
  };

})(window);
