// Copies Framer Motion's browser build out of node_modules into assets/vendor,
// because GitHub Pages serves the repo as-is and never runs `npm install`.
//
// Runs automatically after `npm install` (see "postinstall" in package.json).
// To upgrade Framer Motion:   npm install --save-exact framer-motion@<version>
// then commit the refreshed assets/vendor/framer-motion/ folder.

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = join(root, 'node_modules', 'framer-motion');
const outDir = join(root, 'assets', 'vendor', 'framer-motion');

let version;
try {
  version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version;
} catch {
  console.log('[vendor] framer-motion is not installed yet - skipping.');
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });

// dist/dom.js is the framework-free UMD build (no React needed).
// It exposes window.Motion with animate(), scroll(), inView(), stagger() ...
copyFileSync(join(pkgDir, 'dist', 'dom.js'), join(outDir, 'framer-motion.dom.js'));
copyFileSync(join(pkgDir, 'LICENSE.md'), join(outDir, 'LICENSE.md'));
writeFileSync(join(outDir, 'VERSION'), version + '\n');

console.log(`[vendor] framer-motion ${version} -> assets/vendor/framer-motion/framer-motion.dom.js`);
