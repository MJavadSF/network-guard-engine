// ─── Vue 3 adapter ────────────────────────────────────────────────────────────
// Import from "network-guard-engine/vue". Peer dependency: vue >= 3.

import { computed, onScopeDispose, readonly, ref } from "vue";
import type { ComputedRef, DeepReadonly, Ref } from "vue";
import { NetworkMonitor } from "./core";
import { buildConnectionInfo } from "./detectors";
import type {
  ConnectionInfo,
  ConnectionQuality,
  NetworkMonitorOptions,
  NetworkStatus,
  VpnLikelihood,
} from "./types";

export type UseNetworkStatusVue = {
  status: Readonly<Ref<NetworkStatus>>;
  isOnline: ComputedRef<boolean>;
  isOffline: ComputedRef<boolean>;
  quality: Readonly<Ref<ConnectionQuality>>;
  isSlow: ComputedRef<boolean>;
  isCaptive: ComputedRef<boolean>;
  vpn: Readonly<Ref<VpnLikelihood>>;
  connection: Readonly<Ref<DeepReadonly<ConnectionInfo>>>;
  lastChanged: Readonly<Ref<Date | null>>;
  refresh: () => void;
  stop: () => void;
};

/**
 * Vue composable that reactively tracks network status and quality.
 * Automatically stops the monitor when the component scope is disposed.
 *
 * @example
 * ```vue
 * <script setup lang="ts">
 * import { useNetworkStatus } from "network-guard-engine/vue";
 * const { isOffline, isSlow, quality } = useNetworkStatus({ reachability: { enabled: true } });
 * </script>
 * ```
 */
export function useNetworkStatus(
  options: Omit<NetworkMonitorOptions, "onOnline" | "onOffline" | "onChange"> = {},
): UseNetworkStatusVue {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const status = ref<NetworkStatus>(offline ? "offline" : "online");
  const quality = ref<ConnectionQuality>("unknown");
  const vpn = ref<VpnLikelihood>("unknown");
  const connection = ref<ConnectionInfo>(buildConnectionInfo());
  const lastChanged = ref<Date | null>(null);

  const monitor = new NetworkMonitor({
    checkOnMount: true,
    ...options,
    onChange: (p) => {
      status.value = p.status;
      quality.value = p.quality;
      vpn.value = p.connection.vpn;
      connection.value = p.connection;
      lastChanged.value = p.timestamp;
    },
  }).start();

  onScopeDispose(() => monitor.stop());

  return {
    status: readonly(status),
    isOnline: computed(() => status.value === "online"),
    isOffline: computed(() => status.value === "offline"),
    quality: readonly(quality),
    isSlow: computed(() => quality.value === "slow"),
    isCaptive: computed(() => quality.value === "captive"),
    vpn: readonly(vpn),
    connection: readonly(connection),
    lastChanged: readonly(lastChanged),
    refresh: () => monitor.refresh(),
    stop: () => monitor.stop(),
  };
}

export { NetworkMonitor, createNetworkMonitor } from "./core";
