// ─── Svelte adapter ───────────────────────────────────────────────────────────
// Import from "network-guard-engine/svelte". Peer dependency: svelte >= 4.
// Exposes a readable store of the full connection snapshot + status.

import { readable, type Readable } from "svelte/store";
import { NetworkMonitor } from "./core";
import { buildConnectionInfo } from "./detectors";
import type {
  ConnectionInfo,
  ConnectionQuality,
  NetworkMonitorOptions,
  NetworkStatus,
  VpnLikelihood,
} from "./types";

export type NetworkStoreValue = {
  status: NetworkStatus;
  isOnline: boolean;
  isOffline: boolean;
  quality: ConnectionQuality;
  isSlow: boolean;
  isCaptive: boolean;
  vpn: VpnLikelihood;
  connection: ConnectionInfo;
  lastChanged: Date | null;
};

function snapshot(
  status: NetworkStatus,
  connection: ConnectionInfo,
  lastChanged: Date | null,
): NetworkStoreValue {
  return {
    status,
    isOnline: status === "online",
    isOffline: status === "offline",
    quality: connection.quality,
    isSlow: connection.quality === "slow",
    isCaptive: connection.quality === "captive",
    vpn: connection.vpn,
    connection,
    lastChanged,
  };
}

/**
 * Creates a Svelte readable store that tracks network status and quality.
 * The underlying monitor starts when the store gains its first subscriber and
 * stops when the last subscriber leaves.
 *
 * @example
 * ```svelte
 * <script lang="ts">
 *   import { networkStatus } from "network-guard-engine/svelte";
 *   const net = networkStatus({ reachability: { enabled: true } });
 * </script>
 * {#if $net.isOffline}<p>Offline</p>{/if}
 * ```
 */
export function networkStatus(
  options: Omit<NetworkMonitorOptions, "onOnline" | "onOffline" | "onChange"> = {},
): Readable<NetworkStoreValue> {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const initial = snapshot(
    offline ? "offline" : "online",
    buildConnectionInfo(),
    null,
  );

  return readable<NetworkStoreValue>(initial, (set) => {
    const monitor = new NetworkMonitor({
      checkOnMount: true,
      ...options,
      onChange: (p) => set(snapshot(p.status, p.connection, p.timestamp)),
    }).start();

    return () => monitor.stop();
  });
}

export { NetworkMonitor, createNetworkMonitor } from "./core";
