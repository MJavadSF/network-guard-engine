// ─── Core ─────────────────────────────────────────────────────────────────────

/** The two coarse network states. */
export type NetworkStatus = "online" | "offline";

/**
 * A richer, qualitative assessment of the connection beyond a binary
 * online/offline flag.
 * - `good`     — online with healthy throughput/latency
 * - `slow`     — online but constrained (2g / slow effective type, high RTT,
 *                or low downlink)
 * - `captive`  — the browser reports online, but an active reachability probe
 *                failed (e.g. captive portal / "connected, no internet")
 * - `offline`  — no connection
 * - `unknown`  — not yet determined (e.g. before the first probe)
 */
export type ConnectionQuality = "good" | "slow" | "captive" | "offline" | "unknown";

/**
 * The connection transport, when exposed by the Network Information API.
 * Falls back to `"unknown"` where unsupported (Safari, Firefox, most of iOS).
 */
export type ConnectionType =
  | "wifi"
  | "cellular"
  | "ethernet"
  | "bluetooth"
  | "wimax"
  | "other"
  | "none"
  | "unknown";

/** Effective connection class as reported by `navigator.connection`. */
export type EffectiveConnectionType = "slow-2g" | "2g" | "3g" | "4g" | "unknown";

/**
 * Likelihood that traffic is being routed through a VPN or proxy. This is a
 * best-effort heuristic — browsers expose no authoritative VPN flag — so it is
 * reported as a confidence level, never a certainty.
 */
export type VpnLikelihood = "likely" | "possible" | "unlikely" | "unknown";

// ─── Messages (all user-supplied; built-in defaults are English) ──────────────

/**
 * Customizable text strings for each network event.
 * All fields are optional — unset fields fall back to built-in English defaults.
 * Supply your own (any language) to fully control the surfaced text.
 */
export type NetworkMessages = {
  /** Shown when connection is restored. */
  online?: string;
  /** Shown when connection is lost. */
  offline?: string;
  /**
   * Shown when the monitor initializes and finds no connection.
   * Falls back to `offline` if not provided.
   */
  offlineOnMount?: string;
  /** Shown when the connection is online but slow/constrained. */
  slow?: string;
  /** Shown when online but an active reachability probe fails (captive portal). */
  captive?: string;
  /** Shown when a VPN/proxy is detected as likely. */
  vpn?: string;
};

// ─── Connection details ───────────────────────────────────────────────────────

/**
 * A snapshot of everything the monitor could determine about the connection.
 * Every field degrades gracefully to `"unknown"`/`null` where the platform
 * does not expose the underlying signal.
 */
export type ConnectionInfo = {
  readonly status: NetworkStatus;
  readonly quality: ConnectionQuality;
  readonly type: ConnectionType;
  readonly effectiveType: EffectiveConnectionType;
  /** Estimated downlink bandwidth in megabits/sec, or `null` if unknown. */
  readonly downlink: number | null;
  /** Estimated round-trip time in ms, or `null` if unknown. */
  readonly rtt: number | null;
  /** Whether the user has requested reduced data usage (Save-Data). */
  readonly saveData: boolean;
  /** Whether the connection is considered slow. */
  readonly isSlow: boolean;
  /** Best-effort VPN/proxy likelihood. */
  readonly vpn: VpnLikelihood;
  /** `true` when an active reachability probe last succeeded (if enabled). */
  readonly reachable: boolean | null;
};

// ─── Event payload ────────────────────────────────────────────────────────────

/**
 * The immutable payload delivered to every network event handler.
 * Fields are `readonly` — mutation is intentionally prevented.
 */
export type NetworkEventPayload = {
  readonly status: NetworkStatus;
  /** Qualitative connection assessment. */
  readonly quality: ConnectionQuality;
  /** The resolved human-readable message for this event. */
  readonly message: string;
  /** `true` only during the initial mount check, not on real connection changes. */
  readonly isInitial: boolean;
  readonly timestamp: Date;
  /** Full connection details snapshot at the time of the event. */
  readonly connection: ConnectionInfo;
};

/** A function that receives a `NetworkEventPayload` and handles it however it likes. */
export type NetworkHandler = (payload: NetworkEventPayload) => void;

/** Unsubscribe function returned by `subscribe`. */
export type Unsubscribe = () => void;

// ─── VPN detection configuration ──────────────────────────────────────────────

/**
 * Configuration for the best-effort VPN/proxy heuristic.
 *
 * Detection is entirely client-side and approximate. Signals combined:
 * - Timezone vs. an externally-provided expected timezone/region mismatch.
 * - Abnormal latency to a reachability endpoint.
 * - Optional WebRTC local/public IP discrepancy (off by default; requires
 *   `navigator` RTCPeerConnection and may be blocked by privacy settings).
 * - An optional user-supplied async resolver (e.g. calling your own backend
 *   that inspects request IP against known datacenter/VPN ranges).
 */
export type VpnDetectionConfig = {
  enabled?: boolean;
  /**
   * The timezone you expect the user to be in (IANA name, e.g. "Europe/Berlin").
   * A mismatch with the browser timezone raises VPN likelihood.
   */
  expectedTimezone?: string;
  /**
   * RTT (ms) above which latency is considered suspicious for the user's
   * expected region. @default 400
   */
  suspiciousRttMs?: number;
  /**
   * Enable a WebRTC-based local/public IP probe. Off by default for privacy
   * and because many environments block it. @default false
   */
  useWebRtc?: boolean;
  /**
   * Custom async resolver. Return a {@link VpnLikelihood} to fully override the
   * built-in heuristic, or `undefined` to fall back to it.
   */
  resolver?: () => Promise<VpnLikelihood | undefined> | VpnLikelihood | undefined;
};

// ─── Reachability (active probe) configuration ────────────────────────────────

/**
 * Configuration for active reachability checks used to detect captive portals
 * and "online but no real internet" conditions.
 */
export type ReachabilityConfig = {
  enabled?: boolean;
  /**
   * URL to probe. Should be a small, CORS-friendly, cache-busted endpoint you
   * control or a known generate_204-style URL.
   * @default "https://www.gstatic.com/generate_204"
   */
  url?: string;
  /** Probe timeout in ms. @default 5000 */
  timeoutMs?: number;
  /** Poll interval in ms while online (0 disables polling). @default 0 */
  intervalMs?: number;
  /**
   * Request method. `HEAD` is cheapest but some endpoints reject it.
   * @default "HEAD"
   */
  method?: "HEAD" | "GET";
};

// ─── Monitor ──────────────────────────────────────────────────────────────────

/** Options accepted by `NetworkMonitor` and `createNetworkMonitor`. */
export type NetworkMonitorOptions = {
  /**
   * Milliseconds to wait before firing a handler after a status change.
   * Prevents false flicker on unstable connections.
   * @default 500
   */
  debounce?: number;
  /** Called when the connection is restored. */
  onOnline?: NetworkHandler;
  /** Called when the connection is lost. */
  onOffline?: NetworkHandler;
  /** Called when the connection becomes slow/constrained while online. */
  onSlow?: NetworkHandler;
  /** Called when a captive portal / no-real-internet condition is detected. */
  onCaptive?: NetworkHandler;
  /** Called when a VPN/proxy is detected as likely. */
  onVpn?: NetworkHandler;
  /** Called for any change (online, offline, slow, captive, vpn). */
  onChange?: NetworkHandler;
  /**
   * Whether to fire `onOffline` immediately on start if already offline.
   * @default true
   */
  checkOnMount?: boolean;
  /** Custom message strings used when building event payloads. */
  messages?: NetworkMessages;
  /**
   * Re-evaluate connection when the tab becomes visible / regains focus.
   * @default true
   */
  revalidateOnFocus?: boolean;
  /** Active reachability probe configuration (captive-portal detection). */
  reachability?: ReachabilityConfig;
  /** Best-effort VPN/proxy detection configuration. */
  vpn?: VpnDetectionConfig;
};

// ─── React ────────────────────────────────────────────────────────────────────

/** Props accepted by the `NetworkProvider` component. */
export type NetworkProviderProps = {
  children: React.ReactNode;
  /** Called when the connection is restored. */
  onOnline?: NetworkHandler;
  /** Called when the connection is lost. */
  onOffline?: NetworkHandler;
  /** Called when the connection becomes slow while online. */
  onSlow?: NetworkHandler;
  /** Called on captive-portal / no-real-internet detection. */
  onCaptive?: NetworkHandler;
  /** Called when a VPN/proxy is detected as likely. */
  onVpn?: NetworkHandler;
  /** A single handler called for every network event. */
  onChange?: NetworkHandler;
  /**
   * Milliseconds to debounce before firing handlers.
   * @default 500
   */
  debounce?: number;
  /**
   * Fire the offline handler on mount if already offline.
   * @default true
   */
  checkOnMount?: boolean;
  /** Custom message strings passed through to the underlying monitor. */
  messages?: NetworkMessages;
  /** Active reachability probe configuration. */
  reachability?: ReachabilityConfig;
  /** Best-effort VPN/proxy detection configuration. */
  vpn?: VpnDetectionConfig;
};

/** The object returned by `useNetworkStatus`. */
export type UseNetworkStatusReturn = {
  readonly status: NetworkStatus;
  readonly isOnline: boolean;
  readonly isOffline: boolean;
  /** Qualitative connection assessment. */
  readonly quality: ConnectionQuality;
  /** `true` when online but slow/constrained. */
  readonly isSlow: boolean;
  /** `true` when a captive portal / no-real-internet condition is detected. */
  readonly isCaptive: boolean;
  /** Best-effort VPN/proxy likelihood. */
  readonly vpn: VpnLikelihood;
  /** Full connection details snapshot. */
  readonly connection: ConnectionInfo;
  /** The timestamp of the last status change, or `null` before the first one. */
  readonly lastChanged: Date | null;
};

/**
 * The object returned by `useNetworkMonitor`.
 * Provides imperative control over the underlying `NetworkMonitor` instance
 * in addition to the reactive status values.
 */
export type UseNetworkMonitorReturn = UseNetworkStatusReturn & {
  /** `true` while the monitor is actively listening for network changes. */
  readonly isMonitoring: boolean;
  /** Manually start the monitor (no-op if already running). */
  readonly start: () => void;
  /** Manually stop the monitor and cancel any pending debounced callbacks. */
  readonly stop: () => void;
  /** Force an immediate reachability + quality re-check. */
  readonly refresh: () => void;
};

// ─── Built-in Handler Options ─────────────────────────────────────────────────

/** Options for the `consoleHandler` adapter. */
export type ConsoleHandlerOptions = {
  messages?: NetworkMessages;
  /**
   * `console` method used for offline events.
   * @default "warn"
   */
  offlineLevel?: "log" | "warn" | "error";
  /**
   * `console` method used for online events.
   * @default "log"
   */
  onlineLevel?: "log" | "info";
  /**
   * Prepend a locale time string to every log message.
   * @default true
   */
  showTimestamp?: boolean;
};

/** Options for the `alertHandler` adapter. */
export type AlertHandlerOptions = {
  messages?: NetworkMessages;
};

/** Options for the `customHandler` adapter. */
export type CustomHandlerOptions = {
  messages?: NetworkMessages;
  /** Receives the resolved message string and the full event payload. */
  onOnline?: (message: string, payload: NetworkEventPayload) => void;
  /** Receives the resolved message string and the full event payload. */
  onOffline?: (message: string, payload: NetworkEventPayload) => void;
  /** Receives the resolved message string and the full event payload. */
  onSlow?: (message: string, payload: NetworkEventPayload) => void;
  /** Receives the resolved message string and the full event payload. */
  onCaptive?: (message: string, payload: NetworkEventPayload) => void;
  /** Receives the resolved message string and the full event payload. */
  onVpn?: (message: string, payload: NetworkEventPayload) => void;
};
