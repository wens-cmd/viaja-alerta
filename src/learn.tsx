import { useEffect, useRef, useState } from 'react'
import { youtubeEmbedUrl } from '../shared/youtube.mjs'
import type { ReactNode, PointerEvent as RPointerEvent } from 'react'
import { Label, PageHead, Cta, Photo } from './ui'

import { P, TREE, AYUDA_ROBO, MODULE_IMG } from './data'
import { MOMENTS, answer, moduleStats, progressOf, resetProgress, resetModuleProgress, useDB, currentUser, sendSiteFeedback } from './store'

export function ModuleCard({ id, wide }: { id: string; wide?: boolean }) {
  const d = useDB()
  const m = d.modules.find((x) => x.id === id)!
  const st = moduleStats(d, id)
  const img = MODULE_IMG[id] || d.situations.find((s) => s.moduleId === id)?.img || P.busFull
  const pct = st.total ? Math.round((st.done / st.total) * 100) : 0
  const guest = !currentUser(d)
  const cta = guest ? 'Inicia sesión para empezar' : st.complete ? 'Repasar' : st.done ? 'Continuar' : 'Empezar'
  return (
    <article className={`group relative isolate flex flex-col overflow-hidden rounded-3xl bg-night text-white shadow-lg ring-1 ring-night/10 transition duration-500 hover:-translate-y-1 hover:shadow-2xl ${wide ? 'min-[800px]:flex-row' : ''}`}>
      <div className={`relative overflow-hidden ${wide ? 'h-56 min-[800px]:h-auto min-[800px]:w-[44%]' : 'h-48'}`}>
        <Photo src={img} alt="" className="absolute inset-0 size-full transition duration-700 group-hover:scale-110" />
        <div className={`absolute inset-0 bg-gradient-to-t from-night via-night/30 to-transparent ${wide ? 'min-[800px]:bg-gradient-to-r min-[800px]:from-transparent min-[800px]:via-night/20 min-[800px]:to-night' : ''}`} />
        <span className="absolute left-5 top-5 rounded-full bg-signal px-3.5 py-1 font-mono text-[0.68rem] font-medium uppercase tracking-[0.16em] text-night">{m.tag}</span>
        {st.complete && <span className="absolute right-5 top-5 rounded-full bg-ok px-3 py-1 text-xs font-bold">✓ Completado</span>}
      </div>
      <div className="flex flex-1 flex-col p-7 min-[800px]:p-8">
        <h3 className={`font-display font-semibold leading-tight ${wide ? 'text-4xl' : 'text-3xl'}`}>{m.title}</h3>
        <p className="mt-3 flex-1 leading-relaxed text-white/75">{m.desc}</p>
        <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-white/85">
          <span className="rounded-full bg-white/10 px-3 py-1.5">🎬 {st.total} situaciones</span>
          <span className="rounded-full bg-white/10 px-3 py-1.5">⏱ ≈ {Math.max(1, st.total) * 2} min</span>
        </div>
        <div className="mt-5">
          <div className="mb-1.5 flex justify-between text-xs text-white/60">
            <span>{st.done ? `${st.done} de ${st.total} resueltas` : 'Sin empezar'}</span>
            <span>{pct}%</span>
          </div>
          <ProgressBar done={st.done} total={st.total} light />
        </div>
        <a href={guest ? '#cuenta' : `#modulos/${m.id}`} className="mt-6 inline-flex items-center gap-2 self-start rounded-full bg-signal px-7 py-3 text-sm font-bold text-night transition group-hover:gap-3 hover:bg-white after:absolute after:inset-0 after:content-['']">
          {cta} <span aria-hidden>→</span>
        </a>
      </div>
    </article>
  )
}

export function ProgressBar({ done, total, light }: { done: number; total: number; light?: boolean }) {
  return (
    <div className={`h-2.5 overflow-hidden rounded-full ${light ? 'bg-white/15' : 'bg-rule'}`} role="progressbar" aria-valuenow={done} aria-valuemax={total}>
      <div className="h-full rounded-full bg-signal transition-all duration-700" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
    </div>
  )
}

/* ---------- MÓDULOS ---------- */
export function Modules({ param }: { param?: string }) {
  const d = useDB()
  const m = d.modules.find((x) => x.id === param)
  if (m) return <ModuleRunner key={m.id} moduleId={m.id} />
  const stats = d.modules.map((x) => moduleStats(d, x.id))
  const completed = stats.filter((x) => x.complete).length
  const totalSits = stats.reduce((n, x) => n + x.total, 0)
  const totalDone = stats.reduce((n, x) => n + x.done, 0)
  const totalGood = stats.reduce((n, x) => n + x.good, 0)
  return (
    <>
      <PageHead label="Aprendizaje" title="Elige un" em="módulo" img={P.student}
        text="Cada módulo reúne situaciones cortas: decides, ves la consecuencia y recibes una lección. Proteger no es culpar a la víctima: es quitarle ventanas al delito." />
      <section className="mx-auto max-w-7xl px-6 py-14">
        {!currentUser(d) && <div className="mb-8"><LoginNotice long /></div>}
        {currentUser(d) && <div className="grid gap-4 min-[700px]:grid-cols-3">
          {[
            [`${completed}/${d.modules.length}`, 'Módulos completados'],
            [`${totalDone}/${totalSits}`, 'Situaciones resueltas'],
            [`${totalGood}`, 'Decisiones seguras'],
          ].map(([n, l]) => (
            <div key={l} className="flex items-center gap-4 rounded-2xl border border-rule bg-bone px-6 py-5">
              <p className="font-display text-5xl font-semibold text-night">{n}</p>
              <p className="text-sm font-semibold leading-snug text-mute">{l}</p>
            </div>
          ))}
        </div>}

        <div className="mt-12 flex items-baseline justify-between">
          <h2 className="font-display text-4xl font-semibold text-night">Elige tu módulo</h2>
        </div>
        <div className={`mt-6 grid gap-6 ${d.modules.length > 1 ? 'min-[800px]:grid-cols-2 min-[1100px]:grid-cols-3' : ''}`}>
          {d.modules.map((x) => <ModuleCard key={x.id} id={x.id} wide={d.modules.length === 1} />)}
        </div>
        {d.modules.length === 0 && <p className="mt-8 text-mute">Aún no hay módulos publicados.</p>}
      </section>
    </>
  )
}

// Reproducción automática, sin sonido y en bucle continuo con la API de YouTube.
// No se usa loop/playlist de YouTube porque recarga el video (pantalla negra) y muestra botones;
// aquí se regresa al segundo 0 un instante antes de que termine, sin recargar.
type YTPlayer = {
  getIframe(): HTMLIFrameElement; getCurrentTime(): number; getDuration(): number
  seekTo(s: number, allow: boolean): void; playVideo(): void; mute(): void; destroy(): void
  loadVideoById(id: string): void
}
type YTApi = { Player: new (el: HTMLElement, opts: unknown) => YTPlayer; PlayerState: { ENDED: number; PAUSED: number } }
let ytApi: Promise<YTApi> | null = null
function loadYT(): Promise<YTApi> {
  const w = window as unknown as { YT?: YTApi; onYouTubeIframeAPIReady?: () => void }
  if (w.YT?.Player) return Promise.resolve(w.YT)
  if (!ytApi) {
    ytApi = new Promise((resolve) => {
      const prev = w.onYouTubeIframeAPIReady
      w.onYouTubeIframeAPIReady = () => { prev?.(); resolve(w.YT as YTApi) }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(s)
    })
  }
  return ytApi
}

const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
const videoIdOf = (embed: string | null) => (embed ? embed.split('/embed/')[1] : null)

// Un solo reproductor por situación: al elegir una decisión solo cambia el video (loadVideoById),
// sin destruir y volver a crear el reproductor. Mientras carga se muestra la portada del video.
function LoopVideo({ videoId, title }: { videoId: string; title: string }) {
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const wanted = useRef(videoId)
  const created = useRef(videoId)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    let dead = false
    let timer = 0
    loadYT().then((YT) => {
      if (dead || !host.current) return
      const slot = document.createElement('div')
      host.current.appendChild(slot)
      const p = new YT.Player(slot, {
        videoId: created.current, width: '100%', height: '100%',
        playerVars: { autoplay: 1, mute: 1, controls: 0, modestbranding: 1, rel: 0, playsinline: 1, disablekb: 1, fs: 0, iv_load_policy: 3 },
        events: {
          onReady: (e: { target: YTPlayer }) => {
            const f = e.target.getIframe()
            f.title = title
            // 80 px extra arriba y abajo: el recuadro recorta el título de YouTube; sin eventos de mouse para que no salgan botones.
            Object.assign(f.style, { position: 'absolute', left: '0', top: '-80px', width: '100%', height: 'calc(100% + 160px)', border: '0', pointerEvents: 'none' })
            player.current = e.target
            e.target.mute()
            if (wanted.current !== created.current) e.target.loadVideoById(wanted.current)
            else e.target.playVideo()
          },
          onStateChange: (e: { data: number; target: YTPlayer }) => {
            if (e.data === 1) setPlaying(true)
            if (e.data === YT.PlayerState.ENDED || e.data === YT.PlayerState.PAUSED) { e.target.seekTo(0, true); e.target.playVideo() }
          },
        },
      })
      timer = window.setInterval(() => {
        try {
          const d = p.getDuration()
          if (d > 1 && p.getCurrentTime() >= d - 0.4) p.seekTo(0, true)
        } catch { /* el reproductor aún no está listo */ }
      }, 200)
    })
    return () => { dead = true; window.clearInterval(timer); try { player.current?.destroy() } catch { /* ya destruido */ } player.current = null }
  }, [])

  // Cambio de video (decisión elegida): solo se carga el nuevo video en el mismo reproductor
  useEffect(() => {
    wanted.current = videoId
    setPlaying(false)
    if (player.current && videoId !== created.current) player.current.loadVideoById(videoId)
    created.current = player.current ? videoId : created.current
  }, [videoId])

  return (
    <div ref={host} className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
      <div aria-hidden className={`pointer-events-none absolute inset-0 z-10 bg-cover bg-center transition-opacity duration-500 ${playing ? 'opacity-0' : 'opacity-100'}`}
        style={{ backgroundImage: `url(${thumb(videoId)})` }}>
        <span className="absolute bottom-2 left-3 rounded bg-black/60 px-2 py-0.5 text-xs text-white/80">Cargando video…</span>
      </div>
    </div>
  )
}

function LoginNotice({ long }: { long?: boolean }) {
  return (
    <div role="note" className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-xl bg-signal px-4 py-3 text-night">
      <div>
        <p className="text-sm font-extrabold uppercase tracking-wide">🔒 Inicia sesión para hacer las simulaciones</p>
        {long && <p className="mt-0.5 text-sm">Con tu cuenta se guarda tu progreso, retomas donde te quedaste y lo ves desde cualquier dispositivo. El foro y los reportes siguen abiertos para todos, sin cuenta.</p>}
      </div>
      <a href="#cuenta" className="rounded-full bg-night px-5 py-1.5 text-sm font-bold text-signal transition hover:bg-white hover:text-night">Iniciar sesión o crear cuenta</a>
    </div>
  )
}

function AyudaRobo() {
  return (
    <ul className="grid gap-2.5">
      {AYUDA_ROBO.map((a) => (
        <li key={a.t} className="flex gap-3 rounded-xl bg-white/10 px-4 py-3 text-white">
          <span className="text-xl" aria-hidden>{a.icon}</span>
          <div className="text-sm leading-snug">
            <p className="font-bold">{a.t}</p>
            <p className="mt-0.5 text-white/80">{a.d}</p>
            {a.href && <a href={a.href} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-semibold text-signal underline">{a.link} ↗</a>}
          </div>
        </li>
      ))}
    </ul>
  )
}

function RoboAlert({ onClose, onRestart }: { onClose: () => void; onRestart: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="robo-title">
      <div className="rise max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-night p-6 text-white shadow-2xl ring-1 ring-white/15">
        <div className="flex items-start gap-3 rounded-2xl bg-alert p-4">
          <span className="text-3xl" aria-hidden>📵</span>
          <div>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-white/80">Simulación · Descuido 2 de 2</p>
            <h2 id="robo-title" className="font-display text-2xl font-semibold leading-tight">Te robaron el celular</h2>
            <p className="mt-1 text-sm text-white/90">Entre tus decisiones, dos dejaron el teléfono expuesto. Esta vez es una simulación, pero así pasa en la vida real. Esto es lo que debes hacer:</p>
          </div>
        </div>
        <div className="mt-4"><AyudaRobo /></div>
        <div className="mt-5 grid gap-2.5 min-[500px]:grid-cols-2">
          <button autoFocus onClick={onRestart} className="rounded-full bg-signal px-6 py-3 text-sm font-bold text-night transition hover:bg-white">
            ↻ Repetir simulación
          </button>
          <button onClick={onClose} className="rounded-full border border-white/40 px-6 py-3 text-sm font-bold transition hover:bg-white/10">
            Seguir con el módulo
          </button>
        </div>
      </div>
    </div>
  )
}

function ModuleRunner({ moduleId }: { moduleId: string }) {
  const d = useDB()
  const m = d.modules.find((x) => x.id === moduleId)!
  const sits = d.situations.filter((s) => s.moduleId === moduleId)
  const prog = progressOf(d)
  // Retomar donde se quedó: primera situación sin responder. Si ya terminó el módulo, se empieza de cero.
  const firstPending = sits.findIndex((x) => !(x.id in prog))
  const resumeAt = firstPending < 0 ? 0 : firstPending
  const [i, setI] = useState(resumeAt)
  const [resumed, setResumed] = useState(resumeAt > 0)
  const [picked, setPicked] = useState<number | null>(null)
  // descuidos de esta vuelta (al retomar se recuperan de lo ya guardado)
  const [fails, setFails] = useState(() => (firstPending < 0 ? 0 : sits.filter((x) => x.id in prog && !prog[x.id]).length))
  const [alertOpen, setAlertOpen] = useState(false)
  const robbed = fails >= 2
  const restart = () => { resetModuleProgress(moduleId); setI(0); setPicked(null); setFails(0); setAlertOpen(false); setResumed(false) }
  const done = i >= sits.length
  const s = sits[Math.min(i, sits.length - 1)]
  // Calentar YouTube: el script del reproductor y las portadas de los videos de las decisiones se descargan mientras el alumno lee
  useEffect(() => {
    void loadYT()
    for (const o of s?.opts ?? []) {
      const id = videoIdOf(youtubeEmbedUrl(o.youtubeUrl))
      if (id) new Image().src = thumb(id)
    }
  }, [s?.id])
  const user = currentUser(d)

  if (!user)
    return (
      <section className="mx-auto max-w-3xl px-6 py-20">
        <Label>{m.tag} · {m.title}</Label>
        <h1 className="mt-3 font-display text-4xl font-semibold text-night">Inicia sesión para hacer esta simulación</h1>
        <p className="mt-3 text-mute">Las simulaciones necesitan una cuenta para guardar tus decisiones y medir, con datos confiables, qué tan preparados estamos para evitar el bolseo.</p>
        <ul className="mt-5 grid gap-2 text-night">
          <li>✓ Tu progreso se guarda y retomas donde te quedaste.</li>
          <li>✓ Consultas qué situaciones dominas y cuáles repasar.</li>
          <li>✓ Tu avance te sigue en cualquier dispositivo.</li>
        </ul>
        <div className="mt-7 flex flex-wrap gap-3">
          <a href="#cuenta" className="rounded-full bg-night px-7 py-3 text-sm font-bold text-signal transition hover:bg-primary">Iniciar sesión o crear cuenta</a>
          <a href="#modulos" className="rounded-full border border-rule px-7 py-3 text-sm font-semibold text-night hover:border-night">← Volver a módulos</a>
        </div>
        <p className="mt-6 text-sm text-mute">¿Solo quieres informar algo? El <a href="#foro" className="font-semibold text-primary underline">foro</a> y los <a href="#reportar" className="font-semibold text-primary underline">reportes</a> están abiertos sin cuenta.</p>
      </section>
    )

  if (sits.length === 0)
    return (
      <section className="mx-auto max-w-3xl px-6 py-24">
        <Label>{m.tag}</Label>
        <h1 className="mt-3 font-display text-5xl font-semibold text-night">{m.title}</h1>
        <p className="mt-3 break-words text-mute">{m.desc}</p>
        <p className="mt-4 text-mute">Este módulo aún no tiene situaciones.</p>
        <a href="#modulos" className="mt-6 inline-block font-semibold text-primary">← Volver a módulos</a>
      </section>
    )

  const video = youtubeEmbedUrl(s.youtubeUrl)
  const score = sits.filter((x) => prog[x.id]).length
  const next = d.modules[d.modules.findIndex((x) => x.id === moduleId) + 1]
  const choice = picked !== null ? s.opts[picked] : null
  const choiceVideo = youtubeEmbedUrl(choice?.youtubeUrl)
  const shownVideo = choiceVideo ?? video // un solo reproductor: al elegir, cambia al video de esa decisión

  return (
    <>
      {alertOpen && <RoboAlert onClose={() => setAlertOpen(false)} onRestart={restart} />}
      <section className="relative isolate bg-night text-white">
        <Photo src={done ? P.puebla3 : MODULE_IMG[moduleId] || s.img} alt="" className="absolute inset-0 -z-10 size-full opacity-35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night to-night/50" />
        <div className={`mx-auto max-w-6xl px-5 ${done ? 'pb-14 pt-14' : 'pb-8 pt-5'}`}>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <a href="#modulos" className="text-sm text-white/70 hover:text-signal">← Módulos</a>
              <Label light>{m.tag} · {m.title}</Label>
            </div>
            <div className="flex items-center gap-4">
            {robbed ? (
              <button onClick={restart} className="rounded-full bg-alert px-3 py-1 text-xs font-bold text-white transition hover:bg-white hover:text-alert">
                📵 Celular robado · ↻ Repetir simulación
              </button>
            ) : (
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${fails ? 'bg-signal text-night' : 'bg-white/10 text-white/80'}`}>
                Descuidos: {fails}/2
              </span>
            )}
            <div className="flex max-w-full flex-wrap gap-1.5" aria-label={`Situación ${Math.min(i + 1, sits.length)} de ${sits.length}`}>
              {sits.map((x, n) => (
                <span key={x.id} className={`h-1.5 w-8 rounded-full ${n < i ? 'bg-signal' : n === i && !done ? 'bg-white' : 'bg-white/25'}`} />
              ))}
            </div>
            </div>
          </div>

          {resumed && !done && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white/10 px-4 py-2.5 text-sm">
              <span>Retomaste donde lo dejaste: situación {i + 1} de {sits.length}.</span>
              <button onClick={restart} className="font-semibold text-signal underline">Empezar desde el principio</button>
            </div>
          )}

          {done ? (
            <div className="rise py-8">
              <p className="font-display text-8xl font-semibold text-signal">{score}/{sits.length}</p>
              <p className="mt-4 max-w-xl font-display text-3xl">
                {score === sits.length ? 'Decisiones muy seguras. Compártelo con tus compañeros.' : score >= sits.length / 2 ? 'Vas bien. Repasa las recomendaciones.' : 'Hay mucho que ajustar, pero ya sabes por dónde empezar.'}
              </p>
              {robbed && (
                <div className="mt-6 max-w-xl">
                  <p className="mb-2 font-mono text-[0.65rem] uppercase tracking-[0.18em] text-signal">Si te pasa en la vida real</p>
                  <AyudaRobo />
                </div>
              )}
              <div className="mt-8 flex flex-wrap gap-3">
                <button onClick={restart} className="rounded-full border border-white/50 px-7 py-3.5 text-sm font-bold hover:bg-white/10">Repetir módulo</button>
                {next && <Cta href={`#modulos/${next.id}`}>Siguiente: {next.title}</Cta>}
                <Cta href="#progreso" ghost>Ver mi progreso</Cta>
              </div>
            </div>
          ) : (
            <div key={s.id} className="rise">
              <p className="mt-4 font-mono text-xs text-white/60">{s.where}</p>
              <h1 className="mt-1 max-w-4xl font-display text-xl font-semibold leading-snug min-[900px]:text-2xl">{s.q}</h1>

              <div className="mt-4 grid items-start min-[900px]:items-center gap-4 min-[900px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] min-[900px]:gap-6">
                {shownVideo ? (
                  <LoopVideo videoId={videoIdOf(shownVideo)!}
                    title={choiceVideo ? `Video de la consecuencia: ${s.where}` : `Video de la situación: ${s.where}`} />
                ) : <div className="hidden min-[900px]:block" />}

                <div>
                  <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-signal">1 · Toma una decisión</p>
                  <div className="mt-2 grid gap-2">
                    {s.opts.map((opt, n) => {
                      const shown = picked !== null
                      const state = !shown ? 'border-white/25 hover:border-signal hover:bg-white/5' : opt.good ? 'border-ok bg-ok/20' : picked === n ? 'border-alert bg-alert/20' : 'border-white/10 opacity-50'
                      return (
                        <button key={n} disabled={shown} onClick={() => {
                            setPicked(n); answer(s.id, n)
                            if (!opt.good) { setFails(fails + 1); if (fails + 1 === 2) setAlertOpen(true) }
                          }}
                          className={`rounded-xl border text-left leading-snug transition ${shown ? 'px-3.5 py-2 text-sm' : 'px-4 py-3 text-[0.95rem]'} ${state}`}>
                          {opt.text}
                        </button>
                      )
                    })}
                  </div>

                  {choice && (
                    <div className="rise mt-3 grid gap-2.5">
                      <div className="rounded-xl bg-white/10 px-4 py-3">
                        <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-signal">2 · Consecuencia</p>
                        <p className="mt-1 text-sm leading-snug">{choice.consequence}</p>
                      </div>
                      <div className="rounded-xl bg-white px-4 py-3 text-ink">
                        <p className={`font-mono text-[0.65rem] uppercase tracking-[0.18em] ${choice.good ? 'text-ok' : 'text-alert'}`}>
                          3 · Retroalimentación · {choice.good ? 'Buena decisión' : 'Cuidado'}
                        </p>
                        <p className="mt-1 text-sm leading-snug">{choice.feedback}</p>
                      </div>
                      <button onClick={() => { setI(i + 1); setPicked(null); setResumed(false) }}
                        className="justify-self-start rounded-full bg-signal px-6 py-2.5 text-sm font-bold text-night transition hover:bg-white">
                        {i === sits.length - 1 ? 'Ver resultado' : 'Siguiente situación'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  )
}

/* ---------- RECOMENDACIONES ---------- */
function TipCard({ tip: t, n }: { tip: { title: string; text: string; img: string }; n: number }) {
  const [broken, setBroken] = useState(false)
  const num = String(n + 1).padStart(2, '0')
  if (t.img && !broken) {
    return (
      <article className="group relative isolate aspect-[4/5] w-[18.5rem] shrink-0 snap-start overflow-hidden rounded-2xl bg-night min-[700px]:w-[25rem]">
        <img src={t.img} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)}
          className="absolute inset-0 -z-10 size-full object-cover transition duration-700 group-hover:scale-110" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/40 to-transparent" />
        <div className="flex h-full flex-col justify-end p-6 text-white">
          <span className="font-mono text-signal">{num}</span>
          <h3 className="font-display text-3xl font-semibold">{t.title}</h3>
          <p className="mt-1 text-sm text-white/80">{t.text}</p>
        </div>
      </article>
    )
  }
  // Sin imagen (o si el archivo no existe): tarjeta de texto
  return (
    <article className="flex aspect-[4/5] w-[18.5rem] shrink-0 snap-start flex-col justify-end rounded-2xl bg-night p-6 text-white min-[700px]:w-[25rem]">
      <span className="font-mono text-sm text-signal">{num}</span>
      <h3 className="mt-3 font-display text-2xl font-semibold leading-tight">{t.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-white/75">{t.text}</p>
    </article>
  )
}

/* Tira horizontal: se arrastra con el mouse, tiene flechas y avanza sola despacio (se detiene al pasar el cursor) */
function TipStrip({ tips }: { tips: { id: string; title: string; text: string; img: string }[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef({ down: false, x: 0, left: 0, moved: false })
  const paused = useRef(false)
  const [pos, setPos] = useState({ left: 0, max: 1 })
  const [dragging, setDragging] = useState(false)

  const measure = () => {
    const el = ref.current
    if (el) setPos({ left: el.scrollLeft, max: Math.max(1, el.scrollWidth - el.clientWidth) })
  }
  useEffect(() => { measure() }, [tips])

  // Movimiento lento automático (respeta «reducir movimiento» del sistema y se pausa al interactuar)
  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let last = performance.now()
    let wait = 0
    let acc = el.scrollLeft // posición con decimales (scrollLeft solo guarda enteros)
    const tick = (now: number) => {
      const dt = now - last
      last = now
      const max = el.scrollWidth - el.clientWidth
      if (paused.current || max <= 0) acc = el.scrollLeft
      else if (wait > 0) { wait -= dt; acc = el.scrollLeft }
      else if (acc >= max - 1) { wait = 1800; el.scrollTo({ left: 0, behavior: 'smooth' }) }
      else { acc += dt * 0.04; el.scrollLeft = acc }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [tips])

  const step = (dir: 1 | -1) => {
    const el = ref.current
    if (el) el.scrollBy({ left: dir * Math.max(280, el.clientWidth * 0.8), behavior: 'smooth' })
  }

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return // en pantallas táctiles se desliza con el dedo
    const el = ref.current!
    drag.current = { down: true, x: e.clientX, left: el.scrollLeft, moved: false }
    setDragging(true)
  }
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d.down) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 3) d.moved = true
    ref.current!.scrollLeft = d.left - dx
  }
  const up = () => { drag.current.down = false; setDragging(false) }

  const thumb = Math.max(14, Math.min(100, (ref.current ? ref.current.clientWidth / (ref.current.scrollWidth || 1) : 0.3) * 100))
  const thumbLeft = (pos.left / pos.max) * (100 - thumb)

  return (
    <div className="mt-10" onMouseEnter={() => { paused.current = true }} onMouseLeave={() => { paused.current = false; up() }}
      onFocus={() => { paused.current = true }} onBlur={() => { paused.current = false }}>
      <div className="relative">
        <div ref={ref} onScroll={measure} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          role="region" aria-label="Recomendaciones, desliza para ver más" tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1) }}
          className={`rise flex select-none gap-5 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}>
          {tips.map((t, n) => <TipCard key={t.id} tip={t} n={n} />)}
        </div>
        <button type="button" aria-label="Anterior" onClick={() => step(-1)} disabled={pos.left < 4}
          className="absolute left-2 top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-xl font-bold text-night shadow-lg transition hover:bg-signal disabled:opacity-0 min-[700px]:grid">←</button>
        <button type="button" aria-label="Siguiente" onClick={() => step(1)} disabled={pos.left > pos.max - 4}
          className="absolute right-2 top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-xl font-bold text-night shadow-lg transition hover:bg-signal disabled:opacity-0 min-[700px]:grid">→</button>
      </div>
      <div className="mt-2 flex items-center gap-4">
        <div className="relative h-1.5 flex-1 rounded-full bg-rule" aria-hidden>
          <div className="absolute top-0 h-full rounded-full bg-night" style={{ width: `${thumb}%`, left: `${thumbLeft}%` }} />
        </div>
        <span className="text-xs text-mute">Arrastra o usa las flechas →</span>
      </div>
    </div>
  )
}

export function Recommendations() {
  const d = useDB()
  const [k, setK] = useState(MOMENTS[0])
  const list = d.tips.filter((t) => t.moment === k)
  return (
    <>
      <PageHead label="Recomendaciones" title="Qué hacer en cada" em="momento del viaje" img={P.busBlur}
        text="Hábitos concretos para antes de subir, dentro de la unidad, al bajar y si el robo ocurre." />
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="flex flex-wrap gap-2" role="tablist">
          {MOMENTS.map((m) => (
            <button key={m} role="tab" aria-selected={k === m} onClick={() => setK(m)}
              className={`rounded-full border px-5 py-2 text-sm font-semibold transition ${k === m ? 'border-night bg-night text-signal' : 'border-rule hover:border-night'}`}>
              {m} <span className={k === m ? 'text-white/60' : 'text-mute'}>· {d.tips.filter((t) => t.moment === m).length}</span>
            </button>
          ))}
        </div>
        {list.length ? <TipStrip key={k} tips={list} /> : <p className="mt-10 text-mute">Sin recomendaciones para este momento.</p>}
      </section>

      <section className="bg-bone py-20">
        <div className="mx-auto max-w-7xl px-6">
          <Label>Ejes de prevención</Label>
          <h2 className="mt-3 max-w-3xl font-display text-4xl font-semibold text-night min-[1000px]:text-5xl">
            Cuatro frentes <em className="font-normal text-primary">para bajar el riesgo</em>
          </h2>
          <div className="mt-10 grid gap-5 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-4">
            {TREE.map(([t, desc, img]) => (
              <article key={t} className="overflow-hidden rounded-2xl bg-white">
                <Photo src={img} alt="" className="aspect-[4/3] w-full" />
                <div className="p-6">
                  <h3 className="font-display text-2xl font-semibold text-night">{t}</h3>
                  <p className="mt-2 text-sm text-mute">{desc}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-12 grid items-center gap-6 rounded-3xl bg-night p-8 text-white min-[900px]:grid-cols-[1fr_auto] min-[900px]:p-12">
            <div>
              <Label light>Dato curioso</Label>
              <p className="mt-3 max-w-2xl font-display text-3xl">
                Ninguna persona encuestada lleva un celular secundario ("dummy") ni viaja cerca del conductor.
                Dos medidas sencillas que casi nadie practica.
              </p>
            </div>
            <Cta href="#reportar">Reporta una táctica</Cta>
          </div>
        </div>
      </section>
    </>
  )
}

/* ---------- MI PROGRESO ---------- */
export function Progress() {
  const d = useDB()
  const user = currentUser(d)
  const p = progressOf(d)
  const sits = d.situations
  const done = sits.filter((s) => s.id in p).length
  const good = sits.filter((s) => p[s.id]).length
  const completed = d.modules.filter((m) => moduleStats(d, m.id).complete).length
  if (!user) {
    return (
      <>
        <PageHead label="Mi progreso" title="Tu avance" em="se guarda con tu cuenta" img={P.busSeats}
          text="Aquí ves qué módulos completaste y en qué situaciones tomaste la mejor decisión." />
        <section className="mx-auto max-w-3xl px-6 py-16">
          <div className="rounded-3xl bg-night p-8 text-white">
            <p className="text-4xl" aria-hidden>🔒</p>
            <h2 className="mt-3 font-display text-3xl font-semibold">Inicia sesión para ver y guardar tu progreso</h2>
            <p className="mt-3 text-white/75">Las simulaciones y tu progreso necesitan una cuenta. El foro y los reportes siguen abiertos para todos.</p>
            <ul className="mt-5 grid gap-2 text-sm text-white/90">
              <li>✓ Guarda tus decisiones y retoma el módulo donde lo dejaste.</li>
              <li>✓ Consulta qué situaciones dominas y cuáles debes repasar.</li>
              <li>✓ Tu avance te sigue en cualquier dispositivo.</li>
            </ul>
            <a href="#cuenta" className="mt-7 inline-block rounded-full bg-signal px-7 py-3 text-sm font-bold text-night transition hover:bg-white">Iniciar sesión o crear cuenta</a>
          </div>
        </section>
      </>
    )
  }
  return (
    <>
      <PageHead label="Mi progreso" title={user ? `Hola, ${user.name.split(' ')[0]}.` : 'Tu avance'} em="Así vas" img={P.busSeats}
        text="Revisa qué módulos has completado y en qué situaciones tomaste la mejor decisión." />
      <section className="mx-auto max-w-5xl px-6 py-16">
        <div className="grid gap-5 min-[700px]:grid-cols-3">
          {[[`${completed}/${d.modules.length}`, 'módulos completados'], [`${done}/${sits.length}`, 'situaciones resueltas'], [done ? `${Math.round((good / done) * 100)}%` : '—', 'decisiones seguras']].map(([n, t]) => (
            <div key={t} className="rounded-2xl bg-night p-7 text-white">
              <p className="font-display text-6xl font-semibold text-signal">{n}</p>
              <p className="mt-1 text-white/70">{t}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 space-y-10">
          {d.modules.map((m) => {
            const st = moduleStats(d, m.id)
            return (
              <div key={m.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="font-display text-3xl font-semibold text-night">{m.title}</h2>
                  <a href={`#modulos/${m.id}`} className="text-sm font-semibold text-primary">{st.complete ? 'Repasar' : 'Continuar'} →</a>
                </div>
                <div className="mt-3"><ProgressBar done={st.done} total={st.total} /></div>
                <ul className="mt-4 divide-y divide-rule rounded-2xl border border-rule">
                  {d.situations.filter((s) => s.moduleId === m.id).map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                      <span>{s.where}</span>
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${!(s.id in p) ? 'bg-bone text-mute' : p[s.id] ? 'bg-ok/15 text-ok' : 'bg-alert/15 text-alert'}`}>
                        {!(s.id in p) ? 'Pendiente' : p[s.id] ? 'Decisión segura' : 'A repasar'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
        {done > 0 && (
          <button onClick={() => { if (confirm('¿Reiniciar todo tu progreso?')) resetProgress() }}
            className="mt-10 rounded-full border border-rule px-6 py-2.5 text-sm font-semibold text-mute hover:border-alert hover:text-alert">
            Reiniciar progreso
          </button>
        )}
        {done > 0 && <div className="mt-14"><SiteFeedbackCard /></div>}
      </section>
    </>
  )
}

const RATE_LABELS = ['Nada', 'Poco', 'Regular', 'Bastante', 'Mucho']
const OPTS3: [('si' | 'tal_vez' | 'no'), string][] = [['si', 'Sí'], ['tal_vez', 'Tal vez'], ['no', 'No']]

/* ---------- ENCUESTA GENERAL DE LA PLATAFORMA ---------- */
const BEST: [string, string, string][] = [
  ['problema', 'El problema', 'Qué es el bolseo y por qué ocurre'],
  ['modulos', 'Módulos', 'Simulaciones con situaciones y videos'],
  ['recomendaciones', 'Recomendaciones', 'Qué hacer en cada momento del viaje'],
  ['comunidad', 'Comunidad', 'Foro para compartir experiencias'],
  ['progreso', 'Mi progreso', 'Tu avance y resultados'],
  ['reportar', 'Reportar', 'Avisar de un robo o zona de riesgo'],
]

export function SiteFeedbackCard() {
  const d = useDB()
  const user = currentUser(d)
  const uid = user?.id ?? 'visitante'
  const key = `va-site-feedback-${uid}`
  const [sent, setSent] = useState(() => { try { return localStorage.getItem(key) === '1' } catch { return false } })
  const [v, setV] = useState({ ease: 0, design: 0, clarity: 0, recommend: '' as '' | 'si' | 'tal_vez' | 'no', best: [] as string[], comment: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const options = BEST
  const answered = [v.ease, v.design, v.clarity, v.best.length, v.recommend].filter(Boolean).length
  const ready = answered === 5

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true); setErr('')
    try {
      await sendSiteFeedback({ ease: v.ease, design: v.design, clarity: v.clarity, recommend: v.recommend as 'si', best: v.best, comment: v.comment })
      try { localStorage.setItem(key, '1') } catch { /* sin almacenamiento */ }
      setSent(true)
    } catch (e) { setErr(e instanceof Error ? e.message : 'No se pudo enviar. Intenta de nuevo.') }
    finally { setBusy(false) }
  }

  if (!user) {
    return (
      <div className="rounded-3xl bg-night p-8 text-white">
        <h2 className="font-display text-3xl font-semibold">Inicia sesión para dar tu opinión</h2>
        <p className="mt-2 text-white/75">Cada persona responde una sola vez, así los resultados son confiables. Tus respuestas siguen siendo anónimas.</p>
        <a href="#cuenta" className="mt-6 inline-block rounded-full bg-signal px-7 py-3 text-sm font-bold text-night transition hover:bg-white">Iniciar sesión o crear cuenta</a>
      </div>
    )
  }

  if (sent) {
    return (
      <div className="rounded-3xl bg-night p-8 text-white">
        <p className="font-display text-3xl">¡Gracias por ayudarnos a mejorar!</p>
        <p className="mt-2 text-white/75">Tu opinión es anónima y la usaremos para mejorar Viaja Alerta.</p>
      </div>
    )
  }

  const step = (n: number, title: string, hint: string) => (
    <div className="flex items-start gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-signal font-bold text-night">{n}</span>
      <div><h3 className="font-display text-2xl font-semibold leading-tight">{title}</h3><p className="text-sm text-white/65">{hint}</p></div>
    </div>
  )
  const rate = (field: 'ease' | 'design' | 'clarity', q: string) => (
    <div>
      <p className="text-sm font-semibold">{q}</p>
      <div className="mt-2 flex gap-1.5" role="radiogroup" aria-label={q}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={v[field] === n} title={RATE_LABELS[n - 1]}
            onClick={() => setV({ ...v, [field]: n })}
            className={`size-10 rounded-full border text-sm font-bold transition ${v[field] === n ? 'border-signal bg-signal text-night' : 'border-white/30 hover:border-signal'}`}>{n}</button>
        ))}
      </div>
      <div className="mt-1 flex max-w-[15.5rem] justify-between text-[0.65rem] text-white/55"><span>1 · Nada</span><span>5 · Mucho</span></div>
    </div>
  )
  const toggle = (id: string) => setV({ ...v, best: v.best.includes(id) ? v.best.filter((x) => x !== id) : [...v.best, id] })

  return (
    <div className="rounded-3xl bg-night p-6 text-white min-[700px]:p-8">
      <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-signal">Opinión sobre la plataforma · 2 minutos · una por persona · anónima</p>
      <h2 className="mt-1 font-display text-3xl font-semibold">Ayúdanos a mejorar Viaja Alerta</h2>
      <p className="mt-1 text-sm text-white/70">Son 3 bloques cortos. Responde sobre la plataforma en general.</p>

      <div className="mt-7 space-y-8">
        <section>
          {step(1, 'Tu experiencia', 'Califica del 1 (nada) al 5 (mucho).')}
          <div className="mt-4 grid gap-6 min-[700px]:grid-cols-3">
            {rate('ease', '¿Qué tan fácil fue usar la plataforma?')}
            {rate('design', '¿Qué tan claras y agradables son las pantallas?')}
            {rate('clarity', '¿Qué tan claro te quedó cómo prevenir el robo de tu celular?')}
          </div>
        </section>

        <section>
          {step(2, '¿Qué te sirvió?', 'Marca todas las secciones que quieras, puedes elegir varias.')}
          <div className="mt-4 grid gap-2 min-[700px]:grid-cols-2" role="group" aria-label="Secciones que te sirvieron">
            {options.map(([id, label, hint]) => {
              const on = v.best.includes(id)
              return (
                <button key={id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(id)}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${on ? 'border-signal bg-signal/15' : 'border-white/25 hover:border-signal'}`}>
                  <span className={`grid size-5 shrink-0 place-items-center rounded border text-xs font-black ${on ? 'border-signal bg-signal text-night' : 'border-white/40'}`}>{on ? '✓' : ''}</span>
                  <span><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-white/60">{hint}</span></span>
                </button>
              )
            })}
          </div>
        </section>

        <section>
          {step(3, 'Para terminar', '')}
          <div className="mt-4">
            <p className="text-sm font-semibold">¿Recomendarías Viaja Alerta a un compañero?</p>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
              {OPTS3.map(([val, label]) => (
                <button key={val} type="button" role="radio" aria-checked={v.recommend === val} onClick={() => setV({ ...v, recommend: val })}
                  className={`rounded-full border px-5 py-2 text-sm font-semibold transition ${v.recommend === val ? 'border-signal bg-signal text-night' : 'border-white/30 hover:border-signal'}`}>{label}</button>
              ))}
            </div>
          </div>
          <label className="mt-5 block text-sm font-semibold" htmlFor="site-fb-comment">¿Qué mejorarías? <span className="font-normal text-white/55">(opcional)</span></label>
          <textarea id="site-fb-comment" value={v.comment} maxLength={500} rows={3}
            onChange={(e) => setV({ ...v, comment: e.target.value })}
            className="mt-2 w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-signal focus:outline-none"
            placeholder="Una idea, algo que no entendiste o que te gustaría ver…" />
        </section>
      </div>

      {err && <p role="alert" className="mt-4 text-sm font-semibold text-signal">{err}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" onClick={submit} disabled={!ready || busy}
          className="rounded-full bg-signal px-7 py-3 text-sm font-bold text-night transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? 'Enviando…' : 'Enviar opinión'}
        </button>
        <span className="text-xs text-white/60">{ready ? 'Listo para enviar.' : `${answered} de 5 preguntas obligatorias contestadas`}</span>
      </div>
    </div>
  )
}

export function Opinion() {
  return (
    <>
      <PageHead label="Tu opinión" title="Cuéntanos qué te" em="pareció" img={P.busSeats}
        text="Tu opinión nos ayuda a mejorar la plataforma. Son 3 bloques cortos y se responde una sola vez por cuenta." />
      <section className="mx-auto max-w-3xl px-6 py-16"><SiteFeedbackCard /></section>
    </>
  )
}