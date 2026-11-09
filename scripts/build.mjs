import { build } from 'esbuild';
await Promise.all([
  build({ entryPoints: ['client/index.ts'], outfile: 'dist/client.js', bundle: true, platform: 'neutral', format: 'iife', target: 'es2020', sourcemap: true }),
  build({ entryPoints: ['server/index.ts'], outfile: 'dist/server.js', bundle: true, platform: 'node', format: 'cjs', target: 'node22', sourcemap: true })
]);
console.log('CitizenFX client/server compilados.');
