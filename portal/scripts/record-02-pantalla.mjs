import { chromium } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BASE_URL,
  injectVisualHelpers,
  setBanner,
  humanClick,
  humanType,
  loginAsAdmin,
  finalizeVideo,
} from './demo-recorder-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_FILE = path.resolve(__dirname, '../../docs/videos/02-alta-pantalla-kiosco.webm');

async function run() {
  console.log('--- Iniciando Grabación Video 2: Alta de Pantalla Kiosco ---');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: {
      dir: '/tmp/playwright-demos',
      size: { width: 1440, height: 900 },
    },
  });

  const page = await context.newPage();
  await injectVisualHelpers(page);

  // 1. Acceso y Login
  await loginAsAdmin(page);

  // 2. Navegar a Hubs
  await setBanner(page, 'Módulo de Hubs y Kioscos', 'Navegando a la administración de Hubs, Kioscos Medianos y Kioscos Grandes...');
  const screensLink = page.locator('aside a[href="/screens"]').first();
  await humanClick(page, screensLink, { pauseAfter: 1200 });

  // 3. Dashboard de Hubs
  await setBanner(page, 'Panel de Hubs', 'Monitoreo de Hubs, estado de conexión, prefijos de equipo y comandos remotos.');
  await page.waitForTimeout(1000);

  // 4. Abrir Modal Nuevo Hub
  await setBanner(page, 'Registrar Nuevo Hub', 'Dando de alta un nuevo Hub / Kiosco con su Plan y Equipo en Arriendo...');
  const newScreenBtn = page.locator('button:has-text("Nuevo Hub"), button:has-text("Nueva Pantalla")').first();
  await humanClick(page, newScreenBtn, { pauseAfter: 800 });

  // 5. Completar Nombre y Ubicación
  await setBanner(page, 'Datos del Hub / Kiosco', 'Ingresando nombre descriptivo y ubicación en el punto comercial.');
  const nameInput = page.locator('input[placeholder*="Entrada Principal"], input[placeholder*="Pantalla Principal"]').first();
  await humanType(page, nameInput, 'Titán Plaza - Plaza Central', 40);

  const locInput = page.locator('input[placeholder*="Ej: Entrada Sur"]').first();
  await humanType(page, locInput, 'Plaza Central - Frente a Tiendas Ancla', 40);

  const descInput = page.locator('textarea[placeholder*="Detalles adicionales"]').first();
  if (await descInput.isVisible()) {
    await humanType(page, descInput, 'Tótem vertical 4K con Raspberry Pi 5 y control interactivo móvil.', 25);
  }

  // 6. Vincular Consola Hardware RPi
  await setBanner(page, 'Vincular Hardware Raspberry Pi', 'Asociando el identificador del dispositivo físico (Console ID).');
  const consoleInput = page.locator('input[placeholder*="Ej: consola1"]').first();
  if (await consoleInput.isVisible()) {
    await humanType(page, consoleInput, 'rpi5-titan-01', 50);
  }

  // 7. Seleccionar Equipo en Arriendo (Kiosco Mediano) y ver prorrateo
  await setBanner(page, 'Plan del Hub y Equipo en Arriendo', 'Solo el Super Admin asigna el equipo en arriendo (Hub, Kiosco Mediano o Grande) y su canon mensual.');
  const hwSelect = page.locator('select:has(option[value="KIOSK_MEDIUM"])').first();
  if (await hwSelect.isVisible()) {
    await hwSelect.selectOption('KIOSK_MEDIUM');
    await page.waitForTimeout(400);
    const hwPriceInput = page.locator('input[placeholder*="Ej: 80000"]').first();
    if (await hwPriceInput.isVisible()) {
      await humanType(page, hwPriceInput, '90000', 50);
    }
  }

  // 8. Guardar Hub
  await setBanner(page, 'Guardando Hub en el Sistema', 'Registrando en la base de datos de MyPlayAd...');
  const submitBtn = page.locator('form button[type="submit"]:has-text("Guardar"), form button[type="submit"]:has-text("Registrar")').first();
  await humanClick(page, submitBtn, { pauseAfter: 1500 });

  // Esperar a que el modal se cierre
  await page.locator('div.fixed:has-text("Registrar Hub")').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1500);

  // 9. Resaltar el nuevo Hub y copiar su SCREEN_ID
  await setBanner(page, '¡Hub Registrado con Prefijo Kiosco Mediano!', 'El prefijo aparece automáticamente antes del nombre y el SCREEN_ID está listo para copiar.');
  const titanCard = page.locator('div.glass-card').filter({ hasText: /Titán/i }).first();
  if (await titanCard.isVisible()) {
    const copyBtn = titanCard.locator('button[title*="Copiar ID"]').first();
    if (await copyBtn.isVisible()) {
      await humanClick(page, copyBtn, { pauseAfter: 1000 });
    }
    // Limpiar Hub temporal de demo para no dejar basura en Staging
    page.once('dialog', (dialog) => dialog.accept());
    const delBtn = titanCard.locator('button[title="Eliminar"]').first();
    if (await delBtn.isVisible()) {
      await delBtn.click();
      await page.waitForTimeout(600);
    }
  }

  await setBanner(page, '¡Listo para Asignación y Reproducción!', 'El Hub se encuentra registrado y listo para recibir clientes y pauta.');
  await page.waitForTimeout(2000);

  // Finalizar
  await finalizeVideo(page, context, OUTPUT_FILE);
  await browser.close();
  console.log('--- Video 2 finalizado con éxito ---');
}

run().catch((err) => {
  console.error('Error grabando Video 2:', err);
  process.exit(1);
});
