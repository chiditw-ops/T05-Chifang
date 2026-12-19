'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Assemble the existing, MIT-licensed QR library at build time. The browser
// executes static JS only. Neither the URL nor its access token leaves the app.
module.exports = function bundleFieldQR() {
  const dir = path.join(__dirname, '..', 'mobile', 'qr');
  const names = ['QRMode', 'QRMaskPattern', 'QRErrorCorrectLevel', 'QRMath',
    'QRBitBuffer', 'QR8bitByte', 'QRPolynomial', 'QRRSBlock', 'QRUtil', 'index'];
  const modules = names.map(name => {
    const src = fs.readFileSync(path.join(dir, name + '.js'), 'utf8');
    if (/<\/script/i.test(src)) throw Error('Unexpected closing tag in QR source');
    return `{ const module = {};
${src}
      registry['./${name}'] = module.exports;
    }`;
  });
  return `;(() => {
    'use strict';
    const registry = Object.create(null);
    const require = id => registry[id];
    ${modules.join('\n')}
    const QRCode = require('./index');
    const level = require('./QRErrorCorrectLevel').M;
    window.cfFieldQR = function fieldQR(url) {
      const address = new URL(url);
      if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password)
        throw Error('请使用工作台生成的手机地址。');
      const code = new QRCode(0, level);
      code.addData(address.href);
      code.make();
      const size = code.getModuleCount();
      const width = size + 8; // four white modules on every side
      let path = '';
      for (let y = 0; y < size; ++y) {
        for (let x = 0; x < size;) {
          if (!code.isDark(y, x)) { ++x; continue; }
          const start = x;
          do { ++x; } while (x < size && code.isDark(y, x));
          path += 'M' + (start + 4) + ' ' + (y + 4) + 'h' + (x - start) + 'v1H' + (start + 4) + 'Z';
        }
      }
      // Interpolate only geometry derived from the module matrix, never input text.
      return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="员工扫码拍照上传" viewBox="0 0 ' + width + ' ' + width + '" shape-rendering="crispEdges">' +
        '<rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="' + path + '"/></svg>';
    };
  })();`;
};
