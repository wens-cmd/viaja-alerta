
import crypto from 'node:crypto';
import { pool, isForeignKey } from './db.mjs';

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function required(value, name, min, max) {
  if (typeof value !== 'string') {
    fail(`Campo inválido: ${name}`);
  }

  const text = value.trim();

  if (text.length < min || text.length > max) {
    fail(`Campo inválido: ${name}`);
  }

  return text;
}

function authorName(data, user) {
  return data?.anonymous || !user
    ? 'Anónimo'
    : user.name;
}

function mapReply(row) {
  return {
    id: row.id,
    author: row.author,
    text: row.body,
    date: row.date
  };
}

// Recuperar el foro con todas sus respuestas
export async function getPosts() {
  const postsResult = await pool.query(`
    SELECT
      id, author, route, title, body,
      DATE_FORMAT(posted_on, '%Y-%m-%d') AS date
    FROM posts
    ORDER BY created_at DESC, id DESC
  `);

  const repliesResult = await pool.query(`
    SELECT
      id, post_id, author, body,
      DATE_FORMAT(posted_on, '%Y-%m-%d') AS date
    FROM replies
    ORDER BY created_at, id
  `);

  const repliesByPost = new Map();

  for (const row of repliesResult.rows) {
    if (!repliesByPost.has(row.post_id)) {
      repliesByPost.set(row.post_id, []);
    }

    repliesByPost.get(row.post_id).push(mapReply(row));
  }

  return postsResult.rows.map(row => ({
    id: row.id,
    author: row.author,
    route: row.route,
    title: row.title,
    text: row.body,
    date: row.date,
    replies: repliesByPost.get(row.id) ?? []
  }));
}

// Crear una publicación
export async function createPost(data, user) {
  if (!data || typeof data !== 'object') {
    fail('Datos inválidos.');
  }

  const post = {
    id: crypto.randomUUID(),
    author: authorName(data, user),
    route: required(data.route, 'ruta', 2, 90),
    title: required(data.title, 'título', 4, 150),
    text: required(data.text, 'publicación', 8, 2000)
  };

  await pool.query(
    `INSERT INTO posts
       (id, author, route, title, body, posted_on)
     VALUES ($1, $2, $3, $4, $5, CURRENT_DATE)`,
    [
      post.id,
      post.author,
      post.route,
      post.title,
      post.text
    ]
  );

  const saved = await pool.query(
    `SELECT DATE_FORMAT(posted_on, '%Y-%m-%d') AS date
     FROM posts WHERE id = $1`,
    [post.id]
  );

  return {
    ...post,
    date: saved.rows[0].date,
    replies: []
  };
}

// Responder a una publicación
export async function createReply(postId, data, user) {
  if (!data || typeof data !== 'object') {
    fail('Datos inválidos.');
  }

  const text = required(data.text, 'respuesta', 2, 1000);

  const existing = await pool.query(
    'SELECT id FROM posts WHERE id = $1',
    [postId]
  );

  if (existing.rowCount === 0) {
    fail('Publicación no encontrada.', 404);
  }

  const reply = {
    id: crypto.randomUUID(),
    author: authorName(data, user),
    text
  };

  try {
    await pool.query(
      `INSERT INTO replies
         (id, post_id, author, body, posted_on)
       VALUES ($1, $2, $3, $4, CURRENT_DATE)`,
      [reply.id, postId, reply.author, reply.text]
    );

    const saved = await pool.query(
      `SELECT id, author, body,
              DATE_FORMAT(posted_on, '%Y-%m-%d') AS date
       FROM replies WHERE id = $1`,
      [reply.id]
    );

    return mapReply(saved.rows[0]);
  } catch (error) {
    // Una publicación puede eliminarse entre la consulta
    // de existencia y la inserción de la respuesta.
    if (isForeignKey(error)) {
      fail('Publicación no encontrada.', 404);
    }

    throw error;
  }
}

// Eliminar una publicación: solo administradores
export async function deletePost(postId, user) {
  if (user?.role !== 'admin') {
    fail('Acceso restringido a administración.', 403);
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Bloquear la publicación durante su eliminación.
    const existing = await client.query(
      'SELECT id FROM posts WHERE id = $1 FOR UPDATE',
      [postId]
    );

    if (existing.rowCount === 0) {
      fail('Publicación no encontrada.', 404);
    }

    // Eliminamos primero las respuestas para no depender
    // de que la FK tenga ON DELETE CASCADE.
    await client.query(
      'DELETE FROM replies WHERE post_id = $1',
      [postId]
    );

    await client.query(
      'DELETE FROM posts WHERE id = $1',
      [postId]
    );

    await client.query('COMMIT');

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Eliminar una respuesta: solo administradores
export async function deleteReply(postId, replyId, user) {
  if (user?.role !== 'admin') {
    fail('Acceso restringido a administración.', 403);
  }

  const result = await pool.query(
    'DELETE FROM replies WHERE id = $1 AND post_id = $2',
    [replyId, postId]
  );

  if (result.rowCount === 0) {
    fail('Respuesta no encontrada.', 404);
  }
}
