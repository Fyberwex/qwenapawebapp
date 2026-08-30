import type { ReactElement } from "react";
import type { FeedEvent } from "../hooks/useLiveMonitor";
import { formatClock, formatCount } from "../lib/aparat";

function ArrowUp() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 10V2M6 2L2.5 5.5M6 2l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowDown() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 2v8M6 10l3.5-3.5M6 10L2.5 6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Dot() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <circle cx="6" cy="6" r="3" fill="currentColor" />
    </svg>
  );
}

function Warn() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 1.5L11 10H1L6 1.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M6 5v2.2M6 8.8v.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

const STYLES: Record<FeedEvent["kind"], { color: string; Icon: () => ReactElement }> = {
  up: { color: "text-gain", Icon: ArrowUp },
  down: { color: "text-loss", Icon: ArrowDown },
  info: { color: "text-teal-hi", Icon: Dot },
  warn: { color: "text-amber-hi", Icon: Warn },
};

export default function EventFeed({ events }: { events: FeedEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="px-4 py-8 text-center font-mono text-[0.7rem] tracking-[0.18em] text-fog-500 uppercase">
        no signal events yet
      </p>
    );
  }

  return (
    <ul className="log-scroll max-h-[300px] space-y-[3px] overflow-y-auto pr-1">
      {events.map((ev) => {
        const { color, Icon } = STYLES[ev.kind];
        return (
          <li
            key={ev.id}
            className="feed-in flex items-center gap-3 rounded-lg px-3 py-[7px] transition-colors hover:bg-ink-700/40"
          >
            <span className="font-mono text-[0.68rem] text-fog-500 tabular-nums">
              {formatClock(ev.ts)}
            </span>
            <span className={`shrink-0 ${color}`}>
              <Icon />
            </span>
            <span className="min-w-0 flex-1 truncate text-[0.82rem] text-fog-200">
              {ev.kind === "up" || ev.kind === "down" ? (
                <>
                  <span className={`font-mono font-bold ${color} tabular-nums`}>
                    {ev.delta !== null && ev.delta > 0 ? "+" : ""}
                    {ev.delta?.toLocaleString("en-US")}
                  </span>
                  <span className="text-fog-500"> → </span>
                  <span className="font-mono font-semibold text-fog-100 tabular-nums">
                    {ev.to !== null ? formatCount(ev.to) : "—"}
                  </span>
                  <span className="ml-2 text-[0.7rem] text-fog-500">
                    from {ev.from !== null ? formatCount(ev.from) : "—"}
                  </span>
                </>
              ) : (
                <span className="text-fog-300">{ev.note}</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
