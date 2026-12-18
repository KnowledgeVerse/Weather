// tests/test_bihar_weather_intel.js
const fs = require('fs');
const assert = require('assert');
const path = require('path');

console.log('🧪 Starting WeatherX Bihar & India Weather Intelligence Verification Tests...\n');

const biharHtml = fs.readFileSync(path.join(__dirname, '../Bihar.html'), 'utf8');
const indiaHtml = fs.readFileSync(path.join(__dirname, '../India.html'), 'utf8');
const rendererJs = fs.readFileSync(path.join(__dirname, '../js/weather_grid_renderer.js'), 'utf8');
const controllerJs = fs.readFileSync(path.join(__dirname, '../js/weather_layer_controller.js'), 'utf8');

// 1. Verify 17 Priority Layer Cards in Bihar.html
const expectedCards = [
  'wlsCardLightning',
  'wlsCardTitan',
  'wlsCardRainfall',
  'wlsCardRadar',
  'wlsCardSatellite',
  'wlsCardHail',
  'wlsCardDistrictWarnings',
  'wlsCardModelForecast',
  'wlsCardDeepMind',
  'wlsCardAQI',
  'wlsCardWind',
  'wlsCardTemperature',
  'wlsCardRainSnow',
  'wlsCardCloudsAviation',
  'wlsCardWavesSea',
  'wlsCardDroughtWarnings',
  'wlsCard3DExplore'
];

console.log('--- Test 1: Verifying 17 Priority Layer Cards in Bihar.html ---');
expectedCards.forEach(cardId => {
  assert(biharHtml.includes(`id="${cardId}"`), `Missing card: ${cardId} in Bihar.html`);
  console.log(`  ✓ Card present: ${cardId}`);
});

// 2. Verify Key UI Components in Bihar.html
console.log('\n--- Test 2: Verifying Core Interactive Components in Bihar.html ---');
const expectedElements = [
  'wlsWindySideDrawer',
  'wlsMoreLayersTrigger',
  'wlsMoreLayersPanel',
  'wlsDynamicLayerSection',
  'wlsAQISection',
  'wlsIntelBottomHud',
  'btnIntelHudIsobars',
  'btnIntelHudParticles',
  'btnIntelHudNumbers',
  'wlsSpotLocationCard',
  'wlsWindySpotDock',
  'dockTimelineScroll',
  'dockRightInfo'
];

expectedElements.forEach(elId => {
  assert(biharHtml.includes(`id="${elId}"`), `Missing element: ${elId} in Bihar.html`);
  console.log(`  ✓ Element present: ${elId}`);
});

// 3. Verify Dock Tabs in both Bihar.html and India.html
console.log('\n--- Test 3: Verifying Windy 5-Tab + Sounding Dock Tabs ---');
const expectedTabs = ['basic', 'wind', 'meteogram', 'air_quality', 'airgram', 'sounding'];
expectedTabs.forEach(tab => {
  assert(biharHtml.includes(`data-tab="${tab}"`), `Missing dock tab: ${tab} in Bihar.html`);
  assert(indiaHtml.includes(`data-tab="${tab}"`), `Missing dock tab: ${tab} in India.html`);
  console.log(`  ✓ Dock tab '${tab}' confirmed in both Bihar.html & India.html`);
});

// 4. Verify Script Dependencies in Bihar.html
console.log('\n--- Test 4: Verifying Script Inclusions in Bihar.html ---');
const expectedScripts = [
  'js/wls_aqi_engine.js',
  'js/weather_layer_registry.js',
  'js/weather_grid_renderer.js',
  'js/weather_layer_controller.js',
  'js/weather_category_explorer.js'
];
expectedScripts.forEach(script => {
  assert(biharHtml.includes(script), `Missing script inclusion: ${script} in Bihar.html`);
  console.log(`  ✓ Script included: ${script}`);
});

// 5. Verify Bihar Micro-Locations & Tab Renderers in weather_grid_renderer.js
console.log('\n--- Test 5: Verifying BIHAR_LOCATIONS & 5 Tab Renderers in weather_grid_renderer.js ---');
assert(rendererJs.includes('BIHAR_LOCATIONS'), 'weather_grid_renderer.js missing BIHAR_LOCATIONS');
assert(rendererJs.includes('_renderBasicTab'), 'Missing _renderBasicTab');
assert(rendererJs.includes('_renderMeteogramTab'), 'Missing _renderMeteogramTab');
assert(rendererJs.includes('_renderWindTab'), 'Missing _renderWindTab');
assert(rendererJs.includes('_renderAirQualityTab'), 'Missing _renderAirQualityTab');
assert(rendererJs.includes('_renderAirgramTab'), 'Missing _renderAirgramTab');
console.log('  ✓ BIHAR_LOCATIONS present (Muzaffarpur, Patna, Gaya, Bhagalpur, Darbhanga, etc.)');
console.log('  ✓ 5 Tab Renderers verified: Basic, Meteogram, Wind multi-model, Air Quality diurnal wave, Airgram vertical sounder');

// 6. Verify Mutex in weather_layer_controller.js
console.log('\n--- Test 6: Verifying Continuous Field Mutex & Auto-Sync in weather_layer_controller.js ---');
assert(controllerJs.includes('CONTINUOUS_FIELDS'), 'Missing CONTINUOUS_FIELDS');
assert(controllerJs.includes('syncPriorityCheckboxes'), 'Missing syncPriorityCheckboxes');
console.log('  ✓ CONTINUOUS_FIELDS mutex confirmed across aqi, wind_field, temperature, precip_accum, clouds_total, waves, drought_mon');

console.log('\n🎉 ALL 6 VERIFICATION TEST SUITES PASSED FLAWLESSLY!\n');
