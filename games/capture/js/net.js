// --- СЕТЬ: подключение к серверу комнат (server/capture) ---
// Здесь только связь: комнаты, лобби, пересылка сообщений, возврат после обрыва.
// Что пересылать во время боя, решает netplay.js; что показывать в меню — lobby.js.

import { TEXT } from "./texts.js";

const DEFAULT_SERVER = "wss://market.aurora-friend.store/capture/ws";
const LOCAL_SERVER = "ws://localhost:8083/ws";
const PING_EVERY = 10000;
const RECONNECT_DELAYS = [500, 1000, 2000, 3000, 5000, 5000, 8000];
const SESSION_KEY = "capture.netSession";

// Адрес сервера: ?server=… в адресе страницы, на localhost — свой сервер на 8083, иначе боевой.
export function serverUrl() {
  const fromPage = new URLSearchParams(location.search).get("server");
  if (fromPage && /^wss?:\/\//.test(fromPage)) return fromPage;
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") return LOCAL_SERVER;
  return DEFAULT_SERVER;
}

export const net = {
  status: "offline", // offline | connecting | online | reconnecting
  room: null, // последнее сообщение {"t":"room"} от сервера
  error: "",
  you: 0
};

const listeners = { room: [], status: [], start: [], end: [], msg: [], binary: [], error: [], left: [] };
let socket = null;
let pingTimer = 0;
let reconnectTimer = 0;
let reconnectAttempt = 0;
let pending = null; // что отправить сразу после подключения (create/join)
let wantRoom = false; // держать ли связь (вышли из комнаты — нет)

export function on(event, handler) {
  listeners[event].push(handler);
}

function emit(event, value) {
  for (const handler of listeners[event]) handler(value);
}

function setStatus(status) {
  if (net.status === status) return;
  net.status = status;
  emit("status", status);
}

function saveSession(room) {
  try {
    if (room) sessionStorage.setItem(SESSION_KEY, JSON.stringify({ room: room.room, token: room.token }));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch (error) {
    // без хранилища просто не вернёмся после перезагрузки страницы
  }
}

export function savedSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY)) || null;
  } catch (error) {
    return null;
  }
}

function sendRaw(message) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(typeof message === "string" ? message : JSON.stringify(message));
    return true;
  }
  return false;
}

function connect() {
  clearTimeout(reconnectTimer);
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  setStatus(net.room ? "reconnecting" : "connecting");
  let ws;
  try {
    ws = new WebSocket(serverUrl());
  } catch (error) {
    failConnect();
    return;
  }
  ws.binaryType = "arraybuffer";
  socket = ws;
  ws.addEventListener("open", () => {
    if (socket !== ws) return;
    reconnectAttempt = 0;
    setStatus("online");
    clearInterval(pingTimer);
    pingTimer = setInterval(() => sendRaw({ t: "ping" }), PING_EVERY);
    // После обрыва — вернуться на своё место по токену
    if (net.room) sendRaw({ t: "join", room: net.room.room, name: net.room.players.find((p) => p.id === net.you)?.name || "", token: net.room.token });
    else if (pending) sendRaw(pending);
    pending = null;
  });
  ws.addEventListener("message", (event) => {
    if (socket !== ws) return;
    if (typeof event.data !== "string") {
      const bytes = new Uint8Array(event.data);
      if (bytes.length > 1) emit("binary", { from: bytes[0], data: bytes.subarray(1) });
      return;
    }
    let message;
    try {
      message = JSON.parse(event.data);
    } catch (error) {
      return;
    }
    handleMessage(message);
  });
  ws.addEventListener("close", () => {
    if (socket !== ws) return;
    socket = null;
    clearInterval(pingTimer);
    if (wantRoom) failConnect();
    else setStatus("offline");
  });
}

function failConnect() {
  if (!wantRoom) {
    setStatus("offline");
    return;
  }
  if (reconnectAttempt >= RECONNECT_DELAYS.length) {
    // Не вышло вернуться — место на сервере уже освободилось
    const hadRoom = Boolean(net.room);
    resetRoom();
    net.error = TEXT.net["failConnect.1"];
    emit("error", { code: "offline", text: net.error });
    if (hadRoom) emit("left", { reason: "offline" });
    setStatus("offline");
    return;
  }
  setStatus(net.room ? "reconnecting" : "connecting");
  reconnectTimer = setTimeout(connect, RECONNECT_DELAYS[reconnectAttempt]);
  reconnectAttempt += 1;
}

function resetRoom() {
  wantRoom = false;
  net.room = null;
  net.you = 0;
  saveSession(null);
}

function handleMessage(message) {
  switch (message.t) {
    case "room":
      net.room = message;
      net.you = message.you;
      net.error = "";
      saveSession(message);
      emit("room", message);
      break;
    case "start":
      emit("start", message);
      break;
    case "end":
      emit("end", message);
      break;
    case "msg":
      emit("msg", message);
      break;
    case "error":
      net.error = message.text;
      // Комната пропала, пока нас не было
      if (message.code === "not_found" && net.room) {
        resetRoom();
        emit("left", { reason: "lost" });
      }
      emit("error", message);
      break;
    case "left":
      resetRoom();
      emit("left", message);
      if (socket) socket.close();
      break;
    default:
      break;
  }
}

function request(message) {
  wantRoom = true;
  net.error = "";
  if (!sendRaw(message)) {
    pending = message;
    reconnectAttempt = 0;
    connect();
  }
}

// --- Команды ---
export function createRoom(name, seats, settings) {
  request({ t: "create", name, seats, settings });
}

export function joinRoom(code, name, token) {
  request({ t: "join", room: String(code || "").trim().toUpperCase(), name, token });
}

export function leaveRoom() {
  sendRaw({ t: "leave" });
  resetRoom();
  if (socket) socket.close();
  socket = null;
  setStatus("offline");
  emit("left", { reason: "self" });
}

export function setLobby(seats, settings, teams, bots) {
  sendRaw({ t: "lobby", seats, teams, bots: bots || [], settings });
}

export function setName(name) {
  sendRaw({ t: "name", name });
}

export function setTeam(team, player) {
  sendRaw({ t: "team", team, player });
}

export function setReady(ready) {
  sendRaw({ t: "ready", ready });
}

export function kick(player) {
  sendRaw({ t: "kick", player });
}

export function startGame() {
  sendRaw({ t: "start" });
}

export function endGame() {
  sendRaw({ t: "end" });
}

// Хост: игроку to (без to — всем); гость: только хосту.
export function sendData(data, to) {
  return sendRaw(to ? { t: "send", to, d: data } : { t: "send", d: data });
}

// Двоичный кадр: [кому][данные], 0 — всем.
export function sendBinary(bytes, to = 0) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return false;
  const frame = new Uint8Array(bytes.length + 1);
  frame[0] = to;
  frame.set(bytes, 1);
  socket.send(frame);
  return true;
}

// --- Кто есть кто ---
export function inRoom() {
  return Boolean(net.room);
}

export function isHost() {
  return Boolean(net.room) && net.room.host === net.you;
}

export function isGuest() {
  return Boolean(net.room) && net.room.host !== net.you;
}

export function roomPlayers() {
  return net.room ? net.room.players : [];
}
