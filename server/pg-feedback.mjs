// Encuesta general de la plataforma (una respuesta por cuenta).
import { pool } from './db.mjs';

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

const YESNO = ['si', 'tal_vez', 'no'];

const SECTIONS = ['problema', 'modulos', 'recomendaciones', 'comunidad', 'progreso', 'reportar'];

export async function ensureSiteFeedbackSchema() {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS site_feedback (
       respondent  VARCHAR(40)  NOT NULL,
       ease        TINYINT UNSIGNED NOT NULL,
       design      TINYINT UNSIGNED NOT NULL,
       clarity     TINYINT UNSIGNED NULL,
       recommend   VARCHAR(10)  NOT NULL,
       best        VARCHAR(120) NOT NULL,
       comment     VARCHAR(500) NULL,
       has_account TINYINT(1)   NOT NULL DEFAULT 0,
       created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
       updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
       PRIMARY KEY (respondent)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );

  // Si la tabla se creó con la versión anterior de la encuesta, se actualiza (cada paso se ignora si ya está hecho).
  for (const sql of [
    'ALTER TABLE site_feedback ADD COLUMN clarity TINYINT UNSIGNED NULL AFTER design',
    'ALTER TABLE site_feedback MODIFY best VARCHAR(120) NOT NULL'
  ]) {
    try { await pool.query(sql); } catch { /* ya aplicado */ }
  }
}

function rating(value, name) {
  const n = Number(value);

  if (!Number.isInteger(n) || n < 1 || n > 5) {
    fail(`Responde la pregunta: ${name}.`);
  }

  return n;
}

function choice(value, name) {
  if (!YESNO.includes(value)) {
    fail(`Responde la pregunta: ${name}.`);
  }

  return value;
}

// Encuesta general: una respuesta por cuenta (si la reenvía, se actualiza).
export async function saveSiteFeedback(user, body) {
  if (!user?.id) {
    fail('Inicia sesión para dar tu opinión.', 401);
  }

  const respondent = user.id;

  const ease = rating(body.ease, 'facilidad de uso');
  const design = rating(body.design, 'diseño y claridad');
  const recommend = choice(body.recommend, 'recomendarías la plataforma');
  const clarity = rating(body.clarity, 'claridad del problema');
  const picked = Array.isArray(body.best) ? body.best : String(body.best ?? '').split(',');
  const list = [...new Set(picked.map(x => String(x).trim()).filter(Boolean))];

  if (!list.length || list.some(x => !SECTIONS.includes(x))) {
    fail('Elige al menos una sección que te sirvió.');
  }

  const best = SECTIONS.filter(x => list.includes(x)).join(',');

  const comment = String(body.comment ?? '').trim().slice(0, 500) || null;

  await pool.query(
    `INSERT INTO site_feedback (respondent, ease, design, clarity, recommend, best, comment, has_account)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON DUPLICATE KEY UPDATE
       ease = VALUES(ease), design = VALUES(design), clarity = VALUES(clarity), recommend = VALUES(recommend),
       best = VALUES(best), comment = VALUES(comment), has_account = VALUES(has_account),
       updated_at = NOW()`,
    [respondent, ease, design, clarity, recommend, best, comment, 1]
  );
}

export async function siteFeedbackSummary() {
  const rows = (await pool.query(
    `SELECT ease, design, clarity, recommend, best, comment, has_account, updated_at
     FROM site_feedback ORDER BY updated_at DESC`
  )).rows;

  if (!rows.length) {
    return null;
  }

  const out = {
    count: rows.length,
    withAccount: 0,
    avg: { ease: 0, design: 0, clarity: 0 },
    recommend: { si: 0, tal_vez: 0, no: 0 },
    best: Object.fromEntries(SECTIONS.map(k => [k, 0])),
    comments: []
  };

  let clarityN = 0;

  for (const r of rows) {
    out.avg.ease += Number(r.ease);
    out.avg.design += Number(r.design);

    if (r.clarity !== null && r.clarity !== undefined) {
      out.avg.clarity += Number(r.clarity);
      clarityN += 1;
    }

    out.recommend[r.recommend] = (out.recommend[r.recommend] ?? 0) + 1;

    // Respuestas antiguas guardaban 'foro': ahora la sección se llama Comunidad.
    for (const k of String(r.best).split(',')) {
      const key = k === 'foro' ? 'comunidad' : k;
      out.best[key] = (out.best[key] ?? 0) + 1;
    }
    out.withAccount += Number(r.has_account) ? 1 : 0;

    if (r.comment) {
      out.comments.push({ text: r.comment, date: String(r.updated_at).slice(0, 10) });
    }
  }

  out.avg.ease /= rows.length;
  out.avg.design /= rows.length;
  out.avg.clarity = clarityN ? out.avg.clarity / clarityN : 0;
  return out;
}

// CSV de la encuesta general (anónimo): una fila por persona, con una columna 1/0 por sección para graficar o filtrar fácil.
export async function siteFeedbackCsv() {
  const rows = (await pool.query(
    `SELECT ease, design, clarity, recommend, best, comment, has_account, created_at, updated_at
     FROM site_feedback ORDER BY created_at, updated_at`
  )).rows;

  // Comillas dobles y neutralización de fórmulas para que Excel no ejecute texto.
  const cell = (v) => {
    let t = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };
  const day = (v) => (v instanceof Date ? v.toISOString().replace('T', ' ').slice(0, 19) : String(v ?? ''));
  const names = { problema: 'El problema', modulos: 'Módulos', recomendaciones: 'Recomendaciones', comunidad: 'Comunidad', progreso: 'Mi progreso', reportar: 'Reportar' };
  const label = { si: 'Sí', tal_vez: 'Tal vez', no: 'No' };

  const head = [
    'fecha', 'facilidad_1a5', 'diseno_1a5', 'claridad_prevenir_1a5', 'recomendaria',
    ...SECTIONS.map(k => 'sirvio_' + k), 'secciones_que_sirvieron', 'comentario', 'con_cuenta'
  ];
  const lines = [head.map(cell).join(',')];

  for (const r of rows) {
    const picked = String(r.best).split(',').map(k => (k === 'foro' ? 'comunidad' : k));
    lines.push([
      day(r.created_at),
      Number(r.ease),
      Number(r.design),
      r.clarity === null || r.clarity === undefined ? '' : Number(r.clarity),
      label[r.recommend] ?? r.recommend,
      ...SECTIONS.map(k => (picked.includes(k) ? 1 : 0)),
      picked.map(k => names[k] ?? k).join('; '),
      r.comment ?? '',
      Number(r.has_account) ? 'sí' : 'no'
    ].map(cell).join(','));
  }

  // BOM para que Excel abra bien los acentos.
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
