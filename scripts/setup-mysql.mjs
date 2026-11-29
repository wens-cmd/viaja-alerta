// Prepara la base de datos de Viaja Alerta en MySQL / MariaDB (XAMPP).
//   npm run db:setup              -> crea la base y las tablas, carga los datos iniciales y el administrador
//   npm run db:situaciones        -> añade/actualiza las 5 situaciones nuevas de "Resguardo vulnerable"
//   npm run db:recomendaciones    -> carga las 36 recomendaciones (9 por momento) y retira las antiguas que ya no estén en el seed
// Es seguro ejecutarlo varias veces: no borra datos existentes.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const onlySituations = process.argv.includes('--solo-situaciones');
const onlyTips = process.argv.includes('--solo-recomendaciones');
const read = async file => JSON.parse(await fs.readFile(path.join(root, file), 'utf8'));

const cfg = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? ''
};
const dbName = process.env.DB_NAME || 'viaja_alerta';
if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error('DB_NAME solo puede tener letras, números y guion bajo.');

const stamp = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

async function createDatabase() {
  let admin;
  try {
    admin = await mysql.createConnection({ ...cfg, multipleStatements: true, charset: 'UTF8MB4_GENERAL_CI' });
  } catch (error) {
    console.error('\n✖ No se pudo conectar a MySQL en ' + cfg.host + ':' + cfg.port + ' (' + error.message + ').');
    console.error('  1) Abre el Panel de XAMPP y pulsa "Start" en MySQL.');
    console.error('  2) Revisa DB_USER / DB_PASSWORD en tu archivo .env.\n');
    process.exit(1);
  }
  await admin.query('CREATE DATABASE IF NOT EXISTS `' + dbName + '` CHARACTER SET utf8mb4');
  await admin.query('USE `' + dbName + '`');
  const schema = await fs.readFile(path.join(root, 'database/schema-mysql.sql'), 'utf8');
  await admin.query(schema);
  await admin.end();
  console.log('✔ Base "' + dbName + '" y tablas listas.');
}

async function importSituations(client, situations) {
  let count = 0;
  for (const s of situations) {
    await client.query(
      `INSERT INTO situations (id, module_id, location, image_url, question, youtube_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON DUPLICATE KEY UPDATE module_id = VALUES(module_id), location = VALUES(location),
         image_url = VALUES(image_url), question = VALUES(question)`,
      [s.id, s.moduleId, s.where, s.img || '', s.q, s.youtubeUrl ?? null]
    );
    for (const [index, option] of s.opts.entries()) {
      await client.query(
        `INSERT INTO situation_options
           (situation_id, option_index, option_text, is_correct, consequence, feedback, youtube_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON DUPLICATE KEY UPDATE option_text = VALUES(option_text), is_correct = VALUES(is_correct),
           consequence = VALUES(consequence), feedback = VALUES(feedback)`,
        [s.id, index, option.text, option.good ? 1 : 0, option.consequence, option.feedback, option.youtubeUrl ?? null]
      );
    }
    count += 1;
  }
  return count;
}

// Sincroniza las recomendaciones del seed: las añade o actualiza por id y retira las antiguas que ya no estén en el seed (t1, t2, ..., a01, ...).
// No toca las recomendaciones que se crearon desde el panel con otros identificadores.
async function syncTips(client) {
  const seed = await read('server/seed.json');
  const ids = new Set(seed.tips.map(t => t.id));
  let saved = 0;
  for (const t of seed.tips) {
    await client.query(
      `INSERT INTO tips (id, moment, title, body, image_url) VALUES ($1, $2, $3, $4, $5)
       ON DUPLICATE KEY UPDATE moment = VALUES(moment), title = VALUES(title), body = VALUES(body),
         image_url = CASE WHEN image_url = '' OR image_url LIKE '/DentroUnidad/%' OR image_url LIKE '/AlBajar/%' OR image_url LIKE '/SiOcurreRobo/%'
                         THEN VALUES(image_url) ELSE image_url END`,
      [t.id, t.moment, t.title, t.text, t.img || '']);
    saved += 1;
  }
  const old = (await client.query('SELECT id FROM tips')).rows.map(r => r.id).filter(id => /^(t\d+|[a-d]\d{2})$/.test(id) && !ids.has(id));
  for (const id of old) await client.query('DELETE FROM tips WHERE id = $1', [id]);
  return { guardadas: saved, retiradas: old.length };
}

async function importSeed(client) {
  const seed = await read('server/seed.json');
  const added = { modulos: 0, situaciones: 0, recomendaciones: 0, publicaciones: 0, respuestas: 0 };

  await client.query(
    'INSERT IGNORE INTO site_settings (id, hero_title, hero_text) VALUES (1, $1, $2)',
    [seed.site.heroTitle, seed.site.heroText]
  );
  await client.query('INSERT IGNORE INTO counters (id, answers, reports) VALUES (1, 0, 0)');

  for (const m of seed.modules) {
    added.modulos += (await client.query(
      'INSERT IGNORE INTO modules (id, tag, title, description) VALUES ($1, $2, $3, $4)',
      [m.id, m.tag, m.title, m.desc])).rowCount;
  }

  for (const s of seed.situations) {
    const exists = (await client.query('SELECT id FROM situations WHERE id = $1', [s.id])).rowCount > 0;
    if (exists) continue;
    added.situaciones += await importSituations(client, [s]);
  }

  for (const t of seed.tips) {
    added.recomendaciones += (await client.query(
      'INSERT IGNORE INTO tips (id, moment, title, body, image_url) VALUES ($1, $2, $3, $4, $5)',
      [t.id, t.moment, t.title, t.text, t.img || ''])).rowCount;
  }

  // El foro: las publicaciones del seed conservan su orden y sus fechas.
  for (const [i, p] of (seed.posts || []).entries()) {
    const base = Date.parse(p.date + 'T12:00:00Z');
    const inserted = (await client.query(
      `INSERT IGNORE INTO posts (id, author, route, title, body, posted_on, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [p.id, p.author, p.route, p.title, p.text, p.date, stamp(base - i * 1000)])).rowCount;
    added.publicaciones += inserted;
    for (const [j, r] of (p.replies || []).entries()) {
      added.respuestas += (await client.query(
        `INSERT IGNORE INTO replies (id, post_id, author, body, posted_on, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [r.id, p.id, r.author, r.text, r.date, stamp(Date.parse(r.date + 'T12:00:00Z') + j * 1000)])).rowCount;
    }
  }
  return added;
}

await createDatabase();

// db.mjs lee el entorno al importarse: se importa después de crear la base.
const { pool } = await import('../server/db.mjs');
const client = await pool.connect();

try {
  await client.query('BEGIN');
  if (onlyTips) {
    console.log('✔ Recomendaciones sincronizadas:', await syncTips(client));
  } else if (onlySituations) {
    const { situations } = await read('server/seed-resguardo.json');
    const module = await client.query("SELECT id FROM modules WHERE id = 'm2'");
    if (!module.rowCount) throw new Error('No existe el módulo m2 (Resguardo vulnerable). Ejecuta primero: npm run db:setup');
    console.log('✔ Situaciones de Resguardo vulnerable añadidas/actualizadas:', await importSituations(client, situations));
  } else {
    const added = await importSeed(client);
    console.log('✔ Datos iniciales cargados (solo se añade lo que faltaba):');
    console.table(added);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  console.error('✖ Error durante la carga:', error.message);
  process.exitCode = 1;
} finally {
  await client.release();
}

if (!onlySituations && !onlyTips && !process.exitCode) {
  const { initializeAdmin } = await import('../server/pg-auth.mjs');
  try {
    await initializeAdmin();
    const total = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'");
    console.log('✔ Administradores registrados:', Number(total.rows[0].total));
  } catch (error) {
    console.error('✖ No se pudo crear el administrador:', error.message);
    process.exitCode = 1;
  }
  if (!process.exitCode) console.log('\nListo. Ahora ejecuta: npm run dev   y abre http://localhost:5173\n');
}
await pool.end();
