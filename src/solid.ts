// ─── SolidJS adapter ──────────────────────────────────────────────────────────
// Import from "network-guard-engine/solid". Peer dependency: solid-js >= 1.

import { createSignal, onCleanup, type Accessor } from "solid-js";
import { NetworkMonitor } from "./core";
import { buildConnectionInfo } from "./detectors";
import type {
  ConnectionInfo,
  ConnectionQuality,
  NetworkMonitorOptions,
  NetworkStatus,
  VpnLikelihood,
} from "./types";

export type UseNetworkStatusSolid = {
  status: Accessor<NetworkStatus>;
  isOnline: Accessor<boolean>;
  isOffline: Accessor<boolean>;
  quality: Accessor<ConnectionQuality>;
  isSlow: Accessor<boolean>;
  isCaptive: Accessor<boolean>;
  vpn: Accessor<VpnLikelihood>;
  connection: Accessor<ConnectionInfo>;
  lastChanged: Accessor<Date | null>;
  refresh: () => void;
};

/**
 * SolidJS primitive that reactively tracks network status and quality.
 * Cleans up automatically via `onCleanup`.
 *
 * @example
 * ```tsx
 * import { useNetworkStatus } from "network-guard-engine/solid";
 * function Banner() {
 *   const { isOffline } = useNetworkStatus();
 *   return <Show when={isOffline()}><p>Offline</p></Show>;
 * }
 * ```
 */
export function useNetworkStatus(
  options: Omit<NetworkMonitorOptions, "onOnline" | "onOffline" | "onChange"> = {},
): UseNetworkStatusSolid {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const [status, setStatus] = createSignal<NetworkStatus>(offline ? "offline" : "online");
  const [quality, setQuality] = createSignal<ConnectionQuality>("unknown");
  const [vpn, setVpn] = createSignal<VpnLikelihood>("unknown");
  const [connection, setConnection] = createSignal<ConnectionInfo>(buildConnectionInfo());
  const [lastChanged, setLastChanged] = createSignal<Date | null>(null);

  const monitor = new NetworkMonitor({
    checkOnMount: true,
    ...options,
    onChange: (p) => {
      setStatus(p.status);
      setQuality(p.quality);
      setVpn(p.connection.vpn);
      setConnection(p.connection);
      setLastChanged(p.timestamp);
    },
  }).start();

  onCleanup(() => monitor.stop());

  return {
    status,
    isOnline: () => status() === "online",
    isOffline: () => status() === "offline",
    quality,
    isSlow: () => quality() === "slow",
    isCaptive: () => quality() === "captive",
    vpn,
    connection,
    lastChanged,
    refresh: () => monitor.refresh(),
  };
}

export { NetworkMonitor, createNetworkMonitor } from "./core";
