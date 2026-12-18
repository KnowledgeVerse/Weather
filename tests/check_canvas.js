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
  await send('Page.navigate', { url: 'http://localhost:8080/Bihar.html' });
  await new Promise(r => setTimeout(r, 5000));

  const info = await send('Runtime.evaluate', {
    expression: `(() => {
      const canvas = document.querySelector('.leaflet-stateBorder-pane canvas');
      if (!canvas) return { hasCanvas: false };
      const ctx = canvas.getContext('2d');
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      let nonZeroCount = 0;
      let cyanCount = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i+1], b = data[i+2], a = data[i+3];
        if (a > 0) {
          nonZeroCount++;
          // check if cyan-ish (r around 56, g around 189, b around 248)
          if (b > 150 && g > 120) cyanCount++;
        }
      }
      return {
        hasCanvas: true,
        width: canvas.width,
        height: canvas.height,
        nonZeroPixels: nonZeroCount,
        cyanPixels: cyanCount
      };
    })()`,
    returnByValue: true
  });
  console.log('CANVAS PIXEL CHECK:\n', JSON.stringify(info, null, 2));
  ws.close();
  chromeProc.kill();
  process.exit(0);
}
test().catch(e => {
  console.error(e);
  process.exit(1);
});
