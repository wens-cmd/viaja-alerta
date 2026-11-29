-- Viaja Alerta · esquema para MySQL / MariaDB (XAMPP)
-- Se ejecuta con:  npm run db:setup   (crea la base y las tablas si no existen)
-- Motor InnoDB, utf8mb4. No usa funciones exclusivas de MySQL 8, así que funciona con MariaDB de XAMPP.

CREATE TABLE IF NOT EXISTS site_settings (
  id          TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  hero_title  VARCHAR(220)  NOT NULL,
  hero_text   VARCHAR(1000) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS modules (
  id          VARCHAR(70)  NOT NULL PRIMARY KEY,
  tag         VARCHAR(70)  NOT NULL,
  title       VARCHAR(140) NOT NULL,
  description VARCHAR(500) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS situations (
  id          VARCHAR(70)  NOT NULL PRIMARY KEY,
  module_id   VARCHAR(70)  NOT NULL,
  location    VARCHAR(150) NOT NULL,
  image_url   VARCHAR(2000) NOT NULL DEFAULT '',
  question    VARCHAR(700) NOT NULL,
  youtube_url VARCHAR(300) NULL,
  KEY idx_situations_module (module_id),
  CONSTRAINT fk_situations_module FOREIGN KEY (module_id) REFERENCES modules (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS situation_options (
  situation_id VARCHAR(70)  NOT NULL,
  option_index SMALLINT UNSIGNED NOT NULL,
  option_text  VARCHAR(600) NOT NULL,
  is_correct   TINYINT(1)   NOT NULL DEFAULT 0,
  consequence  VARCHAR(2000) NOT NULL,
  feedback     VARCHAR(2000) NOT NULL,
  youtube_url  VARCHAR(300) NULL,
  PRIMARY KEY (situation_id, option_index),
  CONSTRAINT fk_options_situation FOREIGN KEY (situation_id) REFERENCES situations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tips (
  id        VARCHAR(70)  NOT NULL PRIMARY KEY,
  moment    VARCHAR(100) NOT NULL,
  title     VARCHAR(150) NOT NULL,
  body      VARCHAR(1000) NOT NULL,
  image_url VARCHAR(2000) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id            CHAR(36)     NOT NULL PRIMARY KEY,
  name          VARCHAR(80)  NOT NULL,
  email         VARCHAR(200) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(10)  NOT NULL DEFAULT 'alumno',
  created_on    DATE         NOT NULL,
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64)  NOT NULL PRIMARY KEY,
  user_id    CHAR(36)  NOT NULL,
  expires_at DATETIME  NOT NULL,
  KEY idx_sessions_user (user_id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash CHAR(64)  NOT NULL PRIMARY KEY,
  user_id    CHAR(36)  NOT NULL,
  expires_at DATETIME  NOT NULL,
  KEY idx_resets_user (user_id),
  CONSTRAINT fk_resets_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS posts (
  id         CHAR(36)     NOT NULL PRIMARY KEY,
  author     VARCHAR(80)  NOT NULL,
  route      VARCHAR(90)  NOT NULL,
  title      VARCHAR(150) NOT NULL,
  body       VARCHAR(2000) NOT NULL,
  posted_on  DATE         NOT NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_posts_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS replies (
  id         CHAR(36)     NOT NULL PRIMARY KEY,
  post_id    CHAR(36)     NOT NULL,
  author     VARCHAR(80)  NOT NULL,
  body       VARCHAR(1000) NOT NULL,
  posted_on  DATE         NOT NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_replies_post (post_id, created_at),
  CONSTRAINT fk_replies_post FOREIGN KEY (post_id) REFERENCES posts (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reports (
  id             CHAR(36)     NOT NULL PRIMARY KEY,
  route          VARCHAR(120) NOT NULL,
  reported_time  VARCHAR(100) NOT NULL,
  tactic         VARCHAR(120) NOT NULL,
  story          VARCHAR(2000) NOT NULL,
  reported_on    DATE         NOT NULL,
  status         VARCHAR(12)  NOT NULL DEFAULT 'nuevo',
  evidence       LONGTEXT     NULL,
  published_at   DATETIME(3)  NULL,
  public_post_id CHAR(36)     NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_reports_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_progress (
  user_id      CHAR(36)    NOT NULL,
  situation_id VARCHAR(70) NOT NULL,
  is_correct   TINYINT(1)  NOT NULL,
  updated_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, situation_id),
  CONSTRAINT fk_progress_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_situation FOREIGN KEY (situation_id) REFERENCES situations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS counters (
  id      TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  answers INT UNSIGNED NOT NULL DEFAULT 0,
  reports INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS page_views (
  page  VARCHAR(40) NOT NULL PRIMARY KEY,
  views INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Registro de cada decisión tomada en las simulaciones (alumnos registrados y visitantes anónimos).
-- user_id es NULL en visitantes; visitor es un identificador aleatorio del navegador (sin datos personales).
CREATE TABLE IF NOT EXISTS answer_log (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  situation_id VARCHAR(70)  NOT NULL,
  option_index SMALLINT UNSIGNED NOT NULL,
  is_correct   TINYINT(1)   NOT NULL,
  attempt      TINYINT UNSIGNED NOT NULL DEFAULT 1,
  user_id      CHAR(36)     NULL,
  visitor      VARCHAR(64)  NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_answer_log_situation (situation_id),
  KEY idx_answer_log_visitor (visitor)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Encuesta general de la plataforma (alumnos con sesión o visitantes; una respuesta por persona/navegador)
CREATE TABLE IF NOT EXISTS site_feedback (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
