import { useCallback, useEffect, useRef, useState } from "react";
import {
  createSimulator,
  fetchLiveSnapshot,
  fetchStreamerProfile,
  SIM_STREAMER,
  SIM_TITLE,
  SIM_PEAK,
  type LiveSnapshot,
  type Route,
  type StreamerInfo,
} from "../lib/aparat";

export type MonitorStatus = "idle" | "connecting" | "live" | "offline" | "error";

export interface HistoryPoint {
  t: number;
  v: number;
}

export interface FeedEvent {
  id: number;
  ts: number;
  kind: "up" | "down" | "info" | "warn";
  delta: number | null;
  to: number | null;
  from: number | null;
  note?: string;
}

export interface MonitorState {
  status: MonitorStatus;
  count: number | null;
  lastDelta: number | null;
  lastChangeAt: number | null;
  snapshot: LiveSnapshot | null;
  streamer: StreamerInfo | null;
  history: HistoryPoint[];
  events: FeedEvent[];
  peak: number | null;
  low: number | null;
  updates: number;
  changes: number;
  sessionStart: number | null;
  route: Route | null;
  error: string | null;
}

const HISTORY_CAP = 140;
const EVENTS_CAP = 42;

let eventId = 0;
const nextEventId = () => ++eventId;

export function useLiveMonitor(
  username: string,
  intervalMs: number,
  paused: boolean,
  demo: boolean
) {
  const [state, setState] = useState<MonitorState>({
    status: "idle",
    count: null,
    lastDelta: null,
    lastChangeAt: null,
    snapshot: null,
    streamer: null,
    history: [],
    events: [],
    peak: null,
    low: null,
    updates: 0,
    changes: 0,
    sessionStart: null,
    route: null,
    error: null,
  });

  const prevCountRef = useRef<number | null>(null);
  const offlineLoggedRef = useRef(false);
  const simRef = useRef<(() => number) | null>(null);
  const [pollTick, setPollTick] = useState(0);

  const pushEvent = useCallback((ev: Omit<FeedEvent, "id" | "ts">) => {
    setState((s) => ({
      ...s,
      events: [{ id: nextEventId(), ts: Date.now(), ...ev }, ...s.events].slice(0, EVENTS_CAP),
    }));
  }, []);

  const applyReading = useCallback(
    (reading: { count: number | null; isLive: boolean; snapshot: LiveSnapshot | null }) => {
      const { count, isLive, snapshot } = reading;
      const prev = prevCountRef.current;
      const newEvents: FeedEvent[] = [];

      if (isLive && count !== null) {
        offlineLoggedRef.current = false;
        if (prev === null) {
          newEvents.push({
            id: nextEventId(),
            ts: Date.now(),
            kind: "info",
            delta: null,
            to: count,
            from: null,
            note: "locked onto stream — first reading",
          });
        } else if (count !== prev) {
          newEvents.push({
            id: nextEventId(),
            ts: Date.now(),
            kind: count > prev ? "up" : "down",
            delta: count - prev,
            to: count,
            from: prev,
          });
        }
      }

      setState((s) => {
        let { peak, low, changes, lastDelta, lastChangeAt } = s;
        const history = [...s.history];

        if (isLive && count !== null) {
          if (prev !== null && count !== prev) {
            lastDelta = count - prev;
            lastChangeAt = Date.now();
            changes += 1;
          }
          history.push({ t: Date.now(), v: count });
          if (history.length > HISTORY_CAP) history.splice(0, history.length - HISTORY_CAP);
          if (peak === null || count > peak) peak = count;
          if (low === null || count < low) low = count;
        }

        return {
          ...s,
          status: isLive ? "live" : "offline",
          count: isLive ? count : s.count,
          lastDelta: isLive ? lastDelta : s.lastDelta,
          lastChangeAt: isLive ? lastChangeAt : s.lastChangeAt,
          snapshot: snapshot ?? s.snapshot,
          history,
          events: [...newEvents, ...s.events].slice(0, EVENTS_CAP),
          peak,
          low,
          changes,
          updates: s.updates + 1,
          error: null,
          route: snapshot?.route ?? s.route,
        };
      });

      if (isLive && count !== null) prevCountRef.current = count;
    },
    []
  );

  const noteOfflineOnce = useCallback(() => {
    if (offlineLoggedRef.current) return;
    offlineLoggedRef.current = true;
    pushEvent({
      kind: "warn",
      delta: null,
      to: null,
      from: null,
      note: "channel is not live right now — endpoint answers 404",
    });
  }, [pushEvent]);

  /* ------- reset when the tracked channel (or mode) changes ------- */
  useEffect(() => {
    prevCountRef.current = null;
    offlineLoggedRef.current = false;
    simRef.current = demo ? createSimulator() : null;
    setState((s) => ({
      ...s,
      status: "connecting",
      count: null,
      lastDelta: null,
      lastChangeAt: null,
      snapshot: null,
      history: [],
      events: [],
      peak: null,
      low: null,
      updates: 0,
      changes: 0,
      sessionStart: Date.now(),
      error: null,
      route: null,
    }));
  }, [username, demo]);

  /* ------- channel profile (name / avatar / followers) ------- */
  useEffect(() => {
    let cancelled = false;
    if (demo) {
      setState((s) => ({ ...s, streamer: { ...SIM_STREAMER, username } }));
      return;
    }
    setState((s) => ({ ...s, streamer: null }));
    fetchStreamerProfile(username).then((profile) => {
      if (!cancelled) setState((s) => ({ ...s, streamer: profile }));
    });
    return () => {
      cancelled = true;
    };
  }, [username, demo]);

  /* ------- the polling loop: same cadence the chat page uses ------- */
  useEffect(() => {
    if (paused) return;
    let cancelled = false;

    const poll = async () => {
      if (cancelled) return;
      if (demo) {
        const sim = simRef.current ?? (simRef.current = createSimulator());
        const value = sim();
        applyReading({
          count: value,
          isLive: true,
          snapshot: {
            onlineUsers: value,
            isLive: true,
            title: SIM_TITLE,
            cover: null,
            startDate: null,
            streamPeak: SIM_PEAK,
            streamer: { ...SIM_STREAMER, username },
            fetchedAt: Date.now(),
            route: "direct",
          },
        });
        return;
      }
      try {
        const snap = await fetchLiveSnapshot(username);
        if (cancelled) return;
        if (snap.isLive && snap.onlineUsers !== null) {
          applyReading({ count: snap.onlineUsers, isLive: true, snapshot: snap });
        } else {
          applyReading({ count: null, isLive: false, snapshot: snap });
          noteOfflineOnce();
        }
      } catch (err) {
        if (cancelled) return;
        setState((s) => ({
          ...s,
          status: "error",
          updates: s.updates + 1,
          error: err instanceof Error ? err.message : "request failed",
        }));
      }
    };

    poll();
    const timer = window.setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [username, intervalMs, paused, demo, pollTick, applyReading, noteOfflineOnce]);

  const retry = useCallback(() => setPollTick((t) => t + 1), []);

  return { ...state, paused, retry };
}
