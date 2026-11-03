// Throwaway Phase 0 plugin; not registered in either production app.
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');
module.exports = config => withDangerousMod(config, ['android', async mod => {
  const source = path.join(mod.modRequest.projectRoot, 'assets/math_engine');
  if (!fs.existsSync(path.join(source, 'manifest.json'))) throw new Error('Build spike assets first');
  const destination = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/assets/math_engine');
  fs.mkdirSync(destination, { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
  return mod;
}]);
