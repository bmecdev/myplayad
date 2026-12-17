import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LATEST_HUB_VERSION,
  parseSemver,
  compareSemver,
  isHubUpdateAvailable,
} from '../../src/lib/hubVersion.ts';

describe('hubVersion — detección de actualizaciones OTA disponibles', () => {
  it('[Happy Path] expone LATEST_HUB_VERSION en formato SemVer válido', () => {
    assert.notEqual(parseSemver(LATEST_HUB_VERSION), null);
  });

  it('[Happy Path] compara versiones SemVer correctamente incluyendo dos dígitos y prefijo v', () => {
    assert.equal(compareSemver('1.4.3', '1.4.4'), -1);
    assert.equal(compareSemver('v1.4.3', '1.4.4'), -1);
    assert.equal(compareSemver('1.4.9', '1.4.10'), -1);
    assert.equal(compareSemver('1.4.4', '1.4.4'), 0);
    assert.equal(compareSemver('1.5.0', '1.4.9'), 1);
    assert.equal(compareSemver('2.0.0', '1.99.99'), 1);
    assert.equal(compareSemver(null, '1.4.4'), null);
    assert.equal(compareSemver('invalid', '1.4.4'), null);
  });

  it('[Happy Path] indica actualización disponible cuando la versión instalada es menor a la última', () => {
    assert.equal(isHubUpdateAvailable('1.4.1', '1.4.4', true), true);
    assert.equal(isHubUpdateAvailable('1.4.3', '1.4.4', false), true);
  });

  it('[Edge Case] no indica actualización cuando el Hub ya está en la última versión o superior', () => {
    assert.equal(isHubUpdateAvailable('1.4.4', '1.4.4', true), false);
    assert.equal(isHubUpdateAvailable('1.5.0', '1.4.4', true), false);
  });

  it('[Edge Case] marca actualización para Hubs online sin versión (pre-1.4.1) pero no offline sin datos', () => {
    assert.equal(isHubUpdateAvailable(null, '1.4.4', true), true);
    assert.equal(isHubUpdateAvailable(null, '1.4.4', false), false);
  });
});
