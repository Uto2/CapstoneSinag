const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.resolve(__dirname, '../../sinag_shared/loginError.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const output = { exports: {} };
vm.runInNewContext(compiled, { exports: output.exports, module: output });
const { loginErrorMessage } = output.exports;
for (const status of [400, 401]) assert.match(loginErrorMessage(status), /identifier or password does not match/);
for (const status of [500, 502, 503]) {
  assert.match(loginErrorMessage(status), /server could not complete/);
  assert.doesNotMatch(loginErrorMessage(status), /password does not match/);
}
assert.match(loginErrorMessage(), /Cannot connect/);
assert.match(loginErrorMessage(403), /administrator/);
assert.match(loginErrorMessage(429), /Too many/);
console.log('Login error checks passed: credential, server, connection, access and rate-limit failures.');
