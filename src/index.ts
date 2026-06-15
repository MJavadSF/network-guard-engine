// ─── Core (zero dependencies) ─────────────────────────────────────────────────
export { NetworkMonitor, createNetworkMonitor } from "./core";

// ─── Detectors (framework-agnostic, advanced usage) ──────────────────────────
export {
  buildConnectionInfo,
  probeReachability,
  detectVpn,
  observeConnectionChange,
  readOnlineStatus,
  isSlowConnection,
} from "./detectors";

// ─── Built-in Handlers ────────────────────────────────────────────────────────
export {
  alertHandler,
  consoleHandler,
  customHandler,
  domBannerHandler,
} from "./handlers";
export type { DomBannerHandlerOptions } from "./handlers";

// ─── Types ────────────────────────────────────────────────────────────────────
export type {
  AlertHandlerOptions,
  ConsoleHandlerOptions,
  ConnectionInfo,
  ConnectionQuality,
  ConnectionType,
  CustomHandlerOptions,
  EffectiveConnectionType,
  NetworkEventPayload,
  NetworkHandler,
  NetworkMessages,
  NetworkMonitorOptions,
  NetworkProviderProps,
  NetworkStatus,
  ReachabilityConfig,
  Unsubscribe,
  UseNetworkMonitorReturn,
  UseNetworkStatusReturn,
  VpnDetectionConfig,
  VpnLikelihood,
} from "./types";

// ─── Framework entry points ───────────────────────────────────────────────────
// Import adapters from their subpaths to keep framework code out of other bundles:
//   import { NetworkProvider, useNetworkStatus } from "network-guard-engine/react";
//   import { useNetworkStatus }                  from "network-guard-engine/vue";
//   import { networkStatus }                     from "network-guard-engine/svelte";
//   import { useNetworkStatus }                  from "network-guard-engine/solid";
