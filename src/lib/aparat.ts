/**
 * Aparat live-audience data layer.
 *
 * How the `liveCount_online_users` badge on https://www.aparat.com/{user}/live/chat works:
 * the chat page is a React app whose server-rendered HTML contains no number at all.
 * The pill is hydrated from Aparat's private live API:
 *
 *     GET https://www.aparat.com/api/fa/v2/Live/LiveStream/show/username/{username}
 *     → 200 {
 *         live_status: { type: "connected" | "nolive" },   // is the channel live?
 *         stat: {
 *           online_cnt: 1284,            // ← the liveCount_online_users value
 *           formatted_online_cnt: "۱٬۲۸۴", // the Persian-formatted string shown in the pill
 *           peak_cnt: 1932, total_cnt: 8411
 *         },
 *         title, startTime, profile: { name, pic_b, follow: { follower_cnt } }, …
 *       }
 *
 * The legacy v1 JSON:API exposes the same count as `data.attributes.online_users`
 * (and answers 404 with an `errors[]` body when the channel is offline), so it is
 * kept as a fallback source. The chat UI re-polls the endpoint; this module does
 * the same from the browser, with CORS relays in case the origin is blocked.
 */

export type Route = "direct" | "allorigins" | "corsproxy" | "codetabs";

export interface StreamerInfo {
  username: string;
  name: string | null;
  avatar: string | null;
  followers: number | null;
  official: boolean;
}

export interface LiveSnapshot {
  onlineUsers: number | null;
  isLive: boolean;
  title: string | null;
  cover: string | null;
  startDate: string | null;
  streamPeak: number | null;
  streamer: StreamerInfo;
  fetchedAt: number;
  route: Route;
}

const API_V1 = "https://www.aparat.com/api/fa/v1";
const API_V2 = "https://www.aparat.com/api/fa/v2";

/** Primary: the payload the live/chat page itself reads. */
export const liveStreamShowUrl = (u: string) =>
  `${API_V2}/Live/LiveStream/show/username/${u}`;
/** Legacy JSON:API fallback. */
export const liveInfoUrl = (u: string) => `${API_V1}/live/live/info/username/${u}`;
export const userInfoUrl = (u: string) => `${API_V1}/user/user/information/username/${u}`;
export const watchPageUrl = (u: string) => `https://www.aparat.com/${u}/live`;
export const chatPageUrl = (u: string) => `https://www.aparat.com/${u}/live/chat`;

const RELAYS: { name: Route; wrap: (url: string) => string }[] = [
  { name: "direct", wrap: (url) => url },
  { name: "allorigins", wrap: (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}` },
  { name: "corsproxy", wrap: (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}` },
  { name: "codetabs", wrap: (url) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}` },
];

const TIMEOUT_MS = 9000;

async function fetchJson(url: string): Promise<{ body: unknown; status: number }> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
    });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    return { body, status: res.status };
  } finally {
    window.clearTimeout(timer);
  }
}

function firstNumber(obj: Record<string, unknown> | null | undefined, keys: string[]): number | null {
  if (!obj) return null;
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  }
  return null;
}

function firstString(obj: Record<string, unknown> | null | undefined, keys: string[]): string | null {
  if (!obj) return null;
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === "string" && v.trim() !== "") return v;
  }
  return null;
}

const OFFLINE_STREAMER = (username: string): StreamerInfo => ({
  username,
  name: null,
  avatar: null,
  followers: null,
  official: false,
});

const offlineSnapshot = (username: string, route: Route): LiveSnapshot => ({
  onlineUsers: null,
  isLive: false,
  title: null,
  cover: null,
  startDate: null,
  streamPeak: null,
  streamer: OFFLINE_STREAMER(username),
  fetchedAt: Date.now(),
  route,
});

/* ------------------------- v2 payload (primary) ------------------------- */

type V2Body = {
  live_status?: { type?: string; attributes?: Record<string, unknown> };
  stat?: Record<string, unknown>;
  profile?: Record<string, unknown> & { follow?: Record<string, unknown> };
  playerOption?: { isLive?: boolean };
  [key: string]: unknown;
};

function parseV2(body: unknown, username: string, route: Route): LiveSnapshot | null {
  if (!body || typeof body !== "object" || !("live_status" in (body as object))) return null;
  const d = body as V2Body;

  const isLive = d.live_status?.type === "connected" || d.playerOption?.isLive === true;
  const onlineUsers = firstNumber(d.stat, ["online_cnt", "online"]);
  const profile = d.profile ?? {};
  const follow = (profile.follow ?? {}) as Record<string, unknown>;

  return {
    onlineUsers: isLive ? onlineUsers ?? 0 : null,
    isLive,
    title: isLive ? firstString(d, ["title"]) : null,
    cover: firstString(d.live_status?.attributes, ["cover"]),
    startDate: firstString(d, ["startTime", "last_session_start_time"]),
    streamPeak: firstNumber(d.stat, ["peak_cnt"]),
    streamer: {
      username: firstString(profile, ["username"]) ?? username,
      name: firstString(profile, ["name"]) ?? firstString(d, ["customPageName"]),
      avatar: firstString(profile, ["pic_b", "pic_m", "pic_s"]),
      followers: firstNumber(follow, ["follower_cnt"]),
      official: false,
    },
    fetchedAt: Date.now(),
    route,
  };
}

/* --------------------- v1 payload (legacy fallback) --------------------- */

type V1Body = {
  data?: { attributes?: Record<string, unknown> } | null;
  errors?: unknown[];
};

function parseV1(body: unknown, username: string, route: Route): LiveSnapshot | null {
  const json = body as V1Body;
  if (!json || Array.isArray(json.errors) || !json.data) return offlineSnapshot(username, route);

  const attrs = (json.data.attributes ?? {}) as Record<string, unknown>;
  const onlineUsers = firstNumber(attrs, [
    "online_users",
    "onlineUsers",
    "online_user",
    "users_online",
    "viewers_count",
    "viewers",
  ]);
  const hasEnded = firstString(attrs, ["end_date", "finish_date"]) !== null;
  const startDate = firstString(attrs, ["start_date", "created_at"]);
  const isLive =
    attrs.is_live === true || attrs.isLive === true || onlineUsers !== null || (!!startDate && !hasEnded);
  const user = (attrs.user ?? {}) as Record<string, unknown>;

  return {
    onlineUsers,
    isLive,
    title: firstString(attrs, ["title"]),
    cover: firstString(attrs, ["cover", "poster"]),
    startDate,
    streamPeak: null,
    streamer: {
      username,
      name: firstString(user, ["name", "title"]),
      avatar: firstString(user, ["avatar", "icon", "pic_b"]),
      followers: firstNumber(user, ["follower_cnt", "followers_cnt", "followers"]),
      official: user.is_official === true,
    },
    fetchedAt: Date.now(),
    route,
  };
}

/* ------------------------------ public API ------------------------------ */

/** Polls the same live endpoints the chat page's liveCount badge reads from. */
export async function fetchLiveSnapshot(username: string): Promise<LiveSnapshot> {
  let lastError: unknown = null;
  const targets = [
    { url: liveStreamShowUrl(username), parse: parseV2 },
    { url: liveInfoUrl(username), parse: parseV1 },
  ];

  for (const relay of RELAYS) {
    for (const target of targets) {
      try {
        const { body, status } = await fetchJson(relay.wrap(target.url));
        if (status === 404) return offlineSnapshot(username, relay.name);
        if (status >= 200 && status < 300) {
          const parsed = target.parse(body, username, relay.name);
          if (parsed) return parsed;
          lastError = new Error("unrecognized payload");
          continue;
        }
        lastError = new Error(`HTTP ${status}`);
      } catch (err) {
        lastError = err;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("All routes failed");
}

/** Channel profile (display name, avatar, followers) — fetched once per username. */
export async function fetchStreamerProfile(username: string): Promise<StreamerInfo> {
  for (const relay of RELAYS) {
    try {
      const { body, status } = await fetchJson(relay.wrap(liveStreamShowUrl(username)));
      if (status >= 200 && status < 300) {
        const snap = parseV2(body, username, relay.name);
        if (snap && (snap.streamer.name || snap.streamer.avatar)) return snap.streamer;
      }
    } catch {
      /* try next source */
    }
    try {
      const { body, status } = await fetchJson(relay.wrap(userInfoUrl(username)));
      if (status >= 200 && status < 300 && body) {
        const json = body as V1Body;
        const attrs = (json?.data?.attributes ?? {}) as Record<string, unknown>;
        const name = firstString(attrs, ["name", "title"]);
        const avatar = firstString(attrs, ["pic_b", "pic_m", "avatar", "icon"]);
        if (name || avatar) {
          return {
            username,
            name,
            avatar,
            followers: firstNumber(attrs, ["follower_cnt_num", "followers_cnt", "followers"]),
            official: attrs.official === "yes" || attrs.is_official === true,
          };
        }
      }
    } catch {
      /* try next relay */
    }
  }
  return OFFLINE_STREAMER(username);
}

/* ------------------------------------------------------------------ */
/* Simulation (clearly labelled in the UI) — for when Aparat is        */
/* unreachable from the browser or the channel is between streams.     */
/* ------------------------------------------------------------------ */

export function createSimulator(base = 1240): () => number {
  let value = base + Math.round((Math.random() - 0.5) * 160);
  let momentum = 0;
  return () => {
    momentum = momentum * 0.9 + (Math.random() - 0.48) * 26;
    const spike =
      Math.random() < 0.07 ? Math.sign(Math.random() - 0.45) * (18 + Math.random() * 70) : 0;
    value = Math.max(17, Math.round(value + momentum + spike));
    return value;
  };
}

export const SIM_STREAMER: StreamerInfo = {
  username: "SEPEHRSPR1",
  name: "Sepehr · simulation",
  avatar: null,
  followers: 48211,
  official: false,
};

export const SIM_TITLE = "پخش زنده · حالت شبیه‌سازی (demo signal)";
export const SIM_PEAK = 1932;

export function hasPersian(text: string | null | undefined): boolean {
  return !!text && /[\u0600-\u06FF]/.test(text);
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

export function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-GB", { hour12: false });
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
