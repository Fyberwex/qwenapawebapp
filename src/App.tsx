import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLiveMonitor, type MonitorStatus } from "./hooks/useLiveMonitor";
import Odometer from "./components/Odometer";
import Sparkline from "./components/Sparkline";
import EventFeed from "./components/EventFeed";
import HowItWorks from "./components/HowItWorks";
import {
  chatPageUrl,
  formatCount,
  formatDuration,
  hasPersian,
  watchPageUrl,
} from "./lib/aparat";

/* ---------------------------------- utils ---------------------------------- */

function sanitizeUsername(raw: string): string {
  const urlMatch = raw.match(/aparat\.com\/([A-Za-z0-9_.\-]+)/i);
  const base = urlMatch ? urlMatch[1] : raw;
  return base.replace(/^@/, "").trim().replace(/\/+$/, "").slice(0, 40) || "SEPEHRSPR1";
}

function useNow(step = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), step);
    return () => window.clearInterval(t);
  }, [step]);
  return now;
}

/* ------------------------------- small pieces ------------------------------ */

function BroadcastMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-ink-700)" />
      <circle cx="16" cy="16" r="3.6" fill="var(--color-live)" />
      <path
        d="M9 9a9.9 9.9 0 0 0 0 14M23 9a9.9 9.9 0 0 1 0 14"
        stroke="var(--color-amber-hi)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StatusBadge({ status }: { status: MonitorStatus }) {
  const map: Record<MonitorStatus, { label: string; cls: string; dot: string; ring: boolean }> = {
    live: { label: "LIVE", cls: "border-live/50 bg-live/10 text-live", dot: "bg-live", ring: true },
    offline: { label: "OFFLINE", cls: "border-ink-500/70 bg-ink-700/40 text-fog-400", dot: "bg-fog-500", ring: false },
    connecting: { label: "TUNING…", cls: "border-amber-hi/50 bg-amber-hi/10 text-amber-hi", dot: "bg-amber-hi blink-soft", ring: false },
    idle: { label: "STANDBY", cls: "border-ink-500/70 bg-ink-700/40 text-fog-400", dot: "bg-fog-500", ring: false },
    error: { label: "LINK DOWN", cls: "border-amber-hi/60 bg-amber-hi/10 text-amber-hi", dot: "bg-amber-hi blink-soft", ring: false },
  };
  const m = map[status];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[0.68rem] font-bold tracking-[0.18em] ${m.cls}`}
    >
      <span className="relative inline-flex h-2 w-2">
        {m.ring && <span className={`pulse-ring absolute inset-0 rounded-full ${m.dot}`} />}
        <span className={`relative h-2 w-2 rounded-full ${m.dot}`} />
      </span>
      {m.label}
    </span>
  );
}

function Avatar({ src, name, username }: { src: string | null; name: string | null; username: string }) {
  const [failed, setFailed] = useState(false);
  const initial = (name || username || "?").trim().charAt(0).toUpperCase();
  if (!src || failed) {
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink-500/70 bg-ink-700 font-display text-sm font-bold text-amber-hi">
        {initial}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={name || username}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-full border border-ink-500/70 object-cover"
    />
  );
}

const INTERVALS = [
  { ms: 3000, label: "3s" },
  { ms: 5000, label: "5s" },
  { ms: 10000, label: "10s" },
  { ms: 30000, label: "30s" },
];

/* ----------------------------------- app ----------------------------------- */

export default function App() {
  const initialUser = useMemo(() => {
    const param = new URLSearchParams(window.location.search).get("u");
    return sanitizeUsername(param ?? "SEPEHRSPR1");
  }, []);

  const [input, setInput] = useState(initialUser);
  const [tracked, setTracked] = useState(initialUser);
  const [intervalMs, setIntervalMs] = useState(5000);
  const [paused, setPaused] = useState(false);
  const [demo, setDemo] = useState(false);

  const m = useLiveMonitor(tracked, intervalMs, paused, demo);
  const now = useNow(1000);

  /* flash + kick on every change — re-triggered via class toggle so the
     odometer is never remounted (a remount would kill the digit roll) */
  const [flash, setFlash] = useState<{ key: number; dir: "up" | "down" }>({ key: 0, dir: "up" });
  const [animCls, setAnimCls] = useState("");
  const seenChangeRef = useRef<number | null>(null);
  useEffect(() => {
    if (m.lastChangeAt && m.lastChangeAt !== seenChangeRef.current) {
      seenChangeRef.current = m.lastChangeAt;
      setFlash((f) => ({ key: f.key + 1, dir: (m.lastDelta ?? 0) >= 0 ? "up" : "down" }));
    }
  }, [m.lastChangeAt, m.lastDelta]);

  useEffect(() => {
    if (flash.key === 0) return;
    setAnimCls("");
    const t = window.setTimeout(
      () => setAnimCls(flash.dir === "up" ? "flash-up" : "flash-down"),
      45
    );
    return () => window.clearTimeout(t);
  }, [flash]);

  const chips = useMemo(
    () => m.events.filter((e) => e.kind === "up" || e.kind === "down").slice(0, 4),
    [m.events]
  );

  const avg = useMemo(() => {
    if (m.history.length === 0) return null;
    return Math.round(m.history.reduce((a, p) => a + p.v, 0) / m.history.length);
  }, [m.history]);

  const net = useMemo(() => {
    if (m.history.length < 2) return null;
    return m.history[m.history.length - 1].v - m.history[0].v;
  }, [m.history]);

  const streamUptime = useMemo(() => {
    const raw = m.snapshot?.startDate;
    if (!raw) return null;
    const t = new Date(raw.replace(" ", "T")).getTime();
    if (Number.isNaN(t)) return null;
    return formatDuration(now - t);
  }, [m.snapshot?.startDate, now]);

  const sessionUptime = m.sessionStart ? formatDuration(now - m.sessionStart) : "00:00";
  const sinceChange = m.lastChangeAt ? Math.max(0, Math.floor((now - m.lastChangeAt) / 1000)) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTracked(sanitizeUsername(input));
  };

  const displayName = m.streamer?.name ?? m.snapshot?.streamer.name ?? null;
  const followers = m.streamer?.followers ?? m.snapshot?.streamer.followers ?? null;
  const title = m.snapshot?.title ?? null;
  const routeLabel =
    m.route === "direct"
      ? "via direct API"
      : m.route
        ? `via ${m.route} relay`
        : "no route yet";

  return (
    <div className="relative min-h-screen">
      {/* ambient layers */}
      <div className="bg-grid-layer pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(560px 380px at 12% -6%, rgba(255,178,36,0.10), transparent 70%)," +
            "radial-gradient(640px 460px at 96% 12%, rgba(69,214,224,0.08), transparent 70%)," +
            "radial-gradient(720px 520px at 50% 112%, rgba(255,77,94,0.07), transparent 72%)",
        }}
      />
      <div className="scanline pointer-events-none fixed inset-x-0 top-0 z-0 h-40" aria-hidden="true" />
      <div className="noise-layer pointer-events-none fixed inset-0 z-0" aria-hidden="true" />

      <div className="relative z-10 mx-auto max-w-[1180px] px-4 pb-14 sm:px-6">
        {/* ------------------------------ top bar ------------------------------ */}
        <header className="rise-in flex flex-wrap items-center gap-x-5 gap-y-3 py-5">
          <div className="flex items-center gap-3">
            <BroadcastMark />
            <div className="leading-tight">
              <p className="font-display text-[1.02rem] font-bold tracking-wide text-fog-100">
                LIVE<span className="text-amber-hi">COUNT</span>
              </p>
              <p className="font-mono text-[0.62rem] tracking-[0.28em] text-fog-500 uppercase">
                aparat audience monitor
              </p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden rounded-full border border-ink-500/70 bg-ink-800/70 px-3 py-1 font-mono text-[0.64rem] tracking-[0.12em] text-teal-hi sm:inline-block">
              {routeLabel}
            </span>

            <button
              onClick={() => setDemo((d) => !d)}
              className={`btn-ghost rounded-lg border px-3 py-1.5 font-mono text-[0.66rem] font-bold tracking-[0.14em] uppercase ${
                demo
                  ? "border-teal-hi/60 bg-teal-hi/10 text-teal-hi"
                  : "border-ink-500/70 text-fog-400"
              }`}
              title="Simulated signal — for previewing the motion when Aparat is unreachable"
            >
              sim {demo ? "on" : "off"}
            </button>

            <button
              onClick={() => setPaused((p) => !p)}
              className={`btn-ghost flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-[0.66rem] font-bold tracking-[0.14em] uppercase ${
                paused
                  ? "border-amber-hi/60 bg-amber-hi/10 text-amber-hi"
                  : "border-ink-500/70 text-fog-400"
              }`}
            >
              {paused ? (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
                  <path d="M1.5 0.8l7.5 4.2-7.5 4.2z" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
                  <rect x="1" y="0.8" width="2.6" height="8.4" rx="0.8" />
                  <rect x="6.4" y="0.8" width="2.6" height="8.4" rx="0.8" />
                </svg>
              )}
              {paused ? "resume" : "pause"}
            </button>
          </div>
        </header>

        {/* --------------------------- command strip --------------------------- */}
        <form
          onSubmit={submit}
          className="rise-in panel mb-4 flex flex-wrap items-center gap-3 p-3"
          style={{ animationDelay: "60ms" }}
        >
          <label className="field flex min-w-[230px] flex-1 items-center gap-2 px-3 py-2 sm:max-w-[380px]">
            <span className="font-mono text-[0.9rem] font-bold text-amber-hi">@</span>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="streamer username"
              spellCheck={false}
              autoCapitalize="none"
              className="w-full bg-transparent font-mono text-[0.86rem] text-fog-100 outline-none placeholder:text-fog-500"
              aria-label="Aparat streamer username"
            />
          </label>
          <button
            type="submit"
            className="btn-solid rounded-lg bg-amber-hi px-5 py-2 font-display text-[0.72rem] font-bold tracking-[0.12em] text-ink-950 uppercase"
          >
            Track
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-ink-500/70 bg-ink-900/70 p-1">
            <span className="px-2 font-mono text-[0.6rem] tracking-[0.16em] text-fog-500 uppercase">
              poll
            </span>
            {INTERVALS.map((iv) => (
              <button
                key={iv.ms}
                type="button"
                onClick={() => setIntervalMs(iv.ms)}
                className={`btn-ghost rounded-md px-2.5 py-1 font-mono text-[0.68rem] font-bold ${
                  intervalMs === iv.ms ? "bg-ink-600 text-amber-hi" : "text-fog-400"
                }`}
              >
                {iv.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-3">
            <span className="hidden font-mono text-[0.64rem] tracking-[0.14em] text-fog-500 uppercase md:inline">
              session {sessionUptime}
            </span>
            <a
              href={watchPageUrl(tracked)}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost flex items-center gap-1.5 rounded-lg border border-ink-500/70 px-3 py-1.5 font-mono text-[0.66rem] tracking-[0.12em] text-fog-300 uppercase"
            >
              open on aparat
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M3 9l6-6M9 3H4.5M9 3v4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          </div>
        </form>

        {/* ------------------------------- console ------------------------------ */}
        <main className="grid grid-cols-12 gap-4">
          {/* counter panel */}
          <section
            className={`panel rise-in relative col-span-12 overflow-hidden p-6 lg:col-span-8 ${
              m.status === "offline" ? "opacity-90" : ""
            }`}
            style={{ animationDelay: "120ms" }}
            aria-label="Live audience counter"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar
                  src={m.streamer?.avatar ?? m.snapshot?.streamer.avatar ?? null}
                  name={displayName}
                  username={tracked}
                />
                <div className="leading-tight">
                  <p className="flex items-center gap-1.5 font-semibold text-[0.95rem] text-fog-100">
                    {displayName || tracked}
                    {m.streamer?.official && (
                      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-label="official">
                        <circle cx="8" cy="8" r="7" fill="var(--color-teal-hi)" />
                        <path d="M5 8.2l2 2 4-4.4" stroke="#0b0f16" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </p>
                  <p className="font-mono text-[0.68rem] text-fog-500">
                    @{tracked}
                    {followers !== null && (
                      <span className="text-fog-400"> · {formatCount(followers)} followers</span>
                    )}
                    {m.snapshot?.streamPeak != null && (
                      <span className="text-fog-400">
                        {" "}
                        · peak {formatCount(m.snapshot.streamPeak)}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <StatusBadge status={m.status} />
            </div>

            {title && m.status === "live" && (
              <p
                className={`mt-3 truncate rounded-lg border border-ink-600/60 bg-ink-900/60 px-3 py-1.5 text-[0.8rem] text-fog-300 ${
                  hasPersian(title) ? "text-right" : ""
                }`}
                dir={hasPersian(title) ? "rtl" : "ltr"}
                title={title}
              >
                {title}
                {streamUptime && (
                  <span className="float-left font-mono text-[0.64rem] text-fog-500" dir="ltr">
                    on air {streamUptime}
                  </span>
                )}
              </p>
            )}

            {/* the number itself */}
            <div className="relative mt-8 mb-2 text-center">
              {/* floating delta chips */}
              <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center">
                {chips.map((c, i) => (
                  <span
                    key={c.id}
                    className={`absolute rounded-full border px-3 py-1 font-mono text-[0.78rem] font-bold tabular-nums ${
                      c.kind === "up"
                        ? "chip-rise border-gain/50 bg-gain/10 text-gain"
                        : "chip-fall border-loss/50 bg-loss/10 text-loss"
                    }`}
                    style={{ top: `${-8 + i * 34}px` }}
                  >
                    {(c.delta ?? 0) > 0 ? "+" : ""}
                    {c.delta?.toLocaleString("en-US")}
                  </span>
                ))}
              </div>

              <div className={`mx-auto inline-block rounded-2xl px-6 py-3 ${animCls}`}>
                <div className={animCls ? "kick" : ""}>
                  <p
                    className={`font-mono font-extrabold tracking-tight tabular-nums leading-none text-[clamp(3.6rem,10.5vw,8.2rem)] ${
                      m.status === "offline" ? "text-fog-500" : "text-fog-100"
                    }`}
                    aria-live="polite"
                  >
                    <Odometer value={m.count} spinKey={flash.key} />
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
                <span className="font-display text-[0.72rem] font-bold tracking-[0.3em] text-fog-400 uppercase">
                  online users
                </span>
                <code className="rounded-md border border-teal-hi/30 bg-teal-hi/5 px-2 py-0.5 font-mono text-[0.66rem] text-teal-hi">
                  .liveCount_online_users
                </code>
              </div>

              <p className="mt-2 h-5 font-mono text-[0.72rem] tabular-nums">
                {m.status === "live" && m.lastDelta !== null && sinceChange !== null ? (
                  <span className={m.lastDelta >= 0 ? "text-gain" : "text-loss"}>
                    {m.lastDelta >= 0 ? "▲ +" : "▼ "}
                    {m.lastDelta.toLocaleString("en-US")} · {sinceChange}s ago
                  </span>
                ) : m.status === "live" ? (
                  <span className="text-fog-500">holding steady — polling every {intervalMs / 1000}s</span>
                ) : m.status === "connecting" ? (
                  <span className="text-amber-hi blink-soft">acquiring signal…</span>
                ) : m.status === "offline" ? (
                  <span className="text-fog-500">
                    channel is offline — last known value dimmed ·{" "}
                    <a
                      href={chatPageUrl(tracked)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-teal-hi underline decoration-teal-hi/40 underline-offset-2 hover:decoration-teal-hi"
                    >
                      open chat page
                    </a>
                  </span>
                ) : (
                  <span className="text-amber-hi">signal lost — retrying…</span>
                )}
              </p>
            </div>

            {m.status === "error" && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-hi/40 bg-amber-hi/5 px-4 py-3">
                <p className="min-w-0 flex-1 text-[0.78rem] text-amber-hi">
                  All routes failed ({m.error ?? "network"}). Aparat may be blocking this origin —
                  retrying automatically, or flip on <strong>SIM</strong> to preview the motion.
                </p>
                <button
                  onClick={m.retry}
                  className="btn-ghost rounded-md border border-amber-hi/50 px-3 py-1.5 font-mono text-[0.66rem] font-bold tracking-[0.12em] text-amber-hi uppercase"
                >
                  retry now
                </button>
              </div>
            )}

            {demo && (
              <p className="mt-4 rounded-lg border border-teal-hi/30 bg-teal-hi/5 px-4 py-2 text-center font-mono text-[0.66rem] tracking-[0.16em] text-teal-hi uppercase">
                simulated signal — not real aparat data
              </p>
            )}
          </section>

          {/* right rail */}
          <aside className="col-span-12 flex flex-col gap-4 lg:col-span-4">
            <section className="panel rise-in p-5" style={{ animationDelay: "180ms" }}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="panel-label">audience trend</h2>
                <span className="font-mono text-[0.64rem] text-fog-500">
                  last {m.history.length} polls
                </span>
              </div>
              <Sparkline data={m.history} lastDelta={m.lastDelta} />
            </section>

            <section className="panel rise-in flex-1 p-5" style={{ animationDelay: "240ms" }}>
              <h2 className="panel-label mb-4">telemetry</h2>
              <dl className="grid grid-cols-2 gap-3">
                {[
                  { k: "peak", v: m.peak !== null ? formatCount(m.peak) : "—", accent: "text-gain", bump: m.peak },
                  { k: "low", v: m.low !== null ? formatCount(m.low) : "—", accent: "text-loss", bump: m.low },
                  { k: "average", v: avg !== null ? formatCount(avg) : "—", accent: "text-fog-100", bump: avg },
                  { k: "net Δ session", v: net !== null ? `${net >= 0 ? "+" : ""}${formatCount(net)}` : "—", accent: net !== null && net < 0 ? "text-loss" : "text-gain", bump: net },
                  { k: "polls", v: String(m.updates), accent: "text-teal-hi", bump: m.updates },
                  { k: "changes", v: String(m.changes), accent: "text-amber-hi", bump: m.changes },
                ].map((s) => (
                  <div key={s.k} className="rounded-lg border border-ink-600/60 bg-ink-900/50 px-3 py-2.5">
                    <dt className="font-mono text-[0.6rem] tracking-[0.18em] text-fog-500 uppercase">
                      {s.k}
                    </dt>
                    <dd key={String(s.bump)} className={`feed-in mt-1 font-mono text-[1.05rem] font-bold tabular-nums ${s.accent}`}>
                      {s.v}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </aside>

          {/* signal log */}
          <section className="panel rise-in col-span-12 lg:col-span-7" style={{ animationDelay: "300ms" }}>
            <div className="flex items-center justify-between border-b border-ink-600/60 px-5 py-3.5">
              <h2 className="panel-label !text-fog-300">signal log</h2>
              <span className="font-mono text-[0.64rem] text-fog-500">
                {m.events.length} event{m.events.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="p-2">
              <EventFeed events={m.events} />
            </div>
          </section>

          {/* how it works */}
          <section className="panel rise-in col-span-12 lg:col-span-5" style={{ animationDelay: "360ms" }}>
            <HowItWorks username={tracked} />
          </section>
        </main>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-ink-700/70 pt-5">
          <p className="font-mono text-[0.64rem] tracking-[0.1em] text-fog-500">
            reads <span className="text-fog-400">/api/fa/v2/Live/LiveStream/show/username/{tracked}</span> —
            the same payload the chat-page badge polls
          </p>
          <p className="font-mono text-[0.64rem] tracking-[0.1em] text-fog-500">
            unaffiliated with aparat · refresh {intervalMs / 1000}s
          </p>
        </footer>
      </div>
    </div>
  );
}
