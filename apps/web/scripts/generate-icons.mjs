/**
 * generate-icons.mjs
 * Rasterizes public/icon-source.svg into all required PWA + iOS icons and splash screens.
 * Run with: node scripts/generate-icons.mjs
 * Requires: npm install -D sharp
 */

import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PUBLIC = join(ROOT, 'public');
const SPLASH_DIR = join(PUBLIC, 'splash');

// Ensure directories exist
mkdirSync(PUBLIC, { recursive: true });
mkdirSync(SPLASH_DIR, { recursive: true });

const svgPath = join(PUBLIC, 'icon-source.svg');
const svgBuffer = readFileSync(svgPath);

// Mahogany background color
const MAHOGANY = { r: 42, g: 24, b: 18, alpha: 1 };

/**
 * Render the SVG to a PNG buffer at the given size (square).
 */
async function renderSvg(size) {
  return sharp(svgBuffer)
    .resize(size, size)
    .png()
    .toBuffer();
}

/**
 * Render SVG with solid mahogany background (no transparency) at given size.
 */
async function renderSvgSolid(size) {
  const svgRendered = await renderSvg(size);
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 3,
      background: MAHOGANY,
    },
  })
    .composite([{ input: svgRendered, blend: 'over' }])
    .png()
    .toBuffer();
}

/**
 * Render SVG with safe-zone padding for maskable icons.
 * The "safe zone" is the central 80% of the canvas. We put the icon in that inner area.
 */
async function renderMaskable(size) {
  const safePadding = Math.round(size * 0.1); // 10% padding each side
  const innerSize = size - safePadding * 2;
  const icon = await renderSvg(innerSize);

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: MAHOGANY,
    },
  })
    .composite([{ input: icon, left: safePadding, top: safePadding, blend: 'over' }])
    .png()
    .toBuffer();
}

/**
 * Generate an Apple splash screen PNG.
 * Dark mahogany background with centered brass emblem.
 */
async function generateSplash(width, height, filename) {
  const emblemSize = Math.round(Math.min(width, height) * 0.22);
  const emblem = await renderSvgSolid(emblemSize);

  const left = Math.round((width - emblemSize) / 2);
  const top = Math.round((height - emblemSize) / 2);

  await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: MAHOGANY,
    },
  })
    .composite([{ input: emblem, left, top, blend: 'over' }])
    .png()
    .toFile(join(SPLASH_DIR, filename));

  console.log(`  splash/${filename} (${width}x${height})`);
}

async function main() {
  console.log('Generating PWA icons...');

  // Standard PWA icons (with alpha)
  const iconSizes = [
    { size: 192, filename: 'pwa-192x192.png' },
    { size: 384, filename: 'pwa-384x384.png' },
    { size: 512, filename: 'pwa-512x512.png' },
  ];

  for (const { size, filename } of iconSizes) {
    const buf = await renderSvg(size);
    await sharp(buf).toFile(join(PUBLIC, filename));
    console.log(`  ${filename}`);
  }

  // Apple touch icon: 180x180, solid mahogany background (iOS ignores alpha)
  const appleIcon = await renderSvgSolid(180);
  await sharp(appleIcon).toFile(join(PUBLIC, 'apple-touch-icon.png'));
  console.log('  apple-touch-icon.png (180x180, solid bg)');

  // Maskable icon: 512x512 with safe-zone padding
  const maskable = await renderMaskable(512);
  await sharp(maskable).toFile(join(PUBLIC, 'maskable-512x512.png'));
  console.log('  maskable-512x512.png (512x512, safe-zone padded)');

  // favicon.svg — copy the source SVG as favicon (browsers support SVG favicons)
  // We just reference the source SVG directly from index.html as favicon.svg
  // The file is already at public/icon-source.svg; we create a symlink-equivalent copy:
  const svgContent = readFileSync(svgPath);
  const { writeFileSync } = await import('fs');
  writeFileSync(join(PUBLIC, 'favicon.svg'), svgContent);
  console.log('  favicon.svg');

  console.log('\nGenerating Apple splash screens...');

  // iPhone splash screens (portrait, 3x scale)
  await generateSplash(1170, 2532, 'apple-splash-1170x2532.png');   // iPhone 13 / 14
  await generateSplash(1179, 2556, 'apple-splash-1179x2556.png');   // iPhone 14 Pro
  await generateSplash(1290, 2796, 'apple-splash-1290x2796.png');   // iPhone 14 Pro Max / 15 Pro Max
  await generateSplash(1284, 2778, 'apple-splash-1284x2778.png');   // iPhone 12 Pro Max / 13 Pro Max
  await generateSplash(1125, 2436, 'apple-splash-1125x2436.png');   // iPhone X / XS / 11 Pro
  await generateSplash(750,  1334, 'apple-splash-750x1334.png');    // iPhone 8 / SE (fallback)

  console.log('\nAll icons and splash screens generated successfully.');
}

main().catch((err) => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
