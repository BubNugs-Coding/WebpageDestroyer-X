import { cp, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('public');
const target = resolve('dist');

async function main() {
  if (!existsSync(source)) {
    return;
  }

  if (!existsSync(target)) {
    await mkdir(target, { recursive: true });
  }

  await cp(source, target, { recursive: true });
  console.log(`[copy] Copied static assets from ${source} to ${target}`);
}

main().catch((error) => {
  console.error('[copy] Failed to copy static assets:', error);
  process.exitCode = 1;
});

