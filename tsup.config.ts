import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    background: 'src/background/index.ts',
    'content/overlay': 'src/content/overlay.entry.ts',
    'ui/options/main': 'src/ui/options/main.ts'
  },
  format: ['esm'],
  dts: false,
  sourcemap: true,
  clean: false,
  splitting: false,
  target: 'es2020',
  outDir: 'dist',
  minify: false,
  skipNodeModulesBundle: true,
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'development')
  }
});
