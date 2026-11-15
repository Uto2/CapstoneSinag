/* Refuse release receipts for stale or foreign snapshot application sources. */
const fs = require('node:fs'), path = require('node:path');
function verifySources(project, map) {
  const roots = [path.join(project, 'src'), path.join(path.dirname(project), 'sinag_shared')];
  let checked = 0;
  for (let i = 0; i < map.sources.length; i++) {
    const source = map.sources[i].replaceAll('\\', '/');
    if (source.includes('/node_modules/')) continue;
    if (!source.includes('/src/') && !source.includes('/sinag_shared/')) continue;
    // Metro prefixes project-relative source names with '/', including '/../'.
    const filename = path.resolve(project, source.replace(/^\//, ''));
    if (!roots.some(root => filename.startsWith(root + path.sep))) {
      throw new Error(`Bundle contains source from outside this snapshot: ${source}`);
    }
    if (source.includes('?ctx=')) continue; // Metro-generated context; root checked above.
    if (fs.readFileSync(filename, 'utf8') !== map.sourcesContent[i]) {
      throw new Error(`Bundle source differs from snapshot: ${source}`);
    }
    checked++;
  }
  if (checked < 1) throw new Error('No application sources verified in bundle.');
  return checked;
}
module.exports = { verifySources };
if (require.main === module) {
  const metadata = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  const file = path.join(metadata.project, 'android/app/build/intermediates/sourcemaps/react/release/index.android.bundle.packager.map');
  const checked = verifySources(metadata.project, JSON.parse(fs.readFileSync(file, 'utf8')));
  const bundle = fs.readFileSync(path.join(metadata.project, 'android/app/build/generated/assets/react/release/index.android.bundle'));
  if (!bundle.includes(Buffer.from(metadata.api_url))) {
    throw new Error('Compiled APK API address does not match build metadata. Rebuild with the current endpoint before installing.');
  }
  console.log(`Verified ${checked} bundled application/shared sources against the isolated snapshot.`);
  console.log(`Verified compiled API address: ${metadata.api_url}`);
}
