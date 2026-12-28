'use strict';

const EventEmitter = require('events');
const paths = require('./paths');
const L = require('./l10n');
const models = require('./models');
const { writeAtomic, readJSON } = require('./atomic');

/** Темы интерфейса — те же, что в renderer/js/theme.js. */
const PALETTE_IDS = Object.freeze(['amoled', 'panel', 'peach', 'rose', 'holiday']);
const REMOVED_PALETTES = new Map([
  ['amber', 'panel'], ['amethyst', 'amoled'], ['lagoon', 'amoled'],
  ['sky', 'peach'], ['mint', 'peach'], ['lavender', 'peach']
]);
function normalizePalette(id) {
  return PALETTE_IDS.includes(id) ? id : REMOVED_PALETTES.get(id) || 'amoled';
}

/**
 * Пользовательские настройки. Живут отдельно от списка серверов, чтобы
 * сброс одного не тянул за собой другое.
 */
class AppSettings extends EventEmitter {
  constructor(systemLocale) {
    super();
    const defaults = {
      paletteID: 'amoled',
      language: null,
      socksPort: 10818,
      httpPort: 10819,
      autoConnectOnLaunch: false,
      pingOnLaunch: true,
      backgroundAnimation: true,
      // MAX и подобные — мимо туннеля в «Обходе РФ» (models.ISOLATED_PROCESSES).
      isolateRuApps: true,
      routing: models.preset('bypass-ru').make()
    };
    const stored = readJSON(paths.settings()) || {};
    this.data = { ...defaults, ...stored };
    // Сохраняем четыре старых ID, другие темы заменяем ближайшими.
    // Миграция идемпотентна: следующий выбор пользователя не меняется.
    const normalized = normalizePalette(this.data.paletteID);
    const needsMigration = stored.paletteID !== normalized || stored.lifeNightApplied !== true;
    this.data.paletteID = normalized;
    this.data.obsidianApplied = true;
    this.data.lifeNightApplied = true;
    // Старый файл без части полей должен читаться, а не сбрасывать всё.
    this.data.routing = models.makeRoutingConfig({ ...defaults.routing, ...(stored.routing || {}) });
    if (!this.data.language) this.data.language = L.systemLanguage(systemLocale);
    L.setLanguage(this.data.language);
    if (needsMigration) this.save();
  }

  get(key) {
    return this.data[key];
  }

  get routing() {
    return this.data.routing;
  }

  /** Частичное обновление. Язык применяется сразу. */
  update(patch) {
    const next = { ...this.data, ...patch };
    if (Object.hasOwn(patch, "paletteID")) next.paletteID = normalizePalette(patch.paletteID);
    if (patch.routing) next.routing = models.makeRoutingConfig({ ...this.data.routing, ...patch.routing });
    if (patch.socksPort != null) next.socksPort = clampPort(patch.socksPort, this.data.socksPort);
    if (patch.httpPort != null) next.httpPort = clampPort(patch.httpPort, this.data.httpPort);
    this.data = next;
    L.setLanguage(this.data.language);
    this.save();
    this.emit('change');
  }

  applyRoutingPreset(id) {
    const preset = models.preset(id);
    if (!preset) return;
    const { directDomains, bypassLAN } = this.data.routing;
    this.update({ routing: { ...preset.make(), directDomains, bypassLAN } });
  }

  snapshot() {
    return JSON.parse(JSON.stringify(this.data));
  }

  save() {
    try {
      writeAtomic(paths.settings(), JSON.stringify(this.data, null, 2));
    } catch (_) { /* диск недоступен — работаем из памяти */ }
  }
}

function clampPort(value, fallback) {
  const port = parseInt(value, 10);
  return port >= 1 && port <= 65535 ? port : fallback;
}

module.exports = { AppSettings, PALETTE_IDS };
