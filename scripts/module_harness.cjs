// Evaluate the project's static named imports in isolated VM scopes for the DOM fixtures.
// Production uses native ES modules. This harness does not emulate browser rendering.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const imports = /^import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?\s*$/gm;
function withoutImports(source) { return source.replace(imports, ''); }
function compileModule(source) {
  const names = [];
  const code = source.replace(imports, (_line, bindings, specifier) =>
    `const { ${bindings} } = __import(${JSON.stringify(specifier)});`)
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|class)\s+(\w+))/gm, (_match, name) => {
      names.push(name); return '';
    })
    .replace(/^export\s*\{([^}]+)\};?\s*$/gm, (_line, bindings) => {
      names.push(...bindings.split(',').map(name => name.trim())); return '';
    })
    .replace(/^export default /gm, () => { names.push('default: __default'); return 'const __default = '; });
  return `(function(__import) {\n'use strict';\n${code}\nreturn { ${names.join(', ')} };\n})`;
}
function createModuleLoader(context) {
  const modules = new Map();
  return function load(filename) {
    filename = path.resolve(filename);
    if (modules.has(filename)) return modules.get(filename);
    const source = fs.readFileSync(filename, 'utf8');
    const factory = new vm.Script(compileModule(source), { filename }).runInContext(context);
    const exports = factory(specifier => {
      if (!specifier.startsWith('.')) throw new Error(`Unexpected external import: ${specifier}`);
      return load(path.resolve(path.dirname(filename), specifier));
    });
    modules.set(filename, exports);
    return exports;
  };
}
function moduleFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? moduleFiles(filename) : entry.name.endsWith('.js') ? [filename] : [];
  });
}
module.exports = { compileModule, withoutImports, createModuleLoader, moduleFiles };
