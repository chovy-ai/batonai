import { checkDependencyPatches } from './arch/dependency-patches.mjs';
import { checkLintSuppressions } from './arch/lint-suppressions.mjs';
import { checkTypeScript } from './arch/ts-conventions.mjs';
import { domainFiles } from './arch/typescript-files.mjs';
import { checkUi } from './arch/ui-boundaries.mjs';

let errors = 0;
function reject(rule, file, line, message) {
  console.error(`[${rule}] ${file}:${line}\n${message}`);
  errors++;
}

checkDependencyPatches(reject);
checkLintSuppressions(reject);
checkTypeScript(domainFiles(), reject);
checkUi(reject);
if (errors) {
  process.exitCode = 1;
} else {
  console.log('Module boundaries passed.');
}
