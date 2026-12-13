import express from "express";
import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";

const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });

app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({
  ok: true, service: "LIVE ARENA AI", tiktok: tiktokState.status
}));

const clients = new Set();
const viewers = new Map();
let activeGame = "arena";
let productionMode = false;
let tiktokConnection = null;
let tiktokState = { status: "disconnected", user: null, message: "Sin conectar" };
let reconnectTimer = null;

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function broadcast(data) {
  const payload = JSON.stringify(data);
  for (const ws of clients) if (ws.readyState === WebSocket.OPEN) ws.send(payload);
}
function setStatus(status, message, user = tiktokState.user) {
  tiktokState = { status, message, user };
  broadcast({ type: "status", ...tiktokState });
}
function normalizeUser(raw = {}) {
  const id = String(raw.userId ?? raw.uniqueId ?? raw.secUid ?? raw.id ?? raw.unique_id ?? "unknown");
  return {
    id,
    username: String(raw.uniqueId ?? raw.unique_id ?? raw.nickname ?? raw.username ?? "Espectador"),
    nickname: String(raw.nickname ?? raw.uniqueId ?? raw.username ?? "Espectador"),
    avatar: raw.profilePictureUrl ?? raw.avatarUrl ?? raw.avatar ?? null
  };
}
function upsertViewer(user) {
  if (!user.id || user.id === "unknown") return;
  const previous = viewers.get(user.id) || { ...user, likes: 0, gifts: 0, joinedAt: Date.now() };
  viewers.set(user.id, { ...previous, ...user, lastSeen: Date.now() });
  while (viewers.size > 200) viewers.delete(viewers.keys().next().value);
}
function emitEvent(type, user, extra = {}) {
  upsertViewer(user);
  broadcast({ type, user, ...extra, timestamp: Date.now() });
}

wss.on("connection", (ws) => {
  clients.add(ws);
  ws.isAlive = true;
  ws.isAdmin = !ADMIN_TOKEN;
  send(ws, { type: "hello", game: activeGame, production: productionMode, status: tiktokState });
  send(ws, { type: "roster", viewers: [...viewers.values()] });
  ws.on("pong", () => { ws.isAlive = true; });
  ws.on("message", async (buffer) => {
    let msg;
    try { msg = JSON.parse(buffer.toString()); } catch { return send(ws, { type: "error", message: "Mensaje no válido" }); }
    if (!msg || typeof msg.cmd !== "string") return;
    if (msg.cmd === "auth") {
      ws.isAdmin = !ADMIN_TOKEN || (typeof msg.token === "string" && msg.token === ADMIN_TOKEN);
      return send(ws, { type: "auth", ok: ws.isAdmin });
    }
    if (["connect", "disconnect", "setGame", "setProd"].includes(msg.cmd) && !ws.isAdmin) {
      return send(ws, { type: "error", message: "Necesitas autorización de administrador." });
    }
    if (msg.cmd === "connect") {
      const username = String(msg.user || "").replace(/^@/, "").trim();
      if (!username || username.length > 50) return send(ws, { type: "error", message: "Escribe un usuario de TikTok válido." });
      startTikTok(username).catch(err => setStatus("error", err.message, username));
    } else if (msg.cmd === "disconnect") {
      await stopTikTok();
    } else if (msg.cmd === "setGame" && ["arena", "likes"].includes(msg.game)) {
      activeGame = msg.game;
      broadcast({ type: "game", game: activeGame });
    } else if (msg.cmd === "setProd") {
      productionMode = Boolean(msg.enabled);
      broadcast({ type: "production", enabled: productionMode });
    } else if (msg.cmd === "ping") {
      send(ws, { type: "pong" });
    }
  });
  ws.on("close", () => clients.delete(ws));
  ws.on("error", () => clients.delete(ws));
});

async function stopTikTok() {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (tiktokConnection) {
    try { await tiktokConnection.disconnect(); } catch {}
  }
  tiktokConnection = null;
  setStatus("disconnected", "Desconectado");
}
async function startTikTok(username) {
  await stopTikTok();
  setStatus("connecting", `Conectando con @${username}`, username);
  const connection = new TikTokLiveConnection(username);
  tiktokConnection = connection;

  connection.on(WebcastEvent.MEMBER, data => {
    const user = normalizeUser(data.user || data);
    emitEvent("join", user);
  });
  connection.on(WebcastEvent.CHAT, data => {
    const user = normalizeUser(data.user || {});
    emitEvent("chat", user, { text: String(data.comment || "") });
  });
  connection.on(WebcastEvent.LIKE, data => {
    const user = normalizeUser(data.user || {});
    emitEvent("like", user, { count: Number(data.likeCount || 1), total: Number(data.totalLikeCount || 0) });
  });
  connection.on(WebcastEvent.GIFT, data => {
    const user = normalizeUser(data.user || {});
    const giftName = String(data.giftName || data.gift?.name || "Regalo");
    const repeat = Number(data.repeatCount || 1);
    emitEvent("gift", user, { giftName, repeat, diamondCount: Number(data.diamondCount || 0), giftId: data.giftId ?? null });
  });
  try {
    await connection.connect();
    if (tiktokConnection === connection) setStatus("connected", `Conectado a @${username}`, username);
  } catch (err) {
    if (tiktokConnection === connection) {
      setStatus("error", `No se pudo conectar: ${err.message}`, username);
      throw err;
    }
  }
}

const heartbeat = setInterval(() => {
  for (const ws of clients) {
    if (ws.isAlive === false) { clients.delete(ws); ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);
server.listen(PORT, "0.0.0.0", () => {
  console.log(`LIVE ARENA AI escuchando en el puerto ${PORT}`);
});
process.on("SIGTERM", async () => {
  clearInterval(heartbeat);
  await stopTikTok();
  server.close();
});
