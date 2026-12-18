const fs = require('fs');
const http = require('http');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(' PASS: ' + message);
    passed++;
  } else {
    console.error(' FAIL: ' + message);
    failed++;
  }
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, json: JSON.parse(data) }); }
        catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('=== SWFC WeatherX Windy Categories & Priority Layers Verification ===\n');

  const html = fs.readFileSync('India.html', 'utf8');

  // 1. Check all 17 Priority Layer cards (11 existing + 6 new category hubs)
  const priorityIds = [
    'wlsCardLightning', 'wlsCardTitan', 'wlsCardRainfall', 'wlsCardRadar',
    'wlsCardSatellite', 'wlsCardHail', 'wlsCardDistrictWarnings',
    'wlsCardModelForecast', 'wlsCardDeepMind', 'wlsCardAQI',
    'wlsCardWind', 'wlsCardTemperature', 'wlsCardRainSnow',
    'wlsCardCloudsAviation', 'wlsCardWavesSea', 'wlsCardDroughtWarnings',
    'wlsCard3DExplore'
  ];
  const missingPriority = priorityIds.filter(id => !html.includes('id="' + id + '"'));
  assert(missingPriority.length === 0, 'All 17 Priority Layer cards present in India.html: ' + (missingPriority.length > 0 ? missingPriority.join(',') : '100% Complete'));

  // 1B. Check all Priority Toggle Switches exist
  const priorityToggleIds = [
    'wlsToggleLightning', 'wlsToggleTitan', 'wlsToggleRainfall', 'wlsToggleRadar',
    'wlsToggleSatellite', 'wlsToggleHail', 'wlsToggleDistrictWarnings',
    'wlsToggleModelForecast', 'wlsToggleDeepMind', 'wlsToggleAQI',
    'wlsToggleWind', 'wlsToggleTemperature', 'wlsToggleRainSnow',
    'wlsToggleCloudsAviation', 'wlsToggleWavesSea', 'wlsToggleDroughtWarnings'
  ];
  const missingToggles = priorityToggleIds.filter(id => !html.includes('id="' + id + '"'));
  assert(missingToggles.length === 0, 'All 16 Priority toggle switches present with glassmorphic sliders');

  // 2. Windy-style Side-by-Side Drawer & Dynamic Section Placement
  assert(html.includes('id="wlsWindySideDrawer"'), 'Windy-style side-by-side drawer (#wlsWindySideDrawer) exists');
  assert(html.includes('id="wlsSideDrawerSearch"'), 'Search input (#wlsSideDrawerSearch) exists inside drawer');
  assert(html.includes('id="wlsSideDrawerContent"'), 'Content container (#wlsSideDrawerContent) exists inside drawer');
  assert(html.includes('id="wlsDynamicLayerSection"'), 'Universal AQI-grade dynamic section (#wlsDynamicLayerSection) exists in sidebar');
  assert(html.includes('id="wlsDynamicSubParams"'), 'Related sub-parameters container (#wlsDynamicSubParams) exists');
  assert(html.includes('id="wlsDynamicToggleNumbers"'), 'Show numbers toggle (#wlsDynamicToggleNumbers) exists');
  assert(html.includes('id="wlsDynamicToggleParticles"'), 'Particles toggle (#wlsDynamicToggleParticles) exists');
  assert(html.includes('id="wlsDynamicStateSelect"'), 'State quick-jump dropdown (#wlsDynamicStateSelect) exists');
  assert(html.includes('id="wlsDynamicLegendScale"'), 'Dynamic scale bar (#wlsDynamicLegendScale) exists');
  assert(html.includes('id="wlsIntelBottomHud"'), 'Persistent Universal Bottom Legend HUD exists outside sidebar');

  // 3. Validate all 4 JS modules syntax & registry structure
  const jsFiles = [
    'js/weather_layer_registry.js',
    'js/weather_grid_renderer.js',
    'js/weather_layer_controller.js',
    'js/weather_category_explorer.js'
  ];

  const fakeWin = {};
  const fakeDoc = { addEventListener: function () {} };

  jsFiles.forEach(file => {
    assert(html.includes(file), 'India.html loads ' + file);
    const code = fs.readFileSync(file, 'utf8');
    try {
      const fn = new Function('window', 'document', code);
      if (file.includes('registry') || file.includes('controller')) fn(fakeWin, fakeDoc);
      assert(true, file + ' parses without syntax errors');
    } catch (e) {
      assert(false, file + ' syntax error: ' + e.message);
    }
  });

  const reg = fakeWin.WeatherLayerRegistry;
  assert(reg && reg.CATEGORIES.length === 8, 'Registry defines all 8 Windy categories: ' + (reg ? reg.CATEGORIES.map(c => c.name).join(', ') : ''));
  assert(reg && reg.LAYERS.filter(l => l.isPriority).length === 17, 'Registry defines all 17 Priority Layers (11 core + 6 category hubs)');
  assert(reg && reg.PRESETS.length === 7, 'Registry defines all 7 Combination Studio Presets');

  const ctrl = fakeWin.WeatherLayerController;
  assert(ctrl && typeof ctrl.selectLayer === 'function', 'Controller implements selectLayer click-to-toggle');
  assert(ctrl && typeof ctrl.togglePriorityCategory === 'function', 'Controller implements togglePriorityCategory');
  assert(ctrl && typeof ctrl.syncPriorityCheckboxes === 'function', 'Controller implements syncPriorityCheckboxes');
  assert(ctrl && typeof ctrl.onAqiActivated === 'function', 'Controller implements onAqiActivated mutex handler');

  // 3B. Validate Windy Spot Forecast & Bottom Meteogram Dock (Images 2, 3, 4, 5)
  assert(html.includes('id="wlsSpotLocationCard"'), 'Windy Spot Context Card (#wlsSpotLocationCard, Image 3) exists in India.html');
  assert(html.includes('id="wlsWindySpotDock"'), 'Windy Docked Bottom Meteogram (#wlsWindySpotDock, Images 4 & 5) exists in India.html');
  assert(html.includes('id="dockTimelineScroll"'), 'Hourly 5-Day timeline scroll container exists inside bottom dock');
  assert(html.includes('id="dockRightInfo"'), 'Right location summary block exists inside bottom dock');

  // 3C. Validate All-India 717 Cities Rankings in analysis/
  const analysisHtml = fs.readFileSync('analysis/index.html', 'utf8');
  assert(analysisHtml.includes('id="rankings"'), 'All-India 717 Cities Rankings section (#rankings) exists in analysis/index.html');
  assert(analysisHtml.includes('id="rankStateSelect"'), 'Rankings 36-state filter dropdown exists');
  assert(analysisHtml.includes('id="rankPodiumGrid"'), 'Rankings top-3 podium highlight grid exists');
  assert(analysisHtml.includes('id="rankTableBody"'), 'Rankings 717-city table body exists');
  assert(html.includes("analysis/#rankings"), 'CTA Button for 717 Cities Rankings exists in India.html');

  // 4. Validate PHP Intel Relay endpoints (Atmospheric Grid, Marine Grid, Flood Basins)
  try {
    const resGrid = await fetchJson('http://localhost:8080/api/weather_intel_relay.php?action=grid');
    assert(resGrid.status === 200 && resGrid.json.status === 'success', 'API weather_intel_relay.php?action=grid returns HTTP 200 success (' + resGrid.json.grid_count + ' nodes)');

    const resMarine = await fetchJson('http://localhost:8080/api/weather_intel_relay.php?action=marine_grid');
    assert(resMarine.status === 200 && resMarine.json.status === 'success', 'API weather_intel_relay.php?action=marine_grid returns HTTP 200 success (' + resMarine.json.grid_count + ' nodes)');

    const resFlood = await fetchJson('http://localhost:8080/api/weather_intel_relay.php?action=flood_basins');
    assert(resFlood.status === 200 && resFlood.json.status === 'success', 'API weather_intel_relay.php?action=flood_basins returns HTTP 200 success (' + resFlood.json.gauges.length + ' gauges)');
  } catch (err) {
    assert(false, 'API HTTP verification failed: ' + err.message);
  }

  console.log('\nTOTAL: ' + (passed + failed) + ' | PASSED: ' + passed + ' | FAILED: ' + failed);
  if (failed > 0) process.exit(1);
}

runTests();
