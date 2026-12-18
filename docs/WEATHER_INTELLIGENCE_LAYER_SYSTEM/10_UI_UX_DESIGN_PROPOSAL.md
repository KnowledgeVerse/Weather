# 10. UI/UX Design Proposal (Desktop & Mobile)

## 1. Evaluation of 3 Design Approaches (Part 9 Requirement)

| Design | Concept | Strengths | Weaknesses | Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **Design A: More Layers Dropdown** | Simple flat list expanding below Priority Layers. | Very fast to build. | Unusable once 20+ layers exist (long messy scroll). | Too basic alone. |
| **Design B: Categorized Layer Explorer** | Expandable `MORE LAYERS` drawer containing 5 category accordions. | Preserves existing Priority Layers; clean grouping; mobile-friendly. | Needs quick search & active layer summary. | **Strong foundation**. |
| **Design C: Full-Height Layer Manager** | Full-screen/full-height workspace with Search, Categories, Active, Favorites, Settings, Presets. | Power-user friendly. | Can feel heavy if it covers the map on small screens. | **Best when scoped inside the existing right sidebar!** |

### Verdict: **Combine Design A + B + C into the 3-Tier Sidebar Workflow**
- **Level 1**: Existing 11 Priority Layer cards stay **100% intact** at the top.
- **Level 2**: Compact **MORE LAYERS** bar right below Priority Layers.
- **Level 3**: Expanding `MORE LAYERS` reveals the **Categorized Layer Explorer** (with Search, `All / Active / ★ Fav / Presets` tabs, 5 Category Accordions, inline settings, and Layer Combination Studio).

---

## 2. Desktop & Mobile Responsive Behavior
- **Desktop**: Expands inside `#weatherLayersSidebar` (`width: 340px`, scrollable body) so the map occupies 75%+ of the viewport.
- **Mobile**: Uses the existing collapsible bottom/side drawer pattern in `India.html` with `44px` minimum touch targets and persistent bottom legend HUD (`#wlsAqiBottomHud` / shared `#wlsUniversalBottomHud`).

## 3. Empty, Loading, Stale & Error States
- **Loading**: Subtle emerald/cyan shimmer bar on the layer row (`Fetching GFS...`).
- **Loaded**: Green `LIVE` or `MODEL` badge + valid timestamp (`Valid: 15:30 IST`).
- **No Data / Stale**: Amber `STALE (>2h)` or grey `NO DATA` pill; **never fabricates fake numbers**.
- **API Error**: Red `RETRY` pill with 1-click manual refresh and automatic fallback to last valid cached grid if < 6h old.
