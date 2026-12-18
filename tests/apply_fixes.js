const fs = require('fs');

let bihar = fs.readFileSync('Bihar.html', 'utf8');

// 1. Fix toggleBoundaryLayer so districts toggle NEVER removes stateOutline or stateGlow!
const oldPattern = /function toggleBoundaryLayer\(type\) \{\s*if \(type === 'districts'\) \{\s*STATE\.showDistricts = !STATE\.showDistricts;\s*const btn = document\.getElementById\('btnLayerDistricts'\);\s*if \(STATE\.showDistricts\) \{\s*map\.addLayer\(layers\.stateOutline\);\s*if \(layers\.stateGlow\) map\.addLayer\(layers\.stateGlow\);\s*map\.addLayer\(layers\.districts\);\s*if \(STATE\.showLabels\) map\.addLayer\(layers\.districtLabels\);\s*btn\?\.classList\.add\('active'\);\s*\} else \{\s*map\.removeLayer\(layers\.stateOutline\);\s*if \(layers\.stateGlow\) map\.removeLayer\(layers\.stateGlow\);\s*map\.removeLayer\(layers\.districts\);\s*map\.removeLayer\(layers\.districtLabels\);\s*btn\?\.classList\.remove\('active'\);\s*\}\s*syncTopDistrictsUI\(\);/;

const newToggle = `function toggleBoundaryLayer(type) {
      if (type === 'districts') {
        STATE.showDistricts = !STATE.showDistricts;
        const btn = document.getElementById('btnLayerDistricts');
        // Ensure state outline & glow always stay visible regardless of internal districts toggle
        if (!map.hasLayer(layers.stateOutline)) map.addLayer(layers.stateOutline);
        if (layers.stateGlow && !map.hasLayer(layers.stateGlow)) map.addLayer(layers.stateGlow);

        if (STATE.showDistricts) {
          map.addLayer(layers.districts);
          if (STATE.showLabels) map.addLayer(layers.districtLabels);
          btn?.classList.add('active');
        } else {
          map.removeLayer(layers.districts);
          map.removeLayer(layers.districtLabels);
          btn?.classList.remove('active');
        }
        syncTopDistrictsUI();`;

if (!oldPattern.test(bihar)) {
  console.error('Could not match oldPattern!');
  process.exit(1);
}
bihar = bihar.replace(oldPattern, newToggle);
console.log('✅ Updated toggleBoundaryLayer');

// 2. Load missing functions
let missingFns = fs.readFileSync('tests/extracted_missing_funcs.js', 'utf8');

// Adjust updateStatistics for Bihar's districtLeaderboardList
missingFns = missingFns.replace(
  "const lb = document.getElementById('stateLeaderboardList');",
  "const lb = document.getElementById('districtLeaderboardList') || document.getElementById('stateLeaderboardList');"
);

// Insert after toggleHeatmapView
const targetAnchorPattern = /\/\/\s*Backwards compatibility alias\s*function toggleHeatmapView\(\)\s*\{\s*toggleDSSStormCloud\(\);\s*\}/;

if (!targetAnchorPattern.test(bihar)) {
  console.error('Could not match targetAnchorPattern!');
  process.exit(1);
}

bihar = bihar.replace(targetAnchorPattern, `    // Backwards compatibility alias
    function toggleHeatmapView() {
      toggleDSSStormCloud();
    }
${missingFns}`);

console.log('✅ Inserted missing functions');

fs.writeFileSync('Bihar.html', bihar, 'utf8');
console.log('✅ Bihar.html saved successfully, total length:', bihar.length);
