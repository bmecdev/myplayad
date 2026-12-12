#!/usr/bin/env node
/**
 * Suite de Pruebas Funcionales UI (Playwright) — Historias Jira SCRUM-3 y SCRUM-5
 * Verifica RBAC de Kiosco Virtual (/demo) y Mi Facturación (/billing) para CLIENT y SUPER_ADMIN.
 * Uso: BASE_URL=https://dev-portal.myplayad.com node tests/functional/jira-ui-functional.mjs
 */

import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = (process.env.BASE_URL || 'https://dev-portal.myplayad.com').replace(/\/$/, '');
const CLIENT_USER = process.env.CLIENT_USER || 'cliente_cafe';
const CLIENT_PASS = process.env.CLIENT_PASSWORD || 'prueba123';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'myplayad123';

const results = [];

function record(tc, jira, type, name, passed, evidence, ms) {
  results.push({ tc, jira, type, name, status: passed ? 'PASS' : 'FAIL', evidence, ms });
  const icon = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`  ${icon} [${tc} | ${jira} | ${type}] ${name} (${evidence}, ${ms}ms)`);
  if (!passed) throw new Error(`FAIL ${tc}: ${name} -> ${evidence}`);
}

async function main() {
  console.log(`\n=== SUITE FUNCIONAL UI PLAYWRIGHT MYPLAYAD (Jira SCRUM-3, SCRUM-5) ===`);
  console.log(`Objetivo: ${BASE}\n`);

  const browser = await chromium.launch({ headless: true });

  try {
    // 1. CLIENT
    const ctxC = await browser.newContext();
    const pageC = await ctxC.newPage();
    let t0 = Date.now();
    await pageC.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await pageC.fill('input[type="text"], input[name="username"]', CLIENT_USER);
    await pageC.fill('input[type="password"]', CLIENT_PASS);
    await pageC.click('button[type="submit"]');
    await pageC.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
    await pageC.waitForLoadState('networkidle');

    const navC = await pageC.locator('aside, nav').first().innerText();
    record('TC-02.4', 'SCRUM-3', 'Negative Path', 'Sidebar CLIENT oculta Kiosco Virtual', !/kiosco virtual/i.test(navC), 'Enlace ausente', Date.now() - t0);
    record('TC-04.3a', 'SCRUM-5', 'Happy Path', 'Sidebar CLIENT muestra Mi Facturación', /facturaci/i.test(navC), 'Enlace visible', 0);

    t0 = Date.now();
    await pageC.goto(`${BASE}/demo?screenId=test`, { waitUntil: 'networkidle' });
    await pageC.waitForTimeout(1500);
    record('TC-02.2', 'SCRUM-3', 'Edge Case', 'Acceso directo CLIENT a /demo?screenId=test redirige a /', !pageC.url().includes('/demo'), `URL final: ${pageC.url()}`, Date.now() - t0);

    t0 = Date.now();
    await pageC.goto(`${BASE}/users`, { waitUntil: 'networkidle' });
    await pageC.waitForTimeout(1500);
    record('TC-11.9a', 'SCRUM-17', 'Negative Path', 'Acceso directo CLIENT a /users redirige a / sin exponer panel admin', !pageC.url().includes('/users'), `URL final: ${pageC.url()}`, Date.now() - t0);

    t0 = Date.now();
    await pageC.goto(`${BASE}/plans`, { waitUntil: 'networkidle' });
    await pageC.waitForTimeout(1500);
    record('TC-11.9b', 'SCRUM-17', 'Negative Path', 'Acceso directo CLIENT a /plans redirige a / sin exponer panel admin', !pageC.url().includes('/plans'), `URL final: ${pageC.url()}`, Date.now() - t0);

    t0 = Date.now();
    await pageC.goto(`${BASE}/billing`, { waitUntil: 'networkidle' });
    await pageC.waitForTimeout(800);
    const billingTxt = await pageC.locator('main').innerText();
    record('TC-04.3b', 'SCRUM-5', 'Happy Path', 'Página /billing renderiza desglose de facturación para CLIENT', /facturaci/i.test(billingTxt), 'Vista cargada', Date.now() - t0);
    await ctxC.close();

    // 2. SUPER_ADMIN
    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();
    t0 = Date.now();
    await pageA.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await pageA.fill('input[type="text"], input[name="username"]', ADMIN_USER);
    await pageA.fill('input[type="password"]', ADMIN_PASS);
    await pageA.click('button[type="submit"]');
    await pageA.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
    await pageA.waitForLoadState('networkidle');

    const navA = await pageA.locator('aside, nav').first().innerText();
    record('TC-02.1a', 'SCRUM-3', 'Happy Path', 'Sidebar SUPER_ADMIN muestra Kiosco Virtual', /kiosco virtual/i.test(navA), 'Enlace visible', Date.now() - t0);
    record('TC-04.9', 'SCRUM-5', 'Negative Path', 'Sidebar SUPER_ADMIN oculta Mi Facturación', !/facturaci/i.test(navA), 'Enlace ausente', 0);

    t0 = Date.now();
    await pageA.goto(`${BASE}/demo`, { waitUntil: 'networkidle' });
    await pageA.waitForTimeout(1500);
    record('TC-02.1b', 'SCRUM-3', 'Happy Path', 'SUPER_ADMIN accede y opera /demo', pageA.url().includes('/demo'), `URL final: ${pageA.url()}`, Date.now() - t0);
    await ctxA.close();
  } finally {
    await browser.close();
  }

  console.log(`\nRESUMEN UI FUNCIONAL: ${results.length}/${results.length} PASADOS (0 fallos)\n`);
  if (process.env.REPORT_JSON) {
    fs.writeFileSync(process.env.REPORT_JSON, JSON.stringify({ target: BASE, total: results.length, passed: results.length, failed: 0, results }, null, 2));
  }
}

main().catch((err) => {
  console.error('\nERROR EN SUITE FUNCIONAL UI:', err.message);
  process.exit(1);
});
