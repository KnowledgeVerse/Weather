# 14. Testing, Regression Protection & Acceptance Criteria

## 1. 20-Point Acceptance Checklist (Part 14 Requirement)
Every implemented phase must pass automated and manual verification against all 20 criteria:
1. All existing Priority Layers (`Lightning`, `TITAN`, `Rainfall`, `Radar`, `Satellite`, `Hail`, `District Warning`, `Forecast`, `DeepMind`, `AQI`, `3D Explorer`) continue working with zero regressions.
2. `MORE LAYERS` expands and collapses smoothly below Priority Layers.
3. Instant search filters all 20+ layers accurately.
4. All 5 Categories (`Storm & Hazards`, `Observation`, `Atmosphere`, `Environment`, `Forecast & AI`) display the exact assigned layers.
5. Category accordions expand/collapse cleanly on both Desktop & Mobile.
6. Every active layer has an idempotent ON/OFF toggle.
7. Turning OFF cleanly removes map layers, legends, and animation loops.
8. Repeated toggling never duplicates Leaflet markers or canvas overlays.
9. Opacity sliders dynamically update layer alpha in real time.
10. Bottom floating legend updates dynamically to match active parameter & units.
11. Timeline controls scrub forecast hours (`+0h` to `+72h+`) accurately.
12. Map click/hover popups show real API/observation values (never dummy numbers).
13. Data source, model run time, and valid timestamp are clearly visible.
14. Missing/offline/error states render `NO DATA` / `STALE` / `RETRY` cleanly.
15. Multiple compatible layers stack in correct Z-order without freezing the browser.
16. Combination Studio presets activate the exact compatible layer groups.
17. Mobile drawer & bottom HUD controls operate cleanly on narrow screens (`375px`).
18. Desktop sidebar & full-screen mode operate cleanly.
19. Base maps (OSM, DarkMatter, Esri Satellite) switch cleanly underneath overlays.
20. Automated Node.js + HTTP cURL regression suite passes 100% before deployment.
