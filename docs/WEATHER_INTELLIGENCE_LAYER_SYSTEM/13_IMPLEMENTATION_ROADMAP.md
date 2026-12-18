# 13. Phased Implementation Roadmap (Phases 0–10)

> **Status:** PLANNING ONLY — Implementation awaits explicit user authorization phase-by-phase.

| Phase | Scope & Objective | Files Affected / Created | Reused Modules | Effort |
| :---: | :--- | :--- | :--- | :---: |
| **Phase 0** | **Existing Project Audit** *(Completed)* | `docs/WEATHER_INTELLIGENCE_LAYER_SYSTEM/*` | All 11 Priority Layers verified | Done |
| **Phase 1** | **Central Layer Registry & Shared Controller** | Create `js/weather_layer_registry.js`, `js/weather_layer_controller.js` | Event bus wrapping existing 11 engines | 4 hrs |
| **Phase 2** | **More Layers UI Trigger** (below Priority Layers) | Modify `India.html` (additive only, zero changes to existing cards) | Existing `.wls-switch-card` CSS | 2 hrs |
| **Phase 3** | **Categorized Layer Explorer** (Search, 5 Categories, Fav, Active) | Create `js/weather_category_explorer.js` + CSS | Existing `#weatherLayersSidebar` | 5 hrs |
| **Phase 4** | **Reusable IDW Grid & Particle Renderer + PHP Relay** | Create `js/weather_grid_renderer.js`, `api/weather_intel_relay.php` | Generalized from `wls_aqi_engine.js` | 5 hrs |
| **Phase 5** | **Core Meteorological Layers (P1)**: Wind Field (10–100m), CAPE/CIN/LI, Moisture (TPW/RH) | Register in `weather_layer_registry.js` | `weather_grid_renderer.js` | 4 hrs |
| **Phase 6** | **Environmental Layers (P1–P2)**: Thermal Stress, Soil & Drought, Flood Intelligence (GloFAS), Solar/UV | Update `weather_intel_relay.php` + Registry | GloFAS & Open-Meteo adapters | 5 hrs |
| **Phase 7** | **Advanced Observation (P1–P3)**: Fog & Visibility (B13–B07), Upper Air Skew-T, Fire Hotspots (FIRMS), 500hPa Dynamics | Extend `himawariSatelliteEngine.js` & Sounding modal | Existing GeoTIFF & Sounding UI | 6 hrs |
| **Phase 8** | **Forecast & Ensemble (P3)**: GEFS/ECMWF Rain & Wind Probability | Update `weather_intel_relay.php` + Registry | `ensemble-api.open-meteo.com` | 4 hrs |
| **Phase 9** | **Layer Combination Studio**: 7 Built-in Presets + Custom Saved Combos | Create `js/weather_combination_studio.js` | Shared Layer Controller | 4 hrs |
| **Phase 10** | **Regression, Performance & Acceptance Testing** | Create `tests/test_weather_intel_system.js` | Existing test suites | 3 hrs |
