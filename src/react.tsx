"use client";

import React from "react";

import { NetworkMonitor } from "./core";
import type {
  NetworkEventPayload,
  NetworkHandler,
  NetworkMonitorOptions,
  NetworkProviderProps,
  NetworkStatus,
  UseNetworkMonitorReturn,
  UseNetworkStatusReturn,
} from "./types";

// ─── useNetworkStatus ─────────────────────────────────────────────────────────

/**
 * A React hook that reactively tracks the browser's online/offline state.
 *
 * - Initializes synchronously from `navigator.onLine` to avoid a flash of
 *   incorrect status on mount.
 * - SSR-safe: `navigator` access is guarded; the hook defaults to `"online"`
 *   during server-side rendering.
 * - Cleans up its underlying `NetworkMonitor` automatically on unmount.
 *
 * @returns A stable object with `status`, `isOnline`, `isOffline`, and `lastChanged`.
 *
 * @example
 * ```tsx
 * function StatusBadge() {
 *   const { isOnline, isOffline } = useNetworkStatus();
 *
 *   if (isOffline) return <Banner message="No connection" />;
 *   return null;
 * }
 * ```
 */
export function useNetworkStatus(): UseNetworkStatusReturn {
  const [status, setStatus] = React.useState<NetworkStatus>(() =>
    typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "online",
  );
  const [lastChanged, setLastChanged] = React.useState<Date | null>(null);

  React.useEffect(() => {
    const monitor = new NetworkMonitor({
      checkOnMount: true,
      onOnline: ({ timestamp }) => {
        setStatus("online");
        setLastChanged(timestamp);
      },
      onOffline: ({ timestamp }) => {
        setStatus("offline");
        setLastChanged(timestamp);
      },
    }).start();

    return () => {
      monitor.stop();
    };
  }, []);

  return {
    status,
    isOnline:  status === "online",
    isOffline: status === "offline",
    lastChanged,
  } as const;
}

// ─── useNetworkMonitor ────────────────────────────────────────────────────────

/**
 * A lower-level hook that exposes imperative control over the underlying
 * `NetworkMonitor` alongside the reactive status values.
 *
 * Use this when you need to:
 * - Start/stop monitoring conditionally (e.g., only when a modal is open).
 * - Observe the `isMonitoring` flag in your UI.
 * - Pass custom `debounce`, `messages`, or `checkOnMount` options.
 *
 * For the common case of simply reading status, prefer `useNetworkStatus`.
 *
 * @example
 * ```tsx
 * function MonitorPanel() {
 *   const { isOnline, isMonitoring, start, stop } = useNetworkMonitor({
 *     debounce: 800,
 *     messages: { offline: "Connection interrupted." },
 *   });
 *
 *   return (
 *     <div>
 *       <p>Status: {isOnline ? "Online" : "Offline"}</p>
 *       <button onClick={isMonitoring ? stop : start}>
 *         {isMonitoring ? "Stop monitoring" : "Start monitoring"}
 *       </button>
 *     </div>
 *   );
 * }
 * ```
 */
export function useNetworkMonitor(
  options: Omit<NetworkMonitorOptions, "onOnline" | "onOffline"> = {},
): UseNetworkMonitorReturn {
  const { debounce, messages, checkOnMount = true } = options;

  const [status, setStatus] = React.useState<NetworkStatus>(() =>
    typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "online",
  );
  const [lastChanged, setLastChanged]   = React.useState<Date | null>(null);
  const [isMonitoring, setIsMonitoring] = React.useState(false);

  // Keep a stable reference to the monitor instance across renders.
  const monitorRef = React.useRef<NetworkMonitor | null>(null);

  // Snapshot options into a ref so that start/stop callbacks are always
  // up-to-date without needing to be re-created on every render.
  const optionsRef = React.useRef({ debounce, messages, checkOnMount });
  optionsRef.current = { debounce, messages, checkOnMount };

  const start = React.useCallback(() => {
    if (monitorRef.current?.running) return;

    const { debounce: d, messages: m, checkOnMount: c } = optionsRef.current;

    monitorRef.current = new NetworkMonitor({
      ...(d !== undefined && { debounce: d }),
      ...(m !== undefined && { messages: m }),
      checkOnMount: c,
      onOnline: ({ timestamp }) => {
        setStatus("online");
        setLastChanged(timestamp);
      },
      onOffline: ({ timestamp }) => {
        setStatus("offline");
        setLastChanged(timestamp);
      },
    }).start();

    setIsMonitoring(true);
  }, []);

  const stop = React.useCallback(() => {
    monitorRef.current?.stop();
    monitorRef.current = null;
    setIsMonitoring(false);
  }, []);

  // Auto-start on mount; auto-stop on unmount.
  React.useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  return {
    status,
    isOnline:    status === "online",
    isOffline:   status === "offline",
    lastChanged,
    isMonitoring,
    start,
    stop,
  } as const;
}

// ─── NetworkProvider ──────────────────────────────────────────────────────────

/**
 * A React-compatible provider that monitors network status and delegates
 * all notification logic to your own handlers.
 *
 * ### Design decisions
 * - **Bring your own UI**: The provider has no built-in UI. Plug in Sonner,
 *   React Hot Toast, a Redux dispatch, a Zustand setter, or anything else.
 * - **Stable refs**: Handler props (`onOnline`, `onOffline`, `onChange`) are
 *   synced into refs on every render, so identity changes never recreate the
 *   underlying `NetworkMonitor`. This follows the React 19 recommended pattern
 *   for stable event callbacks.
 * - **Spread-compatible**: Pair with any built-in handler from `handlers.ts`
 *   using the spread operator: `<NetworkProvider {...consoleHandler()} />`.
 *
 * @example Sonner
 * ```tsx
 * import { toast } from "sonner";
 * import { NetworkProvider } from "network-guard-engine/react";
 *
 * let offlineToastId: string | number | null = null;
 *
 * export function Providers({ children }: { children: React.ReactNode }) {
 *   return (
 *     <NetworkProvider
 *       messages={{ online: "Back online!", offline: "Connection lost." }}
 *       onOnline={({ message }) => {
 *         if (offlineToastId) toast.dismiss(offlineToastId);
 *         toast.success(message, { duration: 3000 });
 *         offlineToastId = null;
 *       }}
 *       onOffline={({ message }) => {
 *         if (offlineToastId) toast.dismiss(offlineToastId);
 *         offlineToastId = toast.error(message, { duration: Infinity });
 *       }}
 *     >
 *       {children}
 *     </NetworkProvider>
 *   );
 * }
 * ```
 *
 * @example Spread a built-in handler adapter
 * ```tsx
 * import { consoleHandler } from "network-guard-engine/handlers";
 *
 * <NetworkProvider {...consoleHandler({ offlineLevel: "error" })}>
 *   {children}
 * </NetworkProvider>
 * ```
 *
 * @example `onChange` — single handler for both events
 * ```tsx
 * <NetworkProvider
 *   onChange={({ status, message, isInitial, timestamp }) => {
 *     analytics.track("network_status_changed", { status, isInitial });
 *   }}
 * >
 *   {children}
 * </NetworkProvider>
 * ```
 *
 * @example Zustand store dispatch
 * ```tsx
 * import { useNetworkStore } from "@/stores/network";
 *
 * function AppShell({ children }: { children: React.ReactNode }) {
 *   const setOnline  = useNetworkStore((s) => s.setOnline);
 *   const setOffline = useNetworkStore((s) => s.setOffline);
 *
 *   return (
 *     <NetworkProvider onOnline={setOnline} onOffline={setOffline}>
 *       {children}
 *     </NetworkProvider>
 *   );
 * }
 * ```
 */
export function NetworkProvider({
                                  children,
                                  onOnline,
                                  onOffline,
                                  onChange,
                                  debounce,
                                  checkOnMount = true,
                                  messages,
                                }: NetworkProviderProps) {

  // Sync handler props into refs so that identity changes to the prop functions
  // never cause the monitor to be torn down and recreated. This is the React 19
  // recommended pattern for stable, always-up-to-date event callbacks.
  const onOnlineRef  = React.useRef<NetworkHandler | undefined>(onOnline);
  const onOfflineRef = React.useRef<NetworkHandler | undefined>(onOffline);
  const onChangeRef  = React.useRef<NetworkHandler | undefined>(onChange);

  // NOTE: `messages` is also kept in a ref. The underlying NetworkMonitor
  // snapshots messages at construction time, so the ref is used to pass
  // the latest value whenever `debounce` or `checkOnMount` cause a restart.
  const messagesRef = React.useRef(messages);

  onOnlineRef.current  = onOnline;
  onOfflineRef.current = onOffline;
  onChangeRef.current  = onChange;
  messagesRef.current  = messages;

  // ── Monitor lifecycle ────────────────────────────────────────────────────────
  React.useEffect(() => {
    const dispatch = (payload: NetworkEventPayload): void => {
      if (payload.status === "online") {
        onOnlineRef.current?.(payload);
      } else {
        onOfflineRef.current?.(payload);
      }
      onChangeRef.current?.(payload);
    };

    const monitor = new NetworkMonitor({
      ...(debounce          !== undefined && { debounce }),
      ...(messagesRef.current !== undefined && { messages: messagesRef.current }),
      checkOnMount,
      onOnline:  dispatch,
      onOffline: dispatch,
    }).start();

    return () => {
      monitor.stop();
    };

    // `messages` is intentionally excluded from deps and handled via ref —
    // messages are static strings in practice and object identity churn would
    // cause unnecessary monitor restarts. If messages must be reactive, pass
    // memoized objects: `messages={useMemo(() => ({ online, offline }), [online, offline])}`.
  }, [debounce, checkOnMount]);

  return <>{children}</>;
}