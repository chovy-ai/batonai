import { checkGoModules } from './arch/go-imports.mjs';
import { checkGoMigrations } from './arch/go-migrations.mjs';
import { checkLintSuppressions } from './arch/lint-suppressions.mjs';
import { checkTypeScript } from './arch/ts-conventions.mjs';
import { domainFiles } from './arch/typescript-files.mjs';
import { checkUi } from './arch/ui-boundaries.mjs';

let errors = 0;
function reject(rule, file, line, message) {
  console.error(`[${rule}] ${file}:${line}\n${message}`);
  errors++;
}

checkGoModules(reject);
checkGoMigrations(reject);
checkLintSuppressions(reject);
checkTypeScript(domainFiles(), reject);
checkUi(reject);
if (errors) {
  process.exitCode = 1;
} else {
  console.log('Module boundaries passed.');
}
