# Priority Layers: Interactive 3D Weather Explorer Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the separate, static, and vertical-space-consuming `#nova3dExploreCard` into an ultra-modern **Interactive 3D Button** nestled seamlessly as the 6th card in the **Priority Layers** 2×3 grid (`#wlsLayerSwitcher`), which smoothly reveals an interactive glassmorphic control drawer containing all area inspection options (`Draw area · Explore in 3D`, `Use map extent`, `Clear area`, and live status telemetry).

**Architecture:** 
1. **6th Priority Slot Integration**: Add `.wls-switch-card#wlsCard3DExplore` into `#wlsLayerSwitcher`, completing the 2-column grid alongside Lightning, Satellite, Forecast, DeepMind, and Radar.
2. **Interactive 3D Micro-Styling**: Holographic cyan/indigo 3D cube badge, micro-shimmer hover effects, active luminous glow, and toggle chevron.
3. **Smooth Glassmorphic Expandable Drawer**: An accordion-like slide-down drawer (`#wls3dExploreDrawer`) positioned seamlessly under the Priority Layers grid, rendering all existing features without screen clutter.
4. **Full IMD NOVA Parity & State Retention**: Retain all existing Leaflet rectangle drawing hooks (`Atmospheric3D.startRectangleDraw()`, `exploreMapExtent()`, `clearArea()`, keyboard shortcuts `Esc`), synchronizing button states across both `India_Lightning.html` and `Bihar_Lightning.html`.

**Tech Stack:** HTML5, CSS3 Glassmorphism, Leaflet.js, Three.js (`atmospheric_3d_viewer.js`), FontAwesome 6 icons.

---

## 1. Visual Context & User Analysis

### Current Layout Comparison
- **Empty Grid Space:** In the Priority Layers container (`#wlsLayerSwitcher`), there are currently 5 cards (Lightning, Satellite, Forecast, DeepMind, Radar) displayed in a 2-column grid (`grid-template-columns: repeat(2, 1fr)`). This leaves an awkward empty gap in the 6th slot.
- **Vertical Clutter:** Directly beneath Priority Layers, `#nova3dExploreCard` occupies ~180px of vertical space displaying static text, large action buttons, and instructions even when the user is not actively drawing an area.
- **User Expectation:** Replace that large separate card with an **interactive 3D button** directly in Priority Layers. Clicking this button reveals all the exploration options dynamically and cleanly.

---

## 2. Proposed Architecture & Design Options

### Option 1 (Recommended): Integrated 6th Grid Card + Smooth Animated Glass Drawer
* **Priority Grid Slot 6:** Add `.wls-switch-card#wlsCard3DExplore` with:
  - 3D Holographic Cube Icon (`<i class="fas fa-cube"></i>`) with cyan-purple gradient background.
  - Title: **3D Explorer**
  - Subtitle: **Weather Volume**
  - Right Action: Interactive Badge / Chevron Button (`[ 3D AREA ▾ ]` or animated 3D toggle indicator).
* **Expandable Drawer (`#wls3dExploreDrawer`):**
  - Smooth height transition (`max-height: 0` $\rightarrow$ `max-height: 240px`, `cubic-bezier(0.16, 1, 0.3, 1)`).
  - Clean glassmorphism: `background: rgba(15, 23, 42, 0.95)`, `backdrop-filter: blur(12px)`, cyan accent borders.
  - Houses the 3 action buttons:
    1. `▧ Draw area · Explore in 3D` (Highlight pulsing cyan border when active)
    2. `Use map extent` (Directly opens full visible map in 3D)
    3. `Clear area` (Clears current selection)
  - Interactive live drawing status badge (`Ready: Draw area or click extent`, with pulse dot).
* **Benefits:** Zero space waste, perfectly fills the 2×3 grid, seamless animations, intuitive mobile & desktop UX.

### Option 2: Floating Popover Attached to 6th Card
* The 6th card acts as a button that triggers a floating dropdown flyout overlay rather than an inline accordion drawer.
* *Drawback:* Can occlude underlying layers or get cut off on smaller screens.

> **Decision:** We proceed with **Option 1 (Recommended)** as it provides the most cohesive, polished, and space-efficient layout.

---

## 3. UI/UX Specifications

### 3.1 Slot 6 Card HTML (`#wlsCard3DExplore`)
```html
<!-- Card 6: 🧊 3D Weather Area Explorer Interactive Card -->
<div class="wls-switch-card wls-switch-card-3d" id="wlsCard3DExplore" onclick="toggle3DExploreDrawer()" title="Explore Weather in 3D (Draw Area or Current Extent)">
  <div class="wls-card-left">
    <div class="wls-card-icon cube-3d-icon">
      <i class="fas fa-cube"></i>
    </div>
    <div class="wls-card-meta">
      <div class="wls-card-title">3D Explorer</div>
      <div class="wls-card-sub">Weather Volume</div>
    </div>
  </div>
  <div class="wls-card-right">
    <span class="wls-3d-badge-pill" id="wls3dBadgePill">
      <span>3D</span> <i class="fas fa-chevron-down" id="wls3dChevron"></i>
    </span>
  </div>
</div>
```

### 3.2 Smooth Glassmorphic Drawer HTML (`#wls3dExploreDrawer`)
```html
<!-- Expandable 3D Area Exploration Drawer -->
<div class="wls-3d-explore-drawer" id="wls3dExploreDrawer">
  <div class="wls-3d-drawer-inner">
    <div class="wls-3d-drawer-header">
      <span class="wls-3d-drawer-title">
        <i class="fas fa-cube" style="color:#38bdf8;"></i> Explore a weather area
      </span>
      <span class="nova-3d-badge">3D AREA</span>
    </div>
    <div class="wls-3d-drawer-desc">
      Enable layers above, then draw a rectangle to inspect their values together in 3D.
    </div>

    <!-- Action Buttons Row -->
    <div class="nova-3d-btn-grid-3">
      <button type="button" class="nova-3d-action-btn nova-3d-btn-primary" id="btnNovaDrawArea" onclick="Atmospheric3D.startRectangleDraw()" title="Draw a rectangle on the map to inspect in 3D">
        <i class="fas fa-vector-square"></i>
        <span>▧ Draw area · 3D</span>
      </button>
      <button type="button" class="nova-3d-action-btn" id="btnNovaMapExtent" onclick="Atmospheric3D.exploreMapExtent()" title="Use currently visible map bounds">
        <span>Use map extent</span>
      </button>
      <button type="button" class="nova-3d-action-btn" id="btnNovaClearArea" onclick="Atmospheric3D.clearArea()" title="Clear rectangle area selection">
        <span>Clear area</span>
      </button>
    </div>

    <!-- Status & Shortcut Instruction -->
    <div class="nova-3d-instruction">
      <span>Draw on map: drag rectangle or click opposite corners. <kbd>Esc</kbd> cancels.</span>
    </div>
    <div class="nova-3d-status-bar" id="nova3dStatusText">
      <span class="nova-3d-status-dot"></span>
      <span id="nova3dStatusLabel">Ready: Draw area or click extent</span>
    </div>
  </div>
</div>
```

---

## 4. Implementation Steps & Task Breakdown

### Task 1: CSS Upgrades in `css/atmospheric_3d_viewer.css`
- [ ] Add `.wls-switch-card-3d` gradient styling, animated border glow, and `.cube-3d-icon` styling.
- [ ] Add `.wls-3d-badge-pill` with subtle cyan border, text, and rotating chevron.
- [ ] Add `.wls-3d-explore-drawer` with smooth accordion expansion (`transition: max-height 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease`), glassmorphic background, and responsive padding.
- [ ] Ensure dark mode and light theme compatibility.

### Task 2: Update `India_Lightning.html`
- [ ] Insert `#wlsCard3DExplore` as Card 6 inside `#wlsLayerSwitcher`.
- [ ] Insert `#wls3dExploreDrawer` directly beneath `#wlsLayerSwitcher`.
- [ ] Remove the obsolete static `#nova3dExploreCard`.
- [ ] Add `toggle3DExploreDrawer(forceState)` JavaScript helper function to smoothly expand/collapse the drawer and rotate the chevron.
- [ ] Automatically expand drawer when `Atmospheric3D.startRectangleDraw()` is invoked.

### Task 3: Update `Bihar_Lightning.html`
- [ ] Mirror the exact Card 6, Drawer HTML, and JavaScript functions in `Bihar_Lightning.html`.
- [ ] Verify identical UI behavior and styling.

### Task 4: Integration with `js/atmospheric_3d_viewer.js`
- [ ] Connect `Atmospheric3D.clearArea()` and `startRectangleDraw()` to update `#nova3dStatusLabel` inside `#wls3dExploreDrawer`.
- [ ] Highlight `#wlsCard3DExplore` with an active glowing cyan border when an active 3D bounding box is set on the map.

### Task 5: Testing & Verification
- [ ] Validate JavaScript syntax with `node -c js/atmospheric_3d_viewer.js`.
- [ ] Verify HTTP 200 responses on local server `127.0.0.1:8080` for both dashboards.
- [ ] Test click interactions: Clicking the 3D Explorer card smoothly toggles the drawer.
- [ ] Test "Draw area · 3D" initiates Leaflet rectangle drawing and updates status.
- [ ] Test "Use map extent" immediately opens the 3D Area Explorer modal.
- [ ] Test "Clear area" clears the rectangle and updates status.

---

## 5. Global Constraints & Commitments
- **Zero Loss of Features:** All 3D drawing, map extent capture, and area clearing functionality must be preserved.
- **Design Quality:** Strictly follow `AGENTS.md` (premium dark glassmorphism `#38bdf8`, clean animations, zero workarounds).
- **Dual-Dashboard Parity:** Both `India_Lightning.html` and `Bihar_Lightning.html` must remain 100% in sync.
