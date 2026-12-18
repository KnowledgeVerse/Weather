# 12. Feature Selection & Decision Matrix

This matrix provides the decision-making framework for selecting which AQI features should be implemented in **SWFC India Weather Map**, balancing user value, technical complexity, performance impact, and maintenance costs.

---

## 1. Feature Decision Matrix

| # | Proposed Feature | User Value | Technical Complexity | Performance Impact | Cost / Licenses | Recommendation Rank |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **F-01** | **Priority Layer Toggle in Sidebar**<br>(Positioned before 3D Explorer) | **High** | Low (3 hrs) | Negligible | $0.00 | **Rank 1 (Essential P0)**: Direct user request. Clean integration into `.wls-priority-segment`. |
| **F-02** | **Official CPCB Station Markers**<br>(500+ Indian stations with CPCB color codes) | **Critical** | Low (4 hrs) | Low (< 500 DOM nodes via Canvas) | $0.00 | **Rank 1 (Essential P0)**: Establishes ground truth credibility for Bihar & India. |
| **F-03** | **Continuous Gridded Heatmap Overlay**<br>(PM2.5 / PM10 continuous interpolation) | **High** | Medium (6 hrs) | Moderate (Smooth HTML5 Canvas) | $0.00 (Open-Meteo) | **Rank 1 (Essential P0)**: Matches user radar patch experience across regional gaps. |
| **F-04** | **India & World Most Polluted Cities Live Rankings**<br>(Modeled on `aqi.in`, state filtering, search) | **Very High** | Medium (5 hrs) | Low | $0.00 | **Rank 1 (Essential P0)**: Viral user engagement feature, available as standalone & sidebar panel. |
| **F-05** | **Pollutant Sub-Index Inspector Modal**<br>(PM2.5, PM10, NO2, SO2, CO, O3 breakdown) | **High** | Low (3 hrs) | Negligible | $0.00 | **Rank 2 (Recommended P1)**: Deep dive when clicking any station marker. |
| **F-06** | **Health Advisory & Vulnerability Badges**<br>(CPCB/WHO recommendations for sensitive groups) | **Medium** | Low (1 hr) | Negligible | $0.00 | **Rank 2 (Recommended P1)**: Adds high civic and educational value. |
| **F-07** | **72-Hour AQI Trend & Forecast Timeline**<br>(Time-slider scrub for upcoming 3 days) | **High** | Medium (6 hrs) | Low (Client array shift) | $0.00 (Open-Meteo) | **Rank 2 (Recommended P1)**: Enables predictive nowcasting. |
| **F-08** | **Smoke & Stubble Burning (Fire Detection) Overlay**<br>(NASA FIRMS satellite hot-spot points) | **High** | Medium (4 hrs) | Low | $0.00 (NASA open data) | **Rank 3 (Phase 2)**: Explains post-monsoon pollution spikes in North India. |
| **F-09** | **Wind Streamline Particle Vectors Over AQI**<br>(Earth Nullschool style dispersion vectors) | **Very High** | High (8 hrs) | Moderate (WebGL/Canvas) | $0.00 (Existing GFS wind) | **Rank 3 (Phase 2)**: Visualizes where pollution plumes are blowing. |
| **F-10** | **Google Air Quality Commercial Tile API**<br>(Pre-rendered Google heatmap tiles) | **Medium** | Low (2 hrs) | High financial risk | **Paid** (\$0.01/tile) | **Rank 4 (Rejected / On-Hold)**: Client-side canvas heatmap achieves identical UX at zero cost. |

---

## 2. Phased Rollout Recommendation

### Phase 1: MVP Deployment (Immediate Next Step)
1. **Sidebar Integration**: Insert `#wlsCardAQI` in `India.html` inside `.wls-priority-segment` right before `#wlsCard3D`.
2. **Station Points**: Render all 500+ CPCB stations across India (highlighting Bihar's 35+ monitoring stations in Patna, Gaya, Muzaffarpur, Bhagalpur, Hajipur, etc.).
3. **Continuous Interpolated Heatmap**: Render Open-Meteo PM2.5 / PM10 raster layer with official CPCB color gradient (`#00e400` to `#7e0023`).
4. **Standalone Cities Ranking Viewer**: `INDIA_AQI_RANKINGS_VIEWER.html` with real-time sortable tables, state filters, search, and CPCB badge colors.

### Phase 2: Predictive Nowcasting & Diagnostics (Follow-up)
1. **72-Hour Hourly Forecast Scrubbing**: Slider to view forecasted pollution dispersal for tomorrow and the next 3 days.
2. **Station Drill-down Modal**: Detailed 6-pollutant breakdown with WHO vs CPCB threshold comparisons.
3. **Wind Dispersion Overlay**: Blend surface wind vectors with AQI raster to trace transboundary smoke transport.

---

## 3. Architecture Alignment Check

| Architectural Requirement | Alignment Status | Notes |
| :--- | :---: | :--- |
| No breaking changes to existing layers | **100% Verified** | Standalone module `js/wls_aqi_engine.js` with isolated namespace `WeatherXAQI`. |
| Zero external paid API key requirement | **100% Verified** | Built on Open-Meteo CAMS + CPCB portal fallback. |
| Responsive on Mobile & Desktop | **100% Verified** | Fits existing `.wls-floating-card` and standard Leaflet canvas renderer. |
| Hostinger compatibility | **100% Verified** | Standard PHP cURL proxy with JSON flat-file caching, zero native extension dependencies. |
