import type {
  NetworkEventPayload,
  NetworkHandler,
  NetworkMessages,
  NetworkMonitorOptions,
  NetworkStatus,
} from "./types";

// ─── Internal Defaults ────────────────────────────────────────────────────────

const DEFAULT_MESSAGES = {
  online:         "Back online",
  offline:        "You are offline. Please check your connection.",
  offlineOnMount: "No internet connection. Please check your network.",
} as const satisfies Required<NetworkMessages>;

// ─── Internal Helpers ─────────────────────────────────────────────────────────

function resolveMessage(
  status:    NetworkStatus,
  isInitial: boolean,
  messages:  Required<NetworkMessages>,
): string {
  if (status === "offline" && isInitial) return messages.offlineOnMount;
  return status === "online" ? messages.online : messages.offline;
}

function buildPayload(
  status:    NetworkStatus,
  isInitial: boolean,
  messages:  Required<NetworkMessages>,
): NetworkEventPayload {
  return Object.freeze({
    status,
    isInitial,
    timestamp: new Date(),
    message:   resolveMessage(status, isInitial, messages),
  });
}

// ─── NetworkMonitor ───────────────────────────────────────────────────────────

/**
 * A lightweight, zero-dependency class that monitors browser network status.
 *
 * Key characteristics:
 * - **SSR-safe**: All `window` / `navigator` access is guarded; safe to
 *   instantiate on the server and call `.start()` only client-side.
 * - **Debounced**: Status changes are delayed by `debounce` ms to avoid false
 *   flicker on unstable connections.
 * - **Immutable payloads**: Every `NetworkEventPayload` is frozen, preventing
 *   accidental mutation inside handlers.
 * - **Private fields**: Internal state uses native `#` class fields, which are
 *   truly private at runtime (not just a TypeScript convention).
 *
 * @example Basic usage
 * ```ts
 * const monitor = new NetworkMonitor({
 *   onOnline:  ({ message }) => console.log(message),
 *   onOffline: ({ message }) => console.warn(message),
 * }).start();
 *
 * // Later — stop listening and clean up:
 * monitor.stop();
 * ```
 *
 * @example Custom messages
 * ```ts
 * const monitor = new NetworkMonitor({
 *   messages:  { online: "Connected!", offline: "Lost connection." },
 *   onOnline:  ({ message }) => toast.success(message),
 *   onOffline: ({ message }) => toast.error(message, { duration: Infinity }),
 * }).start();
 * ```
 */
export class NetworkMonitor {

  // ── Private state ──────────────────────────────────────────────────────────

  readonly #debounceMs:   number;
  readonly #onOnline:     NetworkHandler | undefined;
  readonly #onOffline:    NetworkHandler | undefined;
  readonly #checkOnMount: boolean;
  readonly #messages:     Required<NetworkMessages>;

  #debounceTimer:   ReturnType<typeof setTimeout> | null = null;
  #removeListeners: (() => void) | null                  = null;
  #isRunning:       boolean                              = false;
  // Tracks the last known status so callers can query it synchronously.
  #currentStatus:   NetworkStatus | null                 = null;

  // ── Constructor ────────────────────────────────────────────────────────────

  constructor(options: NetworkMonitorOptions = {}) {
    this.#debounceMs   = options.debounce     ?? 500;
    this.#onOnline     = options.onOnline;
    this.#onOffline    = options.onOffline;
    this.#checkOnMount = options.checkOnMount ?? true;
    this.#messages     = { ...DEFAULT_MESSAGES, ...options.messages };
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Attach `online` / `offline` event listeners and begin monitoring.
   *
   * - No-op if already running or called in a non-browser environment.
   * - If `checkOnMount` is `true` and the browser is already offline, the
   *   `onOffline` handler fires synchronously before listeners are attached.
   *
   * @returns `this` — enables fluent chaining: `new NetworkMonitor(...).start()`
   */
  start(): this {
    if (typeof window === "undefined" || this.#isRunning) return this;

    this.#isRunning     = true;
    this.#currentStatus = navigator.onLine ? "online" : "offline";

    if (this.#checkOnMount && !navigator.onLine) {
      this.#onOffline?.(buildPayload("offline", true, this.#messages));
    }

    const handleOnline = (): void => {
      this.#clearDebounce();
      this.#debounceTimer = setTimeout(() => {
        this.#currentStatus = "online";
        this.#onOnline?.(buildPayload("online", false, this.#messages));
      }, this.#debounceMs);
    };

    const handleOffline = (): void => {
      this.#clearDebounce();
      this.#debounceTimer = setTimeout(() => {
        this.#currentStatus = "offline";
        this.#onOffline?.(buildPayload("offline", false, this.#messages));
      }, this.#debounceMs);
    };

    window.addEventListener("online",  handleOnline);
    window.addEventListener("offline", handleOffline);

    this.#removeListeners = (): void => {
      window.removeEventListener("online",  handleOnline);
      window.removeEventListener("offline", handleOffline);
    };

    return this;
  }

  /**
   * Remove all event listeners and cancel any pending debounced callbacks.
   * Safe to call multiple times.
   *
   * @returns `this` — enables chaining.
   */
  stop(): this {
    this.#clearDebounce();
    this.#removeListeners?.();
    this.#removeListeners = null;
    this.#isRunning       = false;
    return this;
  }

  /** `true` while the monitor is actively listening for network changes. */
  get running(): boolean {
    return this.#isRunning;
  }

  /**
   * The last network status seen by this monitor instance, or `null` if
   * `.start()` has never been called (i.e., the monitor has not yet observed
   * any state).
   */
  get status(): NetworkStatus | null {
    return this.#currentStatus;
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  #clearDebounce(): void {
    if (this.#debounceTimer !== null) {
      clearTimeout(this.#debounceTimer);
      this.#debounceTimer = null;
    }
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────────

/**
 * Convenience factory — creates a `NetworkMonitor` and immediately calls `.start()`.
 *
 * Prefer this over `new NetworkMonitor(...).start()` when you don't need a
 * reference to the class instance before it starts listening.
 *
 * @example
 * ```ts
 * const monitor = createNetworkMonitor({
 *   messages:  { online: "Connected!", offline: "Connection lost." },
 *   onOnline:  ({ message, timestamp }) => console.info(message, timestamp),
 *   onOffline: ({ message })           => console.warn(message),
 * });
 *
 * // Later — cleanup:
 * monitor.stop();
 * ```
 */
export function createNetworkMonitor(
  options?: NetworkMonitorOptions,
): NetworkMonitor {
  return new NetworkMonitor(options).start();
}