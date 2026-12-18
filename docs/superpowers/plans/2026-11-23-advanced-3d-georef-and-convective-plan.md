# 🌐 Advanced Implementation Plan: Real Lat/Lon Geo-Referenced 3D Radar Engine, True North Alignment, 20 km Fixed Height Scale & Convective dBZ Multi-Filter

## 1. Deep Human-Centric Technical Analysis & Requirements Breakdown

### The 5 Core Principles Identified:
1. **Real Geographic Anchoring (Lat/Lon Coordinates):**
   - Har voxel point ko real geographic coordinates ($lat, lon, alt\_km, dBZ$) milna chahiye jo radar site ke exact `(lat0, lon0)` se calculate honge.
2. **True North Fixed Alignment (0° Azimuth):**
   - 3D model ka orientation hamesha True North ($+Y = \text{North}$, $+X = \text{East}$) par fixed hona chahiye taaki geographic maps aur regional boundaries ke saath 100% align ho.
3. **Standardized 20 km Vertical Height Scale:**
   - IMD DWR standard ke according tropospheric scanning ceiling **20.0 km** hoti hai (`Height: 20.0 Km`, `Layer Spacing: 1.0 Km`).
   - Wireframe box me 0, 5, 10, 15, 20 km ke explicit vertical ticks aur height labels hamesha visible hone chahiye, chahe clear sky ho (Gopalpur jaisa case) ya severe storm.
4. **6-Tier Convective dBZ Multi-Select Classification:**
   - Classification categories:
     - ☁️ `< 10 dBZ` — Clouds & High Aerosols (Cyan/Light Gray)
     - 🌦️ `20 dBZ` — Drizzle & Light Rain (Sky Blue / Green)
     - 🌧️ `35 dBZ` — Moderate Rain (Yellow / Gold)
     - ⛈️ `45 dBZ` — Heavy Storm & Convective Cores (Orange)
     - ❄️ `55 dBZ` — Hail Core & Severe Downdrafts (Red / Magenta)
     - 🌪️ `65+ dBZ` — Extreme / Severe Tornadic Core (Deep Purple / Bright White)
   - User ko multi-select checkboxes milenge taaki wo apni pasand ke dBZ bands ko filter karke 3D me visualize kar sakein.
5. **Seamless Pipeline into "3D Area Explorer":**
   - Radar Studio aur 3D Area Explorer ke beech direct bridge banega. Jab 3D Area Explorer me "Raw data (3D Isosurface)" toggle hoga, to wo synthetic blobs draw karne ke badle us specific radar ke real geo-located 3D voxels fetch karega aur unhe terrain map, lightning strokes aur satellite layers ke saath exact latitude-longitude par display karega!
