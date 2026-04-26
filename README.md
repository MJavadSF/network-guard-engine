# network-guard-engine

Zero-dependency network status monitor with pluggable notification
handlers.\
Works in **React**, **Next.js**, and **vanilla JavaScript** --- bring
your own notification system or use none at all.

------------------------------------------------------------------------

## Features

-   Zero runtime dependencies --- core has no dependencies
-   SSR-safe --- all browser APIs are properly guarded
-   Pluggable architecture --- use any notification system
-   Debounced events --- prevents flicker on unstable connections
-   Fully typed --- built with TypeScript
-   Tree-shakeable --- framework integrations are isolated entry points
-   Framework-specific entry points:
    -   /react
    -   /next

------------------------------------------------------------------------

## Installation

``` bash
npm install network-guard-engine
# or
pnpm add network-guard-engine
```

------------------------------------------------------------------------

## Usage

### 1. Vanilla JavaScript / No Framework

``` ts
import { createNetworkMonitor } from "network-guard-engine";

const monitor = createNetworkMonitor({
  messages: {
    online: "Connection restored ✓",
    offline: "Connection lost ✗",
    offlineOnMount: "No network connection detected",
  },
  onOnline: ({ message, timestamp }) => {
    console.log(`[${timestamp.toLocaleTimeString()}] ${message}`);
  },
  onOffline: ({ message }) => {
    console.warn(message);
  },
});

// Cleanup when needed
monitor.stop();
```

------------------------------------------------------------------------

## React Integration (/react)

### useNetworkStatus Hook

``` tsx
import { useNetworkStatus } from "network-guard-engine/react";

function App() {
  const { isOnline, isOffline } = useNetworkStatus();

  return (
    <>
      {isOffline && <div>You are offline</div>}
    </>
  );
}
```

------------------------------------------------------------------------

## Next.js Integration (/next)

``` tsx
"use client";

import { NetworkProvider } from "network-guard-engine/next";
import { toast } from "sonner";

export default function Providers({ children }) {
  return (
    <NetworkProvider
      onOnline={({ message }) => toast.success(message)}
      onOffline={({ message }) => toast.error(message, { duration: Infinity })}
    >
      {children}
    </NetworkProvider>
  );
}
```

------------------------------------------------------------------------

## API Reference

### createNetworkMonitor(options?)

-   debounce: number (default: 500)
-   checkOnMount: boolean (default: true)
-   messages.online: string
-   messages.offline: string
-   messages.offlineOnMount: string
-   onOnline: function
-   onOffline: function

------------------------------------------------------------------------

### NetworkEventPayload

``` ts
{
  status: "online" | "offline";
  message: string;
  isInitial: boolean;
  timestamp: Date;
}
```

------------------------------------------------------------------------

### useNetworkStatus()

``` ts
{
  isOnline: boolean;
  isOffline: boolean;
  status: "online" | "offline";
  lastChanged: Date | null;
}
```
