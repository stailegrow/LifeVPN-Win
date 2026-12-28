'use strict';
/**
 * Загрузка обновления при сбоях GitHub: 503/504 и таймауты повторяются —
 * сначала обычным путём, затем напрямую мимо прокси; ошибки проверки
 * (подпись, размер, 404) не повторяются.
 */
const assert = require('assert/strict');
const fs = require('fs');
const { EventEmitter } = require('events');
const os = require('os');
const path = require('path');
const http = require('../src/core/http');
const { Updater, isRetryable, isRetryableStatus, DOWNLOAD_PLAN } = require('../src/core/updater');

const body = (text) => new ReadableStream({
  start(controller) { controller.enqueue(new TextEncoder().encode(text)); controller.close(); }
});
const reply = (status, text = '') => ({ response: { status, headers: new Map([['content-length', String(text.length)]]), body: body(text) }, done: () => {} });

(async () => {
  for (const code of [408, 429, 500, 502, 503, 504]) assert.ok(isRetryableStatus(code), `код ${code} — повтор`);
  for (const code of [200, 301, 403, 404]) assert.ok(!isRetryableStatus(code), `код ${code} — без повтора`);
  assert.ok(isRetryable(new Error('The request timed out.')));
  assert.ok(isRetryable(new Error('Время ожидания истекло.')));
  assert.ok(isRetryable(new Error('net::ERR_CONNECTION_RESET')));
  assert.ok(!isRetryable(new Error('подпись издателя не прошла проверку')));
  assert.deepEqual(DOWNLOAD_PLAN.map((s) => s.route), ['system', 'system', 'direct', 'direct']);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifevpn-retry-'));
  const target = path.join(dir, 'setup.exe');
  const sleep = async () => {};
  const updater = new Updater({ version: '3.1.7', installed: true, onQuit() {} });

  // 503, 504 обычным путём → третья попытка напрямую успешна.
  let calls = [];
  let answers = [reply(503), reply(504), reply(200, 'MZpayload')];
  http.request = async (url, options) => { calls.push(options.route); return answers.shift(); };
  const route = await updater.downloadWithRetries('https://github.com/x', target, 0, { sleep });
  assert.equal(route, 'direct');
  assert.deepEqual(calls, ['system', 'system', 'direct']);
  assert.equal(fs.readFileSync(target, 'utf8'), 'MZpayload');

  // 404 — сразу ошибка, без повторов.
  calls = [];
  answers = [reply(404)];
  await assert.rejects(updater.downloadWithRetries('https://github.com/x', target, 0, { sleep }), /404/);
  assert.deepEqual(calls, ['system']);

  // Таймауты на всех путях — четыре попытки, затем последняя ошибка.
  calls = [];
  http.request = async (url, options) => { calls.push(options.route); throw new Error('The request timed out.'); };
  await assert.rejects(updater.downloadWithRetries('https://github.com/x', target, 0, { sleep }), /timed out/);
  assert.deepEqual(calls, ['system', 'system', 'direct', 'direct']);

  // Больше объявленного размера — не повторяем.
  calls = [];
  http.request = async (url, options) => { calls.push(options.route); return reply(200, 'MZtoo-long'); };
  await assert.rejects(updater.downloadWithRetries('https://github.com/x', target, 3, { sleep }), /larger|больше|differs|не совпадает/);
  assert.deepEqual(calls, ['system']);

  // Работа приложения не передаётся дочернему процессу до события spawn.
  const child = new EventEmitter();
  let unrefCount = 0;
  child.unref = () => { unrefCount++; };
  const handoff = updater.launchSwap(target, dir, (exe, args, options) => {
    assert.equal(exe, target, 'start actual installer, not PowerShell');
    assert.deepEqual(args, ['--force-run']);
    assert.equal(options.windowsHide, false);
    return child;
  });
  assert.equal(unrefCount, 0);
  child.emit('spawn');
  await handoff;
  assert.equal(unrefCount, 1);

  const missing = new EventEmitter();
  const failedHandoff = updater.launchSwap(target, dir, () => missing);
  missing.emit('error', new Error('spawn ENOENT'));
  await assert.rejects(failedHandoff, /spawn ENOENT/);

  const stalled = new EventEmitter();
  stalled.unref = () => { throw new Error('must not release timed-out installer'); };
  await assert.rejects(updater.launchSwap(target, dir, () => stalled, 5), /timed out/);

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('Update retry: 503/504 and timeouts retried (system → direct), 404 and size errors not retried');
})().catch((error) => { console.error(error); process.exitCode = 1; });
