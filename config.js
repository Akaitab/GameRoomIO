// The ONLY place that decides where the room server lives.
//
// Leave serverUrl empty to use this page's own origin (location.host).
// That works for:
//   - local play through the bundled server: http://192.168.x.x:3005
//   - a deployment that puts the page and WebSocket server behind one origin
//
// Online deployment example:
//   serverUrl: "wss://your-room-server.onrender.com"
//
// You can also put a host name without a scheme. The page protocol then
// chooses ws:// (HTTP page) or wss:// (HTTPS page).
//
// serverUrl is the server origin. The WebSocket path defaults to "/ws".

export const config = Object.freeze({
  serverUrl: "wss://gameroomio.onrender.com",
  socketPath: "/ws",
});

export function buildWebSocketUrl(serverUrl, socketPath, locationLike) {
  if (!locationLike || !locationLike.host) {
    throw new Error("No page location is available.");
  }

  const securePage = locationLike.protocol === "https:";
  const fallbackScheme = securePage ? "wss:" : "ws:";
  const path = socketPath || "/ws";
  const configured = String(serverUrl || "").trim();

  if (!configured) {
    return `${fallbackScheme}//${locationLike.host}${path}`;
  }

  let raw = configured;
  if (!/^wss?:\/\//i.test(raw)) {
    raw = `${securePage ? "wss://" : "ws://"}${raw.replace(/^https?:\/\//i, "")}`;
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("config.serverUrl is not a valid server address.");
  }

  // A bare origin such as wss://example.com gets the socket path appended.
  if (!url.pathname || url.pathname === "/") {
    url.pathname = path;
  }
  return url.toString();
}

export function getWebSocketUrl(locationLike = globalThis.location) {
  return buildWebSocketUrl(config.serverUrl, config.socketPath, locationLike);
}
