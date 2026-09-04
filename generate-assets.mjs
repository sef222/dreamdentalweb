import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const SOURCE_IMAGE = 'C:\\Users\\seifs\\Downloads\\high-resolution-color-logo.png';
const WEB_PUBLIC = path.resolve('./apps/web/public');
const OUTPUT_DIR = path.resolve('./apps/Output');
const APPS_DIR = path.resolve('./apps');

async function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(x => {
    const hex = x.toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

async function run() {
  if (!fs.existsSync(WEB_PUBLIC)) {
    fs.mkdirSync(WEB_PUBLIC, { recursive: true });
  }
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const image = sharp(SOURCE_IMAGE);
  
  // Extract background color from the top-left pixel
  const { data, info } = await image.clone().extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  const hexColor = await rgbToHex(data[0], data[1], data[2]);
  console.log(`[Extracted] Background Hex Color: ${hexColor}`);

  // Create Web Assets
  const webLogoPath = path.join(WEB_PUBLIC, 'logo.png');
  // Auto-crop to remove massive background margins using Jimp
  const { Jimp } = await import('jimp');
  const tempCropPath = path.join(WEB_PUBLIC, 'temp_crop.png');
  await image.clone().toFile(tempCropPath);
  const jimpImage = await Jimp.read(tempCropPath);
  jimpImage.autocrop();
  await jimpImage.write(webLogoPath);
  fs.unlinkSync(tempCropPath);
  console.log('✅ Generated cropped logo.png');

  // Apple Touch Icon
  await image.clone().resize(180, 180, { fit: 'contain', background: hexColor }).toFile(path.join(WEB_PUBLIC, 'apple-touch-icon.png'));
  console.log('✅ Generated apple-touch-icon.png');

  // Android Chrome Icon
  await image.clone().resize(192, 192, { fit: 'contain', background: hexColor }).toFile(path.join(WEB_PUBLIC, 'android-chrome-192x192.png'));
  console.log('✅ Generated android-chrome-192x192.png');

  // Favicon (requires a temporary resized PNG for the ICO converter)
  const faviconTemp = path.join(WEB_PUBLIC, 'temp_favicon.png');
  await image.clone().resize(256, 256, { fit: 'contain', background: hexColor }).toFile(faviconTemp);
  const icoBuffer = await pngToIco(faviconTemp);
  fs.writeFileSync(path.join(WEB_PUBLIC, 'favicon.ico'), icoBuffer);
  fs.unlinkSync(faviconTemp);
  console.log('✅ Generated favicon.ico');

  // Installer Assets (.bmp) using jimp (since sharp does not output bmp natively)
  const wizTemp = path.join(OUTPUT_DIR, 'temp_wiz.png');
  await image.clone().resize(164, 314, { fit: 'contain', background: hexColor }).toFile(wizTemp);
  const wizJimp = await Jimp.read(wizTemp);
  await wizJimp.write(path.join(OUTPUT_DIR, 'WizardImageFile.bmp'));
  fs.unlinkSync(wizTemp);
  console.log('✅ Generated WizardImageFile.bmp');

  const smallWizTemp = path.join(OUTPUT_DIR, 'temp_small_wiz.png');
  await image.clone().resize(55, 55, { fit: 'contain', background: hexColor }).toFile(smallWizTemp);
  const smallWizJimp = await Jimp.read(smallWizTemp);
  await smallWizJimp.write(path.join(OUTPUT_DIR, 'WizardSmallImageFile.bmp'));
  fs.unlinkSync(smallWizTemp);
  console.log('✅ Generated WizardSmallImageFile.bmp');

  // Copy favicon to apps/icon.ico for the .exe builds and installer SetupIconFile
  fs.copyFileSync(path.join(WEB_PUBLIC, 'favicon.ico'), path.join(APPS_DIR, 'icon.ico'));
  console.log('✅ Generated apps/icon.ico');

  console.log('\nDone! Use brand-dark:', hexColor);
}

run().catch(console.error);
