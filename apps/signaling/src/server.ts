import { createServer, type Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@swiftdrop/shared";
import { loadSignalingConfig, type SignalingConfig } from "./config/env.js";
import { RoomManager } from "./rooms/room-manager.js";
import { RateLimiter } from "./middleware/rate-limiter.js";
import { registerSignalingHandlers } from "./handlers/signaling-handlers.js";
import { buildIceServers } from "./services/ice-servers.js";

export interface SignalingAppInstance {
  httpServer: HttpServer;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  port: number;
  close: () => Promise<void>;
}

export function createSignalingApp(
  overrides: Partial<SignalingConfig> = {}
): {
  httpServer: HttpServer;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  config: SignalingConfig;
  start: () => Promise<SignalingAppInstance>;
} {
  const config = loadSignalingConfig(overrides);
  const roomManager = new RoomManager(config.publicAppUrl, config.roomTtlMs);
  const limiters = {
    createRoom: new RateLimiter(30, 10 * 60 * 1000),
    joinRoom: new RateLimiter(20, 5 * 60 * 1000),
    signalRelay: new RateLimiter(240, 60 * 1000),
  };

  const startedAt = Date.now();
  const httpServer = createServer((req, res) => {
    if (req.url === "/health") {
      const body = JSON.stringify({
        status: "ok",
        service: "swiftdrop-signaling",
        activeRooms: roomManager.getRoomCount(),
        uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(body);
      return;
    }

    if (req.url === "/ice-servers") {
      const origin = req.headers.origin;
      const allowOrigin =
        config.corsOrigins.includes("*") ||
        (origin && config.corsOrigins.includes(origin))
          ? origin ?? "*"
          : config.corsOrigins[0] ?? "*";
      const { iceServers, hasTurn } = buildIceServers({
        stunUrls: config.stunUrls,
        turnUrls: config.turnUrls,
        turnAuthSecret: config.turnAuthSecret,
        turnCredentialTtlSeconds: config.turnCredentialTtlSeconds,
      });
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": allowOrigin,
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ iceServers, hasTurn }));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: config.corsOrigins.includes("*") ? "*" : config.corsOrigins,
      methods: ["GET", "POST"],
      credentials: false,
    },
    maxHttpBufferSize: config.maxHttpBufferSize,
    pingTimeout: 20_000,
    pingInterval: 25_000,
  });

  io.on("connection", (socket) => {
    registerSignalingHandlers(io, socket, roomManager, limiters, config);
  });

  const cleanupTimer = setInterval(() => {
    const expiredRooms = roomManager.purgeExpired();
    for (const item of expiredRooms) {
      for (const socketId of item.socketIds) {
        io.to(socketId).emit("peer:left", {
          roomId: item.roomId,
          role: "sender",
          reason: "expired",
        });
      }
    }
    limiters.createRoom.prune();
    limiters.joinRoom.prune();
    limiters.signalRelay.prune();
  }, config.cleanupIntervalMs);
  cleanupTimer.unref();

  const start = (): Promise<SignalingAppInstance> =>
    new Promise((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(config.port, () => {
        httpServer.off("error", reject);
        const addr = httpServer.address();
        const actualPort =
          addr && typeof addr === "object" ? addr.port : config.port;

        resolve({
          httpServer,
          io,
          roomManager,
          port: actualPort,
          close: () =>
            new Promise<void>((resClose) => {
              clearInterval(cleanupTimer);
              io.close(() => {
                httpServer.close(() => resClose());
              });
            }),
        });
      });
    });

  return { httpServer, io, roomManager, config, start };
}

// Run standalone when invoked as the CLI entrypoint
const isDirectEntry =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  (process.argv[1]?.endsWith("server.ts") ||
    process.argv[1]?.endsWith("server.js"));

if (isDirectEntry) {
  const app = createSignalingApp();
  app
    .start()
    .then((instance) => {
      console.log(
        `[swiftdrop-signaling] listening on http://localhost:${instance.port}`
      );
      const shutdown = () => {
        void instance.close().then(() => process.exit(0));
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
    })
    .catch((err) => {
      console.error("[swiftdrop-signaling] failed to start:", err);
      process.exit(1);
    });
}
