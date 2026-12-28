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
  return PALETTE_IDS.includes(id) ? id : REMOVED_PALETTES.get(id) || 'holiday';
}

/**
 * Пользовательские настройки. Живут отдельно от списка серверов, чтобы
 * сброс одного не тянул за собой другое.
 */
class AppSettings extends EventEmitter {
  constructor(systemLocale) {
    super();
    const defaults = {
      paletteID: 'holiday',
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
    // 3.3.1: один раз выбираем праздничную тему на новом профиле и
    // при обновлении. Прежний известный выбор сохраняем для будущего
    // восстановления, но после ручного выбора больше его не меняем.
    const normalized = normalizePalette(this.data.paletteID);
    const holidayMigration = stored.holidayDefaultApplied !== true;
    const needsMigration = holidayMigration || stored.paletteID !== normalized || stored.lifeNightApplied !== true;
    if (holidayMigration) {
      const previous = PALETTE_IDS.includes(stored.paletteID) ? stored.paletteID : REMOVED_PALETTES.get(stored.paletteID);
      if (previous && previous !== 'holiday') this.data.previousPaletteBeforeHoliday = previous;
      this.data.paletteID = 'holiday';
    } else {
      this.data.paletteID = normalized;
    }
    this.data.holidayDefaultApplied = true;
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
    // A settings patch cannot re-arm the one-time holiday migration.
    next.holidayDefaultApplied = true;
    if (Object.hasOwn(this.data, "previousPaletteBeforeHoliday"))
      next.previousPaletteBeforeHoliday = this.data.previousPaletteBeforeHoliday;
    else delete next.previousPaletteBeforeHoliday;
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
