import { mainServiceIds } from './services';
for (const id of mainServiceIds) assert(instantiate(id));
