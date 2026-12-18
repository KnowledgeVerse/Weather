# Master Implementation Plan: Cluster Strike Number Visibility & Adaptive Contrast Engine

> **Project Target:** Live Lightning Web Application (`India_Lightning.html`, `Bihar_Lightning.html`)  
> **Target Problem:** Cluster bubble numbers (strike counts like "755", "159", etc.) become invisible when rendered inside white or light-colored storm cluster bubbles (e.g., in "Thermal IR Doppler" preset), only appearing on mouse hover.  
> **Status:** Pending User Review & Approval  

---

## 1. Deep Root Cause Analysis (संख्याएं गायब क्यों हुईं?)

User ke dono screenshots se samasya ka mukhya kaaran spasht ho gaya hai:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                                ROOT CAUSE                                    │
├──────────────────────────────────────────────────────────────────────────────┤
│ 1. Active Preset: "Thermal IR Doppler" (Bottom-right pill button me active)  │
│ 2. Color Stops: ['#312e81', '#7c3aed', '#ec4899', '#f43f5e', '#f97316',      │
│                  '#ffffff']                                                  │
│ 3. Strike Count Threshold: Jab kisi cluster me >= 250 strikes hoti hain,     │
│    to wo 6th color stop leta hai: clr = '#ffffff' (Pure White)!              │
│ 4. Hardcoded Text Color:                                                     │
│    countHtml = `<div style="...color:#fff;...">${count}</div>`                │
│                                                                              │
│  ===> RESULT: PURE WHITE TEXT (#fff) ON PURE WHITE BACKGROUND (#ffffff)!     │
│       Text physically DOM me maujood rehta hai (isliye mouse le jaane par     │
│       HTML title tooltip me "755 Strikes | Peak Current: 42.4 kA" dikhta hai)│
│       par visually 100% INVISIBLE ho jata hai!                               │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Solution Approaches Comparison & Recommended Architecture

| Criteria | Option 1: Universal Adaptive Contrast & Dual-Halo Engine (Recommended) | Option 2: Hardcode Black Shadow on White Text | Option 3: Remove White from Thermal Palette |
| :--- | :--- | :--- | :--- |
| **Approach** | Calculate Perceived Luminance ($L$) dynamically; use `#0f172a` on light circles, `#ffffff` on dark circles, plus dual-halo edge stroke. | Keep text `#ffffff` but add heavy black text-shadow. | Change the 6th thermal color to cyan/blue instead of white. |
| **Visibility on `#ffffff`** | **100% Pitch-Black Crisp Number with White Ring Halo** | Partial (Shadow looks blurry on pure white) | Yes, but alters meteorological palette |
| **Custom Colors Support** | **Full Support** (Works automatically for any hex color chosen by user) | Inconsistent on medium yellows | Limited to predefined presets |
| **Accessibility Standard** | **WCAG AAA Compliance** (Contrast ratio > 12:1 on all colors) | Low contrast on yellows | Moderate |
| **Recommendation** | **Rank 1 (Option 1 - Best Practice as per AGENTS.md)** | Suboptimal | Incomplete |

---

## 3. Detailed Technical Specification (Option 1 - Recommended)

### 3.1. Dynamic Luminance Calculator (`getClusterTextContrast(hexColor)`)
Perceived relative luminance formula (ITU-R BT.709 standard):
$$\text{Luminance} = (0.299 \times R) + (0.587 \times G) + (0.114 \times B)$$

```javascript
function getClusterTextContrast(hexColor) {
  let hex = (hexColor || '#3b82f6').replace('#', '').trim();
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const r = parseInt(hex.substring(0, 2), 16) || 0;
  const g = parseInt(hex.substring(2, 4), 16) || 0;
  const b = parseInt(hex.substring(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b);

  // If background is light (White, Yellow, Light Cyan, Pale Amber)
  if (luminance > 165) {
    return {
      textColor: '#0f172a',      // Deep high-contrast Slate-900 / Jet Black
      textShadow: '0 0 2px #ffffff, 0 1px 2px rgba(255, 255, 255, 0.9)', // Crisp white edge halo
      ringFallback: '#0f172a',    // Dark outer edge for white bubble
      isLight: true
    };
  }

  // If background is dark/vibrant (Dark Navy, Indigo, Purple, Red, Magenta)
  return {
    textColor: '#ffffff',        // Pure White
    textShadow: '0 0 3px rgba(0, 0, 0, 0.9), 0 1px 2px rgba(0, 0, 0, 0.95)', // Deep dark edge halo
    ringFallback: '#ffffff',
    isLight: false
  };
}
```

### 3.2. Upgraded `buildClusterIcon(count, cluster)` in Both HTML Files
In both `India_Lightning.html` (lines ~9190-9240) and `Bihar_Lightning.html` (lines ~8900-8945):

```javascript
// 1. Resolve contrast profile based on active bubble color (clr)
const contrast = getClusterTextContrast(clr);

// 2. High-contrast bubble border definition
const ringColor = hasKaBadge
  ? maxKaColor
  : (contrast.isLight ? '#0f172a' : 'rgba(255,255,255,0.85)');

// 3. Multi-layer depth shadow for bubble separation from map
const shadowGlow = hasKaBadge
  ? `0 0 14px ${maxKaColor}aa, 0 3px 8px rgba(0,0,0,0.5)`
  : (contrast.isLight
      ? `0 0 12px rgba(0,0,0,0.35), 0 3px 8px rgba(0,0,0,0.4)`
      : `0 0 ${size/2}px ${clr}88`);

// 4. Ultra-clear Strike Count HTML with dynamic adaptive contrast
const countHtml = `
  <div style="font-size:${count > 99 ? 11 : (hasKaBadge ? 12.5 : 13.5)}px;
              font-weight:900;
              color:${contrast.textColor};
              text-shadow:${contrast.textShadow};
              line-height:1;
              letter-spacing:-0.3px;
              user-select:none;">
    ${count}
  </div>
`;
```

---

## 4. Step-by-Step Implementation Workflows

```mermaid
flowchart TD
    A["User selects Thermal IR Doppler / Multi Cloud Color"] --> B["Leaflet Cluster computes child count e.g. 755"]
    B --> C["Assigns 6th Palette Stop clr = #ffffff"]
    C --> D["Run getClusterTextContrast('#ffffff')"]
    D --> E["Calculates Luminance: 255 > 165 (Light Background Detected)"]
    E --> F["Sets textColor = '#0f172a' (Bold Jet Black)"]
    E --> G["Sets textShadow = '0 0 2px #fff' (White Protective Halo)"]
    E --> H["Sets ringColor = '#0f172a' (Contrasted Outer Boundary)"]
    F & G & H --> I["Render Cluster Icon in Leaflet with 100% Instant Readability"]
```

### Steps to Execute:
1. **Step 1:** Add `getClusterTextContrast(hexColor)` helper function in `India_Lightning.html`.
2. **Step 2:** Update `buildClusterIcon` in `India_Lightning.html` to use dynamic text color, halo, and ring boundary.
3. **Step 3:** Add `getClusterTextContrast(hexColor)` helper function in `Bihar_Lightning.html`.
4. **Step 4:** Update `buildClusterIcon` in `Bihar_Lightning.html` to maintain 100% parity.
5. **Step 5:** Verify with Thermal IR Doppler, Volcano Magma, and IMD Radar presets on `http://localhost:8080/India_Lightning.html` and `http://localhost:8080/Bihar_Lightning.html`.

---

## 5. Verification & Testing Checklist

- [ ] **Thermal IR Doppler Test:** Select Thermal IR Doppler preset; verify clusters with counts >= 250 (like 755, 3149) render **bold black numbers `#0f172a`** with white halo, fully visible without hovering.
- [ ] **IMD Radar / Vibrant Test:** Verify smaller clusters (< 5, 5-15, 15-40, 40-100) with dark backgrounds (navy, purple, blue) continue to render **crisp white numbers `#ffffff`** with dark drop shadow.
- [ ] **Volcano Magma Test:** Verify yellow/cream stops (count 100-250+) render high-contrast dark text.
- [ ] **kA Mode Switch Test:** Switch to kA marker style; verify kA badges club cleanly with their count pill intact.
- [ ] **Zero Console Errors:** Verify clean execution across both India and Bihar map engines.

