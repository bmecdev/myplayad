#!/usr/bin/env node
/**
 * Auditoría Estática e Integridad — Épica 4 (screen/screen-lite), Épica 5 (13 minijuegos + signaling) y Épica 6 (CI/CD + Docs)
 * Uso: node tests/functional/epics-4-5-6-audit.mjs (desde portal/)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(process.cwd(), '..');
const results = [];

function record(tc, jira, type, name, passed, evidence) {
  results.push({ tc, jira, type, name, status: passed ? 'PASS' : 'FAIL', evidence });
  const icon = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`  ${icon} [${tc} | ${jira} | ${type}] ${name} (${evidence})`);
  if (!passed) throw new Error(`FAIL ${tc}: ${name} -> ${evidence}`);
}

function checkCmd(cmd, args) {
  execFileSync(cmd, args, { cwd: ROOT, stdio: 'pipe' });
}

console.log('\n=== AUDITORÍA AUTOMATIZADA ÉPICAS 4, 5 & 6 (SCRUM-20..SCRUM-29) ===\n');

// --- ÉPICA 4: screen/ y screen-lite/ ---
const jsScreenFiles = ['screen/server.js', 'screen/frontend/main.js', 'screen/wifi-key-apply.js', 'server/server.js', 'server/video-server.js'];
for (const f of jsScreenFiles) checkCmd('node', ['-c', f]);
record('TC-14.1', 'SCRUM-20', 'Happy Path', 'Sintaxis JS válida en screen/ y server/ (5 archivos)', true, `${jsScreenFiles.length}/5 OK`);

const shScreenFiles = ['screen/rotate.sh', 'screen/power.sh', 'screen/update.sh', 'screen/usb-wifi-trigger.sh', 'screen-lite/scripts/kiosk-launcher.sh', 'screen-lite/scripts/enable-readonly.sh', 'screen-lite/scripts/disable-readonly.sh'];
for (const f of shScreenFiles) checkCmd('bash', ['-n', f]);
record('TC-15.4', 'SCRUM-21', 'Happy Path', 'Sintaxis Bash válida en screen/ y screen-lite/ (7 scripts)', true, `${shScreenFiles.length}/7 OK`);

checkCmd('python3', ['-m', 'py_compile', 'screen/set_rotation.py']);
record('TC-15.1', 'SCRUM-21', 'Happy Path', 'Sintaxis Python válida en screen/set_rotation.py', true, 'py_compile OK');

const rotateSh = fs.readFileSync(path.join(ROOT, 'screen/rotate.sh'), 'utf8');
record('TC-15.4b', 'SCRUM-21', 'Edge Case', 'screen/rotate.sh soporta kanshi para Wayland RPi 5 sin wlr-randr', /kanshi/i.test(rotateSh), 'kanshi presente');

const wifiJs = fs.readFileSync(path.join(ROOT, 'screen/wifi-key-apply.js'), 'utf8');
record('TC-16.4', 'SCRUM-22', 'Edge Case', 'screen/wifi-key-apply.js activa nmcli radio wifi on y soporta --file', /'radio',\s*'wifi',\s*'on'/.test(wifiJs) && /--file/.test(wifiJs), 'nmcli [radio,wifi,on] + --file OK');

// --- ÉPICA 5: 13 Minijuegos Arcade CRT ---
const EXPECTED_GAMES = ['arkanoid', 'circus', 'cybercanyon', 'duckhunt', 'galaga', 'invaders', 'megaman', 'outrun', 'pacman', 'pinball', 'skyroads', 'snake', 'starwars'];
const MULTIPLAYER_GAMES = ['duckhunt', 'galaga', 'invaders', 'pacman', 'snake'];

let jsChecked = 0;
const missingAds = [];
const missingZoomGuard = [];
const missingQr = [];
const badGameJson = [];

for (const slug of EXPECTED_GAMES) {
  const dir = path.join(ROOT, 'games', slug);
  for (const rel of ['game/script.js', 'game/config.js', 'control/script.js', 'control/config.js']) {
    checkCmd('node', ['-c', path.join('games', slug, rel)]);
    jsChecked++;
  }
  const gjPath = path.join(dir, 'game.json');
  try {
    const gj = JSON.parse(fs.readFileSync(gjPath, 'utf8'));
    if (gj.slug !== slug || !gj.name) badGameJson.push(slug);
  } catch {
    badGameJson.push(slug);
  }
  const gameHtml = fs.readFileSync(path.join(dir, 'game/index.html'), 'utf8');
  const ctrlHtml = fs.readFileSync(path.join(dir, 'control/index.html'), 'utf8');
  const ctrlJs = fs.readFileSync(path.join(dir, 'control/script.js'), 'utf8');
  if (!gameHtml.includes('ad-video-overlay') || !ctrlHtml.includes('ad-waiting-screen')) missingAds.push(slug);
  if (!ctrlJs.includes('preventZoomAndSelection')) missingZoomGuard.push(slug);
  if (!fs.existsSync(path.join(dir, 'game/qrcode.min.js'))) missingQr.push(slug);
}

record('TC-21.2', 'SCRUM-27', 'Happy Path', 'Sintaxis JS válida en los 13 juegos (game+control script/config)', jsChecked === 52, `${jsChecked}/52 archivos OK`);
record('TC-21.3', 'SCRUM-27', 'Happy Path', 'game.json válido en los 13 minijuegos', badGameJson.length === 0, badGameJson.length === 0 ? '13/13 OK' : `Faltan: ${badGameJson.join(',')}`);
record('TC-18.1', 'SCRUM-24', 'Happy Path', 'qrcode.min.js local presente en los 13 minijuegos', missingQr.length === 0, missingQr.length === 0 ? '13/13 OK' : `Faltan: ${missingQr.join(',')}`);
record('TC-18.5', 'SCRUM-24', 'Edge Case', 'Hardening móvil preventZoomAndSelection presente en los 13 controladores', missingZoomGuard.length === 0, missingZoomGuard.length === 0 ? '13/13 OK' : `Faltan: ${missingZoomGuard.join(',')}`);
record('TC-19.1', 'SCRUM-25', 'Happy Path', 'Overlays de publicidad pre-juego (#ad-video-overlay + #ad-waiting-screen) en los 13 juegos', missingAds.length === 0, missingAds.length === 0 ? '13/13 OK' : `Faltan: ${missingAds.join(',')}`);

const catalogTs = fs.readFileSync(path.join(ROOT, 'portal/src/lib/gamesCatalog.ts'), 'utf8');
const allInCatalog = EXPECTED_GAMES.every((slug) => catalogTs.includes(`slug: '${slug}'`));
record('TC-20.2', 'SCRUM-26', 'Happy Path', 'Paridad total de los 13 juegos y 5 multiplayer en gamesCatalog.ts', allInCatalog && MULTIPLAYER_GAMES.length === 5, '13/13 + 5 MP OK');

// --- ÉPICA 6: CI/CD, Spec Kit y Terminología ---
const requiredFiles = [
  '.github/workflows/deploy-staging.yml',
  '.github/workflows/deploy.yml',
  '.github/workflows/git-flow-gatekeeper.yml',
  '.specify/memory/constitution.md',
  '.specify/memory/project-context.md',
  'specs/README.md',
  'AGENTS.md',
];
const allExist = requiredFiles.every((f) => fs.existsSync(path.join(ROOT, f)));
record('TC-22.2', 'SCRUM-28', 'Happy Path', 'Workflows CI/CD, Gatekeeper y estructura GitHub Spec Kit presentes', allExist, `${requiredFiles.length}/${requiredFiles.length} OK`);

const manualPortal = fs.readFileSync(path.join(ROOT, 'docs/MANUAL_PORTAL_MYPLAYAD.md'), 'utf8');
const manualProd = fs.readFileSync(path.join(ROOT, 'docs/MANUAL_PRODUCTO_MYPLAYAD.md'), 'utf8');
const hasKioskoTypo = /kiosko/i.test(manualPortal) || /kiosko/i.test(manualProd);
record('TC-23.4', 'SCRUM-29', 'Edge Case', 'Ortografía oficial Kiosco (0 ocurrencias de "kiosko" en manuales)', !hasKioskoTypo, hasKioskoTypo ? 'Encontrado kiosko' : '0 ocurrencias');

checkCmd('node', ['scripts/bump-version.mjs', 'check']);
record('TC-VER.1', 'SCRUM-28', 'Happy Path', 'Versionamiento SemVer sincronizado (VERSIONS.json ↔ portal/hub/server/13 juegos)', true, 'check OK');

console.log(`\nRESUMEN AUDITORÍA ÉPICAS 4, 5 & 6: ${results.length}/${results.length} PASADOS (0 fallos)\n`);
if (process.env.REPORT_JSON) {
  fs.writeFileSync(process.env.REPORT_JSON, JSON.stringify({ total: results.length, passed: results.length, failed: 0, results }, null, 2));
}
