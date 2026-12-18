# 17. Future Expansion Guidelines

## Adding a New Meteorological Layer in 3 Steps (Zero Sidebar Rewrite)

1. **Step 1 — Add Parameter to PHP Relay (`api/weather_intel_relay.php`)**:
   - Append the Open-Meteo or external variable name to the batch grid fetcher.
2. **Step 2 — Register Layer in `js/weather_layer_registry.js`**:
   ```javascript
   {
     id: 'my_new_product',
     name: 'New Product Name',
     category: 'environment',
     provider: 'Open-Meteo / IMD',
     renderingType: 'idw_canvas',
     parameter: 'variable_key',
     colorScale: 'thermal',
     supportsOpacity: true,
     supportsTimeline: true
   }
   ```
3. **Step 3 — Verify**:
   - The Categorized Layer Explorer, Search bar, Favorites, Active Layers tab, Opacity slider, Bottom Legend HUD, and Layer Combination Studio automatically recognize and support the new layer without editing `India.html`!
