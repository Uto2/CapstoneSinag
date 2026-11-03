/* Refresh only a previously generated isolated native snapshot. Never .env secrets. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const repository = path.resolve(__dirname, '../..');
function refresh(metadataPath) {
  const filename = fs.realpathSync(metadataPath);
  const roots = ['dist/ap', 'dist/android-performance'].map(folder => path.join(repository, folder) + path.sep);
  if (!roots.some(root => filename.startsWith(root))) throw new Error('Only an isolated performance snapshot may be refreshed.');
  const data = JSON.parse(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
  if (!['student', 'teacher'].includes(data.app) || !data.internal_test_only || !data.native_prepared ||
      data.package_id !== `ph.sinag.performance.${data.app}` || path.dirname(filename) !== data.project ||
      fs.realpathSync(data.project) !== data.project) throw new Error('Invalid isolated snapshot identity.');
  const source = path.join(repository, `sinag_${data.app}`);
  if (data.source_project !== source) throw new Error('Snapshot source project does not match its role.');
  const revision = { source_sha256: data.source_sha256, apk_sha256: data.sha256, revised_at: new Date().toISOString() };
  if (data.apk_built && data.apk_path) {
    const apk = fs.realpathSync(data.apk_path);
    const artifactsRoot = path.join(repository, 'output/android-performance') + path.sep;
    if (!apk.startsWith(artifactsRoot)) throw new Error('Previous APK is outside the internal artifact directory.');
    const digest = crypto.createHash('sha256').update(fs.readFileSync(apk)).digest('hex');
    if (digest.toLowerCase() !== data.sha256.toLowerCase()) throw new Error('Previous APK hash does not match its metadata.');
    const archive = path.join(repository, 'output/android-performance', path.basename(path.dirname(data.project)), 'archive', data.sha256.slice(0, 12));
    fs.mkdirSync(archive, { recursive: true });
    const archivedApk = path.join(archive, path.basename(apk));
    if (apk !== archivedApk) fs.copyFileSync(apk, archivedApk);
    fs.writeFileSync(path.join(archive, 'performance-build.json'), JSON.stringify({ ...data, apk_path: archivedApk }, null, 2) + '\n');
  }
  for (const folder of ['src', 'assets', 'plugins', 'public']) {
    if (fs.existsSync(path.join(source, folder))) fs.cpSync(path.join(source, folder), path.join(data.project, folder), { recursive: true });
  }
  const shared = path.join(path.dirname(data.project), 'sinag_shared');
  fs.cpSync(path.join(repository, 'sinag_shared'), shared, { recursive: true });
  // A refresh must update already-generated native assets as well as JS inputs.
  const mathSource=path.join(shared,'math_engine');
  const mathTarget=path.join(data.project,'android/app/src/main/assets/math_engine');
  if(fs.existsSync(mathSource))fs.cpSync(mathSource,mathTarget,{recursive:true});
  const hash = crypto.createHash('sha256');
  function hashFolder(folder, label) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(folder, entry.name), key = `${label}/${entry.name}`;
      if (entry.isDirectory()) hashFolder(file, key);
      else if (entry.isFile()) { hash.update(key); hash.update(fs.readFileSync(file)); }
    }
  }
  for (const folder of ['src', 'assets', 'plugins', 'public']) {
    if (fs.existsSync(path.join(data.project, folder))) hashFolder(path.join(data.project, folder), folder);
  }
  hashFolder(shared, 'sinag_shared');
  data.source_sha256 = hash.digest('hex');
  data.source_revisions = [...(data.source_revisions ?? []), revision];
  data.cache_disabled = false; data.journey_metrics = true; data.apk_built = false; data.device_tested = false;
  delete data.compiled_cache_adapter_sha256; delete data.compiled_cache_enabled;
  delete data.verified_bundle_sha256;
  fs.writeFileSync(path.join(data.project, '.env'), `EXPO_PUBLIC_API_URL=${data.api_url}\nEXPO_PUBLIC_DISABLE_READ_CACHE=false\nEXPO_PUBLIC_PERFORMANCE_LOGS=false\nEXPO_PUBLIC_JOURNEY_METRICS=true\n`);
  fs.writeFileSync(filename, JSON.stringify(data, null, 2) + '\n');
  return { app: data.app, metadata_path: filename, source_sha256: data.source_sha256 };
}
module.exports = { refresh };
if (require.main === module) {
  try { console.log(JSON.stringify(refresh(process.argv[2]))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
