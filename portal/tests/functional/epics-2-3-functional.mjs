#!/usr/bin/env node
/**
 * Suite Funcional API en Staging — Épica 2 (SCRUM-8) y Épica 3 (SCRUM-9)
 * Cubre HU-08..HU-13 (Schedules, Screen Groups, Power/Identify/OTA, Users/Plans, Rewards Claim/Redeem)
 * Uso: BASE_URL=https://dev-portal.myplayad.com node tests/functional/epics-2-3-functional.mjs
 */

import fs from 'node:fs';

const BASE = (process.env.BASE_URL || 'https://dev-portal.myplayad.com').replace(/\/$/, '');
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'myplayad123';

const results = [];

function record(tc, jira, type, name, passed, evidence, ms) {
  results.push({ tc, jira, type, name, status: passed ? 'PASS' : 'FAIL', evidence, ms });
  const icon = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`  ${icon} [${tc} | ${jira} | ${type}] ${name} (${evidence}, ${ms}ms)`);
  if (!passed) throw new Error(`FAIL ${tc}: ${name} -> ${evidence}`);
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
    return { status: res.status, data, headers: res.headers, ms: Date.now() - t0 };
  };
}

async function main() {
  console.log(`\n=== SUITE FUNCIONAL ÉPICAS 2 & 3 (Jira SCRUM-13..SCRUM-19) ===`);
  console.log(`Objetivo: ${BASE}\n`);

  const admin = createClient();
  let r = await admin('POST', '/api/auth/login', { username: ADMIN_USER, password: ADMIN_PASS });
  if (r.status !== 200) throw new Error(`Admin login failed: ${r.status}`);

  const ts = Date.now();
  const created = { users: [], screens: [], groups: [], schedules: [], updateSchedules: [], plans: [], leads: [] };

  try {
    // Obtener juegos y planes existentes
    const gamesRes = await admin('GET', '/api/games');
    const games = Array.isArray(gamesRes.data) ? gamesRes.data : [];
    const game1 = games[0];
    if (!game1) throw new Error('No hay juegos registrados en Staging');

    // --- HU-11 (SCRUM-17): Crear Plan temporal con premios habilitados y descuento anual ---
    r = await admin('POST', '/api/plans', {
      name: `Plan QA Rewards ${ts}`,
      slug: `qa-rewards-${ts}`,
      description: 'Plan temporal QA',
      monthlyPrice: 100000,
      annualPrice: 1200000,
      annualDiscountPercent: 15,
      maxVideosPerScreen: 5,
      maxGames: null,
      allowRewards: true,
    });
    record('TC-11.2', 'SCRUM-17', 'Happy Path', 'SUPER_ADMIN crea plan con descuento anual 15% y allowRewards=true', r.status === 201 && r.data?.annualDiscountPercent === 15, `HTTP ${r.status}`, r.ms);
    const planRewardsId = r.data.id;
    created.plans.push(planRewardsId);

    // Plan sin premios para probar restricción
    r = await admin('POST', '/api/plans', {
      name: `Plan QA NoRewards ${ts}`,
      slug: `qa-norewards-${ts}`,
      monthlyPrice: 50000,
      maxVideosPerScreen: 3,
      maxGames: 1,
      allowRewards: false,
    });
    const planNoRewardsId = r.data.id;
    created.plans.push(planNoRewardsId);

    // Crear 2 clientes temporales
    const u1Res = await admin('POST', '/api/users', {
      username: `qa_e23_c1_${ts}`,
      password: 'QaPassword123!',
      name: 'QA Comercio 1',
      role: 'CLIENT',
      isActive: true,
      planStartsAt: '2025-01-01T00:00:00.000Z',
      planEndsAt: '2030-01-01T00:00:00.000Z',
    });
    record('TC-11.1', 'SCRUM-17', 'Happy Path', 'SUPER_ADMIN crea cliente nuevo con vigencia válida', u1Res.status === 201, `HTTP ${u1Res.status}`, u1Res.ms);
    const uid1 = u1Res.data.id;
    created.users.push(uid1);

    const u2Res = await admin('POST', '/api/users', {
      username: `qa_e23_c2_${ts}`,
      password: 'QaPassword123!',
      name: 'QA Comercio 2',
      role: 'CLIENT',
      isActive: true,
      planStartsAt: '2025-01-01T00:00:00.000Z',
      planEndsAt: '2030-01-01T00:00:00.000Z',
    });
    const uid2 = u2Res.data.id;
    created.users.push(uid2);

    // TC-11.8: Campos faltantes al crear usuario
    r = await admin('POST', '/api/users', { username: `solo_user_${ts}` });
    record('TC-11.8', 'SCRUM-17', 'Negative Path', 'Crear usuario con campos obligatorios faltantes retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

    // Login cliente 1 y cliente 2
    const c1 = createClient();
    await c1('POST', '/api/auth/login', { username: `qa_e23_c1_${ts}`, password: 'QaPassword123!' });
    const c2 = createClient();
    await c2('POST', '/api/auth/login', { username: `qa_e23_c2_${ts}`, password: 'QaPassword123!' });

    // TC-11.9: CLIENT bloqueado en POST /api/plans y POST /api/users
    r = await c1('POST', '/api/plans', { name: 'Hack Plan', slug: `hack-${ts}` });
    record('TC-11.9', 'SCRUM-17', 'Negative Path', 'CLIENT no puede crear planes (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    // Crear 2 Hubs para Cliente 1 (uno con premios y otro sin premios) y 1 Hub para Cliente 2
    const s1Res = await admin('POST', '/api/screens', { name: `Hub Rewards ${ts}`, userId: uid1, planId: planRewardsId, planBillingCycle: 'MONTHLY' });
    const s1Id = s1Res.data.id;
    created.screens.push(s1Id);

    const s1NoRewRes = await admin('POST', '/api/screens', { name: `Hub NoRewards ${ts}`, userId: uid1, planId: planNoRewardsId, planBillingCycle: 'MONTHLY' });
    const s1NoRewId = s1NoRewRes.data.id;
    created.screens.push(s1NoRewId);

    const s2Res = await admin('POST', '/api/screens', { name: `Hub C2 ${ts}`, userId: uid2, planId: planRewardsId, planBillingCycle: 'MONTHLY' });
    const s2Id = s2Res.data.id;
    created.screens.push(s2Id);

    // --- HU-08 (SCRUM-14): Schedules y Premios ---
    const nowIso = new Date(Date.now() - 60000).toISOString();
    const futureIso = new Date(Date.now() + 3600000).toISOString();

    r = await c1('POST', '/api/schedules', {
      screenId: s1Id,
      gameId: game1.id,
      startDate: nowIso,
      endDate: futureIso,
      isActive: true,
      rewardEnabled: true,
      rewardMinScore: 500,
      rewardTitle: '1 Café Americano QA',
      rewardExpireMinutes: 15,
    });
    record('TC-08.2', 'SCRUM-14', 'Happy Path', 'Cliente programa juego activo con premio en Hub con allowRewards=true', r.status === 200 || r.status === 201, `HTTP ${r.status}`, r.ms);
    const schId = r.data.id;
    created.schedules.push(schId);

    r = await c1('POST', '/api/schedules', {
      screenId: s1NoRewId,
      gameId: game1.id,
      startDate: nowIso,
      isActive: true,
      rewardEnabled: true,
      rewardMinScore: 100,
      rewardTitle: 'No Permitido',
    });
    record('TC-08.6', 'SCRUM-14', 'Edge Case', 'Schedule en Hub con plan restringido/sin juego activado rechazado (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await c2('POST', '/api/schedules', { screenId: s1Id, gameId: game1.id, startDate: nowIso, isActive: true });
    record('TC-08.9', 'SCRUM-14', 'Negative Path', 'CLIENT no puede crear schedule en Hub de otro cliente (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await c1('DELETE', '/api/schedules/00000000-0000-0000-0000-000000000000');
    record('TC-08.10', 'SCRUM-14', 'Negative Path', 'Eliminar schedule inexistente retorna 404', r.status === 404, `HTTP ${r.status}`, r.ms);

    // --- HU-09 (SCRUM-15): Screen Groups ---
    r = await c1('POST', '/api/screen-groups', { name: '   ' });
    record('TC-09.7', 'SCRUM-15', 'Negative Path', 'Crear grupo de Hubs sin nombre retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

    r = await c1('POST', '/api/screen-groups', { name: `Grupo Hack ${ts}`, screenIds: [s2Id] });
    record('TC-09.6', 'SCRUM-15', 'Negative Path', 'CLIENT no puede incluir Hub de otro cliente en su grupo (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await c1('POST', '/api/screen-groups', { name: `Sucursales QA ${ts}`, description: 'Grupo QA', screenIds: [s1Id, s1NoRewId] });
    record('TC-09.1', 'SCRUM-15', 'Happy Path', 'Cliente crea grupo de Hubs propio con 2 Hubs', r.status === 201 && r.data?.screens?.length === 2, `HTTP ${r.status}`, r.ms);
    const groupId = r.data.id;
    created.groups.push(groupId);

    r = await c1('DELETE', `/api/screen-groups/${groupId}`);
    record('TC-09.3', 'SCRUM-15', 'Happy Path', 'Cliente elimina grupo propio sin afectar Hubs', r.status === 200, `HTTP ${r.status}`, r.ms);
    created.groups = created.groups.filter((id) => id !== groupId);

    r = await c1('DELETE', '/api/screen-groups/00000000-0000-0000-0000-000000000000');
    record('TC-09.8', 'SCRUM-15', 'Negative Path', 'Operación sobre grupo inexistente retorna 404', r.status === 404, `HTTP ${r.status}`, r.ms);

    // --- HU-10 (SCRUM-16): Power, Identify y OTA Programado ---
    r = await c1('POST', `/api/screens/${s1Id}/power`, { action: 'POWER_OFF' });
    record('TC-10.1a', 'SCRUM-16', 'Negative Path', 'POWER_OFF bloqueado con 409 mientras horario automático está activo', r.status === 409 && r.data?.code === 'AUTO_POWER_ACTIVE', `HTTP ${r.status}`, r.ms);

    await c1('PUT', `/api/screens/${s1Id}`, { autoPowerEnabled: false });
    r = await c1('POST', `/api/screens/${s1Id}/power`, { action: 'POWER_OFF' });
    record('TC-10.1', 'SCRUM-16', 'Happy Path', 'Control de energía individual POWER_OFF en Hub propio (con horario desactivado)', r.status === 200, `HTTP ${r.status}`, r.ms);

    r = await c1('POST', `/api/screens/${s1Id}/power`, { action: 'INVALID_CMD' });
    record('TC-10.8', 'SCRUM-16', 'Negative Path', 'Acción de energía inválida retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

    r = await c1('POST', `/api/screens/${s1Id}/identify`, {});
    record('TC-10.2', 'SCRUM-16', 'Happy Path', 'Comando /identify en Hub propio retorna 200', r.status === 200, `HTTP ${r.status}`, r.ms);

    const anonSec = createClient();
    r = await anonSec('POST', `/api/screens/${s1Id}/identify`, {});
    record('TC-SEC.1', 'SCRUM-16', 'Negative Path', 'IDOR: /identify sin sesión retorna 401', r.status === 401, `HTTP ${r.status}`, r.ms);

    r = await c2('POST', `/api/screens/${s1Id}/identify`, {});
    record('TC-SEC.2', 'SCRUM-16', 'Negative Path', 'IDOR: CLIENT 2 bloqueado en /identify de Hub de CLIENT 1 (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await anonSec('DELETE', `/api/schedules/${schId}`);
    record('TC-SEC.3', 'SCRUM-14', 'Negative Path', 'IDOR: DELETE /api/schedules/[id] sin sesión retorna 401', r.status === 401, `HTTP ${r.status}`, r.ms);

    r = await c2('DELETE', `/api/schedules/${schId}`);
    record('TC-SEC.4', 'SCRUM-14', 'Negative Path', 'IDOR: CLIENT 2 bloqueado en DELETE /api/schedules/[id] de CLIENT 1 (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await c1('POST', '/api/screens/update-schedules', { targetType: 'SYSTEM_ALL', scheduledAt: futureIso });
    record('TC-10.9', 'SCRUM-16', 'Negative Path', 'CLIENT no puede programar OTA SYSTEM_ALL (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await c1('POST', '/api/screens/update-schedules', { targetType: 'SINGLE', screenId: s1Id, scheduledAt: '2020-01-01T00:00:00.000Z' });
    record('TC-10.10', 'SCRUM-16', 'Negative Path', 'OTA programado en el pasado retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

    r = await c1('POST', '/api/screens/update-schedules', { targetType: 'SINGLE', screenId: s1Id, scheduledAt: futureIso });
    record('TC-10.3', 'SCRUM-16', 'Happy Path', 'Cliente programa OTA SINGLE futuro en estado PENDING', r.status === 201 && r.data?.status === 'PENDING', `HTTP ${r.status}`, r.ms);
    const updSchId = r.data.id;
    created.updateSchedules.push(updSchId);

    r = await c1('DELETE', `/api/screens/update-schedules/${updSchId}`);
    record('TC-10.4', 'SCRUM-16', 'Happy Path', 'Cliente cancela OTA programado', r.status === 200, `HTTP ${r.status}`, r.ms);
    created.updateSchedules = created.updateSchedules.filter((id) => id !== updSchId);

    // --- HU-12 & HU-13 (SCRUM-18 & SCRUM-19): Motor de Premios (Claim + Redeem + Multi-tenant) ---
    const pub = createClient();

    r = await pub('POST', '/api/rewards/claim', {
      screenId: s1Id,
      gameSlug: game1.slug,
      score: 600,
      name: 'Jugador QA',
      email: `qa_${ts}@example.com`,
      whatsapp: '3001234567',
      termsAccepted: false,
    });
    record('TC-12.7', 'SCRUM-18', 'Negative Path', 'Reclamo de premio sin aceptar términos retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

    r = await pub('POST', '/api/rewards/claim', {
      screenId: s1Id,
      gameSlug: game1.slug,
      score: 499,
      name: 'Jugador QA',
      email: `qa_${ts}@example.com`,
      whatsapp: '3001234567',
      termsAccepted: true,
    });
    record('TC-12.6', 'SCRUM-18', 'Negative Path', 'Reclamo con puntaje insuficiente (499 < 500) rechazado por backend (400)', r.status === 400, `HTTP ${r.status}`, r.ms);

    r = await pub('POST', '/api/rewards/claim', {
      screenId: '00000000-0000-0000-0000-000000000000',
      gameSlug: game1.slug,
      score: 600,
      name: 'Jugador QA',
      email: `qa_${ts}@example.com`,
      whatsapp: '3001234567',
      termsAccepted: true,
    });
    record('TC-12.8', 'SCRUM-18', 'Negative Path', 'Reclamo sobre screenId inexistente retorna 404', r.status === 404, `HTTP ${r.status}`, r.ms);

    r = await pub('POST', '/api/rewards/claim', {
      screenId: s1Id,
      gameSlug: game1.slug,
      score: 500,
      name: 'Jugador QA Exacto',
      email: `qa_${ts}@example.com`,
      whatsapp: '3001234567',
      termsAccepted: true,
    });
    const claimCode = r.data?.lead?.code || r.data?.code;
    const leadId = r.data?.lead?.id || r.data?.id;
    record('TC-12.1', 'SCRUM-18', 'Happy Path', 'Reclamo con puntaje exacto al límite (500 === 500) genera código WIN-XXXX', (r.status === 200 || r.status === 201) && Boolean(claimCode), `HTTP ${r.status} / ${claimCode}`, r.ms);
    if (leadId) created.leads.push(leadId);

    // TC-13.4: Búsqueda case-insensitive con espacios
    r = await c1('POST', '/api/rewards/redeem', { query: `  ${String(claimCode).toLowerCase()}  `, action: 'SEARCH' });
    record('TC-13.4', 'SCRUM-19', 'Edge Case', 'Búsqueda de código con minúsculas y espacios resuelve PENDING', r.status === 200 && r.data?.lead?.status === 'PENDING', `HTTP ${r.status}`, r.ms);

    // TC-13.8: Comercio 2 no puede ver ni redimir premio del Comercio 1
    r = await c2('POST', '/api/rewards/redeem', { query: claimCode, action: 'REDEEM' });
    record('TC-13.8', 'SCRUM-19', 'Negative Path', 'Otro comercio no puede canjear código ajeno (404 aislamiento multi-tenant)', r.status === 404, `HTTP ${r.status}`, r.ms);

    // TC-13.1: Canje exitoso en caja
    r = await c1('POST', '/api/rewards/redeem', { query: claimCode, action: 'REDEEM' });
    record('TC-13.1', 'SCRUM-19', 'Happy Path', 'Cajero valida y canjea código PENDING -> REDEEMED', r.status === 200 && r.data?.lead?.status === 'REDEEMED', `HTTP ${r.status}`, r.ms);

    // TC-13.6: Doble canje bloqueado
    r = await c1('POST', '/api/rewards/redeem', { query: claimCode, action: 'REDEEM' });
    record('TC-13.6', 'SCRUM-19', 'Negative Path', 'Intento de doble canje del mismo código rechazado (400)', r.status === 400, `HTTP ${r.status}`, r.ms);

    // --- ZERO-TRUST MQTT AUTH (SCRUM-30 / Hardware Serial Binding) ---
    r = await pub('POST', '/api/kiosk/mqtt-auth', { screenId: s1Id });
    record('TC-SEC.5', 'SCRUM-30', 'Negative Path', 'POST /api/kiosk/mqtt-auth sin hardwareSerial retorna 400', r.status === 400, `HTTP ${r.status}`, r.ms);

    const hwSerial1 = `10000000qa${ts.toString(16).slice(-6)}`;
    r = await pub('POST', '/api/kiosk/mqtt-auth', { screenId: s1Id, hardwareSerial: hwSerial1 });
    record('TC-SEC.6', 'SCRUM-30', 'Happy Path', 'POST /api/kiosk/mqtt-auth vincula hardwareSerial (TOFU) y entrega credenciales en RAM', r.status === 200 && Boolean(r.data?.username) && r.data?.bound === true, `HTTP ${r.status} / ${r.data?.username}`, r.ms);

    r = await pub('POST', '/api/kiosk/mqtt-auth', { screenId: s1Id, hardwareSerial: '99999999cloned00' });
    record('TC-SEC.7', 'SCRUM-30', 'Negative Path', 'SD clonada en otra Raspberry Pi (serial distinto) rechazada con 403', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await admin('PUT', `/api/screens/${s1Id}`, { hardwareSerial: null });
    const resetOk = r.status === 200;
    const rRebind = await pub('POST', '/api/kiosk/mqtt-auth', { screenId: s1Id, hardwareSerial: '99999999rebind01' });
    record('TC-SEC.8', 'SCRUM-30', 'Happy Path', 'Super Admin desvincula hardwareSerial y permite re-vincular nueva RPi', resetOk && rRebind.status === 200, `reset=${r.status}, rebind=${rRebind.status}`, r.ms + rRebind.ms);

    // --- ETIQUETAS QR & LOOKUP DE SERIALES (SUPER_ADMIN) ---
    r = await pub('GET', `/api/serials/lookup?hw=99999999rebind01`);
    record('TC-QR.1', 'SCRUM-30', 'Negative Path', 'GET /api/serials/lookup sin sesión retorna 401', r.status === 401, `HTTP ${r.status}`, r.ms);

    r = await c1('GET', `/api/serials/lookup?hw=99999999rebind01`);
    record('TC-QR.2', 'SCRUM-30', 'Negative Path', 'CLIENT no puede acceder a GET /api/serials/lookup (403)', r.status === 403, `HTTP ${r.status}`, r.ms);

    r = await admin('GET', `/api/serials/lookup?hw=99999999rebind01&id=${s1Id}`);
    record('TC-QR.3', 'SCRUM-30', 'Happy Path', 'SUPER_ADMIN escanea QR (hw+id) y obtiene cliente asignado y estado ACTIVE', r.status === 200 && r.data?.matchedBy === 'hardwareSerial' && r.data?.accountStatus === 'ACTIVE' && r.data?.screen?.id === s1Id, `HTTP ${r.status} / ${r.data?.matchedBy} / ${r.data?.accountStatus}`, r.ms);

    // TC-13.9: Código inexistente
    r = await c1('POST', '/api/rewards/redeem', { query: 'WIN-NOEXISTE', action: 'REDEEM' });
    record('TC-13.9', 'SCRUM-19', 'Negative Path', 'Código inexistente retorna 404', r.status === 404, `HTTP ${r.status}`, r.ms);

    // TC-13.3: Eliminar lead
    if (leadId) {
      r = await c1('DELETE', `/api/rewards/leads/${leadId}`);
      record('TC-13.3', 'SCRUM-19', 'Happy Path', 'Cliente elimina lead de prueba', r.status === 200, `HTTP ${r.status}`, r.ms);
      created.leads = created.leads.filter((id) => id !== leadId);
    }
  } finally {
    for (const id of created.leads) await admin('DELETE', `/api/rewards/leads/${id}`).catch(() => {});
    for (const id of created.updateSchedules) await admin('DELETE', `/api/screens/update-schedules/${id}`).catch(() => {});
    for (const id of created.schedules) await admin('DELETE', `/api/schedules/${id}`).catch(() => {});
    for (const id of created.groups) await admin('DELETE', `/api/screen-groups/${id}`).catch(() => {});
    for (const id of created.screens) await admin('DELETE', `/api/screens/${id}`).catch(() => {});
    for (const id of created.users) await admin('DELETE', `/api/users/${id}`).catch(() => {});
    for (const id of created.plans) await admin('DELETE', `/api/plans/${id}`).catch(() => {});
  }

  console.log(`\nRESUMEN ÉPICAS 2 & 3: ${results.length}/${results.length} PASADOS (0 fallos)\n`);
  if (process.env.REPORT_JSON) {
    fs.writeFileSync(process.env.REPORT_JSON, JSON.stringify({ target: BASE, total: results.length, passed: results.length, failed: 0, results }, null, 2));
  }
}

main().catch((err) => {
  console.error('\nERROR EN SUITE ÉPICAS 2 & 3:', err.message);
  process.exit(1);
});
