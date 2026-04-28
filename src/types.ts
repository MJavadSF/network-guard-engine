// ─── Core ─────────────────────────────────────────────────────────────────────

/** The two possible network states. */
export type NetworkStatus = "online" | "offline";

/**
 * Customizable text strings for each network event.
 * All fields are optional — unset fields fall back to built-in defaults.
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
};

/**
 * The immutable payload delivered to every network event handler.
 * Fields are `readonly` — mutation is intentionally prevented.
 */
export type NetworkEventPayload = {
  readonly status:    NetworkStatus;
  /** The resolved human-readable message for this event. */
  readonly message:   string;
  /** `true` only during the initial mount check, not on real connection changes. */
  readonly isInitial: boolean;
  readonly timestamp: Date;
};

/** A function that receives a `NetworkEventPayload` and handles it however it likes. */
export type NetworkHandler = (payload: NetworkEventPayload) => void;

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
  /**
   * Whether to fire `onOffline` immediately on start if already offline.
   * @default true
   */
  checkOnMount?: boolean;
  /** Custom message strings used when building event payloads. */
  messages?: NetworkMessages;
};

// ─── React ────────────────────────────────────────────────────────────────────

/** Props accepted by the `NetworkProvider` component. */
export type NetworkProviderProps = {
  children: React.ReactNode;
  /** Called when the connection is restored. */
  onOnline?: NetworkHandler;
  /** Called when the connection is lost. */
  onOffline?: NetworkHandler;
  /** A single handler called for both online and offline events. */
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
};

/** The object returned by `useNetworkStatus`. */
export type UseNetworkStatusReturn = {
  readonly status:      NetworkStatus;
  readonly isOnline:    boolean;
  readonly isOffline:   boolean;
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
  readonly stop:  () => void;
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
  onOnline?:  (message: string, payload: NetworkEventPayload) => void;
  /** Receives the resolved message string and the full event payload. */
  onOffline?: (message: string, payload: NetworkEventPayload) => void;
};