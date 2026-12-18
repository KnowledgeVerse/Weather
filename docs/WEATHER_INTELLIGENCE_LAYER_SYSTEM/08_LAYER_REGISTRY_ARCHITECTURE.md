# 08. Central Layer Registry & Configuration-Driven Architecture

## 1. Architectural Principle
Instead of hardcoding HTML cards and `if/else` blocks in `India.html`, all weather layers (both the 11 Priority Layers and 20+ More Layers) are registered declaratively in a **Central Layer Registry (`js/weather_layer_registry.js`)** and orchestrated by a **Shared Layer Controller (`js/weather_layer_controller.js`)**.

---

## 2. Layer Schema Definition
Every layer entry in `LayerRegistry` follows this strict configuration contract:

```javascript
{
  id: 'wind_field',
  name: 'Wind Field',
  category: 'observation', // 'storm_hazards' | 'observation' | 'atmosphere' | 'environment' | 'forecast_ai'
  isPriority: false,
  priorityCardId: null, // For existing priority layers: e.g. 'wlsCardRadar'
  description: 'Multi-altitude wind speed, gusts, and animated atmospheric streamlines.',
  icon: 'fa-solid fa-wind',
  accentColor: '#38bdf8',
  provider: 'Open-Meteo GFS / ECMWF',
  dataType: 'numerical_forecast', // 'observation' | 'numerical_forecast' | 'derived'
  availability: 'live', // 'live' | 'key_required' | 'experimental'
  defaultVisible: false,
  renderingType: 'idw_canvas_particles', // 'leaflet_adapter' | 'idw_canvas' | 'geojson_markers' | 'geotiff'
  supportsOpacity: true,
  supportsTimeline: true,
  supportsPopup: true,
  parameters: ['wind_10m', 'wind_50m', 'wind_80m', 'wind_100m', 'gusts_10m'],
  dependencies: [],
  conflictsWith: [], // Mutually exclusive raster overlays if any
  adapter: 'GridFieldAdapter' // Maps to reusable renderer or existing engine wrapper
}
```

---

## 3. Shared Feature Reference (Zero Duplication)
For the 11 existing Priority Layers, the registry uses `ExistingEngineAdapter`:
- **Lightning** → wraps `toggleLightningMaster()`
- **TITAN** → wraps `toggleSidebarTitanLayer()`
- **Rainfall** → wraps `toggleSidebarRainfallLayer()`
- **Radar** → wraps `window.RadarLayerEngine`
- **Satellite** → wraps `window.HimawariSatelliteEngine`
- **Hail** → wraps `toggleSidebarHailLayer()`
- **District Warnings** → wraps `window.DistrictWarningsEngine`
- **Forecast** → wraps `window.NumericalModelEngine`
- **DeepMind** → wraps `window.DeepMindWeatherLabEngine`
- **Air Quality (AQI)** → wraps `window.WeatherXAQIEngine`
- **3D Explorer** → wraps `window.Atmospheric3D`

When toggled from **More Layers → Categorized Explorer** OR from **Priority Layers**, both UIs stay 100% synchronized via an event bus (`WeatherLayerBus.emit('layer:changed', { id, active })`), guaranteeing **zero duplicate map overlays**.
