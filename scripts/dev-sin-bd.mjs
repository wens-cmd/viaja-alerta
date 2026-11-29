// Servidor de PRUEBA sin base de datos: reemplaza a server/index.mjs.
// Guarda todo en memoria a partir de server/seed.json; al reiniciar vuelve a los datos iniciales.
// Solo sirve para probar la interfaz (pantalla de situaciones y panel de administración).
// Uso: npm run dev:sin-bd   ->   http://localhost:5173   (cualquier correo y contraseña entran como administrador)
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { youtubeEmbedUrl } from '../shared/youtube.mjs';

const seed = JSON.parse(readFileSync(new URL('../server/seed.json', import.meta.url), 'utf8'));
const content = {
  site: seed.site,
  modules: seed.modules,
  tips: seed.tips ?? [],
  situations: seed.situations.map(s => ({
    ...s, youtubeUrl: s.youtubeUrl ?? null,
    opts: s.opts.map(o => ({ ...o, youtubeUrl: o.youtubeUrl ?? null })),
  })),
};
const admin = { id: 'admin', name: 'Administrador (prueba)', email: 'admin@prueba.local', role: 'admin', created: new Date().toISOString() };
const version = () => createHash('sha256').update(JSON.stringify(content)).digest('hex');
const answers = new Map(); // situationId -> índice elegido

const send = (res, status, data, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
};
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const isAdmin = req => /(^|;\s*)mock=admin/.test(req.headers.cookie || '');

function state(req) {
  const adm = isAdmin(req);
  return {
    ...content,
    ...(adm ? { contentVersion: version() } : {}),
    posts: [], reports: [],
    users: adm ? [admin] : [],
    progress: adm ? { admin: Object.fromEntries([...answers].map(([k, v]) => [k, content.situations.find(s => s.id === k)?.opts[v]?.good === true])) } : {},
    session: adm ? admin.id : null,
    metrics: adm ? { views: {}, answers: answers.size, reports: 0 } : undefined,
  };
}

// Misma regla que el servidor real para los enlaces de video.
function normalizeVideo(value, old, message) {
  if (value === undefined) return old ?? null;
  if (value === null || value === '') return null;
  const embed = youtubeEmbedUrl(value);
  if (!embed) throw fail(message);
  return embed;
}

function saveAdmin(body) {
  if (!Array.isArray(body?.situations) || !Array.isArray(body?.modules) || !body?.site) throw fail('Estado inválido.');
  const old = new Map(content.situations.map(s => [s.id, s]));
  const situations = body.situations.map(s => {
    if (!Array.isArray(s.opts) || !s.opts.length || s.opts.filter(o => o.good).length !== 1)
      throw fail('Cada situación debe incluir decisiones y una sola decisión segura.');
    const before = old.get(s.id);
    return {
      ...s,
      youtubeUrl: normalizeVideo(s.youtubeUrl, before?.youtubeUrl, 'Introduce un enlace válido de YouTube.'),
      opts: s.opts.map((o, i) => ({
        ...o, youtubeUrl: normalizeVideo(o.youtubeUrl, before?.opts?.[i]?.youtubeUrl, 'Introduce un enlace válido de YouTube en la decisión.'),
      })),
    };
  });
  Object.assign(content, { site: body.site, modules: body.modules, tips: body.tips ?? content.tips, situations });
}

const readJson = async req => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
};

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    const key = `${req.method} ${pathname}`;
    if (key === 'GET /api/health') return send(res, 200, { ok: true, database: 'connected' });
    if (key === 'GET /api/state') return send(res, 200, state(req));
    if (key === 'POST /api/auth/login') return send(res, 200, { ok: true }, { 'Set-Cookie': 'mock=admin; Path=/; HttpOnly; SameSite=Lax' });
    if (key === 'POST /api/auth/logout') return send(res, 200, { ok: true }, { 'Set-Cookie': 'mock=; Path=/; Max-Age=0' });
    if (key === 'POST /api/metrics/view' || key === 'POST /api/progress/reset') { if (key.endsWith('reset')) answers.clear(); return send(res, 200, { ok: true }); }
    if (key === 'POST /api/progress/answer') {
      const { situationId, choiceIndex } = await readJson(req);
      const opt = content.situations.find(s => s.id === situationId)?.opts[choiceIndex];
      if (!opt) throw fail('Respuesta inválida.');
      answers.set(situationId, choiceIndex);
      return send(res, 200, { correct: opt.good === true });
    }
    if (key === 'POST /api/admin/state') {
      if (!isAdmin(req)) throw fail('Inicia sesión como administrador.', 403);
      saveAdmin(await readJson(req));
      return send(res, 200, state(req));
    }
    send(res, 404, { error: 'Esta ruta no existe en el servidor de prueba (solo se simula lo necesario para probar videos).' });
  } catch (error) {
    send(res, error.status || 500, { error: error.message });
  }
});

const PORT = Number(process.env.API_PORT || 3001);
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Servidor de prueba sin base de datos en http://127.0.0.1:${PORT}`);
  if (process.argv.includes('--solo-api')) return;
  const web = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0'], { stdio: 'inherit', env: { ...process.env, NODE_ENV: 'development' } });
  web.on('exit', code => { server.close(); process.exit(code ?? 0); });
  process.on('SIGINT', () => web.kill('SIGTERM'));
});
