const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { apiAddress, finalize } = require('./prepare-android-performance.cjs');
assert.equal(apiAddress('http://192.168.1.2:8000/api/v1/').cleartext, true);
assert.equal(apiAddress('https://example.test/api/v1').cleartext, false);
for (const address of ['http://example.test/api/v1', 'https://user:secret@example.test/api/v1',
  'https://example.test/api/v1?key=value', 'https://example.test/api/v1#token', 'file:///api/v1', 'http://localhost:8000/wrong']) {
  assert.throws(() => apiAddress(address));
}
assert.throws(() => finalize(path.resolve(__dirname, '../../sinag_student/app.json'), 'ignored'), /isolated/);
// Create generated-fixture files in the ignored workspace only. No real app is finalized.
const root = path.resolve(__dirname, '../../dist/android-performance');
fs.mkdirSync(root, { recursive: true });
const fixture = fs.mkdtempSync(path.join(root, 'config-check-'));
const android = path.join(fixture, 'android');
fs.mkdirSync(path.join(android, 'app/src/main'), { recursive: true });
const manifestPath = path.join(android, 'app/src/main/AndroidManifest.xml');
fs.writeFileSync(manifestPath, '<manifest><application android:usesCleartextTraffic="false"></application></manifest>');
fs.writeFileSync(path.join(android, 'gradle.properties'), 'android.enableMinifyInReleaseBuilds=false\n');
const appGradle = path.join(android, 'app/build.gradle');
fs.writeFileSync(appGradle, "// SINAG bounded Metro workers for the internal build.\nreact { extraPackagerArgs = ['--max-workers', '1'] }\n");
const metadataPath = path.join(fixture, 'performance-build.json');
fs.writeFileSync(metadataPath, JSON.stringify({ project: fixture, internal_test_only: true, local_cleartext: true }));
fs.mkdirSync(path.join(fixture, 'src/lib'), { recursive: true });
const adapterPath = path.join(fixture, 'src/lib/serverReads.ts');
fs.writeFileSync(adapterPath, "const cache = process.env.EXPO_PUBLIC_DISABLE_READ_CACHE !== 'true';");
assert.equal(finalize(metadataPath, 'C:\\Android\\Sdk').native_prepared, true);
const manifest = fs.readFileSync(manifestPath, 'utf8');
assert.equal((manifest.match(/usesCleartextTraffic/g) || []).length, 1);
assert.match(manifest, /usesCleartextTraffic="true"/);
assert.match(manifest, /profileable android:shell="true"/);
assert.match(fs.readFileSync(path.join(android, 'gradle.properties'), 'utf8'), /android.enableMinifyInReleaseBuilds=true/);
assert.match(fs.readFileSync(path.join(android, 'local.properties'), 'utf8'), /sdk.dir=C:\/Android\/Sdk/);
assert.match(fs.readFileSync(appGradle, 'utf8'), /'--reset-cache'/);
assert.match(fs.readFileSync(appGradle, 'utf8'), /SINAG shared JavaScript inputs/);
assert.equal(finalize(metadataPath, 'C:\\Android\\Sdk').native_prepared, true);
assert.equal((fs.readFileSync(appGradle, 'utf8').match(/SINAG shared JavaScript inputs/g) || []).length, 1);
assert.match(fs.readFileSync(adapterPath, 'utf8'), /compiled cache flag \*\/ true/);
const bypassMetadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8')); bypassMetadata.cache_disabled = true;
fs.writeFileSync(metadataPath, JSON.stringify(bypassMetadata));
assert.equal(finalize(metadataPath, 'C:\\Android\\Sdk').compiled_cache_enabled, false);
assert.match(fs.readFileSync(adapterPath, 'utf8'), /compiled cache flag \*\/ false/);
console.log('Android performance tooling checks passed: public endpoint validation, isolated-path guard and native release/profile configuration.');
