'use strict';

const fs = require('fs');
const { t } = require('./l10n');

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

async function readClipboard(clipboard, nativeImage) {
  const text = await clipboard.readText();
  if (typeof text === 'string' && text.trim()) return { text };

  const items = await clipboard.read();
  for (const item of items) {
    const imageType = item.types.find((type) => type.startsWith('image/'));
    if (imageType) {
      const blob = await item.getType(imageType);
      if (blob.size > MAX_IMAGE_BYTES) {
        throw new Error(t('Изображение в буфере обмена слишком большое.', 'The clipboard image is too large.'));
      }
      const image = nativeImage.createFromBuffer(Buffer.from(await blob.arrayBuffer()));
      if (!image.isEmpty()) return { image: image.toDataURL() };
    }

    // Проводник передаёт путь к скопированному файлу как FileNameW.
    const fileType = item.types.find((type) => /format="FileNameW"/i.test(type));
    if (fileType) {
      const blob = await item.getType(fileType);
      if (blob.size > 32768) continue;
      const file = Buffer.from(await blob.arrayBuffer()).toString('utf16le').split('\0')[0];
      if (!file) continue;
      const info = fs.statSync(file, { throwIfNoEntry: false });
      if (!info?.isFile() || info.size > MAX_IMAGE_BYTES) continue;
      const image = nativeImage.createFromPath(file);
      if (!image.isEmpty()) return { image: image.toDataURL() };
    }
  }
  return {};
}

module.exports = { readClipboard };
