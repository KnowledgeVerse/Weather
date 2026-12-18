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
  await new Promise(r => setTimeout(r, 4500));

  const info = await send('Runtime.evaluate', {
    expression: `(() => {
      const res = {};
      const panes = window.map ? window.map._panes : {};
      res.panes = Object.keys(panes).map(k => ({
        name: k,
        className: panes[k].className,
        innerHTML_length: panes[k].innerHTML.length,
        svgCount: panes[k].querySelectorAll('svg').length,
        pathCount: panes[k].querySelectorAll('path').length,
        paths: Array.from(panes[k].querySelectorAll('path')).map(p => ({
          d_len: p.getAttribute('d') ? p.getAttribute('d').length : 0,
          stroke: p.getAttribute('stroke'),
          strokeWidth: p.getAttribute('stroke-width'),
          fill: p.getAttribute('fill'),
          opacity: p.getAttribute('stroke-opacity') || p.style.opacity
        }))
      }));
      res.mapBounds = window.map ? window.map.getBounds() : null;
      res.mapZoom = window.map ? window.map.getZoom() : null;
      res.mapCenter = window.map ? window.map.getCenter() : null;
      res.hasLayer_stateOutline = window.map && window.layers && window.map.hasLayer(window.layers.stateOutline);
      res.hasLayer_stateGlow = window.map && window.layers && window.map.hasLayer(window.layers.stateGlow);
      res.hasLayer_districts = window.map && window.layers && window.map.hasLayer(window.layers.districts);
      res.hasLayer_spotlightMask = window.map && window.layers && window.map.hasLayer(window.layers.spotlightMask);
      return res;
    })()`,
    returnByValue: true
  });
  console.log('DETAILED PANES INFO:\n', JSON.stringify(info.result.value, null, 2));
  ws.close();
  chromeProc.kill();
  process.exit(0);
}
test().catch(e => {
  console.error(e);
  process.exit(1);
});
