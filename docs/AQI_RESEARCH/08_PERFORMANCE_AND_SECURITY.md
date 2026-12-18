# 08_PERFORMANCE_AND_SECURITY — Performance, Quota & Security Analysis
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scope:** Performance benchmarking, client-side memory footprint, Leaflet pane interactions, API key protection, and cost-containment safeguards.

---

## 1. Client-Side Performance & Leaflet Context Preservation

### A. Marker Rendering & Clustering
- **Problem:** Rendering 500+ raw SVG/DOM markers simultaneously causes DOM bloat and scroll stuttering on mobile browsers.
- **Solution:**
  - Implement `Leaflet.markercluster` (`L.markerClusterGroup`) with custom cluster icons color-coded to the **highest AQI in that cluster**.
  - Enable viewport-only marker rendering (`chunkedLoading: true`, `maxClusterRadius: 45`).

### B. Canvas vs Tile Heatmap Performance
- **Canvas Rendering:** A single full-screen HTML5 canvas element inside Leaflet's `satelliteSurfacePane` or dedicated `aqiPane` consumes only **~8 MB RAM**, rendering 60 FPS smoothly during zoom and pan.
- **Tile Overlays:** Standard tile loading (`256x256` PNG tiles) offloads raster calculation from the client CPU to the network; browser image caching handles repeat visits instantly.

### C. Concurrency with Existing Active Layers
- Toggling AQI alongside Radar and Satellite must not exceed browser WebGL/Canvas context limits.
- When AQI is switched ON, satellite opacity can be auto-dimmed (e.g. from 80% to 30%) to ensure ground-level AQI color gradients remain crisply readable.

---

## 2. API Security, Quotas & Key Protection

### A. Strict Server-Side Proxying
- **Vulnerability Avoidance:** Direct client-side calls to paid APIs (like Google Air Quality API) would expose the Google Cloud API key in the browser's Network tab and source code.
- **Architecture Requirement:** All external API requests **MUST go through `api/aqi_relay.php`**.
- Private API keys are stored in `data/credentials.json` or server environment variables, completely inaccessible from the public web.

### B. Rate Limiting & Denial-of-Service Defense
- The backend relay will implement client IP rate limiting (e.g., maximum 30 requests per minute per IP).
- Internal caching (`data/cache/aqi/`) ensures that even if 10,000 visitors view the site simultaneously, the server only queries upstream APIs **once every 30 minutes**.

---

## 3. Data Licensing & Attribution Compliance

1. **Copernicus Atmosphere Monitoring Service (CAMS) / Open-Meteo:**
   - Attribution requirement: Display *"Powered by Copernicus Atmosphere Monitoring Service & Open-Meteo"* in map attribution and analytics dialogs.
2. **Central Pollution Control Board (CPCB):**
   - Attribution requirement: *"Data Source: Central Pollution Control Board (CPCB), Govt. of India"*.
3. **Google Air Quality:**
   - Requires Google Maps branding if Google tiles or AQI endpoints are utilized.
