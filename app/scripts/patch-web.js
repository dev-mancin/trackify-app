// Ajusta la exportación web (output "single" ignora +html.tsx): metas de PWA, pantalla completa sin
// zonas blancas y renombra assets/node_modules (Vercel no publica carpetas con ese nombre).
const fs = require('fs');
const path = require('path');
const dist = path.join(__dirname, '..', 'dist');

const head = `
    <link rel="manifest" href="/app/manifest.json" />
    <link rel="apple-touch-icon" href="/app/apple-touch-icon.png" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Trackify" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="description" content="Tus gastos, solos o en familia." />
    <style id="trackify-fit">
      html,body{position:fixed;top:0;right:0;bottom:0;left:0;width:100%;height:100%;margin:0;padding:0;overflow:hidden;overscroll-behavior:none;background:#0F1215;-webkit-text-size-adjust:100%;touch-action:manipulation}
      #root{position:absolute;top:0;right:0;bottom:0;left:0;display:flex;overflow:hidden;background:#0F1215}
      *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
    </style>
`;

let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
html = html
  .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no" />')
  .replace('<html lang="en">', '<html lang="es">')
  .replace('</head>', head + '</head>');
fs.writeFileSync(path.join(dist, 'index.html'), html);

const nm = path.join(dist, 'assets', 'node_modules');
if (fs.existsSync(nm)) fs.renameSync(nm, path.join(dist, 'assets', 'vendor'));
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.(js|html|json)$/.test(f.name)) {
      const t = fs.readFileSync(p, 'utf8');
      if (t.includes('assets/node_modules')) fs.writeFileSync(p, t.split('assets/node_modules').join('assets/vendor'));
    }
  }
})(dist);
console.log('dist listo para publicar');
