import { chromium } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BASE_URL,
  injectVisualHelpers,
  setBanner,
  humanClick,
  humanType,
  finalizeVideo,
} from './demo-recorder-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_FILE = path.resolve(__dirname, '../../docs/videos/11-grupos-pantallas-y-cupo-juegos.webm');

async function run() {
  console.log('--- Iniciando Grabación Video 11: Grupos de Pantallas y Cupo Libre de Juegos ---');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    recordVideo: {
      dir: '/tmp/playwright-demos',
      size: { width: 1366, height: 768 },
    },
  });

  const page = await context.newPage();
  await injectVisualHelpers(page);

  // 1. Login como cliente con 2 pantallas (cliente_terraza)
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await setBanner(page, 'Experiencia Cliente: Selección Libre de Juegos y Grupos', 'Iniciando sesión como Restaurante La Terraza (cliente_terraza)...');
  await humanType(page, page.locator('input[type="text"]').first(), 'cliente_terraza', 45);
  await humanType(page, page.locator('input[type="password"]').first(), 'prueba123', 45);
  await humanClick(page, page.locator('button[type="submit"]').first(), { pauseAfter: 1500 });
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 12000 });

  // 2. Ir a Juegos de mi Plan (/games)
  await setBanner(page, 'Catálogo con Cupo por Plan', 'El cliente elige libremente sus juegos del catálogo según la cantidad incluida en su plan.');
  const gamesLink = page.locator('aside a[href="/games"]').first();
  await humanClick(page, gamesLink, { pauseAfter: 1500 });

  // Activar un juego si hay botón disponible
  const activateBtn = page.locator('button:has-text("Activar en mi Plan")').first();
  if (await activateBtn.isVisible()) {
    await setBanner(page, 'Activando un Juego en un Clic', 'El contador se actualiza en vivo y el juego queda listo para asignar a cualquier pantalla.');
    await humanClick(page, activateBtn, { pauseAfter: 1400 });
  } else {
    await page.waitForTimeout(1400);
  }

  // 3. Ir a Mis Pantallas (/screens) y crear un Grupo de Pantallas
  await setBanner(page, 'Grupos de Pantallas Multi-tenant', 'Agrupando pantallas por sede o zona para asignar juegos, premios y videos en bloque.');
  const screensLink = page.locator('aside a[href="/screens"]').first();
  await humanClick(page, screensLink, { pauseAfter: 1500 });

  const newGroupBtn = page.locator('button:has-text("Nuevo Grupo")').first();
  await humanClick(page, newGroupBtn, { pauseAfter: 900 });

  await humanType(page, page.locator('input[placeholder*="Sede Norte"]').first(), 'Zona Terraza VIP', 40);
  await humanType(page, page.locator('input[placeholder*="zona de comidas"]').first(), 'Pantallas principales del restaurante', 30);

  // Seleccionar todas las pantallas del listado del modal
  const screenRows = page.locator('form div.cursor-pointer');
  const count = await screenRows.count();
  for (let i = 0; i < Math.min(count, 2); i++) {
    await humanClick(page, screenRows.nth(i), { pauseAfter: 400 });
  }

  await humanClick(page, page.locator('button[type="submit"]:has-text("Guardar Grupo")').first(), { pauseAfter: 1400 });

  // 4. Abrir acción masiva Juego y Premio del grupo
  await setBanner(page, 'Asignación Masiva: Juego y Premio', 'Aplica el mismo juego y premio con puntajes sugeridos a todo el grupo en un paso.');
  const groupCard = page.locator('div.glass-card', { hasText: 'Zona Terraza VIP' }).first();
  const groupGameBtn = groupCard.locator('button:has-text("Juego")').first();
  if (await groupGameBtn.isVisible()) {
    await humanClick(page, groupGameBtn, { pauseAfter: 1200 });
    const cancelBtn = page.locator('button:has-text("Cancelar")').first();
    await humanClick(page, cancelBtn, { pauseAfter: 800 });
  }

  // 5. Eliminar grupo temporal de prueba para mantener Staging limpio
  if (await groupCard.isVisible()) {
    page.once('dialog', (dialog) => dialog.accept());
    const delBtn = groupCard.locator('button[title="Eliminar grupo"]').first();
    if (await delBtn.isVisible()) {
      await delBtn.click();
      await page.waitForTimeout(800);
    }
  }

  await setBanner(page, '¡Control Total para Clientes Multi-sede!', 'Gestiona tus juegos, premios y videos por pantalla o por grupo.');
  await page.waitForTimeout(1500);

  await finalizeVideo(page, context, OUTPUT_FILE);
  await browser.close();
  console.log('--- Video 11 finalizado con éxito ---');
}

run().catch((err) => {
  console.error('Error grabando Video 11:', err);
  process.exit(1);
});
