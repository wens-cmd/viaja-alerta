
import { pool } from './db.mjs';

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

// Recuperar el progreso de un alumno
export async function getProgress(user) {
  if (!user?.id) {
    return {};
  }

  const result = await pool.query(
    `SELECT situation_id, is_correct
     FROM user_progress
     WHERE user_id = $1`,
    [user.id]
  );

  return Object.fromEntries(
    result.rows.map(row => [
      row.situation_id,
      row.is_correct
    ])
  );
}

// Guardar una respuesta del cuestionario.
// Las simulaciones requieren cuenta. El progreso (user_progress) se actualiza siempre, pero para
// las métricas (answer_log) se guardan el primer y el segundo intento de cada alumno en cada situación:
// los porcentajes principales usan el primero; el segundo sirve para ver si aprendieron.
export async function choose(user, situationId, choiceIndex) {
  if (!user?.id) {
    fail('Inicia sesión para hacer las simulaciones.', 401);
  }

  if (
    typeof situationId !== 'string' ||
    situationId.length > 70 ||
    !Number.isInteger(choiceIndex) ||
    choiceIndex < 0
  ) {
    fail('Opción inválida.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const situation = await client.query(
      'SELECT id FROM situations WHERE id = $1',
      [situationId]
    );

    if (situation.rowCount === 0) {
      fail('Situación no encontrada.', 404);
    }

    const option = await client.query(
      `SELECT is_correct
       FROM situation_options
       WHERE situation_id = $1
         AND option_index = $2`,
      [situationId, choiceIndex]
    );

    if (option.rowCount === 0) {
      fail('Opción inválida.');
    }

    const correct = option.rows[0].is_correct;

    await client.query(
      `INSERT INTO user_progress (
         user_id, situation_id, is_correct
       )
       VALUES ($1, $2, $3)
       ON DUPLICATE KEY UPDATE
         is_correct = VALUES(is_correct),
         updated_at = NOW()`,
      [user.id, situationId, correct]
    );

    // Número de intento de este alumno en esta situación. Solo se registran el 1.º y el 2.º
    // (el primero mide cómo llegan; el segundo, si aprendieron). Más repeticiones no se cuentan.
    const previous = await client.query(
      `SELECT COUNT(*) AS n
       FROM answer_log
       WHERE user_id = $1
         AND situation_id = $2`,
      [user.id, situationId]
    );

    const attempt = Number(previous.rows[0]?.n ?? 0) + 1;

    if (attempt <= 2) {
      await client.query(
        `INSERT INTO answer_log (
           situation_id, option_index, is_correct, attempt, user_id
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [situationId, choiceIndex, correct, attempt, user.id]
      );
    }

    // El contador general cuenta solo primeros intentos
    if (attempt === 1) {
      await client.query(
        `UPDATE counters
         SET answers = answers + 1
         WHERE id = 1`
      );
    }

    await client.query('COMMIT');

    return correct;

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Eliminar el progreso de un alumno (todo, o solo el de un módulo si se indica moduleId)
export async function resetProgress(user, moduleId) {
  if (!user?.id) {
    fail('Inicia sesión para borrar el progreso.', 401);
  }

  if (typeof moduleId === 'string' && moduleId) {
    await pool.query(
      `DELETE FROM user_progress
       WHERE user_id = $1
         AND situation_id IN (SELECT id FROM situations WHERE module_id = $2)`,
      [user.id, moduleId]
    );
    return;
  }

  await pool.query(
    'DELETE FROM user_progress WHERE user_id = $1',
    [user.id]
  );
}
