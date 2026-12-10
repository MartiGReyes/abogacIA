import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDateTime24 } from '../i18n/dateTime.js';

test('muestra horas y minutos de 00:00 a 23:59 sin períodos ni segundos en todos los idiomas', () => {
    for (const locale of ['es-AR', 'en-US', 'pt-BR', 'fr', 'it', 'de', 'en-US-u-hc-h12']) {
        for (const time of ['00:00', '08:00', '12:00', '15:30', '21:45', '23:59']) {
            const shown = formatDateTime24(`2026-12-10T${time}:17-03:00`, locale, 'America/Argentina/Cordoba');
            assert.deepEqual(shown.match(/\d{2}:\d{2}(?::\d{2})?/g), [time], shown);
            assert.doesNotMatch(shown, /\b[ap]\.?m\.?\b/i);
        }
    }
});

test('conserva la zona del contexto y la zona local cuando no se especifica una', () => {
    const value = '2026-12-11T02:45:00Z';
    assert.match(formatDateTime24(value, 'en-US', 'America/Argentina/Cordoba'), /12\/10\/2026.*23:45/);
    assert.match(formatDateTime24(value, 'en-US', 'UTC'), /12\/11\/2026.*02:45/);
    assert.equal(formatDateTime24(value, 'en-US'),
        formatDateTime24(value, 'en-US', new Intl.DateTimeFormat().resolvedOptions().timeZone));
});
