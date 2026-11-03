'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const security = path.join(__dirname, 'visual/security');
const visualRoots = ['jsxgraph', 'katex', 'mathlive', 'react-native-webview', 'expo-linear-gradient', 'react-native-gifted-charts', 'expo-crypto'];
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function advisoryKey(a, fallback) {
  return [a.dependency || a.name || fallback, a.url, a.severity].join('|');
}
function resolveDependency(packages, from, name) {
  let current = from;
  for (;;) {
    const candidate = path.posix.join(current, 'node_modules', name);
    if (packages[candidate]) return candidate;
    if (!current || current === '.') return null;
    current = path.posix.dirname(current);
  }
}
function visualClosure(packages) {
  const visited = new Set(), queue = visualRoots.map(name => 'node_modules/' + name);
  while (queue.length) {
    const node = queue.pop();
    if (visited.has(node) || !packages[node]) continue;
    visited.add(node);
    const p = packages[node];
    for (const name of Object.keys({ ...p.dependencies, ...p.optionalDependencies })) {
      const dependency = resolveDependency(packages, node, name);
      if (dependency) queue.push(dependency);
    }
  }
  return visited;
}
function assessAudit(audit, baseline, lock) {
  if (audit?.error || !audit?.metadata || !audit?.vulnerabilities || audit.auditReportVersion !== 2) throw Error('Missing or failed npm audit; cannot pass the gate.');
  const violations = [], closure = visualClosure(lock.packages), concrete = new Set();
  for (const [name, v] of Object.entries(audit.vulnerabilities)) {
    for (const a of v.via) if (typeof a === 'object') {
      const key = advisoryKey(a, name);
      concrete.add(key);
      if (!Object.hasOwn(baseline.advisories, key)) violations.push('New advisory: ' + key);
    }
    for (const node of v.nodes) if (closure.has(node)) {
      const vendor = ['jsxgraph', 'katex', 'mathlive'].some(p => node.endsWith('/' + p));
      if (vendor || baseline.affectedNodeVersions[node] !== lock.packages[node]?.version) {
        violations.push('New vulnerable visual dependency: ' + node + ' (' + v.severity + ')');
      }
    }
  }
  return { violations: [...new Set(violations)], concreteAdvisories: concrete.size, visualDependencyNodes: closure.size, counts: audit.metadata.vulnerabilities };
}

// Only the explicit SPDX AND/OR subset used by this tree is accepted. Unknown
// expressions, WITH exceptions and ambiguous shorthand require manual review.
function permittedLicense(expression, allowed) {
  if (typeof expression !== 'string') return false;
  const tokens = expression.match(/[A-Za-z0-9.+-]+|[()]/g) || [];
  if (tokens.join('') !== expression.replace(/\s/g, '')) return false;
  let at = 0;
  function atom() {
    if (tokens[at] === '(') { at++; const value = or(); if (tokens[at++] !== ')') throw Error(); return value; }
    const token = tokens[at++]; if (!token || ['AND', 'OR', ')'].includes(token)) throw Error(); return allowed.includes(token);
  }
  function and() { let value = atom(); while (tokens[at] === 'AND') { at++; const next = atom(); value = value && next; } return value; }
  function or() { let value = and(); while (tokens[at] === 'OR') { at++; const next = and(); value = value || next; } return value; }
  try { const value = or(); return at === tokens.length && value; } catch { return false; }
}
function verifyLicenses(appPath, lock, policy, vendorRoot = path.join(__dirname, 'math_engine/vendor')) {
  const exceptionsUsed = [], violations = []; let checked = 0;
  for (const [node, entry] of Object.entries(lock.packages)) {
    if (!node || entry.dev || entry.link) continue;
    const file = path.join(appPath, node, 'package.json');
    if (!fs.existsSync(file)) {
      if (entry.optional) continue; // Platform-specific optional native package.
      violations.push('Missing installed package: ' + node); continue;
    }
    const p = read(file); checked++;
    if (p.version !== entry.version) violations.push('Installed/lock version mismatch: ' + node);
    if (permittedLicense(p.license, policy.allow)) continue;
    const exception = policy.exceptions.find(e => e.package === p.name && e.version === p.version && e.license === p.license);
    if (!exception) { violations.push('Unreviewed license: ' + node + ' ' + JSON.stringify(p.license)); continue; }
    if (exception.licenseFile && hash(fs.readFileSync(path.join(appPath, node, exception.licenseFile))) !== exception.licenseSha256) violations.push('Changed exception license text: ' + node);
    exceptionsUsed.push({ package: p.name, version: p.version, license: p.license });
  }
  const expected = [];
  for (const [name, vendor] of Object.entries(policy.vendors)) {
    const p = read(path.join(appPath, 'node_modules', name, 'package.json'));
    if (vendor.selectedLicense !== 'MIT' || p.version !== vendor.version || p.license !== vendor.metadataLicense || !permittedLicense(p.license, ['MIT'])) violations.push('Bundled vendor must have reviewed MIT terms: ' + name);
    const notice = fs.readFileSync(path.join(vendorRoot, vendor.notice));
    if (hash(notice) !== vendor.noticeSha256 || !notice.toString().includes('Permission is hereby granted, free of charge')) violations.push('Missing/changed MIT notice: ' + name);
    for (const asset of vendor.assets) if (hash(fs.readFileSync(path.join(vendorRoot, asset))) !== vendor.assetSha256?.[asset]) violations.push('Unreviewed vendor asset bytes: ' + asset);
    expected.push(vendor.notice, ...vendor.assets);
  }
  if (JSON.stringify(fs.readdirSync(vendorRoot).sort()) !== JSON.stringify(expected.sort())) violations.push('Unreviewed vendor asset or missing MIT notice');
  return { checked, exceptionsUsed, bundledVendors: Object.keys(policy.vendors), violations };
}
function run(app, auditPath) {
  if (!['sinag_student', 'sinag_teacher'].includes(app)) throw Error('Choose sinag_student or sinag_teacher.');
  const appPath = path.join(root, app), lock = read(path.join(appPath, 'package-lock.json')), pkg = read(path.join(appPath, 'package.json'));
  const baseline = read(path.join(security, 'audit-baseline.json')).apps[app], policy = read(path.join(security, 'license-policy.json'));
  let audit;
  if (auditPath) audit = read(path.resolve(auditPath));
  else {
    const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--json'], { cwd: appPath, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 32 * 1024 * 1024 });
    if (result.error || ![0, 1].includes(result.status)) throw Error('npm audit did not complete: ' + (result.error?.message || result.stderr));
    audit = JSON.parse(result.stdout);
  }
  const auditResult = assessAudit(audit, baseline, lock), licenses = verifyLicenses(appPath, lock, policy);
  for (const [name, version] of Object.entries({ 'shell-quote': '1.12.0', 'follow-redirects': '1.16.2' })) {
    if (pkg.overrides?.[name] !== version) auditResult.violations.push('Missing reviewed leaf override: ' + name);
    for (const [node, entry] of Object.entries(lock.packages)) if (node.endsWith('node_modules/' + name) && (entry.version !== version || read(path.join(appPath, node, 'package.json')).version !== version)) auditResult.violations.push('Leaf resolution mismatch: ' + node);
  }
  if (!lock.packages['node_modules/expo'].version.startsWith('57.') || !lock.packages['node_modules/expo-router'].version.startsWith('57.')) auditResult.violations.push('This gate is scoped to SDK 57.');
  for (const [name, policyEntry] of Object.entries(policy.vendors)) if (pkg.devDependencies?.[name] !== policyEntry.version) auditResult.violations.push('Vendor pin changed: ' + name);
  const result = { app, checkedAt: new Date().toISOString(), lockSha256: hash(fs.readFileSync(path.join(appPath, 'package-lock.json'))), baselineCommit: baseline.sourceCommit, audit: auditResult, licenses, pass: !auditResult.violations.length && !licenses.violations.length };
  fs.mkdirSync(path.join(root, 'output'), { recursive: true });
  const receiptPrefix=process.env.SINAG_VISUAL_RECEIPT_PREFIX||'Phase5_Closeout_Gate';
  if(!/^[A-Za-z0-9_]{1,64}$/.test(receiptPrefix))throw Error('Invalid receipt prefix');
  fs.writeFileSync(path.join(root, 'output', receiptPrefix + '_' + app + '.json'), JSON.stringify(result, null, 2) + '\n');
  if (!result.pass) throw Error([...auditResult.violations, ...licenses.violations].join('\n'));
  console.log(app + ': supply-chain gate passed; zero new concrete advisories, no newly vulnerable visual dependencies, approved license exceptions and strict MIT vendor verification. Existing baseline advisories remain tracked.');
  return result;
}
module.exports = { assessAudit, permittedLicense, verifyLicenses, run };
if (require.main === module) { try { run(process.argv[2], process.argv[3]); } catch (e) { console.error(e.message); process.exitCode = 1; } }
