import React from "react";

import { NetworkMonitor } from "./core";
import { buildConnectionInfo } from "./detectors";
import type {
  ConnectionInfo,
  ConnectionQuality,
  NetworkEventPayload,
  NetworkHandler,
  NetworkMonitorOptions,
  NetworkProviderProps,
  NetworkStatus,
  UseNetworkMonitorReturn,
  UseNetworkStatusReturn,
  VpnLikelihood,
} from "./types";

// ─── Shared initial-state helpers ─────────────────────────────────────────────

function initialStatus(): NetworkStatus {
  return typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "online";
}

function initialConnection(): ConnectionInfo {
  return buildConnectionInfo();
}

type StatusState = {
  status: NetworkStatus;
  quality: ConnectionQuality;
  vpn: VpnLikelihood;
  connection: ConnectionInfo;
  lastChanged: Date | null;
};

function toReturn(s: StatusState): UseNetworkStatusReturn {
  return {
    status: s.status,
    isOnline: s.status === "online",
    isOffline: s.status === "offline",
    quality: s.quality,
    isSlow: s.quality === "slow",
    isCaptive: s.quality === "captive",
    vpn: s.vpn,
    connection: s.connection,
    lastChanged: s.lastChanged,
  } as const;
}

// ─── useNetworkStatus ─────────────────────────────────────────────────────────

/**
 * A React hook that reactively tracks the browser's network status and quality.
 *
 * - Initializes synchronously from `navigator` to avoid a flash of incorrect
 *   status on mount.
 * - SSR-safe: `navigator` access is guarded; defaults to `"online"` on the server.
 * - Surfaces rich signals: `quality`, `isSlow`, `isCaptive`, `vpn`, `connection`.
 * - Cleans up its underlying `NetworkMonitor` automatically on unmount.
 *
 * @param options Optional monitor options (reachability, vpn, debounce, messages).
 */
export function useNetworkStatus(
  options: Omit<NetworkMonitorOptions, "onOnline" | "onOffline" | "onChange"> = {},
): UseNetworkStatusReturn {
  const [state, setState] = React.useState<StatusState>(() => ({
    status: initialStatus(),
    quality: "unknown",
    vpn: "unknown",
    connection: initialConnection(),
    lastChanged: null,
  }));

  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  React.useEffect(() => {
    const o = optionsRef.current;
    const onEvent: NetworkHandler = (p) =>
      setState({
        status: p.status,
        quality: p.quality,
        vpn: p.connection.vpn,
        connection: p.connection,
        lastChanged: p.timestamp,
      });

    const monitor = new NetworkMonitor({
      checkOnMount: true,
      ...(o.debounce !== undefined ? { debounce: o.debounce } : {}),
      ...(o.messages !== undefined ? { messages: o.messages } : {}),
      ...(o.reachability !== undefined ? { reachability: o.reachability } : {}),
      ...(o.vpn !== undefined ? { vpn: o.vpn } : {}),
      ...(o.revalidateOnFocus !== undefined ? { revalidateOnFocus: o.revalidateOnFocus } : {}),
      onChange: onEvent,
    }).start();

    return () => {
      monitor.stop();
    };
  }, []);

  return toReturn(state);
}

// ─── useNetworkMonitor ────────────────────────────────────────────────────────

/**
 * Lower-level hook exposing imperative control over the underlying
 * `NetworkMonitor` (start/stop/refresh) alongside reactive status values.
 */
export function useNetworkMonitor(
  options: Omit<NetworkMonitorOptions, "onOnline" | "onOffline" | "onChange"> = {},
): UseNetworkMonitorReturn {
  const [state, setState] = React.useState<StatusState>(() => ({
    status: initialStatus(),
    quality: "unknown",
    vpn: "unknown",
    connection: initialConnection(),
    lastChanged: null,
  }));
  const [isMonitoring, setIsMonitoring] = React.useState(false);

  const monitorRef = React.useRef<NetworkMonitor | null>(null);
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const start = React.useCallback(() => {
    if (monitorRef.current?.running) return;
    const o = optionsRef.current;
    monitorRef.current = new NetworkMonitor({
      checkOnMount: o.checkOnMount ?? true,
      ...(o.debounce !== undefined ? { debounce: o.debounce } : {}),
      ...(o.messages !== undefined ? { messages: o.messages } : {}),
      ...(o.reachability !== undefined ? { reachability: o.reachability } : {}),
      ...(o.vpn !== undefined ? { vpn: o.vpn } : {}),
      ...(o.revalidateOnFocus !== undefined ? { revalidateOnFocus: o.revalidateOnFocus } : {}),
      onChange: (p) =>
        setState({
          status: p.status,
          quality: p.quality,
          vpn: p.connection.vpn,
          connection: p.connection,
          lastChanged: p.timestamp,
        }),
    }).start();
    setIsMonitoring(true);
  }, []);

  const stop = React.useCallback(() => {
    monitorRef.current?.stop();
    monitorRef.current = null;
    setIsMonitoring(false);
  }, []);

  const refresh = React.useCallback(() => {
    monitorRef.current?.refresh();
  }, []);

  React.useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  return {
    ...toReturn(state),
    isMonitoring,
    start,
    stop,
    refresh,
  } as const;
}

// ─── NetworkProvider ──────────────────────────────────────────────────────────

/**
 * A headless React provider that monitors network status and delegates all
 * notification logic to your own handlers. Bring your own UI (Sonner, React Hot
 * Toast, a store dispatch, etc.) or spread a built-in handler adapter.
 *
 * Handler props are synced into refs so prop-identity churn never tears down
 * the underlying monitor (React 19 stable-callback pattern).
 */
export function NetworkProvider({
  children,
  onOnline,
  onOffline,
  onSlow,
  onCaptive,
  onVpn,
  onChange,
  debounce,
  checkOnMount = true,
  messages,
  reachability,
  vpn,
}: NetworkProviderProps) {
  const onOnlineRef = React.useRef<NetworkHandler | undefined>(onOnline);
  const onOfflineRef = React.useRef<NetworkHandler | undefined>(onOffline);
  const onSlowRef = React.useRef<NetworkHandler | undefined>(onSlow);
  const onCaptiveRef = React.useRef<NetworkHandler | undefined>(onCaptive);
  const onVpnRef = React.useRef<NetworkHandler | undefined>(onVpn);
  const onChangeRef = React.useRef<NetworkHandler | undefined>(onChange);
  const messagesRef = React.useRef(messages);
  const reachabilityRef = React.useRef(reachability);
  const vpnRef = React.useRef(vpn);

  onOnlineRef.current = onOnline;
  onOfflineRef.current = onOffline;
  onSlowRef.current = onSlow;
  onCaptiveRef.current = onCaptive;
  onVpnRef.current = onVpn;
  onChangeRef.current = onChange;
  messagesRef.current = messages;
  reachabilityRef.current = reachability;
  vpnRef.current = vpn;

  React.useEffect(() => {
    const dispatch = (payload: NetworkEventPayload): void => {
      switch (payload.quality) {
        case "offline":
          onOfflineRef.current?.(payload);
          break;
        case "captive":
          onCaptiveRef.current?.(payload);
          break;
        case "slow":
          onSlowRef.current?.(payload);
          break;
        default:
          onOnlineRef.current?.(payload);
      }
      if (payload.connection.vpn === "likely") onVpnRef.current?.(payload);
      onChangeRef.current?.(payload);
    };

    const monitor = new NetworkMonitor({
      checkOnMount,
      ...(debounce !== undefined ? { debounce } : {}),
      ...(messagesRef.current !== undefined ? { messages: messagesRef.current } : {}),
      ...(reachabilityRef.current !== undefined ? { reachability: reachabilityRef.current } : {}),
      ...(vpnRef.current !== undefined ? { vpn: vpnRef.current } : {}),
      onChange: dispatch,
    }).start();

    return () => {
      monitor.stop();
    };
  }, [debounce, checkOnMount]);

  return <>{children}</>;
}
