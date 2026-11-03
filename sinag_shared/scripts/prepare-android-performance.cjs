/* Create an isolated, ignored native-build snapshot. Never copy private .env files. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { isIP } = require('node:net');
const repository = path.resolve(__dirname, '../..');

function apiAddress(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use a plain HTTP(S) API URL without credentials, query parameters or fragments.');
  }
  const host = url.hostname;
  const privateIPv4 = isIP(host) === 4 && (host.startsWith('10.') || host.startsWith('192.168.') ||
    (host.startsWith('172.') && Number(host.split('.')[1]) >= 16 && Number(host.split('.')[1]) <= 31) || host.startsWith('127.'));
  const local = privateIPv4 || host === 'localhost' || host === '[::1]';
  if (url.protocol === 'http:' && !local) throw new Error('Cleartext HTTP is limited to local/private-network test endpoints.');
  if (url.pathname.replace(/\/$/, '') !== '/api/v1') throw new Error('API URL must end in /api/v1.');
  return { url: url.toString().replace(/\/$/, ''), cleartext: url.protocol === 'http:' };
}

function prepare({ app, apiUrl, cacheDisabled = false, journeyMetrics = false, runId }) {
  if (!['student', 'teacher'].includes(app)) throw new Error('Choose student or teacher.');
  const endpoint = apiAddress(apiUrl);
  const source = path.join(repository, `sinag_${app}`);
  if (!fs.existsSync(path.join(source, 'node_modules/expo/template.tgz'))) throw new Error('Run npm ci in the source app first.');
  // Short paths avoid Windows CMake/Ninja object-file limits.
  const stamp = runId || `${app[0]}${crypto.randomBytes(4).toString('hex')}`;
  if (!/^[a-zA-Z0-9_-]+$/.test(stamp)) throw new Error('Run ID contains unsupported characters.');
  const root = path.join(repository, 'dist/ap', stamp);
  const project = path.join(root, 'app');
  if (fs.existsSync(project)) throw new Error('Snapshot already exists; choose a new run ID instead of overwriting it.');
  fs.mkdirSync(project, { recursive: true });
  const inputs = ['app.json', 'package.json', 'package-lock.json', 'tsconfig.json', 'metro.config.js',
    'babel.config.js', 'tailwind.config.js', 'postcss.config.js', 'expo-env.d.ts'];
  for (const file of inputs) {
    const input = path.join(source, file);
    if (fs.existsSync(input)) fs.copyFileSync(input, path.join(project, file));
  }
  for (const folder of ['src', 'assets', 'plugins', 'public']) {
    const input = path.join(source, folder);
    if (fs.existsSync(input)) fs.cpSync(input, path.join(project, folder), { recursive: true });
  }
  fs.symlinkSync(path.join(source, 'node_modules'), path.join(project, 'node_modules'), 'junction');
  // Freeze shared UI too, so edits made during the build cannot change its input.
  fs.cpSync(path.join(repository, 'sinag_shared'), path.join(root, 'sinag_shared'), { recursive: true });
  const fingerprint = crypto.createHash('sha256');
  function hashFolder(folder, label) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const filename = path.join(folder, entry.name), key = `${label}/${entry.name}`;
      if (entry.isDirectory()) hashFolder(filename, key);
      else if (entry.isFile()) { fingerprint.update(key); fingerprint.update(fs.readFileSync(filename)); }
    }
  }
  for (const folder of ['src', 'assets', 'plugins', 'public']) {
    if (fs.existsSync(path.join(project, folder))) hashFolder(path.join(project, folder), folder);
  }
  hashFolder(path.join(root, 'sinag_shared'), 'sinag_shared');
  const configPath = path.join(project, 'app.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const packageId = `ph.sinag.performance.${app}`;
  config.expo.name = `SINAG ${app === 'student' ? 'Student' : 'Teacher'} Performance`;
  config.expo.scheme = `sinag${app}performance`;
  config.expo.android = { ...config.expo.android, package: packageId };
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
  fs.writeFileSync(path.join(project, '.env'), `EXPO_PUBLIC_API_URL=${endpoint.url}\nEXPO_PUBLIC_DISABLE_READ_CACHE=${cacheDisabled}\nEXPO_PUBLIC_PERFORMANCE_LOGS=false\nEXPO_PUBLIC_JOURNEY_METRICS=${journeyMetrics}\n`);
  const metadata = { app, package_id: packageId, api_url: endpoint.url, local_cleartext: endpoint.cleartext,
    cache_disabled: cacheDisabled, journey_metrics: journeyMetrics, internal_test_only: true, created_at: new Date().toISOString(),
    source_sha256: fingerprint.digest('hex'),
    source_project: source, project, native_prepared: false, apk_built: false, device_tested: false };
  const metadataPath = path.join(project, 'performance-build.json');
  fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + '\n');
  return { ...metadata, metadata_path: metadataPath, template: path.join(source, 'node_modules/expo/template.tgz'),
    expo_cli: path.join(source, 'node_modules/expo/bin/cli') };
}

function finalize(metadataPath, sdkPath) {
  const resolved = path.resolve(metadataPath);
  const allowedRoots = ['dist/ap', 'dist/android-performance'].map(folder => path.join(repository, folder) + path.sep);
  if (!allowedRoots.some(root => resolved.startsWith(root))) throw new Error('Only an isolated performance snapshot can be finalized.');
  const metadata = JSON.parse(fs.readFileSync(resolved, 'utf8').replace(/^\uFEFF/, ''));
  if (!metadata.internal_test_only || path.dirname(resolved) !== metadata.project) throw new Error('Invalid snapshot marker.');
  // Shared node_modules must not share transformed Router contexts between snapshots.
  // Expo disables --reset-cache under CI, so namespace both caches explicitly.
  const metroPath = path.join(metadata.project, 'metro.config.js');
  if (fs.existsSync(metroPath)) {
    fs.mkdirSync(path.join(metadata.project, '.metro-file-map'), { recursive: true });
    const marker = '// SINAG isolated Metro cache';
    const original = fs.readFileSync(metroPath, 'utf8').split(marker)[0].trimEnd();
    fs.writeFileSync(metroPath, original + `\n\n${marker}\n` +
      `module.exports.cacheVersion = ${JSON.stringify('sinag-' + metadata.source_sha256)};\n` +
      `module.exports.cacheStores = [new (require('metro-cache').FileStore)({root: require('path').join(__dirname, '.metro-cache', ${JSON.stringify(metadata.source_sha256 || 'fixture')})})];\n` +
      `module.exports.fileMapCacheDirectory = require('path').join(__dirname, '.metro-file-map');\n`);
  }
  // Compile this one public diagnostic switch explicitly in the isolated copy.
  // Metro can otherwise reuse an env-inlined adapter across comparison builds.
  const adapterPath = path.join(metadata.project, 'src/lib/serverReads.ts');
  if (fs.existsSync(adapterPath)) {
    const adapter = fs.readFileSync(adapterPath, 'utf8');
    const pattern = /process\.env\.EXPO_PUBLIC_DISABLE_READ_CACHE !== 'true'|\/\* SINAG internal compiled cache flag \*\/ (?:true|false)/;
    if (!pattern.test(adapter)) throw new Error('The snapshot read-cache switch could not be located.');
    const compiled = adapter.replace(pattern, `/* SINAG internal compiled cache flag */ ${!metadata.cache_disabled}`);
    fs.writeFileSync(adapterPath, compiled);
    metadata.compiled_cache_enabled = !metadata.cache_disabled;
    metadata.compiled_cache_adapter_sha256 = crypto.createHash('sha256').update(compiled).digest('hex');
  }
  const android = path.join(metadata.project, 'android');
  const manifestPath = path.join(android, 'app/src/main/AndroidManifest.xml');
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (metadata.local_cleartext) {
    manifest = manifest.replace(/\sandroid:usesCleartextTraffic="[^"]*"/, '');
    manifest = manifest.replace('<application', '<application android:usesCleartextTraffic="true"');
  }
  if (!manifest.includes('<profileable')) manifest = manifest.replace('</application>', '  <profileable android:shell="true" />\n  </application>');
  fs.writeFileSync(manifestPath, manifest);
  fs.writeFileSync(path.join(android, 'local.properties'), `sdk.dir=${sdkPath.replace(/\\/g, '/')}\n`);
  const propsPath = path.join(android, 'gradle.properties');
  let props = fs.readFileSync(propsPath, 'utf8');
  for (const [key, value] of Object.entries({
    'android.enableMinifyInReleaseBuilds': 'true', 'android.enableShrinkResourcesInReleaseBuilds': 'true',
    'android.cmakeVersion': '3.30.5',
    'org.gradle.jvmargs': `-Xmx1536m -XX:MaxMetaspaceSize=768m -Dfile.encoding=UTF-8 -Djava.io.tmpdir=${path.join(repository, '.android-toolchain/tmp').replace(/\\/g, '/')}`,
    'org.gradle.parallel': 'false', 'kotlin.compiler.execution.strategy': 'in-process',
  })) {
    const pattern = new RegExp(`^${key.replaceAll('.', '\\.')}=.*$`, 'm');
    props = pattern.test(props) ? props.replace(pattern, `${key}=${value}`) : props + `\n${key}=${value}\n`;
  }
  fs.writeFileSync(propsPath, props);
  const rootGradlePath = path.join(android, 'build.gradle');
  const appGradlePath = path.join(android, 'app/build.gradle');
  if (fs.existsSync(appGradlePath)) {
    let appGradle = fs.readFileSync(appGradlePath, 'utf8');
    const packager = "react { extraPackagerArgs = ['--max-workers', '1', '--reset-cache'] }";
    if (!appGradle.includes('// SINAG bounded Metro workers')) {
      appGradle += '\n// SINAG bounded Metro workers for the internal build.\n' + packager + '\n';
    } else {
      appGradle = appGradle.replace(/react \{ extraPackagerArgs = \[[^\]]*\] \}/, packager);
    }
    fs.writeFileSync(appGradlePath, appGradle);
    if (!appGradle.includes('// SINAG shared JavaScript inputs')) {
      appGradle += "\n// SINAG shared JavaScript inputs live outside the Expo project root.\ntasks.matching { it.name.startsWith('createBundle') && it.name.endsWith('JsAndAssets') }.configureEach {\n  inputs.files(fileTree(new File(rootDir.parentFile.parentFile, 'sinag_shared')) { include '**/*.ts', '**/*.tsx' })\n  inputs.file(new File(rootDir.parentFile, '.env'))\n}\n";
      fs.writeFileSync(appGradlePath, appGradle);
    }
  }
  if (fs.existsSync(rootGradlePath)) {
    let gradle = fs.readFileSync(rootGradlePath, 'utf8');
    if (!gradle.includes('// SINAG bounded native compilation')) {
      gradle += `\n// SINAG bounded native compilation for low-memory build workstations.\nsubprojects { subproject ->\n  ['com.android.application', 'com.android.library'].each { pluginId ->\n    subproject.plugins.withId(pluginId) {\n      subproject.extensions.getByName('androidComponents').finalizeDsl { androidDsl ->\n        androidDsl.defaultConfig.externalNativeBuild.cmake.arguments.addAll([\n          '-DCMAKE_JOB_POOLS=sinag_compile=1', '-DCMAKE_JOB_POOL_COMPILE=sinag_compile'\n        ])\n      }\n    }\n  }\n}\n`;
      fs.writeFileSync(rootGradlePath, gradle);
    }
  }
  metadata.native_prepared = true;
  metadata.apk_built = false;
  metadata.device_tested = false;
  delete metadata.verified_bundle_sha256;
  fs.writeFileSync(resolved, JSON.stringify(metadata, null, 2) + '\n');
  return metadata;
}

module.exports = { prepare, finalize, apiAddress };
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    const flag = name => args[args.indexOf(name) + 1];
    const result = args.includes('--finalize') ? finalize(flag('--finalize'), flag('--sdk')) : prepare({
      app: flag('--app'), apiUrl: flag('--api-url'), cacheDisabled: args.includes('--cache-disabled'), journeyMetrics: args.includes('--journey-metrics'),
      runId: args.includes('--run-id') ? flag('--run-id') : undefined,
    });
    console.log(JSON.stringify(result));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
