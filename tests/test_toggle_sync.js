/**
 * tests/test_toggle_sync.js
 * Verification of WeatherLayerController live engine state bridge,
 * two-way toggle checkbox synchronization, and district controls.
 */

const fs = require('fs');
const assert = require('assert');

// 1. Verify WeatherLayerController.isActive contains live engine lookups
const controllerCode = fs.readFileSync('js/weather_layer_controller.js', 'utf8');
assert(controllerCode.includes('STATE.lightningActive'), 'Should check STATE.lightningActive');
assert(controllerCode.includes('RadarLayerEngine.isActive'), 'Should check RadarLayerEngine.isActive');
assert(controllerCode.includes('HimawariSatelliteEngine.isActive'), 'Should check HimawariSatelliteEngine.isActive');
assert(controllerCode.includes('RadarLayerEngine.titanActive'), 'Should check RadarLayerEngine.titanActive');
assert(controllerCode.includes('WeatherXAQIEngine.isActive'), 'Should check WeatherXAQIEngine.isActive');
console.log('✅ Controller isActive() contains all live engine bridges!');

// 2. Verify India.html handlers
const indiaCode = fs.readFileSync('India.html', 'utf8');
assert(indiaCode.includes("tgSat.checked = true"), 'Satellite mode should set checkbox checked = true');
assert(indiaCode.includes("tgRadar.checked = true"), 'Radar mode should set checkbox checked = true');
assert(indiaCode.includes("tgLt.checked = true"), 'Lightning mode should set checkbox checked = true');
assert(indiaCode.includes("toggleSidebarTitanLayer"), 'Titan toggle handler should exist');
console.log('✅ India.html contains synchronized card & toggle handlers!');

// 3. Verify Bihar.html handlers, boundary styling, and top district button
const biharCode = fs.readFileSync('Bihar.html', 'utf8');
assert(biharCode.includes("tgSat.checked = true"), 'Bihar Satellite mode should set checkbox checked = true');
assert(biharCode.includes("tgRadar.checked = true"), 'Bihar Radar mode should set checkbox checked = true');
assert(biharCode.includes("tgLt.checked = true"), 'Bihar Lightning mode should set checkbox checked = true');
assert(biharCode.includes("id=\"btnTopDistricts\""), 'Bihar should have top toolbar btnTopDistricts button');
assert(biharCode.includes("toggleDistrictBoundariesTop"), 'toggleDistrictBoundariesTop handler should exist');
assert(biharCode.includes("_stateBorderColor = '#38bdf8'"), 'Bihar boundary default color should be #38bdf8 (neon cyan)');
assert(biharCode.includes("_stateBorderWidth = 4.8"), 'Bihar boundary stroke width should be 4.8px');
assert(biharCode.includes("_glowIntensity = 0.85"), 'Bihar boundary glow intensity should default to 0.85');
console.log('✅ Bihar.html contains bold neon boundary, top district toggle, and synchronized handlers!');

console.log('\n🎉 ALL VERIFICATION TESTS PASSED SUCCESSFULLY!');
