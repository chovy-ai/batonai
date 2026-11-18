import { checkGoModules } from './arch/go-imports.mjs';
import { checkLintSuppressions } from './arch/lint-suppressions.mjs';
import { checkTypeScript } from './arch/ts-conventions.mjs';
import { domainFiles } from './arch/typescript-files.mjs';

let errors = 0;
function reject(rule, file, line, message) {
  console.error(`[${rule}] ${file}:${line}\n${message}`);
  errors++;
}

checkGoModules(reject);
checkLintSuppressions(reject);
checkTypeScript(domainFiles(), reject);
if (errors) {
  process.exitCode = 1;
} else {
  console.log('Module boundaries passed.');
}
