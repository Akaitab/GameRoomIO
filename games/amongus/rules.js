// Pure, portable rules for Among Us (lightweight spaceship social deduction).
// Zero DOM, Node-only, network, or storage code.

export const AMONGUS_CONFIG = Object.freeze({
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 16,
  TASKS_PER_PLAYER: 3,
  KILL_COOLDOWN_MS: 12_000,
  MEETING_DURATION_MS: 45_000,
});

export const AMONGUS_EVENTS = Object.freeze({
  MOVE: "move",
  DO_TASK: "do_task",
  KILL: "kill",
  REPORT: "report",
  EMERGENCY: "emergency",
  VOTE: "vote",
  FINISH_VOTING: "finish_voting",
});

export const SHIP_ROOMS = Object.freeze([
  { id: "cafeteria", name: "Cafeteria", x: 50, y: 50, task: null },
  { id: "medbay", name: "MedBay", x: 20, y: 24, task: "MedBay Scan" },
  { id: "engine", name: "Engine", x: 80, y: 24, task: "Download Data" },
  { id: "electrical", name: "Electrical", x: 20, y: 78, task: "Fix Wiring" },
  { id: "admin", name: "Admin", x: 80, y: 78, task: "Card Swipe" },
]);

const TASK_ROOM_IDS = ["medbay", "engine", "electrical", "admin"];

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function randomInt(max, random = Math.random) {
  const raw = typeof random === "function" ? Number(random()) : 0;
  const safe = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999) : 0;
  return Math.floor(safe * max);
}

function shuffle(items, random = Math.random) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, random);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function bumpSeq(state) {
  state.eventSeq = (state.eventSeq || 0) + 1;
  return state.eventSeq;
}

function getImpostorCount(playerCount) {
  return playerCount >= 7 ? 2 : 1;
}

function pickTasks(random) {
  return shuffle(TASK_ROOM_IDS, random).slice(0, AMONGUS_CONFIG.TASKS_PER_PLAYER);
}

function computeTaskProgress(state) {
  const crew = state.players.filter((p) => p.role === "crewmate" && !p.left);
  let total = 0;
  let done = 0;
  for (const p of crew) {
    total += p.tasks.length;
    done += p.doneTasks.length;
  }
  return { done, total };
}

function checkWinner(state) {
  const alive = state.players.filter((p) => p.alive && !p.left);
  const aliveImps = alive.filter((p) => p.role === "impostor").length;
  const aliveCrew = alive.length - aliveImps;

  if (aliveImps === 0) return "crewmates";
  if (aliveImps >= aliveCrew) return "impostors";

  const prog = computeTaskProgress(state);
  if (prog.total > 0 && prog.done >= prog.total) return "crewmates";
  return null;
}

function finishGame(state, winner, text, now) {
  state.phase = "finished";
  state.winner = winner;
  state.meetingEndsAt = null;
  state.lastAction = { seq: bumpSeq(state), text, at: now };
}

function startMeeting(state, reporter, reason, now) {
  state.phase = "meeting";
  state.reporterId = reporter.id;
  state.meetingReason = reason;
  state.meetingEndsAt = now + AMONGUS_CONFIG.MEETING_DURATION_MS;
  state.votes = {};
  state.bodies = []; // bodies are cleared once a meeting is called
  for (const p of state.players) {
    if (p.alive) p.roomId = "cafeteria";
  }
  state.lastAction = {
    seq: bumpSeq(state),
    text: `${reporter.nickname} called a meeting (${reason})!`,
    at: now,
  };
}

function resolveVotes(state, now) {
  const counts = {};
  let skipCount = 0;
  for (const p of state.players) {
    if (p.alive && !p.left) counts[p.id] = 0;
  }
  for (const choice of Object.values(state.votes)) {
    if (choice === "skip") skipCount += 1;
    else if (counts[choice] !== undefined) counts[choice] += 1;
  }

  let maxVotes = skipCount;
  for (const c of Object.values(counts)) {
    if (c > maxVotes) maxVotes = c;
  }
  const top = Object.keys(counts).filter((id) => counts[id] === maxVotes);
  const skipTied = skipCount === maxVotes;

  let msg = "No one was ejected (Skipped / Tie).";
  if (maxVotes > 0 && !skipTied && top.length === 1) {
    const ejected = state.players.find((p) => p.id === top[0]);
    if (ejected) {
      ejected.alive = false;
      msg = `${ejected.nickname} was ejected. (${ejected.role === "impostor" ? "Impostor!" : "Not an Impostor."})`;
    }
  }

  const winner = checkWinner(state);
  if (winner) {
    finishGame(state, winner, `${msg} ${winner === "crewmates" ? "Crewmates Win!" : "Impostors Win!"}`, now);
    return;
  }

  state.phase = "playing";
  state.meetingEndsAt = null;
  state.votes = {};
  state.reporterId = null;
  state.meetingReason = null;
  state.lastAction = { seq: bumpSeq(state), text: msg, at: now };
}

export function createInitialState(context = {}) {
  const inputPlayers = Array.isArray(context.players) ? context.players : [];
  if (inputPlayers.length < AMONGUS_CONFIG.MIN_PLAYERS || inputPlayers.length > AMONGUS_CONFIG.MAX_PLAYERS) {
    throw new Error(`Among Us requires ${AMONGUS_CONFIG.MIN_PLAYERS} to ${AMONGUS_CONFIG.MAX_PLAYERS} players.`);
  }
  const now = typeof context.now === "number" ? context.now : Date.now();
  const random = typeof context.random === "function" ? context.random : Math.random;

  const impCount = getImpostorCount(inputPlayers.length);
  const roles = shuffle([
    ...Array(impCount).fill("impostor"),
    ...Array(inputPlayers.length - impCount).fill("crewmate"),
  ], random);

  const players = inputPlayers.map((p, idx) => ({
    id: p.id,
    nickname: p.nickname,
    connected: p.connected !== false,
    role: roles[idx],
    alive: true,
    left: false,
    roomId: "cafeteria",
    tasks: roles[idx] === "crewmate" ? pickTasks(random) : [],
    doneTasks: [],
    lastKillAt: now - AMONGUS_CONFIG.KILL_COOLDOWN_MS,
    usedEmergency: false,
  }));

  return {
    phase: "playing", // "playing" | "meeting" | "finished"
    players,
    bodies: [], // { playerId, nickname, roomId }
    votes: {},
    reporterId: null,
    meetingReason: null,
    meetingEndsAt: null,
    winner: null, // "crewmates" | "impostors"
    eventSeq: 1,
    lastAction: { seq: 1, text: "Complete tasks or find the Impostor!", at: now },
  };
}

export function reduce(currentState, event, context = {}) {
  if (!currentState) throw new Error("Game state is missing.");
  if (!event || typeof event !== "object") throw new Error("Invalid game event.");

  const state = cloneState(currentState);
  const now = typeof context.now === "number" ? context.now : Date.now();
  const actor = state.players.find((p) => p.id === event.from);
  if (!actor || actor.left) throw new Error("Player is not in this game.");
  if (state.phase === "finished") throw new Error("The game has already ended.");

  if (event.name === AMONGUS_EVENTS.MOVE) {
    if (state.phase !== "playing" || !actor.alive) return { state, effects: [] };
    const roomId = String((event.data && event.data.roomId) || "");
    if (!SHIP_ROOMS.some((r) => r.id === roomId)) throw new Error("Unknown room.");
    actor.roomId = roomId;
    return { state, effects: [] };
  }

  if (event.name === AMONGUS_EVENTS.DO_TASK) {
    if (state.phase !== "playing" || !actor.alive) throw new Error("You cannot do tasks right now.");
    if (actor.role !== "crewmate") throw new Error("Impostors cannot complete tasks.");
    const roomId = actor.roomId;
    if (!actor.tasks.includes(roomId)) throw new Error("You do not have a task in this room.");
    if (actor.doneTasks.includes(roomId)) throw new Error("Task already completed.");
    actor.doneTasks.push(roomId);
    state.lastAction = { seq: bumpSeq(state), text: `${actor.nickname} finished a task!`, at: now };

    const winner = checkWinner(state);
    if (winner) {
      finishGame(state, winner, "All tasks complete! Crewmates Win!", now);
    }
    return { state, effects: [] };
  }

  if (event.name === AMONGUS_EVENTS.KILL) {
    if (state.phase !== "playing" || !actor.alive || actor.role !== "impostor") {
      throw new Error("Only alive Impostors can eliminate players.");
    }
    if (now - actor.lastKillAt < AMONGUS_CONFIG.KILL_COOLDOWN_MS) {
      throw new Error("Kill is still on cooldown.");
    }
    const targetId = String((event.data && event.data.targetId) || "");
    const target = state.players.find((p) => p.id === targetId && p.alive && !p.left);
    if (!target || target.role === "impostor") throw new Error("Invalid target.");
    if (target.roomId !== actor.roomId) throw new Error("You must be in the same room to eliminate them.");

    target.alive = false;
    actor.lastKillAt = now;
    state.bodies.push({ playerId: target.id, nickname: target.nickname, roomId: target.roomId });
    state.lastAction = { seq: bumpSeq(state), text: "Someone disappeared on the ship...", at: now };

    const winner = checkWinner(state);
    if (winner) {
      finishGame(state, winner, "Impostors outnumbered the crew! Impostors Win!", now);
    }
    return { state, effects: [] };
  }

  if (event.name === AMONGUS_EVENTS.REPORT) {
    if (state.phase !== "playing" || !actor.alive) throw new Error("Cannot report right now.");
    const body = state.bodies.find((b) => b.roomId === actor.roomId);
    if (!body) throw new Error("No body in this room to report.");
    startMeeting(state, actor, `Body found: ${body.nickname}`, now);
    return { state, effects: [] };
  }

  if (event.name === AMONGUS_EVENTS.EMERGENCY) {
    if (state.phase !== "playing" || !actor.alive) throw new Error("Cannot call meeting right now.");
    if (actor.roomId !== "cafeteria") throw new Error("Go to Cafeteria to press the Emergency Button.");
    if (actor.usedEmergency) throw new Error("You already used your emergency button.");
    actor.usedEmergency = true;
    startMeeting(state, actor, "Emergency Meeting", now);
    return { state, effects: [] };
  }

  if (event.name === AMONGUS_EVENTS.VOTE) {
    if (state.phase !== "meeting" || !actor.alive) throw new Error("Voting is not open for you.");
    const targetId = String((event.data && event.data.targetId) || "");
    if (targetId !== "skip") {
      if (targetId === actor.id) throw new Error("You cannot vote for yourself.");
      const target = state.players.find((p) => p.id === targetId && p.alive && !p.left);
      if (!target) throw new Error("Choose an alive player or Skip.");
    }
    state.votes[actor.id] = targetId;
    const alive = state.players.filter((p) => p.alive && !p.left && p.connected);
    if (alive.length > 0 && alive.every((p) => Boolean(state.votes[p.id]))) {
      resolveVotes(state, now);
    }
    return { state, effects: [] };
  }

  if (event.name === AMONGUS_EVENTS.FINISH_VOTING) {
    if (state.phase !== "meeting") throw new Error("No meeting is active.");
    if (context.ownerId && event.from !== context.ownerId) {
      throw new Error("Only the host can end voting early.");
    }
    resolveVotes(state, now);
    return { state, effects: [] };
  }

  throw new Error(`Unknown Among Us event: ${event.name}`);
}

export function tick(currentState, context = {}) {
  if (!currentState) return null;
  const now = typeof context.now === "number" ? context.now : Date.now();
  if (currentState.phase === "meeting" && currentState.meetingEndsAt && now >= currentState.meetingEndsAt) {
    const state = cloneState(currentState);
    resolveVotes(state, now);
    return { state, changed: true };
  }
  return null;
}

export function onPlayerLeave(currentState, playerId, context = {}) {
  if (!currentState) return null;
  const now = typeof context.now === "number" ? context.now : Date.now();
  const state = cloneState(currentState);
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.left) return null;
  player.left = true;
  player.alive = false;
  player.connected = false;
  delete state.votes[playerId];
  const winner = checkWinner(state);
  if (winner && state.phase !== "finished") {
    finishGame(state, winner, winner === "crewmates" ? "Crewmates Win!" : "Impostors Win!", now);
  }
  return { state, changed: true };
}

export function getPublicState(state, viewerId) {
  if (!state) return null;
  const viewer = state.players.find((p) => p.id === viewerId);
  const myRole = viewer ? viewer.role : "crewmate";
  const finished = state.phase === "finished";
  const prog = computeTaskProgress(state);

  const voteCounts = {};
  let skipVotes = 0;
  for (const p of state.players) voteCounts[p.id] = 0;
  for (const choice of Object.values(state.votes)) {
    if (choice === "skip") skipVotes += 1;
    else if (voteCounts[choice] !== undefined) voteCounts[choice] += 1;
  }

  return {
    phase: state.phase,
    rooms: SHIP_ROOMS,
    myRole,
    myAlive: viewer ? viewer.alive : false,
    myRoomId: viewer ? viewer.roomId : "cafeteria",
    myTasks: viewer ? viewer.tasks : [],
    myDoneTasks: viewer ? viewer.doneTasks : [],
    myUsedEmergency: viewer ? viewer.usedEmergency : false,
    killReadyAt: viewer && viewer.role === "impostor"
      ? viewer.lastKillAt + AMONGUS_CONFIG.KILL_COOLDOWN_MS
      : null,
    taskProgress: prog,
    bodies: state.bodies,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      connected: p.connected,
      alive: p.alive,
      left: p.left,
      roomId: p.roomId,
      hasVoted: Boolean(state.votes[p.id]),
      voteCount: state.phase === "meeting" || finished ? voteCounts[p.id] : 0,
      role: finished || p.id === viewerId || (myRole === "impostor" && p.role === "impostor")
        ? p.role
        : null,
    })),
    myVote: state.votes[viewerId] || null,
    skipVotes: state.phase === "meeting" || finished ? skipVotes : 0,
    meetingReason: state.meetingReason,
    meetingEndsAt: state.meetingEndsAt,
    winner: finished ? state.winner : null,
    lastAction: state.lastAction ? { ...state.lastAction } : null,
  };
}
