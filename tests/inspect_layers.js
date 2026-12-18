const { spawn } = require('child_process');
const http = require('http');

async function test() {
  const chromeProc = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    '--remote-debugging-port=9222',
    '--disable-gpu',
    '--no-sandbox',
    'about:blank'
  ]);
  await new Promise(r => setTimeout(r, 1500));
  const pages = await new Promise((res, rej) => http.get('http://127.0.0.1:9222/json/list', r => {
    let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d)));
  }));
  const ws = new WebSocket(pages[0].webSocketDebuggerUrl);
  let id = 1;
  const send = (method, params = {}) => new Promise(res => {
    const msgId = id++;
    const handler = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id === msgId) {
        ws.removeEventListener('message', handler);
        res(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });

  await new Promise(r => ws.onopen = r);
  await send('Page.enable');
  await send('Console.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'http://localhost:8080/Bihar.html' });
  await new Promise(r => setTimeout(r, 5000));

  const info = await send('Runtime.evaluate', {
    expression: `(() => {
      try {
        const p = window.map._panes.stateBorderPane;
        const soLayers = window.layers.stateOutline.getLayers();
        const r = {
          paneHtml: p ? p.innerHTML : 'no pane',
          layersCount: soLayers.length,
          layers: []
        };
        for (const lg of soLayers) {
          const subs = lg.getLayers ? lg.getLayers() : [];
          r.layers.push({
            subsCount: subs.length,
            first: subs[0] ? {
              hasPath: !!subs[0]._path,
              pathSnippet: subs[0]._path ? subs[0]._path.outerHTML.substring(0, 150) : null,
              rendererPane: subs[0]._renderer ? subs[0]._renderer.options.pane : null,
              svgInPane: p.querySelectorAll('svg').length,
              pathInPane: p.querySelectorAll('path').length
            } : null
          });
        }
        return r;
      } catch (e) {
        return { error: e.message, stack: e.stack };
      }
    })()`,
    returnByValue: true
  });
  console.log('BORDER PANE DETAILS:\n', JSON.stringify(info, null, 2));
  ws.close();
  chromeProc.kill();
  process.exit(0);
}
test().catch(e => {
  console.error(e);
  process.exit(1);
});
