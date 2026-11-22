import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.env.SINAG_WEB_OUT_DIR || path.join(rootDir, 'dist_web'));
const skipInstall = process.argv.includes('--skip-install');
const viteExtraFlags = process.env.SINAG_VITE_NATIVE_CONFIG === '1' ? ' --configLoader native' : '';

function run(command, cwd) {
  console.log(`\n[SINAG Web Build] (${path.relative(rootDir, cwd) || '.'}) $ ${command}`);
  execSync(command, { cwd, stdio: 'inherit', env: process.env });
}

function ensureDeps(appDir) {
  if (skipInstall && fs.existsSync(path.join(appDir, 'node_modules'))) {
    console.log(`[SINAG Web Build] Using existing node_modules in ${path.basename(appDir)}`);
    return;
  }
  const hasLock = fs.existsSync(path.join(appDir, 'package-lock.json'));
  run(hasLock ? 'npm ci --no-audit --no-fund' : 'npm install --no-audit --no-fund', appDir);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const appAdminDir = path.join(rootDir, 'sinag_appadmin');
const schoolAdminDir = path.join(rootDir, 'sinag_admin');
const viteBin = (appDir) => path.join(appDir, 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');

ensureDeps(appAdminDir);
run(`"${viteBin(appAdminDir)}" build${viteExtraFlags} --outDir "${outDir}" --emptyOutDir`, appAdminDir);

const schoolOutDir = path.join(outDir, 'school');
ensureDeps(schoolAdminDir);
run(`"${viteBin(schoolAdminDir)}" build${viteExtraFlags} --outDir "${schoolOutDir}" --emptyOutDir`, schoolAdminDir);

const rootIndex = path.join(outDir, 'index.html');
const schoolIndex = path.join(schoolOutDir, 'index.html');
if (!fs.existsSync(rootIndex) || !fs.existsSync(schoolIndex)) {
  throw new Error('Unified web build incomplete: expected dist_web/index.html and dist_web/school/index.html');
}

console.log('\n[SINAG Web Build] Unified build succeeded: dist_web/ (root) + dist_web/school/ (School Admin).');
