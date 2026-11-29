
import { createHash } from 'node:crypto';
import { pool } from './db.mjs';

export function contentVersion(content) {
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

export async function loadEducationalContent(db = pool) {
  const siteResult = await db.query('SELECT * FROM site_settings WHERE id = 1');
  const modulesResult = await db.query('SELECT * FROM modules ORDER BY id');
  const situationsResult = await db.query(
    'SELECT * FROM situations ORDER BY id'
  );
  const optionsResult = await db.query(
    'SELECT * FROM situation_options ORDER BY situation_id, option_index'
  );
  const optionsBySituation = new Map();
  for (const o of optionsResult.rows) {
    if (!optionsBySituation.has(o.situation_id)) {
      optionsBySituation.set(o.situation_id, []);
    }
    optionsBySituation.get(o.situation_id).push(o);
  }
  const tipsResult = await db.query('SELECT * FROM tips ORDER BY id');

  const siteRow = siteResult.rows[0];

  if (!siteRow) {
    throw new Error(
      'No se encontró la configuración inicial en la base de datos.'
    );
  }

  const site = {
    heroTitle: siteRow.hero_title,
    heroText: siteRow.hero_text
  };

  const modules = modulesResult.rows.map(m => ({
    id: m.id,
    tag: m.tag,
    title: m.title,
    desc: m.description
  }));

  const situations = situationsResult.rows.map(s => ({
    id: s.id,
    moduleId: s.module_id,
    where: s.location,
    img: s.image_url,
    q: s.question,
    youtubeUrl: s.youtube_url ?? null,
    opts: (optionsBySituation.get(s.id) ?? [])
      .map(o => ({
        text: o.option_text,
        good: o.is_correct,
        consequence: o.consequence,
        feedback: o.feedback,
        youtubeUrl: o.youtube_url ?? null
      }))
  }));

  const tips = tipsResult.rows.map(t => ({
    id: t.id,
    moment: t.moment,
    title: t.title,
    text: t.body,
    img: t.image_url
  }));

  return { site, modules, situations, tips };
}
