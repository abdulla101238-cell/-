// Bundles the cloud API into one ES module for Supabase Edge Functions (Deno).
import { build } from 'esbuild';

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
      'globalThis.process ??= __process; globalThis.Buffer ??= __Buffer;',
      "const require = __cr(import.meta.url);",
      "const __filename = '/rasd/api.mjs'; const __dirname = '/rasd';",
    ].join(' '),
  },
  logLevel: 'warning',
});
console.log('built cloud-build/api-supabase.mjs');
