const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync('Bihar.html', 'utf8');

const scriptRegex = /<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi;
let m;
let idx = 0;
let errors = 0;
while ((m = scriptRegex.exec(html)) !== null) {
  idx++;
  const lineNo = html.substring(0, m.index).split('\n').length;
  try {
    new vm.Script(m[1], { lineOffset: lineNo });
    console.log(`[PASS] Inline script ${idx} (line ${lineNo}): 100% VALID SYNTAX!`);
  } catch (e) {
    console.error(`[FAIL] Inline script ${idx} (line ${lineNo}) ERROR:`, e.message);
    errors++;
  }
}
if (errors === 0) {
  console.log('✅ ALL INLINE SCRIPTS IN BIHAR.HTML COMPILE WITH ZERO SYNTAX ERRORS!');
} else {
  process.exit(1);
}
