# Fix: Sidebar DOM Nesting & Lightning Filter Stacking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the intended DOM hierarchy inside `#weatherLayersSidebar` across both `India_Lightning.html` and `Bihar_Lightning.html` so that **Priority Layers** (with all 6 cards and expandable 3D drawer) sits cleanly at the top, and **Lightning Filter** (`#lightningTimePanel`) remains docked inside `#weatherLayersSidebar` directly below Priority Layers without floating or overlapping.

**Architecture:** 
1. **Root Cause Analysis:** In the previous update, two closing `</div>` tags were inserted prematurely:
   - Line 108 closed `#wlsLayerSwitcher` *before* Card 6 (`#wlsCard3DExplore`), throwing Card 6 outside the 2-column grid.
   - Line 158 closed `#weatherLayersSidebar` *before* `#wlsLightningSection`.
   - Because `#weatherLayersSidebar` closed early, `#wlsLightningSection` and `#lightningTimePanel` fell outside the sidebar container.
   - Outside `#weatherLayersSidebar`, `#lightningTimePanel` lost its docked CSS rule (`position: relative !important`) and reverted to its standalone rule (`position: fixed; top: 138px; right: 14px; z-index: 999;`), causing it to float directly over Priority Layers.
2. **Structural Fix:** Rebalance all `<div>` tags so that DIV depth at `#wlsLightningSection` is strictly **1** (directly inside `<div id="weatherLayersSidebar">`). Card 6 is placed inside `#wlsLayerSwitcher` (slot 6), and `#wls3dExploreDrawer` sits inside `.wls-priority-segment` below the grid.
3. **Dual Parity:** Apply identical structural fixes to both `India_Lightning.html` and `Bihar_Lightning.html`.

**Tech Stack:** HTML5, CSS3 Glassmorphism, Leaflet.js, DOM validation scripts.

---

## 1. Visual Context & Error Diagnostics

### Diagnostic Depth Analysis
| Location | Current Depth | Correct Depth | Status |
| :--- | :---: | :---: | :--- |
| `<div id="weatherLayersSidebar">` | 1 | 1 | Root sidebar container |
| `<div class="wls-priority-segment">` | 2 | 2 | Priority segment |
| `<div class="wls-layer-switcher" id="wlsLayerSwitcher">` | 3 | 3 | 2×3 grid container |
| Card 1 through Card 5 | 3 | 3 | Inside grid |
| Card 6 (`#wlsCard3DExplore`) | **2 (Outside grid!)** | **3 (Inside grid)** | ❌ Bug: was outside grid |
| `</div>` closing `wlsLayerSwitcher` | Line 108 | Line 128 | ❌ Bug: closed before Card 6 |
| `#wls3dExploreDrawer` | 2 | 2 | Inside `.wls-priority-segment` |
| `</div>` closing `.wls-priority-segment` | Line 129 | After drawer | Misplaced |
| Depth before `#wlsLightningSection` | **-1 (Closed sidebar!)** | **1 (Inside sidebar)** | ❌ Critical: Sidebar closed prematurely |

---

## 2. Proposed Architecture & Solution: Option 1 (Recommended)

### Correct DOM Blueprint
```html
<!-- DOCKED RIGHT-SIDE WEATHER LAYERS & HUD SIDEBAR -->
<div id="weatherLayersSidebar" class="weather-layers-sidebar"> <!-- [DEPTH 1] -->

  <!-- 1. TOP PRIORITY WEATHER LAYERS SEGMENT -->
  <div class="wls-priority-segment"> <!-- [DEPTH 2] -->
    <div class="wls-segment-header"> <!-- [DEPTH 3] -->
      <div class="wls-segment-title">
        <i class="fas fa-layer-group" style="color:#38bdf8;"></i>
        <span>Priority Layers</span>
      </div>
      <span class="wls-segment-badge"><i class="fas fa-star" style="font-size:7px; margin-right:3px; color:#fde047;"></i>CORE</span>
    </div>

    <!-- 2×3 Grid with all 6 Cards -->
    <div class="wls-layer-switcher" id="wlsLayerSwitcher"> <!-- [DEPTH 3] -->
      <!-- Card 1: Lightning -->
      <div class="wls-switch-card" id="wlsCardLightning">...</div>
      <!-- Card 2: Satellite -->
      <div class="wls-switch-card" id="wlsCardSatellite">...</div>
      <!-- Card 3: Forecast -->
      <div class="wls-switch-card" id="wlsCardModelForecast">...</div>
      <!-- Card 4: DeepMind -->
      <div class="wls-switch-card" id="wlsCardDeepMind">...</div>
      <!-- Card 5: Radar -->
      <div class="wls-switch-card" id="wlsCardRadar">...</div>
      <!-- Card 6: 3D Weather Explorer (Slot 6) -->
      <div class="wls-switch-card wls-switch-card-3d" id="wlsCard3DExplore" onclick="toggle3DExploreDrawer()">
        ...
      </div>
    </div> <!-- Closes wlsLayerSwitcher [DEPTH 2] -->

    <!-- Expandable 3D Area Exploration Drawer -->
    <div class="wls-3d-explore-drawer" id="wls3dExploreDrawer">
      <div class="wls-3d-drawer-inner">
        ...
      </div>
    </div> <!-- Closes wls3dExploreDrawer [DEPTH 2] -->

  </div> <!-- Closes wls-priority-segment [DEPTH 1] -->

  <!-- 2. LIGHTNING SECTION (DOCKED BELOW PRIORITY LAYERS) -->
  <div id="wlsLightningSection" style="display:flex; flex-direction:column; gap:10px;"> <!-- [DEPTH 2] -->
    <div id="lightningTimePanel">
      ...
    </div>
    <div id="dssCloudLegend">...</div>
    <div id="lightningLegend">...</div>
  </div> <!-- Closes wlsLightningSection [DEPTH 1] -->

  <!-- 3. SATELLITE SECTION -->
  <div id="wlsSatelliteSection">...</div>

</div> <!-- Closes weatherLayersSidebar [DEPTH 0] -->
```

---

## 3. Implementation Tasks

### Task 1: Fix Tag Nesting in `India_Lightning.html`
- [ ] Move Card 6 (`#wlsCard3DExplore`) inside `<div class="wls-layer-switcher" id="wlsLayerSwitcher">`.
- [ ] Ensure `wlsLayerSwitcher` closes cleanly right after Card 6.
- [ ] Place `#wls3dExploreDrawer` inside `.wls-priority-segment` right after `wlsLayerSwitcher`.
- [ ] Close `.wls-priority-segment` with exactly one `</div>`.
- [ ] Verify that at the start of `<div id="wlsLightningSection"`, the DIV depth from `<div id="weatherLayersSidebar"` is exactly **1**.

### Task 2: Fix Tag Nesting in `Bihar_Lightning.html`
- [ ] Apply the identical tag rebalancing to `Bihar_Lightning.html`.
- [ ] Verify DIV depth at `#wlsLightningSection` is exactly **1**.

### Task 3: CSS Enforcement for Docked Lightning Filter
- [ ] In `css/atmospheric_3d_viewer.css`, ensure `.weather-layers-sidebar` has `display: flex; flex-direction: column;`.
- [ ] Verify `#weatherLayersSidebar #lightningTimePanel` has `position: relative !important; top: auto !important; right: auto !important;`.
- [ ] Ensure `#wlsPrioritySegment` or `.wls-priority-segment` has `order: 1` and `#wlsLightningSection` has `order: 2` (or natural flex flow).

### Task 4: Automated Verification
- [ ] Run `python scripts/check_nesting.py` and confirm `DIV depth at wlsLightningSection: 1` for both `India_Lightning.html` and `Bihar_Lightning.html`.
- [ ] Validate JavaScript syntax with `node -c js/atmospheric_3d_viewer.js`.
- [ ] Verify HTTP 200 responses on local server `127.0.0.1:8080`.
- [ ] Bump cache busters to `?v=3.6`.
