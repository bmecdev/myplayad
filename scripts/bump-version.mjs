#!/usr/bin/env node
/**
 * Gestor Oficial de Versionamiento SemVer — MyPlayAd
 *
 * Comandos:
 *   node scripts/bump-version.mjs check
 *   node scripts/bump-version.mjs sync
 *   node scripts/bump-version.mjs portal <patch|minor|major> [--note "Descripción"]
 *   node scripts/bump-version.mjs hub <patch|minor|major> [--note "Descripción"]
 *   node scripts/bump-version.mjs server <patch|minor|major> [--note "Descripción"]
 *   node scripts/bump-version.mjs game <slug> <patch|minor|major> [--note "Descripción"]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const VERSIONS_PATH = path.join(ROOT, 'VERSIONS.json');
const CHANGELOG_PATH = path.join(ROOT, 'CHANGELOG.md');
const SEMVER_RE = /^\d+\.\d+\.\d+$/;

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
}

function writeJson(relPath, obj) {
  fs.writeFileSync(path.join(ROOT, relPath), JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function bumpSemver(ver, level) {
  if (!SEMVER_RE.test(ver)) throw new Error(`Versión SemVer inválida: ${ver}`);
  const [maj, min, pat] = ver.split('.').map(Number);
  if (level === 'major') return `${maj + 1}.0.0`;
  if (level === 'minor') return `${maj}.${min + 1}.0`;
  if (level === 'patch') return `${maj}.${min}.${pat + 1}`;
  throw new Error(`Nivel inválido "${level}". Usa: patch | minor | major`);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function gitMeta() {
  try {
    const commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
    const branch = execSync('git branch --show-current', { cwd: ROOT, encoding: 'utf8' }).trim() || 'staging';
    return { commit, branch };
  } catch {
    return { commit: 'unknown', branch: 'staging' };
  }
}

function syncAll(versions) {
  // 1. portal/package.json
  const portalPkg = readJson('portal/package.json');
  portalPkg.version = versions.portal.version;
  writeJson('portal/package.json', portalPkg);

  // 2. screen/version.json + portal/src/lib/hubLatestVersion.json
  const { commit, branch } = gitMeta();
  writeJson('screen/version.json', {
    version: versions.hub.version,
    commit,
    commitDate: todayIso(),
    branch,
  });
  writeJson('portal/src/lib/hubLatestVersion.json', {
    version: versions.hub.version,
  });

  // 3. server/package.json
  const serverPkg = readJson('server/package.json');
  serverPkg.version = versions.server.version;
  writeJson('server/package.json', serverPkg);

  // 4. games/<slug>/game.json
  for (const [slug, ver] of Object.entries(versions.games)) {
    const rel = `games/${slug}/game.json`;
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) throw new Error(`No existe ${rel}`);
    const gj = readJson(rel);
    gj.version = ver;
    writeJson(rel, gj);
  }

  versions.updatedAt = todayIso();
  writeJson('VERSIONS.json', versions);
}

function checkSync() {
  const versions = readJson('VERSIONS.json');
  const errors = [];

  if (!SEMVER_RE.test(versions.platform)) errors.push(`VERSIONS.json platform inválida: ${versions.platform}`);

  const portalPkg = readJson('portal/package.json');
  if (portalPkg.version !== versions.portal.version) {
    errors.push(`portal/package.json (${portalPkg.version}) != VERSIONS.json (${versions.portal.version})`);
  }

  const hubVer = readJson('screen/version.json');
  if (hubVer.version !== versions.hub.version) {
    errors.push(`screen/version.json (${hubVer.version}) != VERSIONS.json (${versions.hub.version})`);
  }

  const portalHubVer = readJson('portal/src/lib/hubLatestVersion.json');
  if (portalHubVer.version !== versions.hub.version) {
    errors.push(`portal/src/lib/hubLatestVersion.json (${portalHubVer.version}) != VERSIONS.json (${versions.hub.version})`);
  }

  const serverPkg = readJson('server/package.json');
  if (serverPkg.version !== versions.server.version) {
    errors.push(`server/package.json (${serverPkg.version}) != VERSIONS.json (${versions.server.version})`);
  }

  for (const [slug, ver] of Object.entries(versions.games)) {
    const rel = `games/${slug}/game.json`;
    if (!SEMVER_RE.test(ver)) errors.push(`Versión inválida para ${slug}: ${ver}`);
    const gj = readJson(rel);
    if (gj.version !== ver) {
      errors.push(`${rel} (${gj.version}) != VERSIONS.json (${ver})`);
    }
  }

  if (errors.length > 0) {
    console.error('❌ Desincronización de versiones detectada:');
    for (const e of errors) console.error(`  - ${e}`);
    console.error('👉 Ejecuta: node scripts/bump-version.mjs sync');
    process.exit(1);
  }

  console.log(`✓ Versionamiento 100% sincronizado (Portal ${versions.portal.version} | Hub ${versions.hub.version} | Server ${versions.server.version} | ${Object.keys(versions.games).length} juegos)`);
}

function appendChangelog(componentLabel, newVer, note) {
  if (!fs.existsSync(CHANGELOG_PATH)) return;
  const content = fs.readFileSync(CHANGELOG_PATH, 'utf8');
  const entry = `\n## [${componentLabel} ${newVer}] — ${todayIso()}\n- ${note || 'Actualización de versión.'}\n`;
  const idx = content.indexOf('\n---');
  if (idx !== -1) {
    const updated = content.slice(0, idx + 4) + entry + content.slice(idx + 4);
    fs.writeFileSync(CHANGELOG_PATH, updated, 'utf8');
  }
}

const args = process.argv.slice(2);
const cmd = args[0];

if (!cmd || cmd === 'check') {
  checkSync();
} else if (cmd === 'sync') {
  const versions = readJson('VERSIONS.json');
  syncAll(versions);
  checkSync();
} else if (['portal', 'hub', 'server'].includes(cmd)) {
  const level = args[1];
  const noteIdx = args.indexOf('--note');
  const note = noteIdx !== -1 ? args[noteIdx + 1] : '';
  const versions = readJson('VERSIONS.json');
  const prev = versions[cmd].version;
  const next = bumpSemver(prev, level);
  versions[cmd].version = next;
  syncAll(versions);
  appendChangelog(cmd.toUpperCase(), next, note);
  console.log(`✓ ${cmd} actualizado: ${prev} -> ${next}`);
} else if (cmd === 'game') {
  const slug = args[1];
  const level = args[2];
  const noteIdx = args.indexOf('--note');
  const note = noteIdx !== -1 ? args[noteIdx + 1] : '';
  const versions = readJson('VERSIONS.json');
  if (!versions.games[slug]) throw new Error(`Juego desconocido: ${slug}`);
  const prev = versions.games[slug];
  const next = bumpSemver(prev, level);
  versions.games[slug] = next;
  syncAll(versions);
  appendChangelog(`Game ${slug}`, next, note);
  console.log(`✓ game/${slug} actualizado: ${prev} -> ${next}`);
} else {
  console.error('Uso: node scripts/bump-version.mjs <check|sync|portal|hub|server|game> ...');
  process.exit(1);
}
