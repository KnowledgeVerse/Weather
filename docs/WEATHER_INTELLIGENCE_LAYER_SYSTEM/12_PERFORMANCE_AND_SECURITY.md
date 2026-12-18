# 12. Performance, Reliability & Security Plan

## 1. Measurable Performance Targets
| Metric | Target | Enforcement Mechanism |
| :--- | :--- | :--- |
| **Frame Rate (with 3 active layers + particles)** | **$\ge$ 55 FPS** | Single shared `requestAnimationFrame` loop; offscreen IDW canvas capped at `140×140`px upscaled by GPU. |
| **API Response Time (Cached)** | **< 25 ms** | Hostinger flat-file JSON cache with `15–30 min` TTL. |
| **Layer Toggle Latency** | **< 50 ms** | Cached grid data kept in memory (`LayerDataCache`); repeated toggles do not re-fetch. |
| **DOM Marker Overhead** | **< 150 nodes** | Viewport culling + zoom-dependent LOD (same architecture proven in `wls_aqi_engine.js`). |

---

## 2. Preventing Common Failure Modes
1. **Duplicate Requests**: In-flight `Promise` deduplication map (`_pendingRequests[cacheKey]`) ensures rapid clicking never fires parallel identical API calls.
2. **Duplicate Map Layers**: Every controller owns a single named `L.layerGroup()` cleared before render and removed cleanly on `deactivate()`.
3. **Memory Leaks**: Switching layers cancels active animation frames (`cancelAnimationFrame`) and detaches temporary canvas overlays.
4. **Rate Limits**: Batching all 49 spatial grid coordinates into **1 Open-Meteo HTTP call** per 30 minutes keeps daily usage under **< 100 API calls/day** (well below Open-Meteo's 10,000/day limit).
5. **Security**: All PHP query parameters strictly sanitized via `preg_replace` / `floatval`; API keys (like NASA FIRMS `MAP_KEY`) stored server-side in `api/intel_config.php`, never exposed in frontend JS.
