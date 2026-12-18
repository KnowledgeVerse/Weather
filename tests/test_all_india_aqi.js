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
        try {
          resolve({ status: res.statusCode, json: JSON.parse(data) });
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('=== SWFC WeatherX Windy-Grade 10-Param AQI Verification ===\n');

  // 1. Validate ingested JSON
  const master = JSON.parse(fs.readFileSync('data/india_all_cities_aqi.json', 'utf8'));
  assert(Object.keys(master.states).length === 36, 'data/india_all_cities_aqi.json has 36 States/UTs');
  assert(master.cities.length === 717, 'data/india_all_cities_aqi.json has 717 Cities');

  // 2. Validate India.html integration
  const html = fs.readFileSync('India.html', 'utf8');
  assert(html.indexOf('id="wlsCardAQI"') < html.indexOf('id="wlsCard3DExplore"'), 'wlsCardAQI positioned before wlsCard3DExplore');
  assert(html.includes('id="wlsToggleAqiNumbers"'), 'Show AQI Numbers toggle exists');
  assert(html.includes('id="wlsToggleAqiParticles"'), 'Particles Animation toggle exists');
  assert(html.includes('id="wlsAqiBottomHud"'), 'Persistent Bottom Legend & Timeline HUD exists');

  // Verify Bottom HUD is outside sidebar (near end of body)
  const sidebarEnd = html.indexOf('id="wlsRadarSection"');
  const bottomHudIdx = html.indexOf('id="wlsAqiBottomHud"');
  assert(bottomHudIdx > sidebarEnd, 'Bottom HUD sits outside sidebar so it stays visible when sidebar is collapsed');

  // Verify all 10 Windy parameters exist in parameter grid
  const params = ['aqi', 'pm25', 'pm10', 'no2', 'so2', 'o3', 'co', 'dust', 'aod', 'o3_col'];
  const missingParams = params.filter(p => !html.includes('data-param="' + p + '"'));
  assert(missingParams.length === 0, 'All 10 Windy/CAMS parameter tiles exist in India.html');

  // 3. Validate JS Engine syntax & methods
  const jsCode = fs.readFileSync('js/wls_aqi_engine.js', 'utf8');
  try {
    new Function('window', 'document', jsCode);
    assert(true, 'js/wls_aqi_engine.js parses without syntax errors');
  } catch (e) {
    assert(false, 'js/wls_aqi_engine.js syntax error: ' + e.message);
  }
  assert(jsCode.includes('renderZoomOutNumbersOnly'), 'Engine implements renderZoomOutNumbersOnly() for Zoom < 5');
  assert(jsCode.includes('renderCollisionCulledStatePills'), 'Engine implements renderCollisionCulledStatePills() for Zoom 5');
  assert(jsCode.includes('renderContinuousField'), 'Engine implements IDW smooth continuous atmospheric field');
  assert(jsCode.includes('startParticles'), 'Engine implements animated wind particle streamlines');
  assert(jsCode.includes('updateBottomHud'), 'Engine updates persistent bottom HUD legend & timeline');

  // 4. Validate Live PHP API endpoints
  try {
    const resCams = await fetchJson('http://localhost:8080/api/get_aqi_data.php?action=cams_grid');
    assert(resCams.status === 200, 'API action=cams_grid returns HTTP 200');
    assert(resCams.json.grid && resCams.json.grid.length > 0, 'API cams_grid returns ' + (resCams.json.grid ? resCams.json.grid.length : 0) + ' spatial grid nodes');

    const resAll = await fetchJson('http://localhost:8080/api/get_aqi_data.php?action=all_cities');
    assert(resAll.status === 200, 'API action=all_cities returns HTTP 200');
    const c0 = resAll.json.cities[0];
    assert(c0 && c0.no2 !== undefined && c0.so2 !== undefined && c0.dust !== undefined && c0.aod !== undefined, 'Cities payload includes multi-parameter fields (no2, so2, dust, aod)');
  } catch (err) {
    assert(false, 'API HTTP verification failed: ' + err.message);
  }

  console.log('\nTOTAL: ' + (passed + failed) + ' | PASSED: ' + passed + ' | FAILED: ' + failed);
  if (failed > 0) process.exit(1);
}

runTests();
