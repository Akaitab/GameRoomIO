// Browser-only UI for Among Us (zero innerHTML, pure DOM creation).
// Milestone 2: Dropship Lobby, Host Settings Laptop, Dress Area (18 colors, hats, outfits),
// TEST_MODE role picker dropdown, client prediction, remote interpolation, desktop + mobile controls.

import {
  BASE_MOVE_SPEED,
  COLORS,
  HATS,
  IMPOSTOR_ROLES,
  LOBBY_PICKABLE_ROLES,
  OUTFITS,
  ROLE_LABELS,
  SETTING_BOUNDS,
  TEST_MODE,
} from "./config.js";
import { LOBBY_MAP } from "./skeld-map.js";
import { stepPosition } from "./rules.js";
import { drawCharacterPreview, drawLobbyWorld } from "./renderer.js";

const DRESS_STORAGE_KEY = "gameroomio_amongus_dress_v1";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function loadSavedDress() {
  try {
    const raw = window.localStorage.getItem(DRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function saveDress(dress) {
  try {
    window.localStorage.setItem(DRESS_STORAGE_KEY, JSON.stringify(dress));
  } catch {
    // ignore storage quota errors
  }
}

export const amongUsUI = {
  _container: null,
  _api: null,
  _root: null,
  _canvas: null,
  _ctx: null,
  _state: null,
  _rafId: null,
  _lastFrameAt: 0,
  _animT: 0,
  _keys: new Set(),
  _joyVec: [0, 0],
  _lastSentInput: [0, 0],
  _lastInputSentAt: 0,
  _predPos: new Map(), // playerId -> { x, y, facing, moving }
  _openModal: null, // null | "settings" | "dress"
  _settingsTab: "game", // "game" | "crew" | "imp"
  _appliedSavedDress: false,
  _refs: {},
  _keyDownHandler: null,
  _keyUpHandler: null,
  _resizeHandler: null,

  mount(container, api) {
    this.unmount();
    this._container = container;
    this._api = api;
    this._appliedSavedDress = false;

    const root = el("div", "au-root");
    const canvas = el("canvas", "au-canvas");
    root.appendChild(canvas);

    // Top HUD
    const hudTop = el("div", "au-hud-top");
    const leftGroup = el("div", "au-hud-group");
    const phasePill = el("span", "au-pill", "Dropship Lobby");
    const countPill = el("span", "au-pill", "0 players");
    leftGroup.append(phasePill, countPill);

    const rightGroup = el("div", "au-hud-group");

    // TEST_MODE role picker visible to every player in the lobby
    let testPickerWrap = null;
    let roleSelect = null;
    if (TEST_MODE) {
      testPickerWrap = el("label", "au-test-picker");
      testPickerWrap.appendChild(el("span", "", "TEST Role:"));
      roleSelect = el("select", "au-test-select");
      for (const r of LOBBY_PICKABLE_ROLES) {
        const opt = el("option", "", ROLE_LABELS[r] || r);
        opt.value = r;
        roleSelect.appendChild(opt);
      }
      roleSelect.addEventListener("change", () => {
        this._send("pick_role", { role: roleSelect.value });
      });
      testPickerWrap.appendChild(roleSelect);
      rightGroup.appendChild(testPickerWrap);
    }

    const rulesBtn = el("button", "au-btn", "Rules");
    rulesBtn.type = "button";
    rulesBtn.addEventListener("click", () => this._toggleModal("settings"));

    const dressBtn = el("button", "au-btn", "Customize");
    dressBtn.type = "button";
    dressBtn.addEventListener("click", () => this._toggleModal("dress"));

    const startBtn = el("button", "au-btn au-btn-primary", "Start Game");
    startBtn.type = "button";
    startBtn.addEventListener("click", () => this._send("start_match", {}));

    const returnLobbyBtn = el("button", "au-btn au-btn-danger au-hidden", "Return to lobby");
    returnLobbyBtn.type = "button";
    returnLobbyBtn.addEventListener("click", () => this._send("return_lobby", {}));

    rightGroup.append(rulesBtn, dressBtn, startBtn, returnLobbyBtn);
    hudTop.append(leftGroup, rightGroup);
    root.appendChild(hudTop);

    // Bottom HUD (joystick + Use button)
    const hudBottom = el("div", "au-hud-bottom");
    const joystick = el("div", "au-joystick");
    const knob = el("div", "au-joystick-knob");
    joystick.appendChild(knob);
    this._bindJoystick(joystick, knob);

    const actionBtns = el("div", "au-action-btns");
    const useBtn = el("button", "au-btn au-use-btn", "USE");
    useBtn.type = "button";
    useBtn.disabled = true;
    useBtn.addEventListener("click", () => this._tryInteract());
    actionBtns.appendChild(useBtn);

    hudBottom.append(joystick, actionBtns);
    root.appendChild(hudBottom);

    // Match placeholder banner (Milestone 3 adds The Skeld)
    const matchBanner = el("div", "au-match-banner au-hidden");
    root.appendChild(matchBanner);

    // Modal backdrop container
    const modalBackdrop = el("div", "au-modal-backdrop au-hidden");
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop) this._closeModal();
    });
    root.appendChild(modalBackdrop);

    container.appendChild(root);

    this._root = root;
    this._canvas = canvas;
    this._ctx = canvas.getContext("2d");
    this._refs = {
      phasePill,
      countPill,
      testPickerWrap,
      roleSelect,
      rulesBtn,
      dressBtn,
      startBtn,
      returnLobbyBtn,
      useBtn,
      matchBanner,
      modalBackdrop,
    };

    this._resizeCanvas();
    this._resizeHandler = () => this._resizeCanvas();
    window.addEventListener("resize", this._resizeHandler);

    this._keyDownHandler = (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) {
        return;
      }
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"].includes(k)) {
        this._keys.add(k);
        if (k.startsWith("arrow")) e.preventDefault();
      } else if (k === "e") {
        this._tryInteract();
      } else if (k === "escape" && this._openModal) {
        this._closeModal();
      }
    };
    this._keyUpHandler = (e) => {
      this._keys.delete(e.key.toLowerCase());
    };
    window.addEventListener("keydown", this._keyDownHandler);
    window.addEventListener("keyup", this._keyUpHandler);

    const view = api && typeof api.getView === "function" ? api.getView() : null;
    if (view && view.game && view.game.state) {
      this.update(view.game.state);
    }

    this._lastFrameAt = performance.now();
    const loop = (ts) => {
      this._onFrame(ts);
      this._rafId = window.requestAnimationFrame(loop);
    };
    this._rafId = window.requestAnimationFrame(loop);
  },

  update(state) {
    if (!state || !this._root) return;
    this._state = state;

    // Seed or update interpolation/prediction targets
    for (const p of state.players) {
      const existing = this._predPos.get(p.id);
      if (!existing) {
        this._predPos.set(p.id, { x: p.x, y: p.y, facing: p.facing, moving: p.moving });
      } else if (p.id === state.youId) {
        // Gentle reconciliation for local player prediction
        const dist = Math.hypot(p.x - existing.x, p.y - existing.y);
        if (dist > 45) {
          existing.x = p.x;
          existing.y = p.y;
        } else {
          existing.x += (p.x - existing.x) * 0.2;
          existing.y += (p.y - existing.y) * 0.2;
        }
      }
    }

    // Apply saved localStorage customization once on join (if color is free)
    if (!this._appliedSavedDress && state.phase === "lobby") {
      this._appliedSavedDress = true;
      const saved = loadSavedDress();
      if (saved) {
        const patch = {};
        const takenByOther = state.players.some((o) => o.id !== state.youId && o.color === saved.color);
        if (saved.color && !takenByOther && COLORS.some((c) => c.id === saved.color)) {
          patch.color = saved.color;
        }
        if (saved.hat && HATS.some((h) => h.id === saved.hat)) patch.hat = saved.hat;
        if (saved.outfit && OUTFITS.some((o) => o.id === saved.outfit)) patch.outfit = saved.outfit;
        if (Object.keys(patch).length > 0) this._send("set_dress", patch);
      }
    }

    const isHost = state.ownerId === state.youId;
    const isLobby = state.phase === "lobby";
    const you = state.players.find((p) => p.id === state.youId);

    this._refs.countPill.textContent = `${state.players.length} / 16 players`;

    if (isLobby) {
      this._refs.phasePill.textContent = "Dropship Lobby";
      this._refs.phasePill.className = "au-pill";
      this._refs.rulesBtn.classList.remove("au-hidden");
      this._refs.dressBtn.classList.remove("au-hidden");
      this._refs.startBtn.classList.toggle("au-hidden", !isHost);
      this._refs.startBtn.disabled = !isHost || state.players.length < 2;
      this._refs.returnLobbyBtn.classList.add("au-hidden");
      this._refs.matchBanner.classList.add("au-hidden");
      if (this._refs.testPickerWrap) {
        this._refs.testPickerWrap.classList.remove("au-hidden");
        if (you && you.pickedRole && this._refs.roleSelect.value !== you.pickedRole) {
          this._refs.roleSelect.value = you.pickedRole;
        }
      }
    } else {
      const myRole = (you && you.role) || "crewmate";
      const isImp = IMPOSTOR_ROLES.includes(myRole);
      this._refs.phasePill.textContent = `Role: ${ROLE_LABELS[myRole] || myRole}`;
      this._refs.phasePill.className = isImp ? "au-pill au-pill-role-imp" : "au-pill au-pill-role-crew";
      this._refs.rulesBtn.classList.add("au-hidden");
      this._refs.dressBtn.classList.add("au-hidden");
      this._refs.startBtn.classList.add("au-hidden");
      this._refs.returnLobbyBtn.classList.toggle("au-hidden", !isHost);
      if (this._refs.testPickerWrap) this._refs.testPickerWrap.classList.add("au-hidden");
      if (this._openModal) this._closeModal();

      const teammates = state.players
        .filter((p) => p.isImpostorTeam && p.id !== state.youId)
        .map((p) => p.name);
      let msg = `Match #${state.matchNumber} started! Assigned role: ${ROLE_LABELS[myRole] || myRole}.`;
      if (isImp && teammates.length > 0) {
        msg += ` Fellow Impostor(s): ${teammates.join(", ")}.`;
      }
      msg += " (Milestone 3 adds The Skeld map & full match loop.)";
      this._refs.matchBanner.textContent = msg;
      this._refs.matchBanner.classList.remove("au-hidden");
    }

    // Re-render open modal so synced settings/taken colors stay live
    if (this._openModal === "settings") this._renderSettingsModal();
    if (this._openModal === "dress") this._renderDressModal();
  },

  unmount() {
    if (this._rafId) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._keyDownHandler) {
      window.removeEventListener("keydown", this._keyDownHandler);
      this._keyDownHandler = null;
    }
    if (this._keyUpHandler) {
      window.removeEventListener("keyup", this._keyUpHandler);
      this._keyUpHandler = null;
    }
    if (this._resizeHandler) {
      window.removeEventListener("resize", this._resizeHandler);
      this._resizeHandler = null;
    }
    this._keys.clear();
    this._joyVec = [0, 0];
    this._predPos.clear();
    this._openModal = null;
    if (this._root && this._root.parentNode) {
      this._root.parentNode.removeChild(this._root);
    }
    this._root = null;
    this._canvas = null;
    this._ctx = null;
  },

  _send(name, data) {
    if (this._api && typeof this._api.sendEvent === "function") {
      this._api.sendEvent({ name, data });
    }
  },

  _resizeCanvas() {
    if (!this._canvas || !this._root) return;
    const rect = this._root.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(300, Math.floor(rect.height));
    if (this._canvas.width !== w || this._canvas.height !== h) {
      this._canvas.width = w;
      this._canvas.height = h;
    }
  },

  _bindJoystick(joystick, knob) {
    let activeId = null;
    const maxR = 38;

    const updateFromPointer = (clientX, clientY) => {
      const r = joystick.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this._joyVec = [dx / maxR, dy / maxR];
    };

    const reset = () => {
      activeId = null;
      knob.style.transform = "translate(0px, 0px)";
      this._joyVec = [0, 0];
    };

    joystick.addEventListener("pointerdown", (e) => {
      activeId = e.pointerId;
      joystick.setPointerCapture(e.pointerId);
      updateFromPointer(e.clientX, e.clientY);
    });
    joystick.addEventListener("pointermove", (e) => {
      if (e.pointerId !== activeId) return;
      updateFromPointer(e.clientX, e.clientY);
    });
    joystick.addEventListener("pointerup", reset);
    joystick.addEventListener("pointercancel", reset);
  },

  _currentInput() {
    if (this._openModal) return [0, 0];
    let dx = this._joyVec[0];
    let dy = this._joyVec[1];
    if (this._keys.has("a") || this._keys.has("arrowleft")) dx -= 1;
    if (this._keys.has("d") || this._keys.has("arrowright")) dx += 1;
    if (this._keys.has("w") || this._keys.has("arrowup")) dy -= 1;
    if (this._keys.has("s") || this._keys.has("arrowdown")) dy += 1;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    return [Math.round(dx * 100) / 100, Math.round(dy * 100) / 100];
  },

  _nearestStation(x, y) {
    if (!this._state || this._state.phase !== "lobby") return null;
    let best = null;
    let bestDist = Infinity;
    for (const st of LOBBY_MAP.stations) {
      const d = Math.hypot(st.x - x, st.y - y);
      if (d <= st.radius && d < bestDist) {
        best = st;
        bestDist = d;
      }
    }
    return best;
  },

  _tryInteract() {
    if (!this._state || this._state.phase !== "lobby") return;
    if (this._openModal) return;
    const local = this._predPos.get(this._state.youId);
    if (!local) return;
    const st = this._nearestStation(local.x, local.y);
    if (!st) return;
    if (st.type === "rules_laptop") this._toggleModal("settings");
    if (st.type === "dress_area") this._toggleModal("dress");
  },

  _onFrame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastFrameAt) / 1000));
    this._lastFrameAt = ts;
    this._animT += dt;

    if (!this._state || !this._ctx || !this._canvas) return;
    const state = this._state;
    const [dx, dy] = this._currentInput();

    // Send input vector when changed or periodically while holding movement
    const changed =
      Math.abs(dx - this._lastSentInput[0]) > 0.04 ||
      Math.abs(dy - this._lastSentInput[1]) > 0.04;
    const isMoving = Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01;
    if (changed || (isMoving && ts - this._lastInputSentAt > 120)) {
      this._lastSentInput = [dx, dy];
      this._lastInputSentAt = ts;
      this._send("in", [dx, dy]);
    }

    // Client-side prediction for self + smooth interpolation for others
    const speedPx = BASE_MOVE_SPEED * (state.settings.playerSpeed || 1.25);
    const renderPlayers = state.players.map((p) => {
      let pos = this._predPos.get(p.id);
      if (!pos) {
        pos = { x: p.x, y: p.y, facing: p.facing, moving: p.moving };
        this._predPos.set(p.id, pos);
      }

      if (p.id === state.youId) {
        if (isMoving) {
          const step = stepPosition(pos.x, pos.y, dx, dy, speedPx, dt, LOBBY_MAP, false);
          pos.x = step.x;
          pos.y = step.y;
          pos.facing = dx < -0.05 ? -1 : dx > 0.05 ? 1 : pos.facing;
          pos.moving = true;
        } else {
          pos.moving = false;
        }
      } else {
        const lerp = Math.min(1, dt * 14);
        pos.x += (p.x - pos.x) * lerp;
        pos.y += (p.y - pos.y) * lerp;
        pos.facing = p.facing;
        pos.moving = p.moving;
      }

      return { ...p, x: pos.x, y: pos.y, facing: pos.facing, moving: pos.moving };
    });

    const selfPos = this._predPos.get(state.youId) || { x: LOBBY_MAP.width / 2, y: LOBBY_MAP.height / 2 };
    const camera = { x: selfPos.x, y: selfPos.y };

    const nearStation = this._nearestStation(selfPos.x, selfPos.y);
    this._refs.useBtn.disabled = !nearStation;
    this._refs.useBtn.textContent = nearStation ? nearStation.label.toUpperCase() : "USE";

    drawLobbyWorld(
      this._ctx,
      this._canvas,
      LOBBY_MAP,
      renderPlayers,
      camera,
      this._animT,
      nearStation ? nearStation.id : null,
    );
  },

  _toggleModal(which) {
    if (this._openModal === which) {
      this._closeModal();
      return;
    }
    this._openModal = which;
    this._send("in", [0, 0]);
    this._lastSentInput = [0, 0];
    this._refs.modalBackdrop.classList.remove("au-hidden");
    if (which === "settings") this._renderSettingsModal();
    if (which === "dress") this._renderDressModal();
  },

  _closeModal() {
    this._openModal = null;
    this._refs.modalBackdrop.classList.add("au-hidden");
    this._refs.modalBackdrop.textContent = "";
  },

  _renderSettingsModal() {
    const state = this._state;
    if (!state) return;
    const isHost = state.ownerId === state.youId;
    const s = state.settings;

    const backdrop = this._refs.modalBackdrop;
    backdrop.textContent = "";

    const modal = el("div", "au-modal");
    const header = el("div", "au-modal-header");
    header.appendChild(el("h3", "au-modal-title", isHost ? "Game Rules (Host)" : "Game Rules (Read-Only)"));
    const closeBtn = el("button", "au-btn", "Close");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", () => this._closeModal());
    header.appendChild(closeBtn);
    modal.appendChild(header);

    const tabs = el("div", "au-tabs");
    for (const [id, label] of [
      ["game", "Match"],
      ["crew", "Crew Roles"],
      ["imp", "Impostor Roles"],
    ]) {
      const t = el("button", `au-tab${this._settingsTab === id ? " is-active" : ""}`, label);
      t.type = "button";
      t.addEventListener("click", () => {
        this._settingsTab = id;
        this._renderSettingsModal();
      });
      tabs.appendChild(t);
    }
    modal.appendChild(tabs);

    const body = el("div", "au-modal-body");

    const addStepper = (label, key, fmt = (v) => String(v)) => {
      const bounds = SETTING_BOUNDS[key];
      const row = el("div", "au-setting-row");
      row.appendChild(el("span", "", label));
      const ctrl = el("div", "au-stepper");
      const minus = el("button", "au-step-btn", "−");
      minus.type = "button";
      minus.disabled = !isHost || s[key] <= bounds.min;
      minus.addEventListener("click", () => {
        this._send("set_setting", { key, value: s[key] - bounds.step });
      });
      const val = el("span", "au-step-val", fmt(s[key]));
      const plus = el("button", "au-step-btn", "+");
      plus.type = "button";
      plus.disabled = !isHost || s[key] >= bounds.max;
      plus.addEventListener("click", () => {
        this._send("set_setting", { key, value: s[key] + bounds.step });
      });
      ctrl.append(minus, val, plus);
      row.appendChild(ctrl);
      body.appendChild(row);
    };

    const addToggle = (label, key) => {
      const row = el("div", "au-setting-row");
      row.appendChild(el("span", "", label));
      const btn = el("button", `au-btn${s[key] ? " au-btn-primary" : ""}`, s[key] ? "On" : "Off");
      btn.type = "button";
      btn.disabled = !isHost;
      btn.addEventListener("click", () => {
        this._send("set_setting", { key, value: !s[key] });
      });
      row.appendChild(btn);
      body.appendChild(row);
    };

    const addCycle = (label, key, choices) => {
      const row = el("div", "au-setting-row");
      row.appendChild(el("span", "", label));
      const btn = el("button", "au-btn au-btn-accent", s[key]);
      btn.type = "button";
      btn.disabled = !isHost;
      btn.addEventListener("click", () => {
        const idx = choices.indexOf(s[key]);
        this._send("set_setting", { key, value: choices[(idx + 1) % choices.length] });
      });
      row.appendChild(btn);
      body.appendChild(row);
    };

    if (this._settingsTab === "game") {
      addStepper(TEST_MODE ? "# Impostors (TEST: 0–3)" : "# Impostors", "impostorCount");
      addStepper("Player Speed", "playerSpeed", (v) => `${v}x`);
      addStepper("Crewmate Vision", "crewmateVision", (v) => `${v}x`);
      addStepper("Impostor Vision", "impostorVision", (v) => `${v}x`);
      addStepper("Kill Cooldown", "killCooldown", (v) => `${v}s`);
      addCycle("Kill Distance", "killDistance", ["short", "medium", "long"]);
      addStepper("Common Tasks", "commonTasks");
      addStepper("Short Tasks", "shortTasks");
      addStepper("Long Tasks", "longTasks");
      addStepper("Emergency Meetings", "emergencyMeetings");
      addStepper("Emergency Cooldown", "emergencyCooldown", (v) => `${v}s`);
      addStepper("Discussion Time", "discussionTime", (v) => `${v}s`);
      addStepper("Voting Time", "votingTime", (v) => (v === 0 ? "∞" : `${v}s`));
      addToggle("Confirm Ejects", "confirmEjects");
      addToggle("Anonymous Votes", "anonymousVotes");
      addCycle("Task Bar Updates", "taskBarUpdates", ["always", "meetings", "never"]);
      addToggle("Visual Tasks", "visualTasks");
    } else if (this._settingsTab === "crew") {
      body.appendChild(el("div", "au-role-section-title", "Engineer"));
      addStepper("Count", "engineerCount");
      addStepper("Chance", "engineerChance", (v) => `${v}%`);
      addStepper("Vent Cooldown", "engineerCooldown", (v) => `${v}s`);
      addStepper("Max Vent Time", "engineerMaxVentTime", (v) => (v === 0 ? "∞" : `${v}s`));

      body.appendChild(el("div", "au-role-section-title", "Scientist"));
      addStepper("Count", "scientistCount");
      addStepper("Chance", "scientistChance", (v) => `${v}%`);
      addStepper("Vitals Cooldown", "scientistCooldown", (v) => `${v}s`);
      addStepper("Battery Duration", "scientistBattery", (v) => `${v}s`);

      body.appendChild(el("div", "au-role-section-title", "Tracker"));
      addStepper("Count", "trackerCount");
      addStepper("Chance", "trackerChance", (v) => `${v}%`);
      addStepper("Track Cooldown", "trackerCooldown", (v) => `${v}s`);
      addStepper("Track Duration", "trackerDuration", (v) => `${v}s`);
      addStepper("Track Delay", "trackerDelay", (v) => `${v}s`);
      addStepper("Uses per Round", "trackerUses");

      body.appendChild(el("div", "au-role-section-title", "Noisemaker"));
      addStepper("Count", "noisemakerCount");
      addStepper("Chance", "noisemakerChance", (v) => `${v}%`);
      addStepper("Alert Duration", "noisemakerAlertDuration", (v) => `${v}s`);
      addToggle("Impostors Get Alert", "noisemakerAlertImpostors");

      body.appendChild(el("div", "au-role-section-title", "Guardian Angel (Ghost)"));
      addStepper("Count", "guardianAngelCount");
      addStepper("Chance", "guardianAngelChance", (v) => `${v}%`);
      addStepper("Protect Cooldown", "guardianAngelCooldown", (v) => `${v}s`);
      addStepper("Protect Duration", "guardianAngelDuration", (v) => `${v}s`);
      addToggle("Visible to Impostors", "guardianAngelVisibleToImpostors");
    } else {
      body.appendChild(el("div", "au-role-section-title", "Shapeshifter"));
      addStepper("Count", "shapeshifterCount");
      addStepper("Chance", "shapeshifterChance", (v) => `${v}%`);
      addStepper("Shapeshift Cooldown", "shapeshifterCooldown", (v) => `${v}s`);
      addStepper("Shapeshift Duration", "shapeshifterDuration", (v) => (v === 0 ? "∞" : `${v}s`));
      addToggle("Leave Evidence", "shapeshifterEvidence");

      body.appendChild(el("div", "au-role-section-title", "Phantom"));
      addStepper("Count", "phantomCount");
      addStepper("Chance", "phantomChance", (v) => `${v}%`);
      addStepper("Vanish Cooldown", "phantomCooldown", (v) => `${v}s`);
      addStepper("Vanish Duration", "phantomDuration", (v) => `${v}s`);

      body.appendChild(el("div", "au-role-section-title", "Viper"));
      addStepper("Count", "viperCount");
      addStepper("Chance", "viperChance", (v) => `${v}%`);
      addStepper("Dissolve Time", "viperDissolveTime", (v) => `${v}s`);
    }

    modal.appendChild(body);
    backdrop.appendChild(modal);
  },

  _renderDressModal() {
    const state = this._state;
    if (!state) return;
    const you = state.players.find((p) => p.id === state.youId);
    if (!you) return;

    const takenColors = new Set(
      state.players.filter((p) => p.id !== state.youId).map((p) => p.color),
    );

    const backdrop = this._refs.modalBackdrop;
    backdrop.textContent = "";

    const modal = el("div", "au-modal");
    const header = el("div", "au-modal-header");
    header.appendChild(el("h3", "au-modal-title", "Customize Crewmate"));
    const closeBtn = el("button", "au-btn", "Done");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", () => this._closeModal());
    header.appendChild(closeBtn);
    modal.appendChild(header);

    const body = el("div", "au-modal-body");
    const layout = el("div", "au-dress-layout");

    const previewBox = el("div", "au-preview-box");
    const previewCanvas = el("canvas");
    previewCanvas.width = 140;
    previewCanvas.height = 170;
    drawCharacterPreview(previewCanvas, you, this._animT);
    previewBox.appendChild(previewCanvas);

    const controls = el("div", "");
    controls.style.display = "flex";
    controls.style.flexDirection = "column";
    controls.style.gap = "12px";

    // Colors
    controls.appendChild(el("div", "au-role-section-title", "Color (Unique per room)"));
    const swatchGrid = el("div", "au-swatch-grid");
    for (const c of COLORS) {
      const btn = el("button", `au-swatch${you.color === c.id ? " is-selected" : ""}`);
      btn.type = "button";
      btn.title = takenColors.has(c.id) ? `${c.label} (taken)` : c.label;
      btn.style.background = `linear-gradient(135deg, ${c.main} 60%, ${c.shadow} 100%)`;
      btn.disabled = takenColors.has(c.id);
      btn.addEventListener("click", () => {
        const next = { color: c.id, hat: you.hat, outfit: you.outfit };
        saveDress(next);
        this._send("set_dress", { color: c.id });
      });
      swatchGrid.appendChild(btn);
    }
    controls.appendChild(swatchGrid);

    // Hats
    controls.appendChild(el("div", "au-role-section-title", "Hat"));
    const hatGrid = el("div", "au-chip-grid");
    for (const h of HATS) {
      const btn = el("button", `au-chip${you.hat === h.id ? " is-selected" : ""}`, h.label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        const next = { color: you.color, hat: h.id, outfit: you.outfit };
        saveDress(next);
        this._send("set_dress", { hat: h.id });
      });
      hatGrid.appendChild(btn);
    }
    controls.appendChild(hatGrid);

    // Outfits
    controls.appendChild(el("div", "au-role-section-title", "Outfit"));
    const outfitGrid = el("div", "au-chip-grid");
    for (const o of OUTFITS) {
      const btn = el("button", `au-chip${you.outfit === o.id ? " is-selected" : ""}`, o.label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        const next = { color: you.color, hat: you.hat, outfit: o.id };
        saveDress(next);
        this._send("set_dress", { outfit: o.id });
      });
      outfitGrid.appendChild(btn);
    }
    controls.appendChild(outfitGrid);

    layout.append(previewBox, controls);
    body.appendChild(layout);
    modal.appendChild(body);
    backdrop.appendChild(modal);
  },
};
