const fs = require('node:fs');
const path = require('node:path');
process.chdir(__dirname);
const get = name => fs.readFileSync('src/' + name, 'utf8');
const write = (name, data) => fs.writeFileSync(name, data, 'utf8');
const asset = (name, mime) => 'data:image/' + mime + ';base64,' + fs.readFileSync('src/' + name).toString('base64');
const common = get('studio.css') + '\n' + get('look.css');
const navigation = get('nav.js');
const appearance = '<style data-cf-appearance>' + fs.readFileSync('mobile/appearance.css','utf8') + '\n' + get('dark.css') + '\n' + get('workspace.css') +
  '</style><script data-cf-appearance>' + fs.readFileSync('mobile/appearance.js','utf8') + '</script>';
const withTheme = html => html.replace('</head>', () => appearance + '</head>');
const textures = ['chairs', 'decor'].map(k => asset(k + '26.webp', 'webp'));
const zoom = get('hd.js').replace('__HDSTYLE__', () => JSON.stringify(get('hd.css')));
const modules = {
  26: 'window.studioTextures26=' + JSON.stringify(textures) + ';\n' +
    ['vision26.js','render26.js','photo26.js','refs26.js','26.js'].map(get).join('\n'),
  27: '',
  28: '' + get('28.js').replace('/*__CHECK28__*/', () => [get('check28.js'),require('./field28/qr-bundle.cjs')(),get('field28.js')].join('\n;')),
  29: '' + get('29.js')
};
const pages = {};
for (const n of [26, 27, 28, 29]) {
  const policy = "default-src 'none'; img-src data: blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src " +
    "'self'" + "; base-uri 'none'; form-action 'none'";
  const css = (n === 27 ? get('look.css') : common) + (n === 26 ? get('photo26.css') : n === 28 ? get('field28.css') : '');
  const script = (n === 27 ? '' : get('studio.js') + '\n' + modules[n]) + '\n;' + navigation + '\n;' + (n === 27 ? '' : zoom);
  const page = get(n + '.html')
    .replace('<body>', '<body data-job="' + n + '"><script>' + get('workspace.js') + '</script>')
    .replace('<link rel="stylesheet" href="studio.css">','')
    .replace('</head>', () => '<meta http-equiv="Content-Security-Policy" content="' + policy + '"><style>' + css + '</style></head>')
    .replace('</body>', () => '<script>' + script + '</script></body>');
  pages[n] = withTheme(page);
  write(n + '.html', pages[n]);
}
const lobby = get('lobby.html')
  .replace('__PROJECTSTYLE__',()=>get('projects.css'))
  .replace('__PROJECTS__',()=>get('projects.js'))
  .replace('__COVER__', () => asset('cover.jpg', 'jpeg'))
  .replace('__PAGES__', () => JSON.stringify(pages).replaceAll('<', '\\u003c'));
write('T05.html', withTheme(lobby));
