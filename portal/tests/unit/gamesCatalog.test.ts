import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCADE_GAMES_CATALOG,
  getSuggestedScoresForSlug,
  getGameUrl,
  getControllerUrl,
} from '../../src/lib/gamesCatalog.ts';

describe('HU-05 / SCRUM-6 — Catálogo de Juegos Arcade y Multiplayer (gamesCatalog.ts)', () => {
  it('[Happy Path TC-05.2] define exactamente los 5 juegos multijugador 1-4P esperados', () => {
    const multiplayerSlugs = ARCADE_GAMES_CATALOG
      .filter((g) => (g.maxPlayers ?? 1) === 4)
      .map((g) => g.slug)
      .sort();

    assert.deepEqual(multiplayerSlugs, ['duckhunt', 'galaga', 'invaders', 'pacman', 'snake']);
  });

  it('[Happy Path] todos los juegos tienen slugs únicos y puntajes sugeridos ascendentes', () => {
    const slugs = ARCADE_GAMES_CATALOG.map((g) => g.slug);
    assert.equal(new Set(slugs).size, slugs.length, 'No debe haber slugs duplicados');

    for (const game of ARCADE_GAMES_CATALOG) {
      assert.ok(game.name.length > 0);
      assert.ok(game.suggestedScores.easy < game.suggestedScores.medium);
      assert.ok(game.suggestedScores.medium < game.suggestedScores.hard);
    }
  });

  it('[Edge Case] getSuggestedScoresForSlug es case-insensitive y retorna fallback para slugs desconocidos', () => {
    const snake = getSuggestedScoresForSlug('SNAKE');
    assert.deepEqual(snake, { easy: 80, medium: 200, hard: 450 });

    const fallback = getSuggestedScoresForSlug('no-existe');
    assert.deepEqual(fallback, { easy: 500, medium: 1500, hard: 3500 });

    assert.deepEqual(getSuggestedScoresForSlug(null), { easy: 500, medium: 1500, hard: 3500 });
  });

  it('[Happy Path] genera URLs de producción por defecto en entorno SSR (sin window)', () => {
    assert.equal(getGameUrl('snake', 'SCR-123'), 'https://games.myplayad.com/snake/?screenId=SCR-123');
    assert.equal(getControllerUrl('snake'), 'https://controllers.myplayad.com/snake/');
  });
});
