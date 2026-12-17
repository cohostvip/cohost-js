// Node's ESM loader needs explicit extensions on relative imports. tsc keeps the source's
// extensionless specifiers, so rewrite them in dist: './x' → './x.js', './dir' → './dir/index.js'.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const SPEC = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]*)\2/g;

const fix = (file, spec) => {
  if (/\.(m?js|json|css)$/.test(spec)) return spec;
  const base = resolve(dirname(file), spec);
  if (existsSync(`${base}.js`)) return `${spec}.js`;
  if (existsSync(join(base, 'index.js'))) return `${spec}/index.js`;
  throw new Error(`fix-esm-extensions: cannot resolve '${spec}' from ${file}`);
};

let changed = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(js|d\.ts)$/.test(name)) {
      const src = readFileSync(path, 'utf8');
      const out = src.replace(SPEC, (_m, kw, q, spec) => `${kw}${q}${fix(path, spec)}${q}`);
      if (out !== src) {
        writeFileSync(path, out);
        changed++;
      }
    }
  }
};
walk(dist);
console.log(`fix-esm-extensions: rewrote ${changed} files`);
