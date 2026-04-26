// ─── Core (zero dependencies) ─────────────────────────────────────────────────
export { NetworkMonitor, createNetworkMonitor } from "./core";

// ─── Built-in Handlers ────────────────────────────────────────────────────────
export { alertHandler, consoleHandler, customHandler, domBannerHandler } from "./handlers";
export type { DomBannerHandlerOptions } from "./handlers";

// ─── Types ────────────────────────────────────────────────────────────────────
export type {
  AlertHandlerOptions,
  ConsoleHandlerOptions,
  CustomHandlerOptions,
  NetworkEventPayload,
  NetworkHandler,
  NetworkMessages,
  NetworkMonitorOptions,
  NetworkProviderProps,
  NetworkStatus,
  UseNetworkStatusReturn,
} from "./types";

// ─── React entry point ────────────────────────────────────────────────────────
// Import from "network-guard-engine/react" — keeps React out of non-React bundles:
//   import { NetworkProvider, useNetworkStatus } from "network-guard-engine/react";
