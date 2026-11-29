// Conexión a MySQL / MariaDB (XAMPP).
//
// Expone la misma interfaz mínima que usaba la versión PostgreSQL:
//   pool.query(sql, params)  y  const c = await pool.connect(); c.query(...); c.release()
// Los resultados tienen la forma { rows, rowCount }.
// Las consultas pueden usar marcadores $1, $2... (se convierten a ?).
import mysql from 'mysql2/promise';

const cfg = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'viaja_alerta'
};

export const dbConfig = cfg;

const rawPool = mysql.createPool({
  ...cfg,
  waitForConnections: true,
  connectionLimit: 8,
  connectTimeout: 10000,
  charset: 'UTF8MB4_GENERAL_CI',
  // Fechas como texto 'YYYY-MM-DD' / 'YYYY-MM-DD HH:MM:SS' (sin conversiones de zona horaria).
  dateStrings: true,
  // affectedRows = filas encontradas (como rowCount de PostgreSQL), aunque el valor no cambie.
  flags: ['+FOUND_ROWS'],
  // TINYINT(1) -> true / false
  typeCast(field, next) {
    if (field.type === 'TINY' && field.length === 1) {
      const value = field.string();
      return value === null ? null : value === '1';
    }
    return next();
  }
});

// Toda la aplicación trabaja en UTC (sesiones, vencimientos, fechas de publicación).
rawPool.pool.on('connection', connection => {
  connection.query("SET time_zone = '+00:00'");
});

// "$1" -> "?" respetando el orden y la repetición de parámetros.
function toMysql(sql, params = []) {
  const values = [];
  const text = sql.replace(/\$(\d+)/g, (_, n) => {
    values.push(params[Number(n) - 1]);
    return '?';
  });
  return [text, values.length ? values : params];
}

function shape(result) {
  const [data] = result;
  if (Array.isArray(data)) {
    return { rows: data, rowCount: data.length };
  }
  return { rows: [], rowCount: data?.affectedRows ?? 0, insertId: data?.insertId };
}

async function run(executor, sql, params) {
  const [text, values] = toMysql(sql, params);
  return shape(await executor.query(text, values));
}

export const pool = {
  query: (sql, params) => run(rawPool, sql, params),

  async connect() {
    const connection = await rawPool.getConnection();
    // MariaDB (XAMPP) no tiene RELEASE_ALL_LOCKS(): se libera cada candado por su nombre.
    const locks = [];
    const releaseLocks = async () => {
      while (locks.length) {
        await connection.query('SELECT RELEASE_LOCK(?)', [locks.pop()]);
      }
    };

    return {
      async query(sql, params) {
        const result = await run(connection, sql, params);
        // Al cerrar la transacción se liberan los candados de aplicación.
        if (locks.length > 0 && /^\s*(COMMIT|ROLLBACK)\b/i.test(sql)) {
          await releaseLocks();
        }
        return result;
      },
      // Equivalente de pg_advisory_xact_lock: bloquea hasta COMMIT/ROLLBACK.
      async lock(name) {
        const lockName = `viaja:${name}`;
        const [rows] = await connection.query('SELECT GET_LOCK(?, 15) AS ok', [lockName]);
        if (Number(rows[0]?.ok) !== 1) {
          const error = new Error('El sistema está ocupado. Inténtalo de nuevo.');
          error.status = 503;
          throw error;
        }
        locks.push(lockName);
      },
      async release() {
        try {
          await releaseLocks();
        } catch {
          // Si la conexión falló, MySQL libera los candados al cerrarla.
        } finally {
          connection.release();
        }
      }
    };
  },

  end: () => rawPool.end()
};

export async function testConnection() {
  const result = await pool.query('SELECT DATABASE() AS db, VERSION() AS version');
  console.log(`[MySQL] Conectado a ${result.rows[0].db} (${result.rows[0].version})`);
}

// Errores de MySQL equivalentes a los códigos de PostgreSQL usados antes.
export const isDuplicate = error => error?.code === 'ER_DUP_ENTRY' || error?.errno === 1062;
export const isForeignKey = error =>
  ['ER_NO_REFERENCED_ROW_2', 'ER_NO_REFERENCED_ROW', 'ER_ROW_IS_REFERENCED_2'].includes(error?.code) ||
  [1451, 1452].includes(error?.errno);