# Changelog

All notable changes to **network-guard-engine** are documented here.

## [1.1.1] - 2026-06-16

### Fixed

- **Captive-portal detection always returned `true`** — `probeReachability` used
  `mode: "no-cors"` without inspecting the response type, so a captive-portal
  redirect (which yields an opaque redirect response) was indistinguishable from
  a real internet connection (opaque response). The fetch now uses
  `redirect: "manual"` and checks `res.type === "opaque"`: a genuine connection
  returns `"opaque"`, a portal redirect returns `"opaqueredirect"` which is
  treated as unreachable. The `method` option is removed from `ReachabilityConfig`
  (the probe now always uses `GET`, which is required for redirect detection under
  `no-cors`).

## [1.1.0] - 2026-06-15

A feature + resilience release. Backward compatible — existing v1.0 code keeps
working; all new signals and adapters are additive and opt-in.

### Added — Detection

- **Connection quality** — every event and snapshot now carries a `quality`
  field: `good` / `slow` / `captive` / `offline` / `unknown`.
- **Slow-connection detection** — via the Network Information API
  (`effectiveType`, `downlink`, `rtt`). New `onSlow` handler and `isSlow` flag.
- **Captive-portal detection** — optional active reachability probe
  (`reachability` config) catches "connected, but no internet". New `onCaptive`
  handler and `quality: "captive"`.
- **VPN/proxy detection** — best-effort heuristic (`vpn` config) combining
  timezone mismatch, abnormal RTT, an optional WebRTC probe, and an optional
  custom `resolver`. New `onVpn` handler and `vpn` likelihood field.
- **`ConnectionInfo` snapshot** — frozen object exposing `status`, `quality`,
  `type`, `effectiveType`, `downlink`, `rtt`, `saveData`, `isSlow`, `vpn`,
  `reachable`. Available on every payload and via `monitor.getConnection()`.
- **`onChange` handler** on the core monitor (previously React-only).
- **Revalidate on focus / visibility** (`revalidateOnFocus`, default on) —
  re-checks connection when the tab regains focus or becomes visible.
- **Exported detectors** for advanced use: `buildConnectionInfo`,
  `probeReachability`, `detectVpn`, `observeConnectionChange`,
  `readOnlineStatus`, `isSlowConnection`.

### Added — Framework support & flexibility

- **Observer API** — `monitor.subscribe(handler)` returns an unsubscribe,
  enabling use with any framework or none.
- **New framework adapters**, each as an isolated entry point:
  - `network-guard-engine/vue` — `useNetworkStatus` composable.
  - `network-guard-engine/svelte` — `networkStatus` readable store.
  - `network-guard-engine/solid` — `useNetworkStatus` primitive.
- React hooks now expose `quality`, `isSlow`, `isCaptive`, `vpn`, `connection`,
  and `refresh()`; `NetworkProvider` gained `onSlow` / `onCaptive` / `onVpn`.
- Built-in handlers (`consoleHandler`, `customHandler`, `domBannerHandler`) now
  support the slow/captive (and where relevant vpn) events.

### Changed

- All surfaced text is sourced from `messages`; built-in defaults remain English
  and are fully overridable. No UI text is hard-coded.
- Duplicate consecutive events of the same kind are suppressed to reduce noise
  (e.g. repeated Network-Information `change` events that don't alter the state).

### Security

- VPN probing via WebRTC is **opt-in only** (`vpn.useWebRtc`), and the
  reachability probe uses `credentials: "omit"` and `cache: "no-store"` so no
  credentials leak to third-party probe endpoints.

### Build

- `"use client"` is now reliably emitted as the first bytes of the React/Next
  bundles via a post-build step, fixing an RSC edge case where code-splitting
  could hoist component code into a directive-less chunk.

## [1.0.3] - prior

- Core `NetworkMonitor` with debounced online/offline events, SSR guards,
  immutable payloads, and private class fields.
- React (`useNetworkStatus`, `useNetworkMonitor`, `NetworkProvider`) and Next
  entry points.
- Built-in handlers: `consoleHandler`, `alertHandler`, `customHandler`,
  `domBannerHandler`.