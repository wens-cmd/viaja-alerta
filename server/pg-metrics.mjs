
import { pool } from './db.mjs';
import { siteFeedbackSummary } from './pg-feedback.mjs';

// Secciones válidas de Viaja Alerta
const validPages = new Set([
  'inicio',
  'problema',
  'datos',
  'recomendaciones',
  'foro',
  'modulos',
  'progreso',
  'reportar',
  'cuenta',
  'admin'
]);

// Registrar una visita
export async function viewPage(page) {
  if (typeof page !== 'string' || !validPages.has(page)) {
    return;
  }

  await pool.query(
    `INSERT INTO page_views (page, views)
     VALUES ($1, 1)
     ON DUPLICATE KEY UPDATE views = views + 1`,
    [page]
  );
}

// Si la tabla answer_log viene de una versión anterior, le agrega la columna "attempt" (número de intento).
export async function ensureAnswerLogSchema() {
  const col = await pool.query("SHOW COLUMNS FROM answer_log LIKE 'attempt'");

  if (col.rowCount === 0) {
    await pool.query(
      'ALTER TABLE answer_log ADD COLUMN attempt TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER is_correct'
    );
    console.log('[BD] Se agregó la columna attempt a answer_log.');
  }
}

// Recuperar las estadísticas generales
export async function getMetrics() {
  const [viewsResult, countersResult, bySit, byOpt, second, people, students] = await Promise.all([
    pool.query(
      'SELECT page, views FROM page_views ORDER BY page'
    ),
    pool.query(
      'SELECT answers, reports FROM counters WHERE id = 1'
    ),
    // Primer intento: total y seguras por situación
    pool.query(
      `SELECT situation_id,
              COUNT(*) AS total,
              SUM(is_correct) AS safe
       FROM answer_log
       WHERE user_id IS NOT NULL AND attempt = 1
       GROUP BY situation_id`
    ),
    // Primer intento: cuántas veces se eligió cada opción
    pool.query(
      `SELECT situation_id, option_index, COUNT(*) AS n
       FROM answer_log
       WHERE user_id IS NOT NULL AND attempt = 1
       GROUP BY situation_id, option_index`
    ),
    // Segundo intento: total y seguras por situación
    pool.query(
      `SELECT situation_id,
              COUNT(*) AS total,
              SUM(is_correct) AS safe
       FROM answer_log
       WHERE user_id IS NOT NULL AND attempt = 2
       GROUP BY situation_id`
    ),
    pool.query(
      `SELECT COUNT(DISTINCT user_id) AS registered
       FROM answer_log
       WHERE user_id IS NOT NULL AND attempt = 1`
    ),
    // Detalle por alumno (1.º y 2.º intento de cada situación)
    pool.query(
      `SELECT l.user_id, u.name, l.situation_id, l.attempt, l.option_index, l.is_correct
       FROM answer_log l
       JOIN users u ON u.id = l.user_id
       WHERE l.attempt <= 2
       ORDER BY u.name, l.id`
    )
  ]);

  const views = {};

  for (const row of viewsResult.rows) {
    views[row.page] = Number(row.views);
  }

  const counters = countersResult.rows[0];

  if (!counters) {
    throw new Error(
      'No se encontró el registro de contadores en la base de datos.'
    );
  }

  // Decisiones por situación: primer intento (total, seguras, veces que se eligió cada opción) y segundo intento
  const decisions = {};

  for (const row of bySit.rows) {
    decisions[row.situation_id] = {
      total: Number(row.total),
      safe: Number(row.safe),
      options: {},
      second: { total: 0, safe: 0 }
    };
  }

  for (const row of byOpt.rows) {
    if (decisions[row.situation_id]) {
      decisions[row.situation_id].options[row.option_index] = Number(row.n);
    }
  }

  for (const row of second.rows) {
    if (decisions[row.situation_id]) {
      decisions[row.situation_id].second = {
        total: Number(row.total),
        safe: Number(row.safe)
      };
    }
  }

  // Resultados por alumno: { alumno, resultados: { situación: { first, second } } }
  const byStudent = new Map();

  for (const row of students.rows) {
    if (!byStudent.has(row.user_id)) {
      byStudent.set(row.user_id, { id: row.user_id, name: row.name, results: {} });
    }

    const student = byStudent.get(row.user_id);
    const entry = (student.results[row.situation_id] ??= { first: null, second: null });
    const value = { option: Number(row.option_index), ok: Boolean(row.is_correct) };

    if (Number(row.attempt) === 1) {
      entry.first = value;
    } else {
      entry.second = value;
    }
  }

  return {
    views,
    answers: Number(counters.answers),
    reports: Number(counters.reports),
    decisions,
    siteFeedback: await siteFeedbackSummary(),
    students: [...byStudent.values()],
    people: {
      registered: Number(people.rows[0]?.registered ?? 0)
    }
  };
}

// Borrar todas las métricas (decisiones de los alumnos, contador de respuestas y vistas de página).
// No toca usuarios, progreso, foro ni reportes.
export async function clearMetrics() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM answer_log');
    await client.query('DELETE FROM page_views');
    await client.query('DELETE FROM site_feedback');
    await client.query('UPDATE counters SET answers = 0, reports = 0 WHERE id = 1');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// CSV con todas las respuestas registradas (1.º y 2.º intento), una fila por respuesta.
export async function answersCsv() {
  const { rows } = await pool.query(
    `SELECT u.name, u.email, l.situation_id, s.module_id, l.option_index,
            o.option_text, l.is_correct, l.attempt, l.created_at
     FROM answer_log l
     JOIN users u ON u.id = l.user_id
     LEFT JOIN situations s ON s.id = l.situation_id
     LEFT JOIN situation_options o
            ON o.situation_id = l.situation_id AND o.option_index = l.option_index
     WHERE l.user_id IS NOT NULL AND l.attempt <= 2
     ORDER BY u.name, l.situation_id, l.attempt, l.id`
  );

  // Comillas dobles y neutralización de fórmulas para que Excel no ejecute texto.
  const cell = (v) => {
    let t = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };

  const head = ['alumno', 'correo', 'modulo', 'situacion', 'intento', 'opcion_elegida_n', 'opcion_elegida_texto', 'resultado', 'fecha'];
  const lines = [head.map(cell).join(',')];

  for (const r of rows) {
    lines.push([
      r.name, r.email, r.module_id, r.situation_id, Number(r.attempt),
      Number(r.option_index) + 1, r.option_text,
      Number(r.is_correct) ? 'segura' : 'descuido',
      r.created_at instanceof Date ? r.created_at.toISOString().replace('T', ' ').slice(0, 19) : r.created_at
    ].map(cell).join(','));
  }

  // BOM para que Excel abra bien los acentos.
  return '﻿' + lines.join('\r\n') + '\r\n';
}
