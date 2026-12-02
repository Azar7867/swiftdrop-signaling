# SwiftDrop

**Transfer anything. Anywhere. Instantly.**

Direct peer-to-peer large file transfer platform built with Next.js, TypeScript, WebRTC DataChannels, and Socket.IO signaling — with zero permanent cloud file storage.

## Monorepo Architecture

- `apps/web` — Next.js App Router frontend (Landing, Sender, Receiver, Transfer Monitor, History, Settings)
- `apps/signaling` — Dedicated Node.js + Socket.IO signaling service (Phase 2)
- `packages/shared` — Shared TypeScript types, room/path validators, and transfer constants
- `packages/transfer-engine` — Reusable WebRTC DataChannel chunking, backpressure, and integrity engine (Phase 3/4)

## Getting Started

```bash
pnpm install

# Terminal 1: Start the Node.js + Socket.IO signaling server (port 4000)
pnpm dev:signaling

# Terminal 2: Start the Next.js frontend (port 3000)
pnpm dev
```

## Verification Commands

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm --filter @swiftdrop/signaling build
```
