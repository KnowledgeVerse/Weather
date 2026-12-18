/**
 * tests/test_bihar_boundary.js
 * Comprehensive verification of Bihar state boundary integration
 */

const fs = require('fs');
const assert = require('assert');
const vm = require('vm');

// 1. Verify Geojson/Bihar/bihar_boundary.geojson
const geojsonRaw = fs.readFileSync('Geojson/Bihar/bihar_boundary.geojson', 'utf8');
const geojsonData = JSON.parse(geojsonRaw);
assert(geojsonData.type === 'FeatureCollection', 'Must be FeatureCollection');
assert(geojsonData.features.length >= 1, 'Must have at least 1 feature');
const ring = geojsonData.features[0].geometry.coordinates[0];
assert(ring.length === 6258, `Must have 6,258 coordinate vertices, found: ${ring.length}`);
console.log('✅ 1. Geojson/Bihar/bihar_boundary.geojson verified with 6,258 vertices!');

// 2. Verify data/ mirrors
const dataBoundary = fs.readFileSync('data/bihar_boundary.geojson', 'utf8');
const dataOutline = fs.readFileSync('data/bihar_state_outline.json', 'utf8');
assert(dataBoundary === geojsonRaw, 'data/bihar_boundary.geojson must match source exactly');
assert(dataOutline === geojsonRaw, 'data/bihar_state_outline.json must match source exactly');
console.log('✅ 2. data/bihar_boundary.geojson & data/bihar_state_outline.json mirrored perfectly!');

// 3. Verify Preloader script
const jsRaw = fs.readFileSync('Geojson/Bihar/bihar_boundary.js', 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(jsRaw, sandbox);
assert(sandbox.window.BIHAR_BOUNDARY_GEOJSON, 'window.BIHAR_BOUNDARY_GEOJSON must be defined');
assert(sandbox.window.BIHAR_BOUNDARY_GEOJSON.features[0].geometry.coordinates[0].length === 6258);
console.log('✅ 3. Geojson/Bihar/bihar_boundary.js preloader compiles and defines window.BIHAR_BOUNDARY_GEOJSON!');

// 4. Verify Bihar.html script inclusion & loader
const biharHtml = fs.readFileSync('Bihar.html', 'utf8');
assert(biharHtml.includes('src="Geojson/Bihar/bihar_boundary.js"'), 'Bihar.html must include preloader script');
assert(biharHtml.includes("fetch('Geojson/Bihar/bihar_boundary.geojson')"), 'Bihar.html loader must fetch bihar_boundary.geojson');
assert(biharHtml.includes("window.BIHAR_BOUNDARY_GEOJSON"), 'Bihar.html loader must check preloaded memory object');
console.log('✅ 4. Bihar.html includes preloader script and 5-tier failover loader!');

console.log('\n🎉 ALL 4 BIHAR BOUNDARY VERIFICATION CHECKS PASSED!');
