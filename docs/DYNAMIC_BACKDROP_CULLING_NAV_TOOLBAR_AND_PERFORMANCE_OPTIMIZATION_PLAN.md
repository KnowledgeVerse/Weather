# Dynamic Camera-Facing 3D Cage Culling, Navigation Toolbar Visibility, & Performance Optimization Plan

## 1. Executive Summary & Root Cause Analysis

Based on your user request and attached screenshots (`media_1795070500878_4597d975.png`), three critical areas require deep architectural enhancement:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 THREE CORE CHALLENGES                                  │
├───────────────────────────────┬───────────────────────────────┬────────────────────────┤
│ 1. Nav Toolbar Missing        │ 2. Single-Side Boundary Hide  │ 3. Website Open Delay  │
│    (`.atm3d-float-nav`)       │    (Static South-Only Hide)   │    (10-14s Latency)    │
├───────────────────────────────┼───────────────────────────────┼────────────────────────┤
│ • .atm3d-b13-legend has       │ • hideFront was hardcoded to  │ • api/satellite_relay  │
│   z-index: 200 spanning       │   South wall only.            │   had 60s cache TTL,   │
│   left:20px to right:20px.    │ • When orbiting 360°, North,  │   triggering blocking  │
│ • Completely covers bottom-   │   East, or West faces cut     │   12s curl calls on    │
│   right nav buttons!          │   directly in front of view.  │   single-threaded PHP! │
│ • .atm3d-float-nav had        │ • Needs Dynamic Camera-Facing │ • resolveJurisdictions │
│   z-index: 10 with no         │   Back-Face Culling in real-  │   deep-scanned 700+    │
│   pointer-events priority.    │   time during 3D rotation.    │   polygons on open.    │
└───────────────────────────────┴───────────────────────────────┴────────────────────────┘
```

---

## 2. Technical Solution & Mathematical Formulations

### A. Dynamic Azimuth-Aware Camera-Facing Culling (3D Bounding Cage)
In 3D computer graphics and scientific plotting (Matplotlib, ParaView), the viewing camera orbits the bounding box centered at $(0, 0, 0)$.

Let the vector from the scene center $(0, 0, 0)$ to the camera position $(cam_x, cam_y)$ be:
$$\vec{C}_{cam} = (cam_x, cam_y)$$

The 4 bounding walls of the domain $[-hw, hw] \times [-hh, hh]$ have outward normal vectors:
- **South Wall ($Y = -hh$):** $\vec{n}_S = (0, -1) \implies \vec{n}_S \cdot \vec{C}_{cam} = -cam_y$
- **North Wall ($Y = +hh$):** $\vec{n}_N = (0, +1) \implies \vec{n}_N \cdot \vec{C}_{cam} = +cam_y$
- **East Wall ($X = +hw$):** $\vec{n}_E = (+1, 0) \implies \vec{n}_E \cdot \vec{C}_{cam} = +cam_x$
- **West Wall ($X = -hw$):** $\vec{n}_W = (-1, 0) \implies \vec{n}_W \cdot \vec{C}_{cam} = -cam_x$

**Visibility Rule:**
- If $\vec{n} \cdot \vec{C}_{cam} > 0$: The wall is **Facing the Camera (Foreground Obstruction)** $\implies$ **HIDE IT!**
- If $\vec{n} \cdot \vec{C}_{cam} \le 0$: The wall is **Facing Away from Camera (Backdrop Frame)** $\implies$ **SHOW IT!**

**Real-Time Triggering:**
Hooked directly into `controls.addEventListener('change', ...)`:
Whenever the user rotates, pitches, zooms, or during `360° Orbit`, the visible wireframe edges and corner pillars update instantly and seamlessly. No matter which angle you look from, the front-facing walls always disappear automatically!

---

### B. Navigation Toolbar Visibility & Layout Isolation
1. **Z-Index Hierarchy Fix:**
   - `#atm3dCanvasHost`: `z-index: 1`
   - `.atm3d-bottom-legend`: `z-index: 100; left: 14px; bottom: 8px;`
   - `.atm3d-b13-legend`: `z-index: 150; left: 20px; right: auto; width: calc(100% - 380px); max-width: 520px; bottom: 12px;`
   - `.atm3d-float-nav`: `z-index: 500; position: absolute; bottom: 14px; right: 18px; pointer-events: auto;`
2. **Visual Parity:**
   Restores all 8 buttons in premium dark glassmorphism:
   `[ + ] [ - ] [ Fit data ] [ 3D view ] [ Focus point ] [ 360° Orbit ] [ 360° Pitch ] [ Flip View ]`
   with active state highlights and crisp cyan/orange hover effects.

---

### C. Website & 3D Area Explorer Fast Load Optimization
1. **PHP Satellite Relay Cache Optimization (`api/satellite_relay.php`):**
   - Increase `satellite_frames_cache.json` TTL from 60 seconds to 300 seconds (5 minutes).
   - Implement **Stale-While-Revalidate**: If cache exists, return it immediately (< 5 ms) instead of stalling the single-threaded PHP server for 12 seconds on external IMD timeouts!
2. **Lightning Relay Fast-Path (`fetch_nova_lightning.php`):**
   - If local cache `data/live_lightning_iitm.json` is fresh or server is under load, serve local JSON cache with `X-Cache-Status: HIT` immediately.
3. **Async / Non-Blocking Jurisdiction Resolution (`resolveJurisdictions`):**
   - Pre-filter districts using bounding box min/max check ($O(1)$) instead of looping through all polygon vertices synchronously ($O(N \cdot M)$).
   - Defer jurisdiction resolution to `requestIdleCallback` / `setTimeout(..., 50)` so the 3D Area Explorer modal opens instantly without freezing the UI.

---

## 3. Step-by-Step Implementation Roadmap

```mermaid
flowchart TD
    A["User Request & Diagnosis"] --> B["Step 1: CSS Layout & Z-Index Isolation"]
    B --> C["Step 2: Real-Time Azimuth Dynamic 3D Cage Culling"]
    C --> D["Step 3: OrbitControls Real-time Event Hook"]
    D --> E["Step 4: Performance Caching (PHP Relay & Pre-filter)"]
    E --> F["Step 5: Verification & Version Bump v=3.1"]
```

### Step 1: CSS Layout & Z-Index Isolation (`css/atmospheric_3d_viewer.css`)
- Update `.atm3d-b13-legend`: Remove `right: 20px;`. Set `left: 20px; right: auto; max-width: 500px; z-index: 150;`.
- Update `.atm3d-float-nav`: Elevate `z-index: 500; bottom: 14px; right: 18px; pointer-events: auto;`.
- Ensure dark theme contrast and responsiveness on all display widths.

### Step 2 & 3: Dynamic Azimuth-Aware 3D Cage Culling (`js/atmospheric_3d_viewer.js`)
- Refactor `buildAtmosphericCage(bbox)` to construct segmented wireframe meshes with independent line buffers for the 4 walls (South, East, North, West) and 4 corner pillars.
- Add `updateDynamicBackdropCage()` method:
  - Calculates camera vector $\vec{C}_{cam} = (camera.position.x, camera.position.y)$.
  - Evaluates dot products for each wall.
  - Dynamically sets `visible = (dot <= 0)` for walls and backdrop pillars.
- Attach `updateDynamicBackdropCage()` to `controls.addEventListener('change', ...)`.

### Step 4: High-Performance Caching & Non-Blocking Open
- In `api/satellite_relay.php`:
  - Extend frames cache TTL to 300 seconds.
  - Return cached frames instantly if available.
- In `fetch_nova_lightning.php`:
  - Optimize cache lookup and reduce curl connection timeouts.
- In `js/atmospheric_3d_viewer.js`:
  - Optimize `resolveJurisdictions()` with fast bbox reject so modal pops up in < 50ms.

### Step 5: Version Bump & Verification
- Update asset query strings to `?v=3.1` in `India_Lightning.html` and `Bihar_Lightning.html`.
- Run JavaScript syntax check (`node -c`).
- Test HTTP 200 response and benchmark load time via `curl.exe`.

---

## 4. Verification & Testing Matrix

| Component | Test Case | Success Criteria |
| :--- | :--- | :--- |
| **Nav Toolbar** | Open Satellite / Lightning 3D View | Floating bar with 8 buttons is fully visible and clickable in bottom-right corner without any overlay blockage. |
| **Dynamic Cage** | Rotate scene 360° (Orbit / Mouse drag) | Whichever face faces the user automatically has its boundary lines/pillars hidden; only the backdrop frame is drawn. |
| **Initial Load** | Refresh `India_Lightning.html` | Page loads in < 1 second without 12-second single-threaded PHP freezes. |
| **Modal Open** | Click "▧ Draw area · Explore in 3D" | Modal opens immediately without UI stutter or freezing. |

---

## 5. Decision & Confirmation

- **Option 1 (Recommended):** Proceed with full implementation of Real-time Dynamic Azimuth-Aware 3D Cage Culling, Z-index Navigation Toolbar restoration, and PHP/JS load caching optimizations.
