// Bundles the cloud API into a single file for Netlify Functions.
import { build } from 'esbuild';

await build({
  entryPoints: ['server/api-entry.mjs'],
  outfile: 'netlify/functions/api.mjs',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  loader: { '.wasm': 'binary' },
  banner: {
    js: [
      "import { createRequire as __cr } from 'node:module';",
      "import { fileURLToPath as __fu } from 'node:url';",
      "import { dirname as __dn } from 'node:path';",
      'const require = __cr(import.meta.url);',
      'const __filename = __fu(import.meta.url);',
      'const __dirname = __dn(__filename);',
    ].join(' '),
  },
  logLevel: 'warning',
});
console.log('built netlify/functions/api.mjs');
