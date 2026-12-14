'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readClipboard } = require('../src/core/clipboard');

const png = 'image/png';
const fileNameFormat = 'electron application/osclipboard;format="FileNameW"';
const image = {
  isEmpty: () => false,
  toDataURL: () => 'data:image/png;base64,fixture'
};
const nativeImage = {
  createFromBuffer: (data) => {
    assert.equal(data.toString(), 'image-fixture');
    return image;
  },
  createFromPath: (file) => {
    assert.equal(fs.readFileSync(file, 'utf8'), 'image-fixture');
    return image;
  }
};
const clipboardWith = (type, blob) => ({
  readText: async () => ' ',
  read: async () => [{
    types: [type],
    getType: async (requested) => {
      assert.equal(requested, type);
      return blob;
    }
  }]
});

async function run() {
  const text = 'https://example.test/subscription';
  const empty = { readText: async () => '', read: async () => [] };
  assert.deepEqual(await readClipboard({ ...empty, readText: async () => text }, nativeImage), { text });
  assert.deepEqual(await readClipboard(empty, nativeImage), {});
  assert.deepEqual(
    await readClipboard(clipboardWith(png, new Blob(['image-fixture'])), nativeImage),
    { image: image.toDataURL() }
  );
  await assert.rejects(readClipboard(clipboardWith(png, { size: 20 * 1024 * 1024 + 1 }), nativeImage));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifevpn-clipboard-'));
  try {
    const file = path.join(dir, 'qr.png');
    fs.writeFileSync(file, 'image-fixture');
    const fileClipboard = clipboardWith(fileNameFormat, new Blob([Buffer.from(file + '\0', 'utf16le')]));
    assert.deepEqual(await readClipboard(fileClipboard, nativeImage), { image: image.toDataURL() });
    fs.unlinkSync(file);
    assert.deepEqual(await readClipboard(fileClipboard, nativeImage), {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  console.log('Clipboard: async text, bitmap, Explorer file, missing file and image limit passed');
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
