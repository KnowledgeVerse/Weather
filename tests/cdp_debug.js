const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');

async function main() {
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9222',
    '--disable-gpu',
    '--no-sandbox',
    'about:blank'
  ]);

  // wait 1.5s for Chrome to bind port 9222
  await new Promise(r => setTimeout(r, 1500));

  // get list of pages
  const pages = await new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json/list', res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const page = pages[0];
  console.log('Connected to target:', page.title, page.url);
  console.log('WebSocket URL:', page.webSocketDebuggerUrl);

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 1;
  const pending = new Map();

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const msgId = id++;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve } = pending.get(msg.id);
      pending.delete(msg.id);
      resolve(msg.result);
    }
    if (msg.method === 'Console.messageAdded') {
      console.log('[BROWSER CONSOLE]', msg.params.message.level, msg.params.message.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map(a => a.value || a.description || '').join(' ');
      console.log('[CONSOLE API]', msg.params.type, text);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      console.error('[BROWSER EXCEPTION]', msg.params.exceptionDetails.text, msg.params.exceptionDetails.exception?.description);
    }
  };

  ws.onopen = async () => {
    console.log('CDP WebSocket connected!');
    await send('Page.enable');
    await send('Console.enable');
    await send('Runtime.enable');
    await send('Log.enable');

    console.log('Navigating to http://localhost:8080/Bihar.html...');
    await send('Page.navigate', { url: 'http://localhost:8080/Bihar.html' });

    // Wait 5 seconds for scripts, map init and GeoJSON rendering to complete
    await new Promise(r => setTimeout(r, 5000));

    // Evaluate state on the live page
    const resOutline = await send('Runtime.evaluate', {
      expression: `({
        hasMap: !!window.map,
        hasStateOutlineVar: !!window.biharStateOutline,
        hasPreloadVar: !!window.BIHAR_BOUNDARY_GEOJSON,
        stateOutlineCount: window.layers && window.layers.stateOutline ? window.layers.stateOutline.getLayers().length : 'no layer',
        stateGlowCount: window.layers && window.layers.stateGlow ? window.layers.stateGlow.getLayers().length : 'no layer',
        districtsCount: window.layers && window.layers.districts ? window.layers.districts.getLayers().length : 'no layer',
        stateBorderWidth: typeof _stateBorderWidth !== 'undefined' ? _stateBorderWidth : 'undefined',
        stateBorderColor: typeof _stateBorderColor !== 'undefined' ? _stateBorderColor : 'undefined',
        glowIntensity: typeof _glowIntensity !== 'undefined' ? _glowIntensity : 'undefined'
      })`,
      returnByValue: true
    });
    console.log('LIVE PAGE DIAGNOSTIC STATE:', JSON.stringify(resOutline.result?.value, null, 2));

    // Check if SVG paths exist in DOM
    const resDom = await send('Runtime.evaluate', {
      expression: `({
        stateBorderPanePaths: document.querySelectorAll('.leaflet-stateBorderPane-pane path').length,
        stateGlowPanePaths: document.querySelectorAll('.leaflet-stateGlowPane-pane path').length,
        districtPanePaths: document.querySelectorAll('.leaflet-districtPane-pane path').length,
        totalSvgPaths: document.querySelectorAll('svg path').length
      })`,
      returnByValue: true
    });
    console.log('DOM PATH COUNTS:', JSON.stringify(resDom.result?.value, null, 2));

    // Capture screenshot to verify visually
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      fs.writeFileSync('tests/bihar_screenshot.png', Buffer.from(shot.data, 'base64'));
      console.log('✅ Screenshot captured and saved to tests/bihar_screenshot.png');
    }

    ws.close();
    chromeProc.kill();
    process.exit(0);
  };
}

main().catch(err => {
  console.error('Diagnostic error:', err);
  process.exit(1);
});
