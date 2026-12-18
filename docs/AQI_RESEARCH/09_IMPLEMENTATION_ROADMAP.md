# 09_IMPLEMENTATION_ROADMAP — Phase-Wise Implementation Roadmap
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scope:** Staged engineering roadmap (Phases 0 through 10) specifying objectives, files, dependencies, complexity, and testing protocols.

---

## Roadmap Phases Summary

| Phase | Title | Complexity | Est. Effort | Primary Objective |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0** | Baseline Audit & Feasibility Verification | Low | 1 Day | Inspect map panes, sidebar DOM, and test API endpoints *(Completed in this study)*. |
| **Phase 1** | Backend Caching Relays & Security | Medium | 2 Days | Build `api/aqi_relay.php` with 30-min file caching and upstream fail-safe handlers. |
| **Phase 2** | Real-Time Rankings Curator & Data Pipeline | Low–Med | 1–2 Days | Implement automated synchronization of Indian & global city AQI rankings (`data/cache/aqi/rankings.json`). |
| **Phase 3** | Priority Layers UI Integration (`India.html`) | Low | 1 Day | Inject `#wlsCardAQI` into `.wls-priority-segment` right before `3D Explorer` with custom icon & toggle switch. |
| **Phase 4** | CPCB Live Station Layer (`js/aqiEngine.js`) | Medium | 2 Days | Render 500+ clustered station pins with CPCB color codes, pulse animations, and rich popups. |
| **Phase 5** | Standalone India & World Most Polluted Cities Viewer | Low–Med | 1–2 Days | Deploy responsive ranking viewer with state filters, cards, and health advisories. |
| **Phase 6** | Continuous Spatial Heatmap Surface | Medium | 2–3 Days | Canvas bilinear raster overlay or Google tile integration for continuous nationwide pollution gradients. |
| **Phase 7** | 5-Day CAMS Forecast Player & Timeline | Med–High | 2–3 Days | Hourly scrubber (+0h to +120h) visualizing predicted PM2.5 build-up and dispersal. |
| **Phase 8** | Multi-Pollutant Selector & Parameter Filters | Medium | 2 Days | Enable switching between Overall AQI, PM2.5, PM10, NO2, O3, Dust, and AOD. |
| **Phase 9** | 3D Smog Volume Integration | High | 3 Days | Render translucent boundary layer smog volume in Three.js `js/atmospheric_3d_viewer.js`. |
| **Phase 10**| QA, Memory Leak Profiling & Production Polish | Medium | 2 Days | Cross-browser testing, mobile touch optimization, attribution audit, and deployment. |

---

## Phase Details

### Phase 1: Backend Caching Relays
- **Files Created:** `api/aqi_relay.php`, `api/aqi_rankings_relay.php`.
- **Dependencies:** PHP `curl`, `json`, local directory `data/cache/aqi/`.
- **Testing:** Verify cached responses return in `< 25ms`; verify upstream downtime falls back to stale cache without 500 errors.

### Phase 3 & 4: Priority Layer UI & Station Markers
- **Files Modified:** `India.html` (markup), `css/style.css` / `css/aqi.css`, `js/aqiEngine.js`.
- **Target Position:** Positioned in Priority Layers between `🛰️ Satellite` and `🧊 3D Explorer`.
- **Testing:** Toggle layer ON/OFF; verify z-index stays above satellite raster but below lightning popups.

### Phase 5: India & World Most Polluted Cities Viewer
- **Deliverables:** Standalone viewer and modal dialog allowing instant access to top polluted cities with search and state filtering (Bihar, Delhi NCR, UP, etc.).
