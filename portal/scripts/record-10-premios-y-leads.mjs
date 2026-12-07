import { chromium } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  injectVisualHelpers,
  setBanner,
  humanClick,
  humanType,
  loginAsAdmin,
  finalizeVideo,
} from './demo-recorder-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_FILE = path.resolve(__dirname, '../../docs/videos/10-premios-por-puntaje-y-leads.webm');

async function run() {
  console.log('--- Iniciando Grabación Video 10: Premios por Puntaje y Leads ---');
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

  // 1. Login como Super Admin
  await loginAsAdmin(page);

  // 2. Entrar a Pantallas y abrir el detalle de la primera pantalla
  await setBanner(page, 'Configuración de Premios por Pantalla', 'Ingresando a una pantalla para configurar un premio por puntaje...');
  const screensLink = page.locator('aside a[href="/screens"]').first();
  await humanClick(page, screensLink, { pauseAfter: 1200 });

  const detailBtn = page.locator('a[href^="/screens/"]').first();
  await humanClick(page, detailBtn, { pauseAfter: 1500 });

  // 3. Abrir Configurar Premio (si hay juego activo) o Cambiar Juego
  const configRewardBtn = page.locator('button:has-text("Configurar Premio")').first();
  if (await configRewardBtn.isVisible()) {
    await setBanner(page, 'Botón Directo: Configurar Premio', 'Editando premio, puntaje mínimo sugerido y tiempo de canje sin cambiar de juego.');
    await humanClick(page, configRewardBtn, { pauseAfter: 1000 });

    const toggle = page.locator('#rewardToggleDirect');
    if ((await toggle.isVisible()) && !(await toggle.isChecked())) {
      await humanClick(page, toggle, { pauseAfter: 600 });
    }

    const titleInput = page.locator('input[placeholder*="Café Gratis"]').first();
    if (await titleInput.isVisible()) {
      await humanType(page, titleInput, '1 Café Americano Gratis', 40);
    }

    await setBanner(page, 'Puntajes Sugeridos (Fácil / Medio / Difícil)', 'Cada juego incluye referencias calibradas para configurar el reto en un clic.');
    const mediumBtn = page.locator('button:has-text("Medio ·")').first();
    if (await mediumBtn.isVisible()) {
      await humanClick(page, mediumBtn, { pauseAfter: 900 });
    }

    const saveRewardBtn = page.locator('button[type="submit"]:has-text("Guardar Premio")').first();
    await humanClick(page, saveRewardBtn, { pauseAfter: 1400 });
  }

  // 4. Navegar al módulo Premios & Leads
  await setBanner(page, 'Módulo Premios & Leads (/rewards)', 'Validación antifraude en mostrador, edición de datos y descarga de leads.');
  const rewardsLink = page.locator('aside a[href="/rewards"]').first();
  await humanClick(page, rewardsLink, { pauseAfter: 1500 });

  // 5. Mostrar Filtro por Cliente (Super Admin)
  const clientSelect = page.locator('select').first();
  if (await clientSelect.isVisible()) {
    await setBanner(page, 'Vista Multi-tenant para Super Admin', 'Filtra la base de datos por cliente o estado (Pendientes, Canjeados, Expirados).');
    await page.waitForTimeout(1600);
  }

  // 6. Mostrar buscador de mostrador / caja
  const claimInput = page.locator('input[placeholder*="WIN-"]').first();
  if (await claimInput.isVisible()) {
    await setBanner(page, 'Validación Rápida en Caja / Mostrador', 'Busca por código único (WIN-XXXX) o correo del jugador para canjear el premio.');
    await humanType(page, claimInput, 'WIN-DEMO', 50);
    await page.waitForTimeout(1000);
  }

  // 7. Si hay algún lead en la tabla, mostrar modal de edición
  const editLeadBtn = page.locator('button[title="Editar datos del jugador"]').first();
  if (await editLeadBtn.isVisible()) {
    await setBanner(page, 'Corrección de Datos del Jugador', 'El cliente puede corregir nombre, correo o WhatsApp si el jugador cometió un error.');
    await humanClick(page, editLeadBtn, { pauseAfter: 1200 });
    const cancelBtn = page.locator('button:has-text("Cancelar")').first();
    await humanClick(page, cancelBtn, { pauseAfter: 800 });
  }

  await setBanner(page, '¡Módulo de Premios & Leads Listo!', 'Exporta tus contactos a Excel/CSV para tus campañas de fidelización.');
  await page.waitForTimeout(1800);

  await finalizeVideo(page, context, OUTPUT_FILE);
  await browser.close();
  console.log('--- Video 10 finalizado con éxito ---');
}

run().catch((err) => {
  console.error('Error grabando Video 10:', err);
  process.exit(1);
});
