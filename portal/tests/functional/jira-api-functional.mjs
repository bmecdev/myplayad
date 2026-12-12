#!/usr/bin/env node
/**
 * Suite de Pruebas Funcionales API — Historias Jira SCRUM-2 .. SCRUM-7
 * Cubre Happy Path, Edge Cases, Negative Path y Regresión de Code Review.
 * Uso: BASE_URL=https://dev-portal.myplayad.com node tests/functional/jira-api-functional.mjs
 */

const BASE = (process.env.BASE_URL || 'https://dev-portal.myplayad.com').replace(/\/$/, '');
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'myplayad123';

const results = [];

function record(tc, jira, type, name, passed, evidence, ms) {
  results.push({ tc, jira, type, name, status: passed ? 'PASS' : 'FAIL', evidence, ms });
  const icon = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`  ${icon} [${tc} | ${jira} | ${type}] ${name} (${evidence}, ${ms}ms)`);
  if (!passed) {
    throw new Error(`FAIL ${tc}: ${name} -> ${evidence}`);
  }
}

function createClient() {
  const cookies = new Map();
  return async function req(method, path, body) {
    const t0 = Date.now();
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookies.size > 0) {
      headers['Cookie'] = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
    for (const sc of setCookies) {
      const [pair] = sc.split(';');
      const eq = pair.indexOf('=');
      if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch {}
    return { status: res.status, data, ms: Date.now() - t0 };
  };
}

async function main() {
  console.log(`\n=== SUITE FUNCIONAL API MYPLAYAD (Jira SCRUM-2..SCRUM-7) ===`);
  console.log(`Objetivo: ${BASE}\n`);

  const admin = createClient();
  let r = await admin('POST', '/api/auth/login', { username: ADMIN_USER, password: ADMIN_PASS });
  record('TC-01.2', 'SCRUM-2', 'Happy Path', 'Login SUPER_ADMIN', r.status === 200 && r.data?.user?.role === 'SUPER_ADMIN', `HTTP ${r.status}`, r.ms);

  const anon = createClient();
  r = await anon('POST', '/api/auth/login', { username: '', password: '' });
  record('TC-01.9', 'SCRUM-2', 'Negative Path', 'Login con credenciales vacías retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

  r = await anon('GET', '/api/screens');
  record('TC-01.10', 'SCRUM-2', 'Negative Path', 'Endpoint /api/screens sin sesión retorna 401', r.status === 401, `HTTP ${r.status}`, r.ms);

  r = await admin('POST', '/api/screens', { name: '   ' });
  record('TC-CR.4', 'SCRUM-4', 'Negative Path', 'Crear Hub con nombre vacío retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

  const ts = Date.now();
  const u1Res = await admin('POST', '/api/users', {
    username: `qa_func_c1_${ts}`,
    password: 'QaPassword123!',
    name: 'QA Funcional Cliente 1',
    role: 'CLIENT',
    isActive: true,
    planStartsAt: '2025-01-01T00:00:00.000Z',
    planEndsAt: '2030-01-01T00:00:00.000Z',
  });
  if (u1Res.status !== 201) throw new Error(`No se pudo crear usuario temporal 1: ${u1Res.status}`);
  const uid1 = u1Res.data.id;

  const u2Res = await admin('POST', '/api/users', {
    username: `qa_func_c2_${ts}`,
    password: 'QaPassword123!',
    name: 'QA Funcional Cliente 2',
    role: 'CLIENT',
    isActive: true,
    planStartsAt: '2019-01-01T00:00:00.000Z',
    planEndsAt: '2020-01-01T00:00:00.000Z',
  });
  if (u2Res.status !== 201) throw new Error(`No se pudo crear usuario temporal 2: ${u2Res.status}`);
  const uid2 = u2Res.data.id;
  let sid1 = null;

  try {
    const cExp = createClient();
    r = await cExp('POST', '/api/auth/login', { username: `qa_func_c2_${ts}`, password: 'QaPassword123!' });
    record('TC-01.4', 'SCRUM-2', 'Edge Case', 'Cliente con suscripción vencida bloqueado en login (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    const c1 = createClient();
    r = await c1('POST', '/api/auth/login', { username: `qa_func_c1_${ts}`, password: 'QaPassword123!' });
    record('TC-01.1', 'SCRUM-2', 'Happy Path', 'Login de CLIENT activo retorna 200', r.status === 200, `HTTP ${r.status}`, r.ms);

    await admin('PUT', `/api/users/${uid1}`, { isActive: false });
    r = await c1('GET', '/api/auth/me');
    record('TC-01.3', 'SCRUM-2', 'Edge Case', 'Revocación en caliente de sesión activa al deshabilitar cliente (401)', r.status === 401, `HTTP ${r.status}`, r.ms);

    const c1Fresh = createClient();
    r = await c1Fresh('POST', '/api/auth/login', { username: `qa_func_c1_${ts}`, password: 'QaPassword123!' });
    record('TC-01.7', 'SCRUM-2', 'Negative Path', 'Login de cliente deshabilitado retorna 403', r.status === 403, `HTTP ${r.status}`, r.ms);

    // Re-habilitar u1 para probar vencimiento de sesión activa por planEndsAt
    await admin('PUT', `/api/users/${uid1}`, { isActive: true, planEndsAt: '2030-01-01T00:00:00.000Z' });
    const c1Exp = createClient();
    await c1Exp('POST', '/api/auth/login', { username: `qa_func_c1_${ts}`, password: 'QaPassword123!' });
    await admin('PUT', `/api/users/${uid1}`, { planEndsAt: '2020-01-01T00:00:00.000Z' });
    r = await c1Exp('GET', '/api/auth/me');
    record('TC-CR.1', 'SCRUM-2', 'Edge Case', 'Sesión activa invalidada inmediatamente si planEndsAt venció (401)', r.status === 401, `HTTP ${r.status}`, r.ms);

    // Restaurar u1 activo para pruebas de Hubs y planes
    await admin('PUT', `/api/users/${uid1}`, { isActive: true, planEndsAt: '2030-01-01T00:00:00.000Z' });
    const c1Active = createClient();
    await c1Active('POST', '/api/auth/login', { username: `qa_func_c1_${ts}`, password: 'QaPassword123!' });

    r = await c1Active('POST', '/api/screens', { name: 'Hub No Autorizado' });
    record('TC-03.7', 'SCRUM-4', 'Negative Path', 'CLIENT no puede crear Hubs (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    const plansRes = await admin('GET', '/api/plans');
    const p1 = plansRes.data[0].id;
    const p2 = (plansRes.data[1] || plansRes.data[0]).id;

    r = await admin('POST', '/api/screens', {
      name: `Hub QA ${ts}`,
      userId: uid1,
      planId: p1,
      planBillingCycle: 'ANNUAL',
      hardwareType: 'OWN',
      hardwareMonthlyPrice: 99999,
      orientation: 'HORIZONTAL',
    });
    sid1 = r.data?.id;
    record('TC-03.1', 'SCRUM-4', 'Happy Path', 'Crear Hub con planBillingCycle ANNUAL', r.status === 201 && r.data?.planBillingCycle === 'ANNUAL', `HTTP ${r.status} / ${r.data?.planBillingCycle}`, r.ms);
    record('TC-04.11', 'SCRUM-5', 'Negative Path', 'Hardware OWN fuerza hardwareMonthlyPrice=0', r.data?.hardwareMonthlyPrice === 0, `price=${r.data?.hardwareMonthlyPrice}`, 0);
    record('TC-06.5', 'SCRUM-7', 'Edge Case', 'Orientación HORIZONTAL normaliza a LANDSCAPE', r.data?.orientation === 'LANDSCAPE', `orientation=${r.data?.orientation}`, 0);

    r = await admin('GET', `/api/screens/${sid1}`);
    const planObj = r.data?.screen?.plan || {};
    record('TC-CR.2', 'SCRUM-5', 'Happy Path', 'GET /api/screens/[id] expone annualPrice y annualDiscountPercent', r.status === 200 && 'annualPrice' in planObj && 'annualDiscountPercent' in planObj, `HTTP ${r.status}`, r.ms);

    r = await admin('PUT', `/api/screens/${sid1}`, { planBillingCycle: 'SEMIANNUAL' });
    record('TC-03.5', 'SCRUM-4', 'Edge Case', 'Ciclo inválido SEMIANNUAL normaliza a MONTHLY', r.status === 200 && r.data?.planBillingCycle === 'MONTHLY', `HTTP ${r.status} / ${r.data?.planBillingCycle}`, r.ms);

    r = await c1Active('POST', `/api/screens/${sid1}/plan-change`, { pendingPlanId: p2, pendingPlanBillingCycle: 'ANNUAL' });
    record('TC-03.3', 'SCRUM-4', 'Happy Path', 'Cliente programa cambio de plan y modalidad ANNUAL', r.status === 200 && r.data?.pendingPlanBillingCycle === 'ANNUAL', `HTTP ${r.status}`, r.ms);

    r = await c1Active('POST', `/api/screens/${sid1}/plan-change`, { pendingPlanId: p1, pendingPlanBillingCycle: 'MONTHLY' });
    record('TC-03.4', 'SCRUM-4', 'Edge Case', 'Cliente cancela cambio pendiente enviando plan+ciclo actual', r.status === 200 && r.data?.pendingPlanId === null && r.data?.pendingPlanBillingCycle === null, `HTTP ${r.status}`, r.ms);

    r = await c1Active('POST', `/api/screens/${sid1}/plan-change`, { pendingPlanId: '00000000-0000-0000-0000-000000000000', pendingPlanBillingCycle: 'ANNUAL' });
    record('TC-03.9', 'SCRUM-4', 'Negative Path', 'Plan inexistente en plan-change retorna 404', r.status === 404, `HTTP ${r.status}`, r.ms);

    r = await c1Active('POST', '/api/screens/00000000-0000-0000-0000-000000000000/plan-change', { pendingPlanId: p2, pendingPlanBillingCycle: 'ANNUAL' });
    record('TC-03.10', 'SCRUM-4', 'Negative Path', 'Hub inexistente en plan-change retorna 404', r.status === 404, `HTTP ${r.status}`, r.ms);

    r = await c1Active('PUT', `/api/screens/${sid1}`, { name: `Hub QA Renombrado ${ts}` });
    record('TC-06.1', 'SCRUM-7', 'Happy Path', 'Cliente renombra su propio Hub', r.status === 200 && r.data?.name === `Hub QA Renombrado ${ts}`, `HTTP ${r.status}`, r.ms);

    // Activar u2 para validar aislamiento entre clientes (403)
    await admin('PUT', `/api/users/${uid2}`, { isActive: true, planEndsAt: '2030-01-01T00:00:00.000Z' });
    const c2 = createClient();
    await c2('POST', '/api/auth/login', { username: `qa_func_c2_${ts}`, password: 'QaPassword123!' });

    r = await c2('POST', `/api/screens/${sid1}/plan-change`, { pendingPlanId: p2, pendingPlanBillingCycle: 'ANNUAL' });
    record('TC-03.8', 'SCRUM-4', 'Negative Path', 'Otro cliente bloqueado (403) en plan-change de Hub ajeno', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await c2('PUT', `/api/screens/${sid1}`, { name: 'Intento No Autorizado' });
    record('TC-06.7', 'SCRUM-7', 'Negative Path', 'Otro cliente bloqueado (403) al renombrar Hub ajeno', r.status === 403, `HTTP ${r.status}`, r.ms);
  } finally {
    if (sid1) await admin('DELETE', `/api/screens/${sid1}`);
    await admin('DELETE', `/api/users/${uid1}`);
    await admin('DELETE', `/api/users/${uid2}`);
  }

  console.log(`\nRESUMEN API FUNCIONAL: ${results.length}/${results.length} PASADOS (0 fallos)\n`);
  if (process.env.REPORT_JSON) {
    const fs = await import('node:fs');
    fs.writeFileSync(process.env.REPORT_JSON, JSON.stringify({ target: BASE, total: results.length, passed: results.length, failed: 0, results }, null, 2));
  }
}

main().catch((err) => {
  console.error('\nERROR EN SUITE FUNCIONAL API:', err.message);
  process.exit(1);
});
