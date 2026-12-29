// Bundles the cloud API into one ES module for Supabase Edge Functions (Deno).
import { build } from 'esbuild';
import { builtinModules } from 'node:module';

// Deno only accepts Node built-ins with the node: prefix.
const nodePrefix = {
  name: 'node-prefix',
  setup(b) {
    const names = new Set(builtinModules);
    b.onResolve({ filter: /^[a-z_/]+$/ }, (a) => (names.has(a.path) ? { path: `node:${a.path}`, external: true } : undefined));
    b.onResolve({ filter: /^node:/ }, (a) => ({ path: a.path, external: true }));
  },
};

await build({
  entryPoints: ['server/api-supabase.mjs'],
  outfile: 'cloud-build/api-supabase.mjs',
  bundle: true,
  platform: 'node',
  target: 'es2022',
  format: 'esm',
  loader: { '.wasm': 'binary' },
  external: ['electron'],
  banner: {
    js: [
      "import { createRequire as __cr } from 'node:module';",
      "import __process from 'node:process';",
      "import { Buffer as __Buffer } from 'node:buffer';",
      'globalThis.global ??= globalThis; globalThis.process ??= __process; globalThis.Buffer ??= __Buffer;',
      "const require = __cr('file:///rasd/api.mjs');",
      "const __filename = '/rasd/api.mjs'; const __dirname = '/rasd';",
    ].join(' '),
  },
  plugins: [nodePrefix],
  logLevel: 'warning',
});
console.log('built cloud-build/api-supabase.mjs');
