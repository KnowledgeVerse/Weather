# 3D Area Explorer: Multi-Product Selection, Dynamic Sidebar Controls & Immersive Viewport Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the **3D Area Explorer** from a restrictive single-product view into a fully synchronized **Multi-Product 3D Atmospheric System**, allowing simultaneous selection of multiple weather products (Lightning, Satellite, Radar, Advanced Radar), with **distinct tinted background color coding**, **dynamic context-aware sidebar controls** that reveal only active products' controls, **full text selectability** across sidebar values, and an **optimized default camera framing** that fills the viewport immersively.

**Architecture:**
1. **Multi-Product Selection Engine:** Replace radio inputs with multi-select checkboxes (`.atm3d-prod-chk`), backed by `this.enabledProducts = new Set()` in `Atmospheric3DViewer`. Allow toggling any combination of products simultaneously while ensuring at least one product remains active.
2. **Color-Coded Product Badges & Background Tinting:** Each product receives an assigned theme color applied to its card background tint, border glow, icon, and checkbox:
   - ⚡ **Lightning strokes:** Amber / Gold (`#f59e0b` / `rgba(245, 158, 11, 0.16)`)
   - 🛰️ **Satellite / clouds:** Purple / Fuchsia (`#c084fc` / `rgba(168, 85, 247, 0.16)`)
   - 📡 **Radar reflectivity:** Cyan / Sky Blue (`#0284c7` / `rgba(2, 132, 199, 0.16)`)
   - 🧭 **Advanced radar:** Emerald / Teal (`#10b981` / `rgba(16, 185, 129, 0.16)`)
   - 🌧️ **Rainfall:** Sky Blue (`#3b82f6` / `rgba(59, 130, 246, 0.16)`)
   - 🎯 **TITAN:** Violet (`#8b5cf6` / `rgba(139, 92, 246, 0.16)`)
   - ❄️ **Hail guidance:** Silver Ice (`#64748b` / `rgba(100, 116, 139, 0.16)`)
3. **Dynamic Context-Aware Sidebar Accordions:**
   - Automatically show/hide corresponding sidebar control sections based on active products:
     - Active **Lightning** $\rightarrow$ Show `#accSecLightning` (Lightning Strokes & Markers: Style mode, size, blink, height guide, kA badges).
     - Active **Satellite** $\rightarrow$ Show `#accSecSatellite` (Satellite 3D Structure: Thermal relief scale, warm cutoff, B13 palette).
     - Active **Radar** $\rightarrow$ Show `#accSecRadar` (Radar Sampling: Detail, interpolation, reflectivity threshold).
     - Active **Advanced Radar** $\rightarrow$ Show `#accSecRadarAdv` (Advanced Radar Products: Sweep, accumulation, storm speed, diagnostics).
     - Inactive products smoothly hide their respective control sections!
4. **Text Selectability Across Sidebar (`user-select: text`):**
   - Override restrictive `user-select: none` across the sidebar headers, labels, values, inputs, and sliders, enabling users to highlight, select, and copy parameters and values freely.
5. **Immersive Default Viewport Framing ("Window Bhara Sa Feel Ho"):**
   - Recalibrate initial camera distance from $1.57 \times \text{maxDim}$ down to an optimal $(0.62 \times \text{maxDim}, -0.75 \times \text{maxDim}, 0.58 \times \text{maxDim})$, or trigger an automatic smart `fitData(true)` on first scene render so the 3D domain fills the viewport completely.

**Tech Stack:** Three.js OrbitControls, Leaflet.js, CSS3 Glassmorphism, FontAwesome 6 icons.

---

## 1. Visual Context & Problem Analysis

### User Reference Imagery
- **Single Product Lock:** `<input type="radio" name="radAtmProduct">` forces users to view only 1 product at a time. The badge reads "ONE PRODUCT AT A TIME". The user wants simultaneous multi-product 3D visualization.
- **Text Selection Blocked:** Strict `user-select: none` on `.atm3d-accordion-header`, `.atm3d-chk-label`, and sidebar elements prevents selecting or copying text/numbers.
- **Sidebar Clutter & Lack of Context:** Sidebar currently displays Radar and Advanced Radar even when only Lightning is selected, while Satellite and Lightning controls are scattered or missing from the unified accordion list.
- **Camera Framing Too Distant:** Camera initializes too far away, making the 3D bounding box look small with large empty margins around it instead of filling the screen.
- **Monochrome Product Items:** Product items all look identical until clicked; they lack distinct background color tints that visually match the weather phenomena.

---

## 2. Proposed Architecture & UI/UX Design

### Option 1 (Recommended): Multi-Product Checkboxes + Dynamic Sidebar Accordions + Immersive Smart Fit
- **Multi-Product Toggle:** Replace radio buttons with stylish custom checkboxes. Users can toggle multiple layers simultaneously (e.g. Lightning + Satellite thermal clouds + Radar reflectivity).
- **Color-Coded Background Tinting:** Each product gets an assigned theme color that tints its card background, border, and icon when active.
- **Dynamic Accordion Visibility:**
  - Sidebar dynamically renders dedicated accordion sections matching currently active products:
    - `⚡ Lightning strokes` $\rightarrow$ `#accSecLightning` (Gold/Amber header)
    - `🛰️ Satellite / clouds` $\rightarrow$ `#accSecSatellite` (Purple/Fuchsia header)
    - `📡 Radar reflectivity` $\rightarrow$ `#accSecRadar` (Cyan/Sky header)
    - `🧭 Advanced radar` $\rightarrow$ `#accSecRadarAdv` (Emerald header)
  - When unchecked, the accordion smoothly hides via CSS transition.
- **Full Text Selectability:** Set `user-select: text` on all labels, values, inputs, and accordion titles.
- **Immersive Default Camera Framing:** Camera automatically frames the active bounding box at $(0.62 \times \text{maxDim}, -0.75 \times \text{maxDim}, 0.58 \times \text{maxDim})$ with smart aspect ratio scaling, filling the window canvas.

### Option 2: Tab-Switched Single Product Mode with Floating Popouts
- Retains radio buttons but adds sub-tabs.
- *Drawback:* Does not meet the user's explicit requirement for simultaneous multi-product viewing and dynamic sidebar controls.

> **Decision:** We proceed with **Option 1 (Recommended)**.

---

## 3. Product Theme Color Specification

| Product | Accent Color | Selected Background Tint | Border Glow |
| :--- | :---: | :---: | :---: |
| **⚡ Lightning strokes** | `#fbbf24` (Amber) | `linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(15, 23, 42, 0.95))` | `rgba(245, 158, 11, 0.5)` |
| **🛰️ Satellite / clouds** | `#c084fc` (Purple) | `linear-gradient(135deg, rgba(168, 85, 247, 0.2), rgba(15, 23, 42, 0.95))` | `rgba(168, 85, 247, 0.5)` |
| **📡 Radar reflectivity** | `#38bdf8` (Cyan) | `linear-gradient(135deg, rgba(2, 132, 199, 0.2), rgba(15, 23, 42, 0.95))` | `rgba(56, 189, 248, 0.5)` |
| **🧭 Advanced radar** | `#34d399` (Emerald) | `linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(15, 23, 42, 0.95))` | `rgba(52, 211, 153, 0.5)` |
| **🌧️ Rainfall** | `#60a5fa` (Blue) | `linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(15, 23, 42, 0.95))` | `rgba(96, 165, 250, 0.5)` |
| **🎯 TITAN** | `#a78bfa` (Violet) | `linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(15, 23, 42, 0.95))` | `rgba(167, 139, 250, 0.5)` |
| **❄️ Hail guidance** | `#94a3b8` (Ice) | `linear-gradient(135deg, rgba(148, 163, 184, 0.2), rgba(15, 23, 42, 0.95))` | `rgba(148, 163, 184, 0.5)` |

---

## 4. Implementation Steps & Task Breakdown

### Task 1: CSS Upgrades in `css/atmospheric_3d_viewer.css`
- [ ] Add `.atm3d-prod-item[data-prod="lightning"].active`, `.atm3d-prod-item[data-prod="satellite"].active`, etc., with distinctive tinted background gradients and borders.
- [ ] Allow text selection across sidebar:
  ```css
  .atm3d-sidebar, .atm3d-sidebar *, .atm3d-accordion-header span, .atm3d-accordion-body {
    user-select: text !important;
  }
  .atm3d-cam-btn, .atm3d-pill-btn, .atm3d-btn-primary, .atm3d-acc-icon {
    user-select: none;
  }
  ```
- [ ] Add transition styles for dynamic accordion hiding/showing (`.atm3d-accordion.product-hidden { display: none !important; }`).

### Task 2: Multi-Product HTML & JavaScript Upgrades in `js/atmospheric_3d_viewer.js`
- [ ] Replace `<input type="radio" name="radAtmProduct">` with `<input type="checkbox" class="atm3d-prod-chk" onchange="Atmospheric3D.toggleProduct('...')">`.
- [ ] Update header badge from "ONE PRODUCT AT A TIME" to "MULTI-SENSOR 3D".
- [ ] Implement `toggleProduct(prodKey)` method:
  - Toggles product in `this.enabledProducts`.
  - Ensures at least 1 product remains selected (if user tries to deselect the last active product, keep it enabled with a subtle toast).
  - Calls `syncProductUI()`, `syncDynamicAccordions()`, and `rebuildAllActiveLayers()`.
- [ ] Implement `syncDynamicAccordions()`:
  - Evaluates `this.enabledProducts`.
  - Shows `#accSecLightning` if `lightning` is enabled; otherwise hides it.
  - Shows `#accSecSatellite` if `satellite` is enabled; otherwise hides it.
  - Shows `#accSecRadar` if `radar` is enabled; otherwise hides it.
  - Shows `#accSecRadarAdv` if `advanced_radar` is enabled; otherwise hides it.

### Task 3: Build Missing Dedicated Accordions in Left Sidebar
- [ ] Add `#accSecLightning` accordion to left sidebar with Amber theme (Marker style, symbol size, blink pulse, height guide, kA badge mode).
- [ ] Add `#accSecSatellite` accordion to left sidebar with Purple theme (Thermal relief scale slider, warm cutoff slider, B13 palette selector).
- [ ] Unify all controls so no floating detached cards are needed.

### Task 4: Immersive Default Camera Framing Optimization
- [ ] Update initial camera position in `initThreeJS()`:
  - Set camera to $(0.62 \times \text{maxDim}, -0.75 \times \text{maxDim}, 0.58 \times \text{maxDim})$.
  - Call `this.fitData(true)` with smooth 0.85 view padding on first open, ensuring the 3D ground domain fills the canvas completely without empty wasted space.

### Task 5: Testing & Verification
- [ ] Validate JavaScript syntax with `node -c js/atmospheric_3d_viewer.js`.
- [ ] Bump cache busters to `?v=3.7` in `India_Lightning.html` and `Bihar_Lightning.html`.
- [ ] Verify HTTP 200 responses on local server `127.0.0.1:8080`.
- [ ] Verify multi-product selection: selecting both Lightning and Satellite shows both 3D layers simultaneously.
- [ ] Verify sidebar dynamic accordion filtering: selecting Lightning reveals Lightning controls; selecting Satellite reveals Satellite controls.
- [ ] Verify text selection: text, labels, and numbers in sidebar can be highlighted and copied.

---

## 5. Global Constraints & Commitments
- Strictly preserve all existing camera controls, 10 presets, floating console, and bottom toolbar buttons.
- Follow `AGENTS.md` (no shortcuts, state-of-the-art UI/UX, dark glassmorphism, responsive palettes).
- Maintain 100% parity across `India_Lightning.html` and `Bihar_Lightning.html`.
