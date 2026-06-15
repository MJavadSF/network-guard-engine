import type {
  AlertHandlerOptions,
  ConsoleHandlerOptions,
  CustomHandlerOptions,
  NetworkEventPayload,
  NetworkHandler,
} from "./types";

// ─── Internal Utility ─────────────────────────────────────────────────────────

/**
 * A matched set of handlers, ready to spread into monitor/provider options.
 * `onOnline`/`onOffline` are always present; the richer events are included
 * when the adapter supports them.
 */
type HandlerPair = {
  readonly onOnline:   NetworkHandler;
  readonly onOffline:  NetworkHandler;
  readonly onSlow?:    NetworkHandler;
  readonly onCaptive?: NetworkHandler;
  readonly onVpn?:     NetworkHandler;
};

// ─── consoleHandler ───────────────────────────────────────────────────────────

/**
 * Logs network status changes to the browser or Node.js console.
 *
 * Useful for debugging, server-side monitoring, or as a lightweight fallback.
 *
 * @example Basic
 * ```ts
 * createNetworkMonitor({
 *   ...consoleHandler(),
 * });
 * ```
 *
 * @example Custom options
 * ```ts
 * createNetworkMonitor({
 *   ...consoleHandler({
 *     offlineLevel:  "error",
 *     showTimestamp: true,
 *     messages:      { online: "Connected", offline: "Disconnected" },
 *   }),
 * });
 * ```
 */
export function consoleHandler(options: ConsoleHandlerOptions = {}): HandlerPair {
  const {
    offlineLevel  = "warn",
    onlineLevel   = "log",
    showTimestamp = true,
    messages      = {},
  } = options;

  const format = (payload: NetworkEventPayload, override?: string): string => {
    const text = override ?? payload.message;
    return showTimestamp
      ? `[${payload.timestamp.toLocaleTimeString()}] ${text}`
      : text;
  };

  return {
    onOnline:  (payload) => console[onlineLevel](format(payload, messages.online)),
    onOffline: (payload) => console[offlineLevel](format(payload, messages.offline)),
    onSlow:    (payload) => console[offlineLevel](format(payload, messages.slow)),
    onCaptive: (payload) => console[offlineLevel](format(payload, messages.captive)),
    onVpn:     (payload) => console[offlineLevel](format(payload, messages.vpn)),
  };
}

// ─── alertHandler ─────────────────────────────────────────────────────────────

/**
 * Shows a native browser `alert()` dialog on each network status change.
 *
 * Best suited for quick debugging or as a last-resort UI in environments with
 * no toast or notification system available. Not recommended for production UIs.
 *
 * @example
 * ```ts
 * createNetworkMonitor({
 *   ...alertHandler({ messages: { offline: "You lost your connection." } }),
 * });
 * ```
 */
export function alertHandler(options: AlertHandlerOptions = {}): HandlerPair {
  const { messages = {} } = options;

  return {
    onOnline: (payload) => {
      if (typeof window !== "undefined") {
        window.alert(messages.online ?? payload.message);
      }
    },
    onOffline: (payload) => {
      if (typeof window !== "undefined") {
        window.alert(messages.offline ?? payload.message);
      }
    },
  };
}

// ─── customHandler ────────────────────────────────────────────────────────────

/**
 * Delegates to your own `onOnline` / `onOffline` callbacks, passing both the
 * resolved message string and the full `NetworkEventPayload`.
 *
 * This is the recommended adapter when integrating with any external toast or
 * notification library (Sonner, React Hot Toast, Notyf, notistack, etc.).
 *
 * @example Sonner (standalone, outside React)
 * ```ts
 * import { toast } from "sonner";
 *
 * let offlineToastId: string | number | null = null;
 *
 * createNetworkMonitor({
 *   ...customHandler({
 *     messages: {
 *       online:  "Back online!",
 *       offline: "Connection lost. Please check your network.",
 *     },
 *     onOnline: (message) => {
 *       if (offlineToastId) toast.dismiss(offlineToastId);
 *       toast.success(message, { duration: 3000 });
 *       offlineToastId = null;
 *     },
 *     onOffline: (message) => {
 *       if (offlineToastId) toast.dismiss(offlineToastId);
 *       offlineToastId = toast.error(message, { duration: Infinity });
 *     },
 *   }),
 * });
 * ```
 *
 * @example React Hot Toast
 * ```ts
 * import toast from "react-hot-toast";
 *
 * createNetworkMonitor({
 *   ...customHandler({
 *     onOnline:  (message) => toast.success(message),
 *     onOffline: (message) => toast.error(message, { duration: Infinity }),
 *   }),
 * });
 * ```
 *
 * @example Full payload access
 * ```ts
 * createNetworkMonitor({
 *   ...customHandler({
 *     onOffline: (message, payload) => {
 *       if (!payload.isInitial) Sentry.captureMessage("User went offline");
 *       showBanner(message);
 *     },
 *   }),
 * });
 * ```
 */
export function customHandler(options: CustomHandlerOptions): HandlerPair {
  const { messages = {}, onOnline, onOffline, onSlow, onCaptive, onVpn } = options;

  return {
    onOnline: (payload) => {
      const message = messages.online ?? payload.message;
      onOnline?.(message, { ...payload, message });
    },
    onOffline: (payload) => {
      const message =
        (payload.isInitial ? messages.offlineOnMount : messages.offline) ??
        payload.message;
      onOffline?.(message, { ...payload, message });
    },
    onSlow: (payload) => {
      const message = messages.slow ?? payload.message;
      onSlow?.(message, { ...payload, message });
    },
    onCaptive: (payload) => {
      const message = messages.captive ?? payload.message;
      onCaptive?.(message, { ...payload, message });
    },
    onVpn: (payload) => {
      const message = messages.vpn ?? payload.message;
      onVpn?.(message, { ...payload, message });
    },
  };
}

// ─── domBannerHandler ─────────────────────────────────────────────────────────

/** Options accepted by `domBannerHandler`. */
export type DomBannerHandlerOptions = {
  messages?: {
    online?:         string;
    offline?:        string;
    offlineOnMount?: string;
    slow?:           string;
    captive?:        string;
  };
  /**
   * Where to mount the banner element.
   * Accepts a CSS selector string or a direct `HTMLElement` reference.
   * @default document.body
   */
  container?: string | HTMLElement;
  /**
   * Additional inline styles applied to the banner while offline.
   * Merged on top of the default offline styles.
   */
  offlineStyle?: Partial<CSSStyleDeclaration>;
  /**
   * Additional inline styles applied to the banner while online.
   * Merged on top of the default online styles.
   */
  onlineStyle?: Partial<CSSStyleDeclaration>;
  /**
   * Additional inline styles applied to the banner while slow/degraded.
   * Merged on top of the default warning styles.
   */
  slowStyle?: Partial<CSSStyleDeclaration>;
  /**
   * How long (ms) the "back online" banner remains visible before hiding.
   * Set to `0` to keep it visible until the next status change.
   * @default 3000
   */
  onlineDuration?: number;
};

/**
 * Injects a fixed, animated banner at the top of the page — no React, no
 * external libraries required.
 *
 * The banner is created lazily on the first event and reused for all subsequent
 * events. It slides in and out using CSS transitions.
 * Fully accessible: sets `role="alert"` and `aria-live="assertive"`.
 *
 * @example Basic
 * ```ts
 * createNetworkMonitor({
 *   ...domBannerHandler(),
 * });
 * ```
 *
 * @example Custom container and styles
 * ```ts
 * createNetworkMonitor({
 *   ...domBannerHandler({
 *     container:     "#app-root",
 *     onlineDuration: 2500,
 *     messages:      { offline: "No connection", online: "Reconnected" },
 *     offlineStyle:  { background: "#7f1d1d", letterSpacing: "0.05em" },
 *   }),
 * });
 * ```
 */
export function domBannerHandler(options: DomBannerHandlerOptions = {}): HandlerPair {
  // SSR guard — return no-ops immediately when window is not available.
  if (typeof window === "undefined") {
    return { onOnline: () => undefined, onOffline: () => undefined };
  }

  const { messages = {}, onlineDuration = 3000 } = options;

  let banner:    HTMLDivElement | null                    = null;
  let hideTimer: ReturnType<typeof setTimeout> | null     = null;

  // ── Helpers ────────────────────────────────────────────────────────────────

  const getContainer = (): HTMLElement => {
    if (typeof options.container === "string") {
      return document.querySelector<HTMLElement>(options.container) ?? document.body;
    }
    return options.container ?? document.body;
  };

  const ensureBanner = (): HTMLDivElement => {
    if (!banner) {
      banner = document.createElement("div");
      banner.setAttribute("role",      "alert");
      banner.setAttribute("aria-live", "assertive");
      banner.setAttribute("aria-atomic","true");

      Object.assign(banner.style, {
        position:   "fixed",
        top:        "0",
        left:       "0",
        right:      "0",
        zIndex:     "99999",
        padding:    "10px 16px",
        textAlign:  "center",
        fontFamily: "system-ui, sans-serif",
        fontSize:   "14px",
        fontWeight: "500",
        transition: "transform 0.3s ease, opacity 0.3s ease",
        transform:  "translateY(-100%)",
        opacity:    "0",
      } satisfies Partial<CSSStyleDeclaration>);

      getContainer().appendChild(banner);
    }
    return banner;
  };

  const hide = (): void => {
    if (banner) {
      banner.style.transform = "translateY(-100%)";
      banner.style.opacity   = "0";
    }
  };

  const show = (text: string, state: "online" | "offline" | "warn"): void => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }

    const el = ensureBanner();
    el.textContent = text;

    const palette =
      state === "offline" ? "#ef4444" : state === "warn" ? "#f59e0b" : "#22c55e";
    const extra =
      state === "offline"
        ? (options.offlineStyle ?? {})
        : state === "warn"
          ? (options.slowStyle ?? {})
          : (options.onlineStyle ?? {});

    Object.assign(el.style, {
      background: palette,
      color:      "#fff",
      transform:  "translateY(0)",
      opacity:    "1",
      ...extra,
    } satisfies Partial<CSSStyleDeclaration>);

    if (state === "online" && onlineDuration > 0) {
      hideTimer = setTimeout(hide, onlineDuration);
    }
  };

  // ── Handler pair ───────────────────────────────────────────────────────────

  return {
    onOnline:  (payload) => show(messages.online ?? payload.message, "online"),
    onOffline: (payload) => {
      const msg =
        (payload.isInitial ? messages.offlineOnMount : messages.offline) ??
        payload.message;
      show(msg, "offline");
    },
    onSlow:    (payload) => show(messages.slow ?? payload.message, "warn"),
    onCaptive: (payload) => show(messages.captive ?? payload.message, "warn"),
  };
}