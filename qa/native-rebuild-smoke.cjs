// Ensure electron-builder's native rebuild tool can compile for and load in our pinned Electron.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

async function main() {
  const { rebuild } = await import('@electron/rebuild');
  const electron = require('electron');
  const electronVersion = require('electron/package.json').version;
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'optical-native-rebuild-'));
  const name = 'optical-test-addon';
  const addon = path.join(fixture, 'node_modules', name);
  try {
    fs.mkdirSync(addon, { recursive: true });
    fs.writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({
      name: 'optical-test-app', version: '1.0.0', dependencies: { [name]: '1.0.0' },
    }));
    fs.writeFileSync(path.join(addon, 'package.json'), JSON.stringify({ name, version: '1.0.0' }));
    fs.writeFileSync(path.join(addon, 'binding.gyp'), JSON.stringify({
      targets: [{ target_name: 'optical_smoke', sources: ['smoke.cc'] }],
    }));
    fs.writeFileSync(path.join(addon, 'smoke.cc'), [
      '#include <node_api.h>',
      'NAPI_MODULE_INIT() {',
      '  napi_value value;',
      '  if (napi_create_int32(env, 42, &value) != napi_ok) return nullptr;',
      '  if (napi_set_named_property(env, exports, "answer", value) != napi_ok) return nullptr;',
      '  return exports;',
      '}',
    ].join('\n'));

    await rebuild({ buildPath: fixture, projectRootPath: fixture, electronVersion, force: true, buildFromSource: true });
    const binary = path.join(addon, 'build', 'Release', 'optical_smoke.node');
    execFileSync(electron, ['-e', 'require("node:assert/strict").equal(require(process.argv[1]).answer,42)', binary], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'inherit', windowsHide: true,
    });
    console.log('Rebuilt and loaded the native addon with Electron ' + electronVersion);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
