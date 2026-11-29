
import { useState } from 'react'
import { youtubeEmbedUrl } from '../shared/youtube.mjs'
import { PageHead } from './ui'
import { P } from './data'

import {
  MOMENTS,
  currentUser,
  uid,
  adminUpdate as update,
  flushAdminSave,
  useAdminSaveState,
  deleteUser,
  deleteModule,
  deleteSituation,
  deleteTip,
  deleteReport,
  publishReport,
  clearMetrics,
  errorNotice,
  useDB
} from './store'

import type { Module, Situation, Tip } from './store'

const inp =
  'w-full rounded-lg border border-rule bg-white px-3 py-2 text-sm'

const btn =
  'rounded-full px-4 py-1.5 text-sm font-semibold'

const del =
  `${btn} border border-rule text-alert hover:border-alert`

const TABS = [
  'Usuarios',
  'Módulos',
  'Situaciones',
  'Recomendaciones',
  'Reportes',
  'Métricas',
  'Contenido'
] as const

// ============================================================
// Panel principal de administración
// ============================================================

export function Admin() {
  const d = useDB()
  const user = currentUser(d)
  const saveState = useAdminSaveState()

  const [tab, setTab] = useState<
    (typeof TABS)[number]
  >('Usuarios')

  if (user?.role !== 'admin') {
    return (
      <section className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="font-display text-5xl font-semibold text-night">
          Acceso restringido
        </h1>

        <p className="mt-4 text-mute">
          Esta sección es solo para administradores.
        </p>

        <a
          href="#cuenta"
          className="mt-6 inline-block rounded-full bg-night px-7 py-3 font-bold text-signal"
        >
          Iniciar sesión
        </a>

        <p className="mt-6 text-xs text-mute">
          Un administrador debe habilitar tu cuenta para
          acceder al panel.
        </p>
      </section>
    )
  }

  const newReports = d.reports.filter(
    r => r.status === 'nuevo'
  ).length

  return (
    <>
      <PageHead
        label="Administración"
        title="Panel de"
        em="gestión"
        img={P.workshop}
        text="Administra usuarios, módulos, situaciones, recomendaciones y reportes. Los cambios se reflejan al instante en el sitio."
      />

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
        >
          {TABS.map(t => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={
                `rounded-full border px-5 py-2 text-sm font-semibold ${
                  tab === t
                    ? 'border-night bg-night text-signal'
                    : 'border-rule hover:border-night'
                }`
              }
            >
              {t}

              {t === 'Reportes' && newReports > 0 && (
                <span className="ml-2 rounded-full bg-alert px-2 py-0.5 text-xs text-white">
                  {newReports}
                </span>
              )}
            </button>
          ))}
        </div>

        <div role="status" aria-live="polite" className="mt-4 text-sm text-mute">
          {{ idle: '', pending: 'Cambios pendientes', saving: 'Guardando…', saved: 'Cambios guardados', error: 'Cambios sin guardar' }[saveState]}
          {saveState === 'error' && <>
            <button className="ml-3 underline" onClick={() => void flushAdminSave().catch(errorNotice)}>Reintentar guardado</button>
            <button className="ml-3 underline" onClick={() => window.location.reload()}>Volver a cargar desde el servidor</button>
          </>}
        </div>
        <div className="mt-8">
          {tab === 'Usuarios' && <Users />}
          {tab === 'Módulos' && <Modules />}
          {tab === 'Situaciones' && <Situations />}
          {tab === 'Recomendaciones' && <Tips />}
          {tab === 'Reportes' && <Reports />}
          {tab === 'Contenido' && <Content />}
          {tab === 'Métricas' && <Metrics />}
        </div>
      </section>
    </>
  )
}

// ============================================================
// Gestión de usuarios
// ============================================================

function Users() {
  const d = useDB()

  return (
    <div className="overflow-x-auto rounded-2xl border border-rule">
      <table className="w-full text-left text-sm">
        <thead className="bg-bone text-mute">
          <tr>
            {['Nombre', 'Correo', 'Alta', 'Rol', ''].map(
              h => (
                <th
                  key={h}
                  className="px-4 py-3 font-semibold"
                >
                  {h}
                </th>
              )
            )}
          </tr>
        </thead>

        <tbody className="divide-y divide-rule">
          {d.users.map(u => (
            <tr key={u.id}>
              <td className="px-4 py-3 font-semibold">
                {u.name}
              </td>

              <td className="px-4 py-3">
                {u.email}
              </td>

              <td className="px-4 py-3">
                {u.created}
              </td>

              <td className="px-4 py-3">
                <select
                  value={u.role}
                  disabled={u.id === d.session}
                  className={inp + ' !w-auto'}
                  onChange={e => update(x => {
                    x.users.find(
                      y => y.id === u.id
                    )!.role = e.target.value as
                      'alumno' | 'admin'
                  })}
                >
                  <option value="alumno">
                    Alumno
                  </option>

                  <option value="admin">
                    Administrador
                  </option>
                </select>
              </td>

              <td className="px-4 py-3 text-right">
                {u.id !== d.session && (
                  <button
                    className={del}
                    onClick={() => {
                      if (
                        !confirm(
                          `¿Eliminar permanentemente a ${u.name}?`
                        )
                      ) {
                        return
                      }

                      void deleteUser(u.id).catch(
                        errorNotice
                      )
                    }}
                  >
                    Eliminar
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ============================================================
// Gestión de módulos
// ============================================================

function Modules() {
  const d = useDB()

  const set = (
    id: string,
    k: keyof Module,
    v: string
  ) => update(x => {
    (x.modules.find(
      m => m.id === id
    )![k] as string) = v
  })

  return (
    <div className="space-y-4">
      {d.modules.map(m => (
        <div
          key={m.id}
          className="grid gap-3 rounded-2xl bg-bone p-5 min-[900px]:grid-cols-[10rem_1fr_2fr_auto]"
        >
          <input
            className={inp}
            value={m.tag}
            onChange={e =>
              set(m.id, 'tag', e.target.value)
            }
            aria-label="Etiqueta"
          />

          <input
            className={inp}
            value={m.title}
            onChange={e =>
              set(m.id, 'title', e.target.value)
            }
            aria-label="Título"
          />

          <input
            className={inp}
            value={m.desc}
            onChange={e =>
              set(m.id, 'desc', e.target.value)
            }
            aria-label="Descripción"
          />

          <button
            className={del}
            onClick={() => {
              if (
                !confirm(
                  `¿Eliminar "${m.title}" y todas sus situaciones? Se perderá el progreso asociado de los alumnos.`
                )
              ) {
                return
              }

              void deleteModule(m.id).catch(
                errorNotice
              )
            }}
          >
            Eliminar
          </button>
        </div>
      ))}

      <button
        className={`${btn} bg-night text-signal`}
        onClick={() => update(x => {
          x.modules.push({
            id: uid(),
            tag: 'Nuevo',
            title: 'Nuevo módulo',
            desc: 'Descripción del módulo.'
          })
        })}
      >
        + Añadir módulo
      </button>
    </div>
  )
}

// ============================================================
// Gestión de situaciones educativas
// ============================================================

function Situations() {
  const d = useDB()

  const [mid, setMid] = useState(
    d.modules[0]?.id ?? ''
  )

  const selectedModule = d.modules.some(
    m => m.id === mid
  )
    ? mid
    : (d.modules[0]?.id ?? '')

  const list = d.situations.filter(
    s => s.moduleId === selectedModule
  )

  const edit = (
    id: string,
    fn: (s: Situation) => void
  ) => update(x => {
    fn(
      x.situations.find(
        s => s.id === id
      )!
    )
  })

  return (
    <div>
      <select
        value={selectedModule}
        onChange={e => setMid(e.target.value)}
        className={inp + ' !w-auto'}
      >
        {d.modules.map(m => (
          <option key={m.id} value={m.id}>
            {m.title}
          </option>
        ))}
      </select>

      <div className="mt-5 space-y-5">
        {list.map(s => (
          <div
            key={s.id}
            className="rounded-2xl bg-bone p-5"
          >
            <div className="grid gap-3 min-[900px]:grid-cols-[14rem_1fr]">
              <input
                className={inp}
                value={s.where}
                onChange={e => edit(s.id, z => {
                  z.where = e.target.value
                })}
                aria-label="Lugar"
              />

              <input
                className={inp}
                value={s.q}
                onChange={e => edit(s.id, z => {
                  z.q = e.target.value
                })}
                aria-label="Pregunta"
              />
            </div>

            <label className="mt-4 flex items-center gap-3 text-sm font-semibold">
              {s.img && <img src={s.img} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />}
              <span className="flex-1">
                Imagen de portada (enlace o ruta, ej. /mi-foto.jpg)
                <input className={inp + ' mt-1'} value={s.img ?? ''}
                  onChange={e => edit(s.id, z => { z.img = e.target.value.trim() })} />
              </span>
            </label>

            <label className="mt-4 block text-sm font-semibold">
              Enlace de YouTube (opcional)
              <input className={inp + ' mt-1'} type="url" value={s.youtubeUrl ?? ''}
                aria-invalid={Boolean(s.youtubeUrl && !youtubeEmbedUrl(s.youtubeUrl))}
                onChange={e => edit(s.id, z => { z.youtubeUrl = e.target.value.trim() || null })} />
            </label>
            {s.youtubeUrl && !youtubeEmbedUrl(s.youtubeUrl) &&
              <p className="mt-1 text-sm text-alert">Introduce un enlace de YouTube válido.</p>}

            <div className="mt-4 grid gap-4 min-[900px]:grid-cols-2">
              {s.opts.map((o, n) => (
                <div
                  key={n}
                  className="space-y-2 rounded-xl bg-white p-4"
                >
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="radio"
                      name={`correct-${s.id}`}
                      checked={o.good}
                      onChange={() => edit(s.id, z => {
                        z.opts.forEach((option, index) => { option.good = index === n })
                      })}
                    />

                    Decisión segura
                  </label>

                  <textarea
                    rows={2}
                    className={inp}
                    value={o.text}
                    aria-label={`Decisión ${n + 1}`}
                    placeholder="Decisión"
                    onChange={e => edit(s.id, z => {
                      z.opts[n].text = e.target.value
                    })}
                  />

                  <textarea
                    rows={2}
                    className={inp}
                    value={o.consequence}
                    aria-label={`Consecuencia ${n + 1}`}
                    placeholder="Consecuencia"
                    onChange={e => edit(s.id, z => {
                      z.opts[n].consequence =
                        e.target.value
                    })}
                  />

                  <textarea
                    rows={2}
                    className={inp}
                    value={o.feedback}
                    aria-label={`Retroalimentación ${n + 1}`}
                    placeholder="Retroalimentación"
                    onChange={e => edit(s.id, z => {
                      z.opts[n].feedback =
                        e.target.value
                    })}
                  />
                  <label className="block text-sm font-semibold">
                    Video de la consecuencia (YouTube, opcional)
                    <input className={inp + ' mt-1'} type="url" value={o.youtubeUrl ?? ''}
                      aria-label={`Video de la consecuencia ${n + 1}`}
                      aria-invalid={Boolean(o.youtubeUrl && !youtubeEmbedUrl(o.youtubeUrl))}
                      onChange={e => edit(s.id, z => { z.opts[n].youtubeUrl = e.target.value.trim() || null })} />
                  </label>
                  {o.youtubeUrl && !youtubeEmbedUrl(o.youtubeUrl) &&
                    <p className="text-sm text-alert">Introduce un enlace de YouTube válido.</p>}
                  <button className={del} disabled={s.opts.length <= 1}
                    onClick={() => edit(s.id, draft => { draft.opts.splice(n, 1) })}>
                    Eliminar decisión
                  </button>
                </div>
              ))}
            </div>
            <button className={`${btn} mt-4 border border-rule bg-white`}
              onClick={() => edit(s.id, draft => {
                draft.opts.push({ text: '', good: false, consequence: '', feedback: '' })
              })}>
              Añadir decisión
            </button>

            <button
              className={`${del} mt-4`}
              onClick={() => {
                if (
                  !confirm(
                    '¿Eliminar esta situación? También se eliminarán sus opciones y el progreso asociado.'
                  )
                ) {
                  return
                }

                void deleteSituation(s.id).catch(
                  errorNotice
                )
              }}
            >
              Eliminar situación
            </button>
          </div>
        ))}

        {selectedModule && (
          <button
            className={`${btn} bg-night text-signal`}
            onClick={() => update(x => {
              x.situations.push({
                id: uid(),
                moduleId: selectedModule,
                where: 'Nuevo lugar',
                img: P.busFull,
                q: 'Describe la situación.',
                opts: [
                  {
                    text: 'Decisión de riesgo',
                    good: false,
                    consequence: 'Qué ocurre.',
                    feedback: 'Qué aprender.'
                  },
                  {
                    text: 'Decisión segura',
                    good: true,
                    consequence: 'Qué ocurre.',
                    feedback: 'Qué aprender.'
                  }
                ]
              })
            })}
          >
            + Añadir situación
          </button>
        )}
      </div>
    </div>
  )
}

// ============================================================
// Gestión de recomendaciones
// ============================================================

function Tips() {
  const d = useDB()

  const set = (
    id: string,
    k: keyof Tip,
    v: string
  ) => update(x => {
    (x.tips.find(
      t => t.id === id
    )![k] as string) = v
  })

  return (
    <div className="space-y-4">
      {d.tips.map(t => (
        <div
          key={t.id}
          className="grid gap-3 rounded-2xl bg-bone p-5 min-[900px]:grid-cols-[12rem_1fr_2fr_auto]"
        >
          <select
            className={inp}
            value={t.moment}
            onChange={e =>
              set(t.id, 'moment', e.target.value)
            }
          >
            {MOMENTS.map(m => (
              <option key={m}>
                {m}
              </option>
            ))}
          </select>

          <input
            className={inp}
            value={t.title}
            onChange={e =>
              set(t.id, 'title', e.target.value)
            }
            aria-label="Título"
          />

          <input
            className={inp}
            value={t.text}
            onChange={e =>
              set(t.id, 'text', e.target.value)
            }
            aria-label="Texto"
          />

          <button
            className={del}
            onClick={() => {
              if (
                !confirm(
                  `¿Eliminar la recomendación "${t.title}"?`
                )
              ) {
                return
              }

              void deleteTip(t.id).catch(
                errorNotice
              )
            }}
          >
            Eliminar
          </button>

          <label className="flex items-center gap-3 text-sm font-semibold min-[900px]:col-span-full">
            {t.img && <img src={t.img} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />}
            <span className="flex-1">
              Imagen (enlace o ruta, ej. /mi-foto.jpg)
              <input className={inp + ' mt-1'} value={t.img ?? ''}
                onChange={e => set(t.id, 'img', e.target.value.trim())} />
            </span>
          </label>
        </div>
      ))}

      <button
        className={`${btn} bg-night text-signal`}
        onClick={() => update(x => {
          x.tips.push({
            id: uid(),
            moment: MOMENTS[0],
            title: 'Nueva recomendación',
            text: 'Describe el hábito.',
            img: P.busFull
          })
        })}
      >
        + Añadir recomendación
      </button>
    </div>
  )
}

// ============================================================
// Gestión de reportes
// ============================================================

function Reports() {
  const d = useDB()

  if (!d.reports.length) {
    return (
      <p className="text-mute">
        Aún no hay reportes.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {d.reports.map(r => (
        <article
          key={r.id}
          className="rounded-2xl bg-bone p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold">
              {r.tactic} · {r.route} · {r.time}
            </p>

            <span
              className={
                `rounded-full px-3 py-1 text-xs font-bold ${
                  r.status === 'nuevo'
                    ? 'bg-alert/15 text-alert'
                    : 'bg-ok/15 text-ok'
                }`
              }
            >
              {r.publishedAt
                ? 'Publicado'
                : r.status === 'nuevo'
                  ? 'Nuevo'
                  : 'Revisado'}
            </span>
          </div>

          <p className="mt-2 text-mute">
            {r.story}
          </p>

          <p className="mt-1 text-xs text-mute">
            {r.date}
          </p>

          {r.evidence && (
            <a
              className="mt-3 inline-block text-sm font-semibold text-primary underline"
              href={`/api/evidence/${r.evidence.id}`}
              target="_blank"
              rel="noreferrer"
            >
              Ver evidencia: {r.evidence.name} (
              {Math.round(r.evidence.bytes / 1024)} KB)
            </a>
          )}

          <div className="mt-3 flex gap-2">
            {r.status === 'nuevo' && (
              <button
                className={`${btn} bg-night text-signal`}
                onClick={() => update(x => {
                  x.reports.find(
                    y => y.id === r.id
                  )!.status = 'revisado'
                })}
              >
                Marcar revisado
              </button>
            )}

            {!r.publishedAt && (
              <button
                className={`${btn} border border-ok text-ok`}
                onClick={() => {
                  const summary = prompt(
                    'Redacta un resumen público sin nombres, teléfonos ni otros datos personales. El texto será visible en Comunidad:'
                  )

                  if (summary) {
                    void publishReport(
                      r.id,
                      summary
                    ).catch(errorNotice)
                  }
                }}
              >
                Validar y publicar alerta
              </button>
            )}

            <button
              className={del}
              onClick={() => {
                if (
                  confirm(
                    '¿Eliminar reporte y evidencia adjunta?'
                  )
                ) {
                  void deleteReport(
                    r.id
                  ).catch(errorNotice)
                }
              }}
            >
              Eliminar
            </button>
          </div>
        </article>
      ))}
    </div>
  )
}

// ============================================================
// Contenido de la portada
// ============================================================

function Content() {
  const d = useDB()

  return (
    <div className="max-w-3xl space-y-4 rounded-2xl bg-bone p-6">
      <p className="text-sm text-mute">
        Texto principal de la portada.
      </p>

      <label className="block">
        <span className="text-sm font-semibold">
          Título
        </span>

        <input
          className={inp}
          value={d.site.heroTitle}
          onChange={e => update(x => {
            x.site.heroTitle = e.target.value
          })}
        />
      </label>

      <label className="block">
        <span className="text-sm font-semibold">
          Descripción
        </span>

        <textarea
          rows={3}
          className={inp}
          value={d.site.heroText}
          onChange={e => update(x => {
            x.site.heroText = e.target.value
          })}
        />
      </label>
    </div>
  )
}

// ============================================================
// Métricas del servidor
// ============================================================

function Metrics() {
  const d = useDB()
  const [clearing, setClearing] = useState(false)
  const [cleared, setCleared] = useState(false)
  const [modPick, setModPick] = useState('')

  const wipe = async () => {
    const answer = window.prompt(
      'Se borrarán TODAS las métricas: las decisiones de los alumnos, el contador de respuestas y todas las vistas de página y las encuestas de satisfacción.\n\nNo se borran usuarios, foro ni reportes. Esta acción no se puede deshacer.\n\nEscribe BORRAR para confirmar:'
    )
    if (answer?.trim().toUpperCase() !== 'BORRAR') return
    setClearing(true)
    setCleared(false)
    try {
      await clearMetrics()
      setCleared(true)
    } catch (error) {
      errorNotice(error)
    } finally {
      setClearing(false)
    }
  }

  const views = Object.entries(
    d.metrics?.views ?? {}
  ).sort((a, b) => b[1] - a[1])

  // Decisiones tomadas en las simulaciones (primer intento de cada alumno; el segundo aparte)
  const dec = d.metrics?.decisions ?? {}
  // Módulo elegido en el selector (por defecto, el primero que ya tiene respuestas; si no, el primero)
  const withData = d.modules.find(m => d.situations.some(s => s.moduleId === m.id && dec[s.id]))
  const modId = d.modules.some(m => m.id === modPick) ? modPick : (withData ?? d.modules[0])?.id ?? ''
  const mod = d.modules.find(m => m.id === modId)
  const decRows = d.situations
    .filter(s => s.moduleId === modId)
    .map(s => ({ s, x: dec[s.id] }))
    .filter(r => r.x)
  const decTotal = decRows.reduce((n, r) => n + r.x!.total, 0)
  const decSafe = decRows.reduce((n, r) => n + r.x!.safe, 0)
  const secTotal = decRows.reduce((n, r) => n + r.x!.second.total, 0)
  const secSafe = decRows.reduce((n, r) => n + r.x!.second.safe, 0)
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
  const students = (d.metrics?.students ?? []).filter(st => decRows.some(r => st.results[r.s.id]))

  const summary = [
    [
      'Visitas registradas',
      String(
        views.reduce(
          (n, [, v]) => n + v,
          0
        )
      )
    ],
    [
      'Respuestas a simulaciones',
      String(d.metrics?.answers ?? 0)
    ],
    [
      'Reportes recibidos',
      String(d.metrics?.reports ?? 0)
    ],
    [
      'Nuevos por revisar',
      String(
        d.reports.filter(
          r => r.status === 'nuevo'
        ).length
      )
    ]
  ]

  return (
    <div className="space-y-8">
      <div className="grid gap-4 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-4">
        {summary.map(([label, n]) => (
          <div
            key={label}
            className="rounded-2xl bg-night p-6 text-white"
          >
            <p className="font-display text-4xl text-signal">
              {n}
            </p>

            <p className="mt-2 text-sm text-white/70">
              {label}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-bone p-6">
        <h3 className="font-display text-2xl">
          Cómo toman decisiones los alumnos
        </h3>
        {d.modules.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2" role="tablist" aria-label="Módulo">
            <span className="text-xs font-semibold uppercase tracking-wide text-mute">Módulo</span>
            {d.modules.map(m => {
              const n = d.situations.filter(s => s.moduleId === m.id && dec[s.id]).reduce((a, s) => Math.max(a, dec[s.id]!.total), 0)
              return (
                <button key={m.id} role="tab" aria-selected={m.id === modId} onClick={() => setModPick(m.id)}
                  className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${m.id === modId ? 'border-night bg-night text-signal' : 'border-rule bg-white text-night hover:border-night'}`}>
                  {m.title} <span className="font-normal opacity-70">· {n} {n === 1 ? 'alumno' : 'alumnos'}</span>
                </button>
              )
            })}
          </div>
        )}
        <p className="mt-1 text-sm text-mute">
          El porcentaje principal usa solo el <b>primer intento</b> de cada alumno en cada situación. El segundo intento se muestra aparte, para ver si aprendieron.
        </p>

        <div className="mt-5 grid gap-3 min-[700px]:grid-cols-2 min-[1000px]:grid-cols-4">
          {[
            [String(students.length), 'Alumnos que respondieron', 'con cuenta, en este módulo'],
            [`${pct(decSafe, decTotal)}%`, 'Seguras en 1.er intento', `${decSafe} de ${decTotal} respuestas`],
            [secTotal ? `${pct(secSafe, secTotal)}%` : '—', 'Seguras en 2.º intento', secTotal ? `${secSafe} de ${secTotal} respuestas` : 'aún nadie repite'],
            [String(decTotal), 'Primeras respuestas', 'una por alumno y situación'],
          ].map(([n, l, sub]) => (
            <div key={l} className="rounded-xl bg-white p-4">
              <p className="font-display text-3xl text-night">{n}</p>
              <p className="text-sm font-semibold">{l}</p>
              <p className="text-xs text-mute">{sub}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-mute">
          <span><i className="mr-1.5 inline-block size-3 rounded-sm bg-ok align-middle" />Decisión segura (correcta)</span>
          <span><i className="mr-1.5 inline-block size-3 rounded-sm bg-alert align-middle" />Decisión insegura (incorrecta)</span>
        </div>

        <div className="mt-4 space-y-4">
          {decRows.map(({ s, x }) => {
            const p = pct(x!.safe, x!.total)
            return (
              <div key={s.id} className="rounded-xl bg-white p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{s.where}</span>
                  <span className="text-xs text-mute">{x!.total} {x!.total === 1 ? 'alumno' : 'alumnos'} · {p}% seguras</span>
                </div>
                <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-rule" title={`${p}% seguras · ${100 - p}% inseguras`}>
                  <div className="bg-ok" style={{ width: `${p}%` }} />
                  <div className="bg-alert" style={{ width: `${100 - p}%` }} />
                </div>

                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-mute">Qué eligieron en el primer intento</p>
                <div className="mt-2 space-y-2">
                  {s.opts.map((o, i) => {
                    const n = x!.options[i] ?? 0
                    const share = pct(n, x!.total)
                    return (
                      <div key={i}>
                        <div className="flex items-baseline justify-between gap-3 text-xs">
                          <span className={o.good ? 'font-semibold text-ok' : 'text-night'}>{o.good ? '✓ ' : '✗ '}{o.text}</span>
                          <b className="shrink-0">{n} · {share}%</b>
                        </div>
                        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-rule">
                          <div className={o.good ? 'h-full bg-ok' : 'h-full bg-alert'} style={{ width: `${share}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>

                <p className="mt-4 text-xs text-mute">
                  {x!.second.total
                    ? <>Segundo intento: <b>{x!.second.total} de {x!.total}</b> alumnos la repitieron; <b>{x!.second.safe} de {x!.second.total}</b> ({pct(x!.second.safe, x!.second.total)}%) eligieron la decisión segura.</>
                    : 'Segundo intento: aún nadie la repite.'}
                </p>
              </div>
            )
          })}
          {!decRows.length && (
            <p className="text-sm text-mute">Todavía nadie ha respondido el módulo{mod ? ` «${mod.title}»` : ''}.</p>
          )}
        </div>

        {students.length > 0 && (
          <div className="mt-6 rounded-xl bg-white p-4">
            <p className="text-sm font-semibold">Resultados por alumno</p>
            <p className="mt-1 text-xs text-mute">Cada recuadro es el primer intento. Debajo, ↻ es el segundo intento (— si no repitió). Pasa el cursor para ver la opción elegida.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full border-separate border-spacing-y-1 text-xs">
                <thead>
                  <tr>
                    <th className="sticky left-0 bg-white pr-3 text-left font-semibold">Alumno</th>
                    {decRows.map(({ s }) => (
                      <th key={s.id} className="px-1 text-center font-medium text-mute" title={s.where}>{s.where.split('·')[0].trim()}<br />{s.where.split('·')[1]?.trim()}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.map(st => (
                    <tr key={st.id}>
                      <td className="sticky left-0 whitespace-nowrap bg-white pr-3 font-semibold">{st.name}</td>
                      {decRows.map(({ s }) => {
                        const r = st.results[s.id]
                        const chip = (v: { option: number; ok: boolean } | null | undefined, prefix = '') =>
                          v ? (
                            <span title={s.opts[v.option]?.text ?? ''}
                              className={`inline-block min-w-9 rounded px-1.5 py-0.5 font-bold text-white ${v.ok ? 'bg-ok' : 'bg-alert'}`}>
                              {prefix}{v.ok ? '✓' : '✗'}
                            </span>
                          ) : <span className="text-mute">{prefix}—</span>
                        return (
                          <td key={s.id} className="px-1 text-center align-top">
                            <div>{chip(r?.first)}</div>
                            <div className="mt-0.5">{r?.first ? chip(r?.second, '↻ ') : ''}</div>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {(() => {
        const sf = d.metrics?.siteFeedback
        const names: Record<string, string> = { problema: 'El problema', modulos: 'Módulos', recomendaciones: 'Recomendaciones', comunidad: 'Comunidad', progreso: 'Mi progreso', reportar: 'Reportar' }
        return (
          <div className="rounded-2xl bg-bone p-6">
            <h3 className="font-display text-2xl">Satisfacción general de la plataforma</h3>
            <p className="mt-1 text-sm text-mute">Encuesta anónima, una respuesta por cuenta (aviso superior y «Mi progreso»). Calificaciones de 1 a 5.</p>
            <a href="/api/admin/encuesta.csv" className="mt-3 inline-flex rounded-full bg-night px-5 py-2.5 text-sm font-semibold text-signal">
              Descargar resultados de la encuesta (CSV)
            </a>
            {sf ? (
              <>
                <div className="mt-5 grid gap-3 min-[700px]:grid-cols-4">
                  {[[String(sf.count), 'Respuestas', sf.count === 1 ? 'persona respondió' : 'personas respondieron'],
                    [sf.avg.ease.toFixed(1), 'Facilidad de uso', 'promedio de 5'],
                    [sf.avg.design.toFixed(1), 'Diseño y claridad', 'promedio de 5'],
                    [sf.avg.clarity ? sf.avg.clarity.toFixed(1) : '—', 'Claridad para prevenir', 'promedio de 5']].map(([n, l, sub]) => (
                    <div key={l} className="rounded-xl bg-white p-4">
                      <p className="font-display text-3xl text-night">{n}</p>
                      <p className="text-sm font-semibold">{l}</p>
                      <p className="text-xs text-mute">{sub}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid gap-3 min-[900px]:grid-cols-2">
                  <div className="rounded-xl bg-white p-4">
                    <p className="text-sm font-semibold">¿Recomendaría la plataforma?</p>
                    <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-rule">
                      <div className="bg-ok" style={{ width: `${pct(sf.recommend.si, sf.count)}%` }} />
                      <div className="bg-signal" style={{ width: `${pct(sf.recommend.tal_vez, sf.count)}%` }} />
                      <div className="bg-alert" style={{ width: `${pct(sf.recommend.no, sf.count)}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-mute">Sí <b>{sf.recommend.si}</b> ({pct(sf.recommend.si, sf.count)}%) · Tal vez <b>{sf.recommend.tal_vez}</b> · No <b>{sf.recommend.no}</b></p>
                  </div>
                  <div className="rounded-xl bg-white p-4">
                    <p className="text-sm font-semibold">Secciones que les sirvieron <span className="font-normal text-mute">(pueden marcar varias)</span></p>
                    {Object.entries(sf.best).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                      <div key={k} className="mt-2 flex items-center gap-3 text-xs">
                        <span className="w-32">{names[k] ?? k}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule"><div className="h-full bg-primary" style={{ width: `${pct(n, sf.count)}%` }} /></div>
                        <span className="w-8 text-right text-mute">{n}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {sf.comments.length > 0 && (
                  <div className="mt-4 rounded-xl bg-white p-4">
                    <p className="text-sm font-semibold">Qué mejorarían ({sf.comments.length})</p>
                    <ul className="mt-2 space-y-2 text-sm">
                      {sf.comments.map((c, i) => (
                        <li key={i} className="border-b border-rule pb-2 last:border-0">“{c.text}” <span className="text-xs text-mute">· {c.date}</span></li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-mute">Todavía nadie ha respondido la encuesta general.</p>
            )}
          </div>
        )
      })()}

      <a
        href="/api/admin/reports.csv"
        className="inline-flex rounded-full bg-night px-6 py-3 font-semibold text-signal"
      >
        Descargar reportes CSV
      </a>

      <a
        href="/api/admin/respuestas.csv"
        className="inline-flex rounded-full bg-signal px-6 py-3 font-semibold text-night"
      >
        Descargar respuestas CSV (1.º y 2.º intento)
      </a>

      <div className="rounded-2xl border border-alert/40 bg-alert/5 p-6">
        <h3 className="font-display text-xl text-alert">Zona de peligro</h3>
        <p className="mt-1 text-sm text-mute">
          Borra todas las métricas (decisiones de los alumnos, contadores de respuestas y de reportes recibidos, vistas de página y encuesta de satisfacción) para empezar en limpio, por ejemplo antes de abrir el sitio al público. No borra usuarios, progreso, foro ni los reportes mismos (esos se borran uno por uno).
        </p>
        <button
          onClick={wipe}
          disabled={clearing}
          className="mt-4 rounded-full bg-alert px-6 py-2.5 text-sm font-bold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {clearing ? 'Borrando…' : 'Borrar todas las métricas'}
        </button>
        {cleared && <p className="mt-3 text-sm font-semibold text-ok">Métricas borradas. Todo empieza en cero.</p>}
      </div>

      <p className="text-xs text-mute">
        Métricas básicas del servidor. No rastreamos
        ubicación precisa de visitantes.
      </p>
    </div>
  )
}
