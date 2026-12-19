// Screens and rendering for the home screen and lobby.
// All dynamic values are written with textContent, never innerHTML.

import { createChatView } from "./chat.js";
import { PROTOCOL } from "../shared/protocol.js";
import { isRoomCodeFormat, normalizeRoomCode } from "../shared/room.js";

function byId(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required element #${id}`);
  return element;
}

function nicknameLength(value) {
  return Array.from(value).length;
}

function avatarLetter(nickname) {
  const letters = Array.from(String(nickname || "").trim());
  return letters.length > 0 ? letters[0].toUpperCase() : "?";
}

export function createUI(handlers) {
  const elements = {
    homeScreen: byId("home-screen"),
    lobbyScreen: byId("lobby-screen"),
    leaveButton: byId("leave-button"),
    homeAlert: byId("home-alert"),
    tabCreate: byId("tab-create"),
    tabJoin: byId("tab-join"),
    createPanel: byId("create-panel"),
    joinPanel: byId("join-panel"),
    createForm: byId("create-form"),
    joinForm: byId("join-form"),
    createNickname: byId("create-nickname"),
    createSubmit: byId("create-submit"),
    joinCode: byId("join-code"),
    joinNickname: byId("join-nickname"),
    joinSubmit: byId("join-submit"),
    roomCode: byId("room-code"),
    connectionPill: byId("connection-pill"),
    reconnectBanner: byId("reconnect-banner"),
    playerCount: byId("player-count"),
    playerList: byId("player-list"),
    chatList: byId("chat-list"),
    chatForm: byId("chat-form"),
    chatInput: byId("chat-input"),
    chatSend: byId("chat-send"),
    chatCounter: byId("chat-counter"),
    chatError: byId("chat-error"),
    toast: byId("toast"),
    lobbyGameBar: byId("lobby-game-bar"),
    lobbyGameHint: byId("lobby-game-hint"),
    startBluffBtn: byId("start-bluff-btn"),
    startUndercoverBtn: byId("start-undercover-btn"),
    voteBluffBadge: byId("vote-bluff-badge"),
    voteUndercoverBadge: byId("vote-undercover-badge"),
    gameStageBar: byId("game-stage-bar"),
    activeGameBadge: byId("active-game-badge"),
    chatToggleBtn: byId("chat-toggle-btn"),
    backToLobbyBtn: byId("back-to-lobby-btn"),
    gameHost: byId("game-host"),
  };

  let homeMode = "create";
  let busyScope = null;
  let currentYouId = null;
  let connected = false;
  let toastTimer = null;
  let mountedGameId = null;
  let mountedGameModule = null;
  let currentGameView = null;
  let currentOwnerId = null;
  let chatOpenInGame = false;

  const chat = createChatView({
    list: elements.chatList,
    form: elements.chatForm,
    input: elements.chatInput,
    sendButton: elements.chatSend,
    counter: elements.chatCounter,
    errorElement: elements.chatError,
    onSend: (text) => handlers.onSendChat(text),
  });

  function clearHomeAlert() {
    elements.homeAlert.textContent = "";
    elements.homeAlert.hidden = true;
    elements.homeAlert.dataset.tone = "";
  }

  function setHomeAlert(text, tone = "info") {
    elements.homeAlert.textContent = text;
    elements.homeAlert.dataset.tone = tone;
    elements.homeAlert.hidden = !text;
  }

  function syncHomeControls() {
    const busy = busyScope !== null;
    const controls = elements.homeScreen.querySelectorAll("button, input");

    for (const control of controls) control.disabled = busy;

    if (!busy) {
      // Hidden tabs must not be reachable with the Tab key.
      elements.tabCreate.tabIndex = homeMode === "create" ? 0 : -1;
      elements.tabJoin.tabIndex = homeMode === "join" ? 0 : -1;
    }

    elements.createSubmit.disabled = busy;
    elements.joinSubmit.disabled = busy;
    elements.createSubmit.textContent = busyScope === "create" ? "Creating room..." : "Create room";
    elements.joinSubmit.textContent = busyScope === "join" ? "Joining room..." : "Join room";
  }

  function setHomeMode(mode, options = {}) {
    homeMode = mode === "join" ? "join" : "create";
    const creating = homeMode === "create";

    elements.tabCreate.setAttribute("aria-selected", String(creating));
    elements.tabJoin.setAttribute("aria-selected", String(!creating));
    elements.tabCreate.tabIndex = creating ? 0 : -1;
    elements.tabJoin.tabIndex = creating ? -1 : 0;
    elements.createPanel.hidden = !creating;
    elements.joinPanel.hidden = creating;

    if (!options.keepAlert) clearHomeAlert();

    if (options.focus) {
      (creating ? elements.createNickname : elements.joinCode).focus();
    }
  }

  function setHomeBusy(scope, busy) {
    if (busy) busyScope = scope;
    else if (busyScope === scope) busyScope = null;
    syncHomeControls();
  }

  function hideToast() {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    elements.toast.hidden = true;
  }

  function showHome() {
    hideToast();
    elements.lobbyScreen.hidden = true;
    elements.homeScreen.hidden = false;
    elements.leaveButton.hidden = true;
    unmountGame();
    currentYouId = null;
    currentOwnerId = null;
    connected = false;
    chatOpenInGame = false;
    elements.lobbyScreen.classList.remove("is-in-game", "is-chat-open");
    chat.setEnabled(false);
    document.title = "Game Room";
  }

  function showHomeNotice(text, tone = "info") {
    showHome();
    setHomeAlert(text, tone);
  }

  function showFormError(text) {
    setHomeAlert(text, "error");
  }

  function showToast(text) {
    if (!text) return;
    elements.toast.textContent = text;
    elements.toast.hidden = false;
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastTimer = null;
      elements.toast.hidden = true;
    }, 4000);
  }

  function syncKickButtons() {
    const buttons = elements.playerList.querySelectorAll(".kick-button");
    for (const button of buttons) button.disabled = !connected;
  }

  function syncTileVotes(btn, badge, votes, youId) {
    const list = Array.isArray(votes) ? votes : [];
    const voted = list.includes(youId);
    btn.classList.toggle("is-upvoted", voted);
    if (badge) {
      badge.hidden = list.length === 0;
      badge.textContent = `▲ ${list.length}`;
      badge.classList.toggle("is-upvoted", voted);
    }
  }

  function syncGameBar(room, youId) {
    const isOwner = youId === room.ownerId;
    const count = Array.isArray(room.players) ? room.players.length : 0;
    const canStartBluff = isOwner && count >= 2 && count <= PROTOCOL.MAX_PLAYERS;
    const canStartUndercover = isOwner && count >= 2 && count <= PROTOCOL.MAX_PLAYERS;
    const votes = room.gameVotes && typeof room.gameVotes === "object" ? room.gameVotes : {};

    elements.startBluffBtn.hidden = false;
    elements.startBluffBtn.disabled = isOwner ? (!canStartBluff || !connected) : !connected;
    elements.startBluffBtn.dataset.mode = isOwner ? "start" : "vote";

    elements.startUndercoverBtn.hidden = false;
    elements.startUndercoverBtn.disabled = isOwner ? (!canStartUndercover || !connected) : !connected;
    elements.startUndercoverBtn.dataset.mode = isOwner ? "start" : "vote";

    syncTileVotes(elements.startBluffBtn, elements.voteBluffBadge, votes.bluff, youId);
    syncTileVotes(elements.startUndercoverBtn, elements.voteUndercoverBadge, votes.undercover, youId);

    elements.lobbyGameHint.textContent = isOwner
      ? "Choose a game to start"
      : "Tap a game to upvote · Waiting for host to start";
    elements.backToLobbyBtn.hidden = !isOwner;
  }

  function unmountGame() {
    if (mountedGameModule && mountedGameModule.ui && typeof mountedGameModule.ui.unmount === "function") {
      try {
        mountedGameModule.ui.unmount();
      } catch {
        // Ignore unmount errors when cleaning up.
      }
    }
    mountedGameId = null;
    mountedGameModule = null;
    currentGameView = null;
    elements.gameHost.replaceChildren();
    elements.gameHost.hidden = true;
    elements.gameStageBar.hidden = true;
    elements.lobbyScreen.classList.remove("is-in-game", "is-chat-open");
    elements.chatToggleBtn.setAttribute("aria-expanded", "false");
    chatOpenInGame = false;
  }

  function updateGame(game, registry, room, youId) {
    currentYouId = youId;
    if (room) currentOwnerId = room.ownerId;
    if (room) syncGameBar(room, youId);

    if (!game || !game.active || !game.id) {
      unmountGame();
      if (room) document.title = `Room ${room.code} | Game Room`;
      return;
    }

    const mod = registry && registry[game.id];
    if (!mod || !mod.ui) {
      unmountGame();
      return;
    }

    currentGameView = game.state;
    elements.gameHost.hidden = false;
    elements.gameStageBar.hidden = false;
    elements.lobbyScreen.classList.add("is-in-game");
    elements.activeGameBadge.textContent = `Playing ${mod.title || mod.id}`;
    elements.backToLobbyBtn.hidden = currentYouId !== currentOwnerId;
    if (room) document.title = `${mod.title || mod.id} | Room ${room.code}`;

    if (mountedGameId !== mod.id) {
      unmountGame();
      elements.gameHost.hidden = false;
      elements.gameStageBar.hidden = false;
      elements.lobbyScreen.classList.add("is-in-game");
      mountedGameId = mod.id;
      mountedGameModule = mod;
      currentGameView = game.state;
      mod.ui.mount(elements.gameHost, {
        sendEvent: (name, data) => handlers.onGameEvent(name, data),
        getView: () => currentGameView,
        getYouId: () => currentYouId,
        isOwner: () => currentYouId === currentOwnerId,
        onBackToLobby: () => handlers.onStopGame(),
        onStartNewRound: () => handlers.onStartGame(mod.id),
      });
    } else if (typeof mod.ui.update === "function") {
      mod.ui.update(currentGameView);
    }
  }

  function renderPlayers(room, youId) {
    elements.playerCount.textContent = `${room.players.length} / ${PROTOCOL.MAX_PLAYERS}`;
    const fragment = document.createDocumentFragment();

    for (const player of room.players) {
      const item = document.createElement("li");
      item.className = "player";
      if (!player.connected) item.classList.add("player--offline");
      if (player.id === youId) item.classList.add("player--you");

      const avatar = document.createElement("span");
      avatar.className = "avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = avatarLetter(player.nickname);

      const info = document.createElement("div");
      info.className = "player-info";

      const nameLine = document.createElement("div");
      nameLine.className = "player-name-line";

      const name = document.createElement("span");
      name.className = "player-name";
      name.textContent = player.nickname;
      nameLine.append(name);

      if (player.id === room.ownerId || player.isOwner) {
        const ownerBadge = document.createElement("span");
        ownerBadge.className = "badge badge--owner";
        ownerBadge.textContent = "Host";
        nameLine.append(ownerBadge);
      }
      if (player.id === youId) {
        const youBadge = document.createElement("span");
        youBadge.className = "badge badge--you";
        youBadge.textContent = "You";
        nameLine.append(youBadge);
      }
      if (!player.connected) {
        const offlineBadge = document.createElement("span");
        offlineBadge.className = "badge badge--offline";
        offlineBadge.textContent = "Disconnected";
        nameLine.append(offlineBadge);
      }

      info.append(nameLine);

      if (player.id !== room.ownerId && !player.connected) {
        const sub = document.createElement("span");
        sub.className = "player-sub";
        sub.textContent = "Waiting to reconnect";
        info.append(sub);
      }

      item.append(avatar, info);

      if (youId === room.ownerId && player.id !== youId) {
        const kickButton = document.createElement("button");
        kickButton.type = "button";
        kickButton.className = "btn btn-kick kick-button";
        kickButton.textContent = "Kick";
        kickButton.disabled = !connected;
        kickButton.setAttribute("aria-label", `Kick ${player.nickname} from the room`);
        kickButton.addEventListener("click", () => {
          handlers.onKick(player.id, player.nickname);
        });
        item.append(kickButton);
      }

      fragment.append(item);
    }

    elements.playerList.replaceChildren(fragment);
  }

  function updatePlayers(room, youId) {
    currentOwnerId = room.ownerId;
    renderPlayers(room, youId);
    syncGameBar(room, youId);
  }

  function setConnectionState(status) {
    const online = status === "online";
    connected = online;

    elements.connectionPill.textContent = online ? "Connected" : "Reconnecting";
    elements.connectionPill.dataset.state = online ? "online" : "reconnecting";
    elements.reconnectBanner.hidden = online;
    chat.setEnabled(online);
    syncKickButtons();
  }

  function showLobby(room, youId) {
    hideToast();
    clearHomeAlert();
    elements.homeScreen.hidden = true;
    elements.lobbyScreen.hidden = false;
    elements.leaveButton.hidden = false;
    currentYouId = youId;
    currentOwnerId = room.ownerId;
    elements.roomCode.textContent = room.code;
    renderPlayers(room, youId);
    syncGameBar(room, youId);
    chat.clearError();
    chat.render(room.messages, youId);
    setConnectionState("online");
    document.title = `Room ${room.code} | Game Room`;
  }

  function appendMessage(message, youId) {
    chat.append(message, youId);
  }

  function validateNickname(nickname) {
    if (nicknameLength(nickname) < 1) return "Enter a nickname.";
    if (nicknameLength(nickname) > PROTOCOL.MAX_NICKNAME_LENGTH) {
      return "Nickname must be 1 to 20 characters.";
    }
    return null;
  }

  elements.tabCreate.addEventListener("click", () => setHomeMode("create"));
  elements.tabJoin.addEventListener("click", () => setHomeMode("join"));
  elements.tabCreate.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      setHomeMode("join", { focus: true });
    }
  });
  elements.tabJoin.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      setHomeMode("create", { focus: true });
    }
  });

  elements.joinCode.addEventListener("input", () => {
    const cleaned = elements.joinCode.value.toUpperCase().replace(/\s+/g, "");
    if (elements.joinCode.value !== cleaned) elements.joinCode.value = cleaned;
  });

  elements.createForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busyScope !== null) return;

    const nickname = elements.createNickname.value.trim();
    const error = validateNickname(nickname);
    if (error) {
      setHomeAlert(error, "error");
      elements.createNickname.focus();
      return;
    }

    clearHomeAlert();
    handlers.onCreate(nickname);
  });

  elements.joinForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busyScope !== null) return;

    const code = normalizeRoomCode(elements.joinCode.value);
    const nickname = elements.joinNickname.value.trim();

    if (!isRoomCodeFormat(code)) {
      setHomeAlert("Room codes have 5 characters. They never use O, 0, I or 1.", "error");
      elements.joinCode.focus();
      return;
    }

    const error = validateNickname(nickname);
    if (error) {
      setHomeAlert(error, "error");
      elements.joinNickname.focus();
      return;
    }

    clearHomeAlert();
    handlers.onJoin(code, nickname);
  });

  elements.leaveButton.addEventListener("click", () => {
    handlers.onLeave();
  });

  elements.startBluffBtn.addEventListener("click", () => {
    if (elements.startBluffBtn.dataset.mode === "vote") {
      handlers.onVoteGame("bluff");
    } else {
      handlers.onStartGame("bluff");
    }
  });

  elements.startUndercoverBtn.addEventListener("click", () => {
    if (elements.startUndercoverBtn.dataset.mode === "vote") {
      handlers.onVoteGame("undercover");
    } else {
      handlers.onStartGame("undercover");
    }
  });

  elements.backToLobbyBtn.addEventListener("click", () => {
    handlers.onStopGame();
  });

  elements.chatToggleBtn.addEventListener("click", () => {
    chatOpenInGame = !chatOpenInGame;
    elements.lobbyScreen.classList.toggle("is-chat-open", chatOpenInGame);
    elements.chatToggleBtn.setAttribute("aria-expanded", String(chatOpenInGame));
  });

  // Start on the home screen with the create tab selected.
  setHomeMode("create");
  syncHomeControls();
  showHome();

  return {
    showHome,
    showHomeNotice,
    showFormError,
    showLobby,
    updatePlayers,
    updateGame,
    appendMessage,
    setHomeBusy,
    setConnectionState,
    showToast,
    showChatError: (text) => chat.showError(text),
    clearChatError: () => chat.clearError(),
  };
}
