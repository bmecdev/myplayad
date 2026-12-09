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
const OUTPUT_FILE = path.resolve(__dirname, '../../docs/videos/12-facturacion-planes-por-hub-y-wifi.webm');

async function run() {
  console.log('--- Iniciando Grabación Video 12: Mi Facturación, Plan por Hub y Wi-Fi MQTT ---');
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

  // 1. Login como Cliente Demo (cliente_cafe)
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await setBanner(page, 'Acceso de Cliente MyPlayAd', 'Ingresando con la cuenta de cliente para revisar Facturación, Hubs y Wi-Fi.');
  await humanType(page, page.locator('input[type="text"]').first(), 'cliente_cafe', 45);
  await humanType(page, page.locator('input[type="password"]').first(), 'prueba123', 45);
  await humanClick(page, page.locator('button[type="submit"]').first(), { pauseAfter: 1800 });

  // 2. Dashboard: Equipos Oficiales (Hub, Kiosco Mediano, Kiosco Grande)
  await setBanner(page, 'Dashboard: Hub y Kioscos MyPlayAd', 'Vista de los 3 equipos oficiales: Hub MyPlayAd, Kiosco Mediano y Kiosco Grande.');
  await page.evaluate(() => window.scrollBy(0, 340));
  await page.waitForTimeout(1800);
  await page.evaluate(() => window.scrollTo(0, 0));

  // 3. Mi Facturación (/billing)
  await setBanner(page, 'Mi Facturación (/billing)', 'Desglose transparente por Hub: Plan Nube (Mensual o Anual) y Renta Mensual de equipos.');
  const billingLink = page.locator('aside a[href="/billing"]').first();
  if (await billingLink.isVisible()) {
    await humanClick(page, billingLink, { pauseAfter: 2000 });
    await page.evaluate(() => window.scrollBy(0, 260));
    await page.waitForTimeout(1600);
  }

  // 4. Catálogo de Juegos por Hub con badges 1–4 Jugadores
  await setBanner(page, 'Juegos por Hub y Multijugador (1–4 Jugadores)', 'Cada Hub tiene su propio cupo de juegos y 5 títulos soportan 1 a 4 jugadores simultáneos.');
  const gamesLink = page.locator('aside a[href="/games"]').first();
  if (await gamesLink.isVisible()) {
    await humanClick(page, gamesLink, { pauseAfter: 1800 });
    await page.evaluate(() => window.scrollBy(0, 300));
    await page.waitForTimeout(1500);
  }

  // 5. Mis Hubs -> Entrar al primer Hub
  await setBanner(page, 'Mis Hubs con Prefijo de Equipo', 'Cada Hub muestra automáticamente su prefijo (Hub / Kiosco Mediano / Kiosco Grande).');
  const hubsLink = page.locator('aside a[href="/screens"]').first();
  await humanClick(page, hubsLink, { pauseAfter: 1600 });

  const manageLink = page.locator('a[href^="/screens/"]').first();
  if (await manageLink.isVisible()) {
    await humanClick(page, manageLink, { pauseAfter: 1800 });

    // 6. Renombrar Hub + Plan de este Hub + Wi-Fi MQTT
    await setBanner(page, 'Renombrar Hub y Tarjeta "Plan de este Hub"', 'El cliente puede renombrar su Hub y programar un cambio de plan para la próxima fecha de corte.');
    await page.evaluate(() => window.scrollBy(0, 520));
    await page.waitForTimeout(1800);

    const changePlanBtn = page.locator('button:has-text("Cambiar Plan")').first();
    if (await changePlanBtn.isVisible()) {
      await humanClick(page, changePlanBtn, { pauseAfter: 1600 });
      const closeBtn = page.locator('div.fixed button:has-text("Cerrar")').last();
      if (await closeBtn.isVisible()) {
        await humanClick(page, closeBtn, { pauseAfter: 800 });
      }
    }

    // 7. Configurador Wi-Fi MQTT + USB
    await setBanner(page, 'Conexión Wi-Fi Cifrada (MQTT + USB)', 'Escaneo en vivo de redes cercanas del Hub vía MQTT y envío cifrado AES-256-GCM.');
    const wifiBtn = page.locator('button:has-text("Configurar Wi-Fi"), button:has-text("Cambiar Wi-Fi")').first();
    if (await wifiBtn.isVisible()) {
      await humanClick(page, wifiBtn, { pauseAfter: 2000 });
      const cancelWifi = page.locator('div.fixed button:has-text("Cancelar")').last();
      if (await cancelWifi.isVisible()) {
        await humanClick(page, cancelWifi, { pauseAfter: 600 });
      }
    }
  }

  await setBanner(page, '¡Listo!', 'Gestión completa por Hub, facturación clara, Wi-Fi por MQTT y multijugador 1–4P.');
  await page.waitForTimeout(1200);

  await finalizeVideo(page, context, OUTPUT_FILE);
  await browser.close();
}

run().catch((err) => {
  console.error('Error en Video 12:', err);
  process.exit(1);
});
