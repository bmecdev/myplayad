/**
 * MyPlayAd — Badge Automático de Versión para Minijuegos Arcade
 * Lee `../game.json` y muestra la versión SemVer (ej. v1.0.0) en la consola arcade
 * de forma permanente mientras se juega o en modo atracción.
 */
(function attachGameVersionBadge() {
  function renderVersion(ver) {
    if (!ver) return;
    const label = ver.startsWith('v') ? ver : `v${ver}`;
    const modelEl = document.querySelector('.console-footer .model-number');
    if (modelEl && !modelEl.dataset.versionAttached) {
      modelEl.dataset.versionAttached = '1';
      const sep = document.createElement('span');
      sep.style.opacity = '0.5';
      sep.textContent = ' • ';
      const badge = document.createElement('span');
      badge.className = 'game-version-tag';
      badge.style.color = '#3dff8a';
      badge.style.opacity = '0.85';
      badge.textContent = label;
      modelEl.appendChild(sep);
      modelEl.appendChild(badge);
      return;
    }

    if (!document.getElementById('game-version-floating-badge')) {
      const el = document.createElement('div');
      el.id = 'game-version-floating-badge';
      el.textContent = label;
      el.style.cssText =
        'position:fixed;bottom:6px;right:8px;z-index:9999;font-family:monospace;font-size:10px;' +
        'color:#3dff8a;background:rgba(10,15,13,0.72);border:1px solid rgba(61,255,138,0.3);' +
        'padding:2px 6px;border-radius:4px;pointer-events:none;letter-spacing:0.5px;';
      document.body.appendChild(el);
    }
  }

  function load() {
    fetch('../game.json', { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.version) renderVersion(String(data.version));
      })
      .catch(() => {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', load);
  } else {
    load();
  }
})();
