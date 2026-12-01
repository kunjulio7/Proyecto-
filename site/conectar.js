// Página de conexión con Strava (OAuth): genera el enlace de autorización y, a la
// vuelta, muestra el código para pegarlo en la acción «Conectar Strava».
(async () => {
  let cfg = {};
  try { cfg = await (await fetch('config.json', {cache: 'no-cache'})).json(); } catch { cfg = {}; }
  const q = new URLSearchParams(location.search);
  const code = q.get('code');
  if (code) {
    document.getElementById('paso-1').hidden = true;
    document.getElementById('paso-2').hidden = false;
    document.getElementById('codigo').textContent = code;
    const scope = q.get('scope') || '';
    document.getElementById('permisos').hidden = scope.includes('activity:read_all') && scope.includes('profile:read_all');
    if (cfg.repo && /^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) {
      document.getElementById('enlace-workflow').href = `https://github.com/${cfg.repo}/actions/workflows/conectar-strava.yml`;
    }
    document.getElementById('copiar').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(code); document.getElementById('copiado').hidden = false; } catch { /* copia manual */ }
    });
    return;
  }
  if (!cfg.client_id) { document.getElementById('sin-config').hidden = false; return; }
  const vuelta = location.origin + location.pathname;
  const url = 'https://www.strava.com/oauth/authorize?' + new URLSearchParams({
    client_id: String(cfg.client_id), response_type: 'code', redirect_uri: vuelta,
    approval_prompt: 'force', scope: 'read,activity:read_all,profile:read_all'
  });
  document.getElementById('autorizar').href = url;
})();
