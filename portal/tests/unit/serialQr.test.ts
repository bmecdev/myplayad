import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildHubQrPayload, parseHubQrPayload } from '../../src/lib/serialQr.ts';

describe('Etiquetas QR y Seriales de Hardware (serialQr.ts)', () => {
  it('[Happy Path] buildHubQrPayload incluye hw y id en URL oficial del portal', () => {
    const url = buildHubQrPayload(
      'https://portal.myplayad.com/',
      '9f872161-0df8-4eb8-9eeb-2701d10c1620',
      '6f0863f6fabdda79'
    );
    assert.equal(
      url,
      'https://portal.myplayad.com/serials?hw=6f0863f6fabdda79&id=9f872161-0df8-4eb8-9eeb-2701d10c1620'
    );
  });

  it('[Edge Case] buildHubQrPayload funciona cuando el Hub aun no tiene hardwareSerial vinculado', () => {
    const url = buildHubQrPayload(
      'https://dev-portal.myplayad.com',
      '9f872161-0df8-4eb8-9eeb-2701d10c1620',
      null
    );
    assert.equal(url, 'https://dev-portal.myplayad.com/serials?id=9f872161-0df8-4eb8-9eeb-2701d10c1620');
  });

  it('[Happy Path] parseHubQrPayload extrae ambos hw e id desde URL completa', () => {
    const parsed = parseHubQrPayload(
      'https://portal.myplayad.com/serials?hw=6f0863f6fabdda79&id=9f872161-0df8-4eb8-9eeb-2701d10c1620'
    );
    assert.equal(parsed.hw, '6f0863f6fabdda79');
    assert.equal(parsed.id, '9f872161-0df8-4eb8-9eeb-2701d10c1620');
  });

  it('[Edge Case] parseHubQrPayload reconoce UUID directo, serial CPU directo y JSON', () => {
    const fromUuid = parseHubQrPayload('9f872161-0df8-4eb8-9eeb-2701d10c1620');
    assert.equal(fromUuid.id, '9f872161-0df8-4eb8-9eeb-2701d10c1620');
    assert.equal(fromUuid.hw, null);

    const fromSerial = parseHubQrPayload('6f0863f6fabdda79');
    assert.equal(fromSerial.hw, '6f0863f6fabdda79');
    assert.equal(fromSerial.id, null);

    const fromJson = parseHubQrPayload('{"hw":"abc12345","id":"9f872161-0df8-4eb8-9eeb-2701d10c1620"}');
    assert.equal(fromJson.hw, 'abc12345');
    assert.equal(fromJson.id, '9f872161-0df8-4eb8-9eeb-2701d10c1620');
  });

  it('[Negative Path] parseHubQrPayload maneja cadena vacia sin lanzar error', () => {
    const parsed = parseHubQrPayload('   ');
    assert.equal(parsed.hw, null);
    assert.equal(parsed.id, null);
  });
});
