import type {
  ConnectionInfo,
  ConnectionQuality,
  NetworkEventPayload,
  NetworkHandler,
  NetworkMessages,
  NetworkMonitorOptions,
  NetworkStatus,
  Unsubscribe,
  VpnLikelihood,
} from "./types";
import {
  buildConnectionInfo,
  detectVpn,
  observeConnectionChange,
  probeReachability,
  readOnlineStatus,
} from "./detectors";

// ─── Internal Defaults (English; fully overridable via `messages`) ────────────

const DEFAULT_MESSAGES = {
  online: "Back online",
  offline: "You are offline. Please check your connection.",
  offlineOnMount: "No internet connection. Please check your network.",
  slow: "Your connection is slow.",
  captive: "Connected, but no internet access.",
  vpn: "A VPN or proxy connection was detected.",
} as const satisfies Required<NetworkMessages>;

type EventKind = "online" | "offline" | "slow" | "captive" | "vpn";

// ─── Internal Helpers ─────────────────────────────────────────────────────────

function resolveMessage(
  kind: EventKind,
  isInitial: boolean,
  messages: Required<NetworkMessages>,
): string {
  switch (kind) {
    case "online":
      return messages.online;
    case "offline":
      return isInitial ? messages.offlineOnMount : messages.offline;
    case "slow":
      return messages.slow;
    case "captive":
      return messages.captive;
    case "vpn":
      return messages.vpn;
  }
}

function statusFor(kind: EventKind): NetworkStatus {
  return kind === "offline" ? "offline" : "online";
}

function qualityFor(kind: EventKind, connection: ConnectionInfo): ConnectionQuality {
  if (kind === "offline") return "offline";
  if (kind === "captive") return "captive";
  if (kind === "slow") return "slow";
  return connection.quality;
}

// ─── NetworkMonitor ───────────────────────────────────────────────────────────

/**
 * A lightweight, dependency-free class that monitors network status and
 * quality across browsers and other JS runtimes.
 *
 * Key characteristics:
 * - **SSR-safe**: all `window` / `navigator` access is guarded; safe to
 *   instantiate on the server and call `.start()` only client-side.
 * - **Rich signals**: beyond online/offline, detects *slow* connections
 *   (Network Information API), *captive portals* (active reachability probe),
 *   and *VPN/proxy* (best-effort heuristic).
 * - **Debounced**: status changes are delayed by `debounce` ms to avoid false
 *   flicker on unstable connections.
 * - **Immutable payloads**: every `NetworkEventPayload` is frozen.
 * - **Framework-agnostic**: use the class directly, the `subscribe()` observer
 *   API, or any of the framework adapters (React, Vue, Svelte, Solid, vanilla).
 * - **Localization-ready**: all surfaced text comes from `messages`; built-in
 *   defaults are English and fully overridable.
 *
 * @example
 * ```ts
 * const monitor = new NetworkMonitor({
 *   onOffline: ({ message }) => console.warn(message),
 *   onSlow:    ({ connection }) => console.warn("slow", connection.effectiveType),
 *   reachability: { enabled: true },
 *   vpn: { enabled: true, expectedTimezone: "Europe/Berlin" },
 * }).start();
 * ```
 */
export class NetworkMonitor {
  // ── Private config ─────────────────────────────────────────────────────────
  readonly #debounceMs: number;
  readonly #checkOnMount: boolean;
  readonly #revalidateOnFocus: boolean;
  readonly #messages: Required<NetworkMessages>;
  readonly #options: NetworkMonitorOptions;

  // Direct handlers (kept for the existing options-based API).
  readonly #onOnline: NetworkHandler | undefined;
  readonly #onOffline: NetworkHandler | undefined;
  readonly #onSlow: NetworkHandler | undefined;
  readonly #onCaptive: NetworkHandler | undefined;
  readonly #onVpn: NetworkHandler | undefined;
  readonly #onChange: NetworkHandler | undefined;

  // ── Private state ────────────────────────────────────────────────────────
  #debounceTimer: ReturnType<typeof setTimeout> | null = null;
  #reachabilityTimer: ReturnType<typeof setInterval> | null = null;
  #teardown: Array<() => void> = [];
  #isRunning = false;
  #currentStatus: NetworkStatus | null = null;
  #currentQuality: ConnectionQuality = "unknown";
  #reachable: boolean | null = null;
  #vpn: VpnLikelihood = "unknown";
  #lastKind: EventKind | null = null;

  // Subscriber registry (observer pattern, framework-agnostic).
  readonly #subscribers = new Set<NetworkHandler>();

  constructor(options: NetworkMonitorOptions = {}) {
    this.#options = options;
    this.#debounceMs = options.debounce ?? 500;
    this.#checkOnMount = options.checkOnMount ?? true;
    this.#revalidateOnFocus = options.revalidateOnFocus ?? true;
    this.#messages = { ...DEFAULT_MESSAGES, ...options.messages };
    this.#onOnline = options.onOnline;
    this.#onOffline = options.onOffline;
    this.#onSlow = options.onSlow;
    this.#onCaptive = options.onCaptive;
    this.#onVpn = options.onVpn;
    this.#onChange = options.onChange;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Attach listeners and begin monitoring.
   * No-op if already running or in a non-browser environment.
   * @returns `this` for chaining.
   */
  start(): this {
    if (typeof window === "undefined" || this.#isRunning) return this;

    this.#isRunning = true;
    this.#currentStatus = readOnlineStatus();

    // Initial offline check.
    if (this.#checkOnMount && this.#currentStatus === "offline") {
      this.#emit("offline", true);
    } else if (this.#currentStatus === "online") {
      // Kick off async quality/reachability/vpn evaluation without blocking.
      void this.#evaluate(true);
    }

    // online / offline events.
    const handleOnline = () => this.#schedule("online");
    const handleOffline = () => this.#schedule("offline");
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    this.#teardown.push(() => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    });

    // Network Information API change events (effectiveType/downlink/rtt).
    this.#teardown.push(observeConnectionChange(() => void this.#evaluate(false)));

    // Revalidate on focus / visibility.
    if (this.#revalidateOnFocus && typeof document !== "undefined") {
      const onVisible = () => {
        if (document.visibilityState === "visible") void this.#evaluate(false);
      };
      const onFocus = () => void this.#evaluate(false);
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("focus", onFocus);
      this.#teardown.push(() => {
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("focus", onFocus);
      });
    }

    // Reachability polling.
    const reach = this.#options.reachability;
    if (reach?.enabled && reach.intervalMs && reach.intervalMs > 0) {
      this.#reachabilityTimer = setInterval(() => {
        if (readOnlineStatus() === "online") void this.#evaluate(false);
      }, reach.intervalMs);
    }

    return this;
  }

  /**
   * Remove all listeners, cancel timers and pending debounced callbacks.
   * Safe to call multiple times.
   * @returns `this` for chaining.
   */
  stop(): this {
    this.#clearDebounce();
    if (this.#reachabilityTimer !== null) {
      clearInterval(this.#reachabilityTimer);
      this.#reachabilityTimer = null;
    }
    for (const fn of this.#teardown) fn();
    this.#teardown = [];
    this.#isRunning = false;
    return this;
  }

  /**
   * Subscribe to every network event (online, offline, slow, captive, vpn).
   * Works without any framework. Returns an unsubscribe function.
   *
   * @example
   * ```ts
   * const off = monitor.subscribe((e) => render(e.quality, e.message));
   * // later: off();
   * ```
   */
  subscribe(handler: NetworkHandler): Unsubscribe {
    this.#subscribers.add(handler);
    return () => {
      this.#subscribers.delete(handler);
    };
  }

  /** Force an immediate quality + reachability + VPN re-evaluation. */
  refresh(): this {
    if (this.#isRunning) void this.#evaluate(false);
    return this;
  }

  /** A frozen snapshot of the current connection details. */
  getConnection(): ConnectionInfo {
    return buildConnectionInfo({ reachable: this.#reachable, vpn: this.#vpn });
  }

  /** `true` while actively monitoring. */
  get running(): boolean {
    return this.#isRunning;
  }

  /** The last coarse status seen, or `null` if never started. */
  get status(): NetworkStatus | null {
    return this.#currentStatus;
  }

  /** The last qualitative assessment. */
  get quality(): ConnectionQuality {
    return this.#currentQuality;
  }

  // ── Private: scheduling & evaluation ────────────────────────────────────────

  #schedule(kind: "online" | "offline"): void {
    this.#clearDebounce();
    this.#debounceTimer = setTimeout(() => {
      if (kind === "offline") {
        this.#currentStatus = "offline";
        this.#reachable = null;
        this.#emit("offline", false);
      } else {
        this.#currentStatus = "online";
        void this.#evaluate(false);
      }
    }, this.#debounceMs);
  }

  /**
   * Async pipeline run on (re)connect, focus, NIC change, or manual refresh:
   * reachability probe → VPN heuristic → decide event kind → emit if changed.
   */
  async #evaluate(isInitial: boolean): Promise<void> {
    if (readOnlineStatus() === "offline") {
      this.#currentStatus = "offline";
      this.#emit("offline", isInitial);
      return;
    }

    this.#currentStatus = "online";

    // Active reachability (captive portal) — only if enabled.
    const reach = this.#options.reachability;
    if (reach?.enabled) {
      this.#reachable = await probeReachability(reach);
    }

    // VPN heuristic — only if enabled.
    if (this.#options.vpn?.enabled) {
      this.#vpn = await detectVpn(this.#options.vpn);
    }

    const info = buildConnectionInfo({ reachable: this.#reachable, vpn: this.#vpn });

    // Decide the most salient event kind for this state.
    let kind: EventKind = "online";
    if (info.quality === "captive") kind = "captive";
    else if (info.quality === "slow") kind = "slow";

    // Emit the "online" transition first if we just came back.
    this.#emit(kind, isInitial, info);

    // Surface VPN as an additional signal (does not replace the primary event).
    if (this.#vpn === "likely") {
      this.#emit("vpn", isInitial, info);
    }
  }

  // ── Private: emit ───────────────────────────────────────────────────────────

  #emit(kind: EventKind, isInitial: boolean, info?: ConnectionInfo): void {
    const connection =
      info ?? buildConnectionInfo({ reachable: this.#reachable, vpn: this.#vpn });
    this.#currentQuality = connection.quality;

    // Suppress duplicate consecutive non-initial emissions of the same kind
    // (e.g. repeated NIC `change` events that don't alter the outcome). VPN
    // signals are allowed through so they aren't swallowed by a prior event.
    if (!isInitial && kind === this.#lastKind && kind !== "vpn") return;
    this.#lastKind = kind;

    const payload: NetworkEventPayload = Object.freeze({
      status: statusFor(kind),
      quality: qualityFor(kind, connection),
      message: resolveMessage(kind, isInitial, this.#messages),
      isInitial,
      timestamp: new Date(),
      connection,
    });

    // Direct option handlers.
    switch (kind) {
      case "online":
        this.#onOnline?.(payload);
        break;
      case "offline":
        this.#onOffline?.(payload);
        break;
      case "slow":
        this.#onSlow?.(payload);
        break;
      case "captive":
        this.#onCaptive?.(payload);
        break;
      case "vpn":
        this.#onVpn?.(payload);
        break;
    }
    this.#onChange?.(payload);

    // Observer subscribers.
    for (const sub of this.#subscribers) {
      try {
        sub(payload);
      } catch {
        /* a faulty subscriber must not break the others */
      }
    }
  }

  #clearDebounce(): void {
    if (this.#debounceTimer !== null) {
      clearTimeout(this.#debounceTimer);
      this.#debounceTimer = null;
    }
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────────

/**
 * Convenience factory — creates a `NetworkMonitor` and immediately starts it.
 *
 * @example
 * ```ts
 * const monitor = createNetworkMonitor({
 *   onOffline: ({ message }) => console.warn(message),
 *   onSlow:    ({ message }) => console.warn(message),
 * });
 * // later: monitor.stop();
 * ```
 */
export function createNetworkMonitor(options?: NetworkMonitorOptions): NetworkMonitor {
  return new NetworkMonitor(options).start();
}
