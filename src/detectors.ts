import type {
  ConnectionInfo,
  ConnectionQuality,
  ConnectionType,
  EffectiveConnectionType,
  NetworkStatus,
  ReachabilityConfig,
  VpnDetectionConfig,
  VpnLikelihood,
} from "./types";

// ─── Network Information API typings (not in lib.dom) ─────────────────────────

type NavigatorConnectionLike = {
  type?: string;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
};

function getConnection(): NavigatorConnectionLike | undefined {
  if (typeof navigator === "undefined") return undefined;
  const nav = navigator as Navigator & {
    connection?: NavigatorConnectionLike;
    mozConnection?: NavigatorConnectionLike;
    webkitConnection?: NavigatorConnectionLike;
  };
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection;
}

/** Subscribe to Network Information API `change` events. Returns an unsubscribe. */
export function observeConnectionChange(listener: () => void): () => void {
  const conn = getConnection();
  if (!conn?.addEventListener) return () => undefined;
  conn.addEventListener("change", listener);
  return () => conn.removeEventListener?.("change", listener);
}

// ─── Normalisation helpers ────────────────────────────────────────────────────

function normalizeType(raw: string | undefined): ConnectionType {
  switch (raw) {
    case "wifi":
    case "cellular":
    case "ethernet":
    case "bluetooth":
    case "wimax":
    case "other":
    case "none":
      return raw;
    default:
      return "unknown";
  }
}

function normalizeEffectiveType(raw: string | undefined): EffectiveConnectionType {
  switch (raw) {
    case "slow-2g":
    case "2g":
    case "3g":
    case "4g":
      return raw;
    default:
      return "unknown";
  }
}

// ─── Online detection ─────────────────────────────────────────────────────────

export function readOnlineStatus(): NetworkStatus {
  if (typeof navigator === "undefined") return "online"; // optimistic on server
  return navigator.onLine ? "online" : "offline";
}

// ─── Slow-connection heuristic ────────────────────────────────────────────────

/**
 * A connection is considered "slow" when the effective type is 2g/slow-2g,
 * or downlink is very low, or RTT is high. Thresholds are conservative so a
 * healthy 3g+ connection is never flagged.
 */
export function isSlowConnection(conn: NavigatorConnectionLike | undefined): boolean {
  if (!conn) return false;
  const et = conn.effectiveType;
  if (et === "slow-2g" || et === "2g") return true;
  if (typeof conn.downlink === "number" && conn.downlink > 0 && conn.downlink < 0.5) return true;
  if (typeof conn.rtt === "number" && conn.rtt >= 600) return true;
  return false;
}

// ─── Build a ConnectionInfo snapshot ──────────────────────────────────────────

export function buildConnectionInfo(params?: {
  reachable?: boolean | null;
  vpn?: VpnLikelihood;
}): ConnectionInfo {
  const status = readOnlineStatus();
  const conn = getConnection();

  const type = normalizeType(conn?.type);
  const effectiveType = normalizeEffectiveType(conn?.effectiveType);
  const downlink = typeof conn?.downlink === "number" ? conn.downlink : null;
  const rtt = typeof conn?.rtt === "number" ? conn.rtt : null;
  const saveData = conn?.saveData === true;
  const slow = status === "online" && isSlowConnection(conn);
  const reachable = params?.reachable ?? null;

  let quality: ConnectionQuality;
  if (status === "offline") quality = "offline";
  else if (reachable === false) quality = "captive";
  else if (slow) quality = "slow";
  else quality = "good";

  return Object.freeze({
    status,
    quality,
    type,
    effectiveType,
    downlink,
    rtt,
    saveData,
    isSlow: slow,
    vpn: params?.vpn ?? "unknown",
    reachable,
  });
}

// ─── Active reachability probe (captive-portal detection) ─────────────────────

const DEFAULT_REACHABILITY_URL = "https://www.gstatic.com/generate_204";

/**
 * Performs an active reachability check. Resolves `true` if the endpoint is
 * reachable, `false` otherwise (timeout, network error, or non-success when
 * using GET). Never throws.
 *
 * Uses `no-cors` so a `generate_204`-style endpoint works cross-origin; under
 * `no-cors` the response is opaque, so reaching the network at all (no thrown
 * error before the timeout) is treated as success.
 */
export async function probeReachability(config?: ReachabilityConfig): Promise<boolean> {
  if (typeof fetch === "undefined") return true; // can't probe; assume reachable
  const url = config?.url ?? DEFAULT_REACHABILITY_URL;
  const timeoutMs = config?.timeoutMs ?? 5000;
  const method = config?.method ?? "HEAD";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    await fetch(url, {
      method,
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
      // Avoid sending credentials to third-party probe endpoints.
      credentials: "omit",
      redirect: "manual",
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// ─── VPN / proxy heuristic ────────────────────────────────────────────────────

function browserTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/**
 * Best-effort VPN/proxy likelihood. Entirely heuristic and client-side; returns
 * a confidence level, never a certainty. Order of precedence:
 *   1. A user-supplied `resolver` (authoritative if it returns a value).
 *   2. Timezone mismatch against `expectedTimezone`.
 *   3. Suspicious RTT relative to `suspiciousRttMs`.
 *   4. Optional WebRTC IP probe (only if `useWebRtc` is enabled).
 */
export async function detectVpn(config?: VpnDetectionConfig): Promise<VpnLikelihood> {
  if (!config?.enabled) return "unknown";

  // 1. Custom resolver wins.
  if (config.resolver) {
    try {
      const r = await config.resolver();
      if (r) return r;
    } catch {
      /* fall through to heuristics */
    }
  }

  let signals = 0;
  let evaluated = 0;

  // 2. Timezone mismatch.
  if (config.expectedTimezone) {
    evaluated++;
    const tz = browserTimezone();
    if (tz && tz !== config.expectedTimezone) signals++;
  }

  // 3. Suspicious RTT.
  const conn = getConnection();
  const threshold = config.suspiciousRttMs ?? 400;
  if (typeof conn?.rtt === "number") {
    evaluated++;
    if (conn.rtt >= threshold) signals++;
  }

  // 4. WebRTC IP probe (opt-in).
  if (config.useWebRtc) {
    evaluated++;
    const leaked = await webRtcSuggestsVpn();
    if (leaked) signals++;
  }

  if (evaluated === 0) return "unknown";
  if (signals >= 2) return "likely";
  if (signals === 1) return "possible";
  return "unlikely";
}

/**
 * Very rough WebRTC heuristic: if no host candidate (local IP) is discoverable
 * while a connection otherwise works, traffic may be tunneled. This is noisy
 * and privacy-sensitive, hence opt-in only.
 */
async function webRtcSuggestsVpn(): Promise<boolean> {
  const RTC =
    typeof RTCPeerConnection !== "undefined"
      ? RTCPeerConnection
      : undefined;
  if (!RTC) return false;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let sawHostCandidate = false;
    const done = (result: boolean) => {
      if (settled) return;
      settled = true;
      try {
        pc.close();
      } catch {
        /* ignore */
      }
      resolve(result);
    };

    let pc: RTCPeerConnection;
    try {
      pc = new RTC({ iceServers: [] });
    } catch {
      return resolve(false);
    }

    try {
      pc.createDataChannel("probe");
      pc.onicecandidate = (e) => {
        if (!e.candidate) {
          // ICE gathering complete.
          return done(!sawHostCandidate);
        }
        if (/typ host/.test(e.candidate.candidate)) sawHostCandidate = true;
      };
      void pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => done(false));
      setTimeout(() => done(!sawHostCandidate), 1500);
    } catch {
      done(false);
    }
  });
}
