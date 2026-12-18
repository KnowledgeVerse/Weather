const fs = require('fs');
const html = fs.readFileSync('Bihar.html', 'utf8');
const scriptSrcRegex = /<script[^>]*src=["']([^"']+)["'][^>]*>/gi;
let m;
let missing = [];
let found = [];
while ((m = scriptSrcRegex.exec(html)) !== null) {
  let src = m[1].split('?')[0];
  if (src.startsWith('http://') || src.startsWith('https://')) {
    found.push(src + ' (CDN)');
  } else {
    if (fs.existsSync(src)) {
      found.push(src);
    } else {
      missing.push(src);
    }
  }
}
console.log('Found scripts:', found.length);
console.log('Missing scripts:', missing);

// Also check css files
const cssRegex = /<link[^>]*href=["']([^"']+)["'][^>]*>/gi;
let missingCss = [];
let foundCss = [];
while ((m = cssRegex.exec(html)) !== null) {
  let href = m[1].split('?')[0];
  if (href.startsWith('http://') || href.startsWith('https://')) {
    foundCss.push(href + ' (CDN)');
  } else {
    if (fs.existsSync(href)) {
      foundCss.push(href);
    } else {
      missingCss.push(href);
    }
  }
}
console.log('Found CSS:', foundCss.length);
console.log('Missing CSS:', missingCss);
