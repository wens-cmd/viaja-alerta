// Prueba de humo de TODA la plataforma contra MySQL (usa una base desechable "<DB_NAME>_test").
//   npm run test:mysql
// Recorre: registro/ingreso, foro y comentarios, progreso, reportes, recuperación de contraseña,
// panel de administración (contenido, videos por decisión, roles) y borrados.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';

const baseName = process.env.DB_NAME || 'viaja_alerta';
const testDb = baseName.replace(/_test$/, '') + '_test';
const adminEmail = 'admin.prueba@viajaalerta.local';
const adminPassword = 'ClaveDePrueba-12345';
const env = {
  ...process.env, DB_NAME: testDb, ADMIN_EMAIL: adminEmail, ADMIN_PASSWORD: adminPassword,
  DEV_SHOW_RESET_CODE: '1', NODE_ENV: 'test'
};

let passed = 0;
async function step(name, fn) {
  try { await fn(); passed += 1; console.log('  ✔', name); }
  catch (error) { console.error('  ✖', name, '\n     ', error.message); throw error; }
}

console.log('Preparando la base desechable', testDb, '...');
const admin = await mysql.createConnection({
  host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306),
  user: env.DB_USER || 'root', password: env.DB_PASSWORD ?? ''
});
await admin.query('DROP DATABASE IF EXISTS `' + testDb + '`');
await admin.end();
let setup = spawnSync(process.execPath, ['scripts/setup-mysql.mjs'], { env, stdio: 'inherit' });
if (setup.status !== 0) process.exit(1);
setup = spawnSync(process.execPath, ['scripts/setup-mysql.mjs', '--solo-situaciones'], { env, stdio: 'inherit' });
if (setup.status !== 0) process.exit(1);

const backend = `
  const {server} = await import('./server/index.mjs');
  const {pool} = await import('./server/db.mjs');
  server.listen(0, '127.0.0.1', () => process.send(server.address().port));
  process.on('message', () => server.close(async () => { await pool.end(); process.disconnect(); }));
`;
const child = spawn(process.execPath, ['--input-type=module', '-e', backend], { env, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
const port = await Promise.race([
  once(child, 'message').then(([v]) => v),
  once(child, 'exit').then(([c]) => { throw new Error('El servidor terminó al arrancar (código ' + c + ').'); })
]);
const base = 'http://127.0.0.1:' + port + '/api';

async function call(endpoint, { method = 'GET', data, status = 200, cookie } = {}) {
  const response = await fetch(base + endpoint, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(data ? { 'content-type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined
  });
  const text = await response.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  assert.equal(response.status, status, `${method} ${endpoint} → ${response.status} ${JSON.stringify(body).slice(0, 200)}`);
  return { body, cookie: (response.headers.get('set-cookie') || '').split(';')[0] };
}

try {
  console.log('\nPruebas:');
  const email = `alumno.${Date.now()}@correo.buap.mx`;
  let alumno, adminCookie, state;

  await step('Salud del servidor y conexión a MySQL', async () => {
    const { body } = await call('/health');
    assert.equal(body.database, 'connected');
  });

  await step('Estado público: módulos, 14 situaciones (9 + 5 nuevas), foro de ejemplo', async () => {
    ({ body: state } = await call('/state'));
    assert.equal(state.modules.length, 4);
    assert.equal(state.situations.length, 14);
    assert.ok(state.situations.every(s => s.opts.length >= 2 && s.opts.filter(o => o.good).length === 1));
    assert.equal(typeof state.situations[0].opts[0].good, 'boolean');
    assert.ok(state.posts.length >= 3);
    assert.match(state.posts[0].date, /^\d{4}-\d{2}-\d{2}$/);
  });

  await step('Registro de alumno y sesión', async () => {
    const r = await call('/auth/register', { method: 'POST', status: 201, data: { name: 'Alumna Prueba', email, password: 'Contrasena-123' } });
    alumno = r.cookie;
    assert.ok(alumno.startsWith('sid='));
    await call('/auth/register', { method: 'POST', status: 409, data: { name: 'Otra', email, password: 'Contrasena-123' } });
    const { body } = await call('/state', { cookie: alumno });
    assert.equal(body.users.length, 1);
    assert.equal(body.users[0].role, 'alumno');
    assert.match(body.users[0].created, /^\d{4}-\d{2}-\d{2}$/);
  });

  await step('Ingreso con contraseña incorrecta se rechaza', async () => {
    await call('/auth/login', { method: 'POST', status: 401, data: { email, password: 'incorrecta-123' } });
  });

  let postId;
  await step('Foro: publicar, comentar (respuesta) y verlo en el estado', async () => {
    const post = await call('/posts', { method: 'POST', status: 201, cookie: alumno, data: { route: 'Ruta 10', title: 'Prueba de alerta', text: 'Texto de la alerta de prueba.' } });
    postId = post.body.id;
    assert.equal(post.body.author, 'Alumna Prueba');
    const reply = await call(`/posts/${postId}/replies`, { method: 'POST', status: 201, cookie: alumno, data: { text: 'Gracias por avisar.', anonymous: true } });
    assert.equal(reply.body.author, 'Anónimo');
    await call(`/posts/${randomUUID()}/replies`, { method: 'POST', status: 404, data: { text: 'No existe' } });
    ({ body: state } = await call('/state'));
    const found = state.posts.find(p => p.id === postId);
    assert.equal(found.replies.length, 1);
    assert.equal(found.replies[0].text, 'Gracias por avisar.');
    assert.equal(state.posts[0].id, postId, 'la publicación nueva debe ir primero');
  });

  await step('Progreso: responder, ver resultado y reiniciar', async () => {
    const sit = state.situations.find(s => s.id === 'rv1');
    const good = sit.opts.findIndex(o => o.good);
    const bad = sit.opts.findIndex(o => !o.good);
    assert.equal((await call('/progress/answer', { method: 'POST', cookie: alumno, data: { situationId: 'rv1', choiceIndex: bad } })).body.correct, false);
    assert.equal((await call('/progress/answer', { method: 'POST', cookie: alumno, data: { situationId: 'rv1', choiceIndex: good } })).body.correct, true);
    const mine = (await call('/state', { cookie: alumno })).body;
    const userId = Object.keys(mine.progress)[0];
    assert.equal(mine.progress[userId].rv1, true);
    await call('/progress/answer', { method: 'POST', status: 400, cookie: alumno, data: { situationId: 'rv1', choiceIndex: 99 } });
    // Sin cuenta no se puede hacer la simulación
    await call('/progress/answer', { method: 'POST', status: 401, data: { situationId: 'rv1', choiceIndex: bad } });
    await call('/progress/answer', { method: 'POST', status: 404, cookie: alumno, data: { situationId: 'no-existe', choiceIndex: 0 } });
    // Repetir no altera las métricas: tras reiniciar el módulo y volver a contestar, sigue contando solo el primer intento
    await call('/progress/reset', { method: 'POST', cookie: alumno, data: { moduleId: 'm2' } });
    assert.deepEqual((await call('/state', { cookie: alumno })).body.progress[userId], {});
    await call('/progress/answer', { method: 'POST', cookie: alumno, data: { situationId: 'rv1', choiceIndex: good } });
    await call('/progress/answer', { method: 'POST', cookie: alumno, data: { situationId: 'rv2', choiceIndex: state.situations.find(s => s.id === 'rv2').opts.findIndex(o => o.good) } });
  });

  await step('Reporte anónimo', async () => {
    await call('/reports', { method: 'POST', status: 201, data: { route: 'Ruta 14', time: 'Tarde, 14:30', tactic: 'Apretón en la puerta', story: 'Relato de prueba del reporte.' } });
  });

  await step('Visitas de página (métricas)', async () => {
    await call('/metrics/view', { method: 'POST', data: { page: 'modulos' } });
    await call('/metrics/view', { method: 'POST', data: { page: 'modulos' } });
  });

  await step('Ingreso de administrador y panel (reportes, usuarios, métricas)', async () => {
    adminCookie = (await call('/auth/login', { method: 'POST', data: { email: adminEmail, password: adminPassword } })).cookie;
    ({ body: state } = await call('/state', { cookie: adminCookie }));
    assert.ok(state.reports.length >= 1);
    assert.equal(state.reports[0].status, 'nuevo');
    assert.equal(state.reports[0].evidence, null);
    assert.ok(state.users.length >= 2);
    assert.ok(state.metrics.views.modulos >= 2);
    assert.ok(state.metrics.reports >= 1);
    // Solo el primer intento de cada alumno cuenta: rv1 (1 respuesta, fue la incorrecta) y rv2 (1 respuesta, correcta)
    assert.equal(state.metrics.answers, 2, 'contador: ' + state.metrics.answers);
    assert.equal(state.metrics.decisions.rv1.total, 1);
    assert.equal(state.metrics.decisions.rv1.safe, 0, 'el primer intento de rv1 fue incorrecto');
    assert.equal(state.metrics.decisions.rv2.total, 1);
    assert.equal(state.metrics.decisions.rv2.safe, 1);
    assert.equal(state.metrics.people.registered, 1);
    // Segundo intento: rv1 se contestó de nuevo (acertó); el tercer intento no se registra
    assert.deepEqual(state.metrics.decisions.rv1.second, { total: 1, safe: 1 });
    assert.deepEqual(state.metrics.decisions.rv2.second, { total: 0, safe: 0 });
    assert.equal(state.metrics.students.length, 1);
    const r1 = state.metrics.students[0].results.rv1;
    assert.equal(r1.first.ok, false, 'primer intento de rv1 incorrecto');
    assert.equal(r1.second.ok, true, 'segundo intento de rv1 correcto (el tercero no sobrescribe)');
    await call('/admin/reports.csv', { cookie: adminCookie });
    await call('/admin/reports.csv', { status: 403, cookie: alumno });
    // CSV de respuestas (1.º y 2.º intento): solo admin, con encabezado y filas del alumno
    await call('/admin/respuestas.csv', { status: 403, cookie: alumno });
    const { body: csv } = await call('/admin/respuestas.csv', { cookie: adminCookie });
    assert.ok(String(csv).includes('"alumno","correo","modulo","situacion","intento"'), 'encabezado del CSV');
    assert.ok(String(csv).includes('"rv1","1"') && String(csv).includes('"rv1","2"'), 'CSV con intento 1 y 2 de rv1');
    assert.ok(!String(csv).includes('"rv1","3"'), 'el 3.er intento no se exporta');
  });

  await step('Encuesta general de la plataforma: una por cuenta', async () => {
    const f = { ease: 5, design: 4, clarity: 4, recommend: 'si', best: ['comunidad', 'modulos'], comment: 'Buena' };
    await call('/site-feedback', { method: 'POST', status: 401, data: f });
    await call('/site-feedback', { method: 'POST', status: 400, cookie: alumno, data: { ...f, best: ['otra'] } });
    await call('/site-feedback', { method: 'POST', status: 400, cookie: alumno, data: { ...f, best: [] } });
    await call('/site-feedback', { method: 'POST', cookie: alumno, data: f });
    await call('/site-feedback', { method: 'POST', cookie: alumno, data: { ...f, ease: 2 } });
    ({ body: state } = await call('/state', { cookie: adminCookie }));
    const g = state.metrics.siteFeedback;
    assert.equal(g.count, 1, 'una sola respuesta por cuenta (se actualiza)');
    assert.equal(g.avg.ease, 2);
    assert.equal(g.best.comunidad, 1);
    await call('/admin/encuesta.csv', { status: 403, cookie: alumno });
    const { body: ecsv } = await call('/admin/encuesta.csv', { cookie: adminCookie });
    assert.ok(String(ecsv).includes('"fecha","facilidad_1a5"'), 'encabezado del CSV de la encuesta');
    assert.ok(String(ecsv).includes('"Comunidad"') || String(ecsv).includes('Comunidad'), 'CSV con las secciones elegidas');
    assert.ok(!String(ecsv).includes('@'), 'el CSV de la encuesta es anónimo');
  });

  await step('Administración: borrar todas las métricas', async () => {
    await call('/admin/metrics/clear', { method: 'POST', status: 403, cookie: alumno, data: {} });
    await call('/admin/metrics/clear', { method: 'POST', cookie: adminCookie, data: {} });
    ({ body: state } = await call('/state', { cookie: adminCookie }));
    assert.equal(state.metrics.answers, 0);
    assert.equal(state.metrics.reports, 0, 'el contador de reportes recibidos también se reinicia');
    assert.deepEqual(state.metrics.decisions, {});
    assert.deepEqual(state.metrics.students, []);
    assert.deepEqual(state.metrics.views, {});
    assert.equal(state.metrics.people.registered, 0);
    assert.equal(state.metrics.siteFeedback, null, 'y la encuesta general');
    // los reportes no se tocan
    assert.ok(state.reports.length >= 1);
  });

  await step('Administración: video de YouTube por situación y por decisión', async () => {
    const draft = structuredClone(state);
    const s = draft.situations.find(x => x.id === 'rv2');
    s.youtubeUrl = 'https://youtu.be/dQw4w9WgXcQ';
    s.opts[0].youtubeUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    const { body } = await call('/admin/state', { method: 'POST', cookie: adminCookie, data: draft });
    const saved = body.situations.find(x => x.id === 'rv2');
    assert.equal(saved.youtubeUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
    assert.equal(saved.opts[0].youtubeUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
    assert.equal(saved.opts[1].youtubeUrl, null);
    const bad = structuredClone(body);
    bad.situations.find(x => x.id === 'rv2').opts[1].youtubeUrl = 'https://example.org/x';
    await call('/admin/state', { method: 'POST', status: 400, cookie: adminCookie, data: bad });
    state = (await call('/state', { cookie: adminCookie })).body;
    assert.equal(state.situations.find(x => x.id === 'rv2').youtubeUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
  });

  await step('Administración: crear situación nueva y editar texto de portada', async () => {
    const draft = structuredClone(state);
    draft.site.heroTitle = 'Título editado en la prueba';
    draft.situations.push({ id: 'prueba-sit', moduleId: 'm2', where: 'Trayecto · 10:00 h', img: '', q: '¿Qué haces?', youtubeUrl: '',
      opts: [{ text: 'Opción A', good: true, consequence: 'Bien.', feedback: 'Correcto.', youtubeUrl: '' }, { text: 'Opción B', good: false, consequence: 'Mal.', feedback: 'Incorrecto.', youtubeUrl: '' }] });
    const { body } = await call('/admin/state', { method: 'POST', cookie: adminCookie, data: draft });
    assert.equal(body.site.heroTitle, 'Título editado en la prueba');
    assert.ok(body.situations.some(x => x.id === 'prueba-sit'));
    state = body;
  });

  await step('Administración: cambiar rol de un usuario', async () => {
    const draft = structuredClone(state);
    const user = draft.users.find(u => u.email === email);
    user.role = 'admin';
    const { body } = await call('/admin/state', { method: 'POST', cookie: adminCookie, data: draft });
    assert.equal(body.users.find(u => u.email === email).role, 'admin');
    draft.users.find(u => u.email === email).role = 'alumno';
    await call('/admin/state', { method: 'POST', cookie: adminCookie, data: draft });
  });

  await step('Administración: publicar reporte en el foro y borrarlo', async () => {
    const report = (await call('/state', { cookie: adminCookie })).body.reports[0];
    const { body } = await call(`/admin/reports/${report.id}/publish`, { method: 'POST', status: 201, cookie: adminCookie, data: { summary: 'Resumen público del reporte revisado por el equipo.' } });
    const after = (await call('/state', { cookie: adminCookie })).body;
    assert.equal(after.reports.find(r => r.id === report.id).status, 'revisado');
    assert.match(after.reports.find(r => r.id === report.id).publishedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.ok(after.posts.some(p => p.id === body.postId));
    await call(`/admin/reports/${report.id}/publish`, { method: 'POST', status: 409, cookie: adminCookie, data: { summary: 'Resumen público del reporte revisado por el equipo.' } });
    const before = (await call('/state', { cookie: adminCookie })).body.metrics.reports;
    await call(`/admin/reports/${report.id}`, { method: 'DELETE', cookie: adminCookie });
    assert.equal((await call('/state', { cookie: adminCookie })).body.metrics.reports, Math.max(before - 1, 0), 'al borrar un reporte baja el contador');
    await call(`/admin/reports/${report.id}`, { method: 'DELETE', status: 404, cookie: adminCookie });
  });

  await step('Administración: borrar publicación (con sus comentarios), situación y usuario', async () => {
    await call(`/posts/${postId}`, { method: 'DELETE', status: 403, cookie: alumno });
    await call(`/posts/${postId}`, { method: 'DELETE', cookie: adminCookie });
    const after = (await call('/state')).body;
    assert.ok(!after.posts.some(p => p.id === postId));
    await call('/admin/situations/prueba-sit', { method: 'DELETE', cookie: adminCookie });
    const users = (await call('/state', { cookie: adminCookie })).body.users;
    const target = users.find(u => u.email === email);
    await call(`/admin/users/${target.id}`, { method: 'DELETE', cookie: adminCookie });
    await call(`/admin/users/${target.id}`, { method: 'DELETE', status: 404, cookie: adminCookie });
  });

  await step('Recuperación de contraseña (código de desarrollo)', async () => {
    const mail = `recupera.${Date.now()}@correo.buap.mx`;
    await call('/auth/register', { method: 'POST', status: 201, data: { name: 'Recupera Prueba', email: mail, password: 'ClaveVieja-123' } });
    const request = (await call('/auth/request-reset', { method: 'POST', data: { email: mail } })).body;
    assert.ok(request.devCode, 'con DEV_SHOW_RESET_CODE=1 debe devolver devCode');
    await call('/auth/reset', { method: 'POST', status: 400, data: { email: mail, code: 'x'.repeat(24), password: 'ClaveNueva-123' } });
    await call('/auth/reset', { method: 'POST', data: { email: mail, code: request.devCode, password: 'ClaveNueva-123' } });
    await call('/auth/login', { method: 'POST', status: 401, data: { email: mail, password: 'ClaveVieja-123' } });
    await call('/auth/login', { method: 'POST', data: { email: mail, password: 'ClaveNueva-123' } });
    await call('/auth/reset', { method: 'POST', status: 400, data: { email: mail, code: request.devCode, password: 'OtraClave-1234' } });
  });

  console.log(`\n✔ ${passed} pruebas correctas. Todo el sitio funciona con MySQL.\n`);
} catch (error) {
  console.error('\n✖ La prueba falló. Copia este mensaje para revisarlo:\n', error.message, '\n');
  process.exitCode = 1;
} finally {
  if (child.connected) { const exited = once(child, 'exit'); child.send('stop'); await exited; }
  const cleanup = await mysql.createConnection({ host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306), user: env.DB_USER || 'root', password: env.DB_PASSWORD ?? '' });
  await cleanup.query('DROP DATABASE IF EXISTS `' + testDb + '`');
  await cleanup.end();
}
