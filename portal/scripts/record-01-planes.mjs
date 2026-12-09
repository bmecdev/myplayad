import { chromium } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BASE_URL,
  injectVisualHelpers,
  setBanner,
  humanClick,
  humanType,
  smoothMoveTo,
  loginAsAdmin,
  finalizeVideo,
} from './demo-recorder-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_FILE = path.resolve(__dirname, '../../docs/videos/01-creacion-planes-comerciales.webm');

async function run() {
  console.log('--- Iniciando Grabación Video 1: Creación de Planes Comerciales ---');
  const browser = await chromium.launch({
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    recordVideo: {
      dir: '/tmp/playwright-demos',
      size: { width: 1366, height: 768 },
    },
  });

  const page = await context.newPage();
  await injectVisualHelpers(page);

  // 1. Acceso y Login
  await loginAsAdmin(page);

  // 2. Navegar a Planes
  await setBanner(page, 'Módulo de Planes de Suscripción', 'Navegando al catálogo de planes comerciales...');
  const planesLink = page.locator('aside a[href="/plans"]').first();
  await humanClick(page, planesLink, { pauseAfter: 1200 });

  // 3. Explicar los planes existentes
  await setBanner(page, 'Catálogo de Planes Activos', 'Visualización de los planes actuales y límites de rotación.');
  await page.waitForTimeout(1500);

  // 4. Abrir Modal Nuevo Plan
  await setBanner(page, 'Crear Nuevo Plan Comercial', 'Configuración de paquete para clientes premium...');
  const newPlanBtn = page.locator('button:has-text("Nuevo Plan")');
  await humanClick(page, newPlanBtn, { pauseAfter: 800 });

  // 5. Completar Formulario
  await setBanner(page, 'Definir Nombre y Slug del Plan', 'Ingresando detalles comerciales del nuevo plan.');
  const nameInput = page.locator('input[placeholder*="Ej: Plan Arcade"]').first();
  await humanType(page, nameInput, 'Plan Mall Platinum Arcade', 40);

  const slugInput = page.locator('input[placeholder*="ej: arcade-oro"]').first();
  await humanType(page, slugInput, 'mall-platinum', 40);

  // 6. Configurar Tarifa Mensual, Descuento Anual (%) y Cuota de Videos
  await setBanner(page, 'Tarifa Mensual y Descuento Anual (%)', 'Solo el Super Admin define el precio mensual y el descuento por pago anual.');
  const monthlyInput = page.locator('input[placeholder*="Ej: 150000"]').first();
  if (await monthlyInput.isVisible()) {
    await humanType(page, monthlyInput, '180000', 50);
  }
  const discountInput = page.locator('input[placeholder="0"][max="100"]').first();
  if (await discountInput.isVisible()) {
    await humanType(page, discountInput, '15', 60);
  }

  await setBanner(page, 'Cuota de Rotación Publicitaria', 'Fijando límite de 5 videos en rotación simultánea por Hub.');
  const maxVideosInput = page.locator('input[placeholder="15"]').first();
  if (await maxVideosInput.isVisible()) {
    await humanType(page, maxVideosInput, '5', 60);
  }

  // 7. Descripción
  await setBanner(page, 'Descripción del Servicio', 'Detallando beneficios y alcance por Hub.');
  const descInput = page.locator('textarea').first();
  if (await descInput.isVisible()) {
    await humanType(page, descInput, 'Plan por Hub con 5 spots publicitarios, 15% de descuento anual, premios por puntaje y 4 juegos a elección.', 25);
  }

  // 8. Configurar Cupo de Juegos y Permiso de Premios
  await setBanner(page, 'Cupo de Juegos y Premios & Leads', 'Definiendo cuántos juegos puede elegir cada Hub del catálogo y habilitando Premios & Leads.');
  const maxGamesInput = page.locator('input[placeholder="3"]').first();
  if (await maxGamesInput.isVisible()) {
    await humanType(page, maxGamesInput, '4', 60);
  }
  await page.waitForTimeout(800);

  // 9. Guardar Plan
  await setBanner(page, 'Guardando Plan Comercial', 'Registrando el plan en la plataforma MyPlayAd.');
  const submitBtn = page.locator('button[type="submit"]:has-text("Crear Plan"), button[type="submit"]:has-text("Guardar")').first();
  await humanClick(page, submitBtn, { pauseAfter: 1500 });

  // 10. Resaltar el nuevo plan en la grilla
  await setBanner(page, '¡Plan Creado Exitosamente!', 'Incluye cuota de videos, cupo libre de juegos y módulo de Premios & Leads.');
  await page.waitForTimeout(2000);

  // Limpiar plan temporal creado en el demo para no dejar basura en Staging
  const createdCard = page.locator('div.glass-card', { hasText: 'Plan Mall Platinum Arcade' }).first();
  if (await createdCard.isVisible()) {
    page.once('dialog', (dialog) => dialog.accept());
    const delBtn = createdCard.locator('button[title="Eliminar Plan"]').first();
    if (await delBtn.isVisible()) {
      await delBtn.click();
      await page.waitForTimeout(600);
    }
  }

  // Finalizar
  await finalizeVideo(page, context, OUTPUT_FILE);
  await browser.close();
  console.log('--- Video 1 finalizado con éxito ---');
}

run().catch((err) => {
  console.error('Error grabando Video 1:', err);
  process.exit(1);
});

