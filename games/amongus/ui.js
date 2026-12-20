// Browser-only UI for Among Us. Pure DOM APIs + textContent only (never innerHTML).

import { AMONGUS_EVENTS } from "./rules.js";
import { renderAvatarSvg } from "../../client/avatar.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function createAmongUsUI() {
  let root = null;
  let api = null;
  let refs = {};
  let timerId = null;

  function skinForPlayer(playerId) {
    const list = api && typeof api.getPlayers === "function" ? api.getPlayers() : [];
    const found = list.find((p) => p.id === playerId);
    return found ? found.skin : null;
  }

  function updateCooldowns() {
    const view = api ? api.getView() : null;
    if (!view || !refs.killBtn) return;
    if (view.killReadyAt && view.killReadyAt > Date.now()) {
      const s = Math.ceil((view.killReadyAt - Date.now()) / 1000);
      refs.killBtn.disabled = true;
      refs.killBtn.textContent = `Kill (${s}s)`;
    } else if (refs.killBtn.dataset.canKill === "1") {
      refs.killBtn.disabled = false;
      refs.killBtn.textContent = `Kill ${refs.killBtn.dataset.targetName || ""}`.trim();
    }
  }

  function render(view) {
    if (!root || !view) return;
    const youId = api.getYouId();
    const isHost = api.isOwner();
    const isImp = view.myRole === "impostor";

    refs.rolePill.textContent = isImp ? "Impostor" : "Crewmate";
    refs.rolePill.className = `au-pill ${isImp ? "au-pill--impostor" : "au-pill--crewmate"}`;

    const phaseText = {
      playing: view.myAlive ? "Ship Active" : "Ghost (Eliminated)",
      meeting: "Emergency Meeting",
      finished: "Game Over",
    };
    refs.phasePill.textContent = phaseText[view.phase] || view.phase;

    const prog = view.taskProgress || { done: 0, total: 0 };
    const pct = prog.total > 0 ? Math.min(100, Math.round((prog.done / prog.total) * 100)) : 0;
    refs.taskFill.style.width = `${pct}%`;
    refs.taskText.textContent = `Tasks ${prog.done}/${prog.total}`;

    refs.status.textContent = (view.lastAction && view.lastAction.text) ? view.lastAction.text : "";

    refs.body.replaceChildren();
    refs.actions.replaceChildren();
    refs.killBtn = null;

    if (view.phase === "playing") {
      const map = el("div", "au-map");
      for (const room of view.rooms || []) {
        const isHere = room.id === view.myRoomId;
        const hasMyTask = !isImp && view.myTasks.includes(room.id) && !view.myDoneTasks.includes(room.id);
        const bodyInRoom = (view.bodies || []).find((b) => b.roomId === room.id);

        const roomBtn = el(
          "button",
          `au-room${isHere ? " is-here" : ""}${hasMyTask ? " has-task" : ""}${bodyInRoom ? " has-body" : ""}`,
        );
        roomBtn.type = "button";
        roomBtn.style.left = `${room.x}%`;
        roomBtn.style.top = `${room.y}%`;
        roomBtn.disabled = !view.myAlive;
        roomBtn.addEventListener("click", () => {
          if (view.myAlive && room.id !== view.myRoomId) {
            api.sendEvent(AMONGUS_EVENTS.MOVE, { roomId: room.id });
          }
        });

        roomBtn.append(el("span", "au-room-title", room.name));
        if (hasMyTask) roomBtn.append(el("span", "au-room-badge", `Task: ${room.task}`));
        if (bodyInRoom) roomBtn.append(el("span", "au-room-badge", `Body: ${bodyInRoom.nickname}`));

        const occupantWrap = el("div", "au-room-players");
        for (const p of view.players) {
          if (!p.alive || p.left || p.roomId !== room.id) continue;
          const chip = el("span", `au-crew-chip${p.role === "impostor" ? " is-impostor" : ""}`);
          chip.append(renderAvatarSvg(skinForPlayer(p.id), 22));
          chip.append(el("span", "", p.id === youId ? "You" : p.nickname));
          occupantWrap.append(chip);
        }
        roomBtn.append(occupantWrap);
        map.append(roomBtn);
      }
      refs.body.append(map);

      if (view.myAlive) {
        const myRoom = (view.rooms || []).find((r) => r.id === view.myRoomId);
        // Crewmate Task button
        if (!isImp && view.myTasks.includes(view.myRoomId) && !view.myDoneTasks.includes(view.myRoomId)) {
          const taskBtn = el("button", "au-btn au-btn--task", `Complete: ${myRoom ? myRoom.task : "Task"}`);
          taskBtn.type = "button";
          taskBtn.addEventListener("click", () => api.sendEvent(AMONGUS_EVENTS.DO_TASK, {}));
          refs.actions.append(taskBtn);
        }
        // Impostor Kill button
        if (isImp) {
          const target = view.players.find(
            (p) => p.alive && !p.left && p.role !== "impostor" && p.roomId === view.myRoomId,
          );
          const killBtn = el("button", "au-btn au-btn--kill", target ? `Kill ${target.nickname}` : "Kill");
          killBtn.type = "button";
          killBtn.disabled = !target;
          killBtn.dataset.canKill = target ? "1" : "0";
          killBtn.dataset.targetName = target ? target.nickname : "";
          killBtn.addEventListener("click", () => {
            if (target) api.sendEvent(AMONGUS_EVENTS.KILL, { targetId: target.id });
          });
          refs.killBtn = killBtn;
          refs.actions.append(killBtn);
          updateCooldowns();
        }
        // Report body button
        const bodyHere = (view.bodies || []).find((b) => b.roomId === view.myRoomId);
        if (bodyHere) {
          const repBtn = el("button", "au-btn au-btn--report", `Report ${bodyHere.nickname}`);
          repBtn.type = "button";
          repBtn.addEventListener("click", () => api.sendEvent(AMONGUS_EVENTS.REPORT, {}));
          refs.actions.append(repBtn);
        }
        // Emergency Meeting button (Cafeteria)
        if (view.myRoomId === "cafeteria" && !view.myUsedEmergency) {
          const emBtn = el("button", "au-btn au-btn--emergency", "Emergency Meeting");
          emBtn.type = "button";
          emBtn.addEventListener("click", () => api.sendEvent(AMONGUS_EVENTS.EMERGENCY, {}));
          refs.actions.append(emBtn);
        }
      }
      return;
    }

    if (view.phase === "meeting") {
      if (view.meetingReason) refs.body.append(el("div", "au-status", view.meetingReason));
      const grid = el("div", "au-vote-grid");
      for (const p of view.players) {
        if (p.left) continue;
        const canVote = view.myAlive && p.alive && p.id !== youId;
        const card = el(
          "button",
          `au-vote-card${!p.alive ? " is-dead" : ""}${view.myVote === p.id ? " is-picked" : ""}`,
        );
        card.type = "button";
        card.disabled = !canVote;
        card.append(renderAvatarSvg(skinForPlayer(p.id), 46));
        card.append(el("strong", "", p.id === youId ? `${p.nickname} (You)` : p.nickname));
        card.append(el("span", "au-pill", !p.alive ? "Out" : `${p.voteCount} vote${p.voteCount === 1 ? "" : "s"}${p.hasVoted ? " • Voted" : ""}`));
        card.addEventListener("click", () => api.sendEvent(AMONGUS_EVENTS.VOTE, { targetId: p.id }));
        grid.append(card);
      }
      refs.body.append(grid);

      if (view.myAlive) {
        const skipBtn = el("button", `au-btn ${view.myVote === "skip" ? "au-btn--task" : "au-btn--ghost"}`, `Skip Vote (${view.skipVotes})`);
        skipBtn.type = "button";
        skipBtn.addEventListener("click", () => api.sendEvent(AMONGUS_EVENTS.VOTE, { targetId: "skip" }));
        refs.actions.append(skipBtn);
      }
      if (isHost) {
        const endBtn = el("button", "au-btn au-btn--kill", "End voting now");
        endBtn.type = "button";
        endBtn.addEventListener("click", () => api.sendEvent(AMONGUS_EVENTS.FINISH_VOTING, {}));
        refs.actions.append(endBtn);
      }
      return;
    }

    if (view.phase === "finished") {
      refs.body.append(el(
        "div",
        `au-banner au-banner--${view.winner}`,
        view.winner === "impostors" ? "IMPOSTORS WIN!" : "CREWMATES WIN!",
      ));
      const grid = el("div", "au-vote-grid");
      for (const p of view.players) {
        const card = el("div", "au-vote-card");
        card.append(renderAvatarSvg(skinForPlayer(p.id), 46));
        card.append(el("strong", "", p.nickname));
        card.append(el("span", `au-pill ${p.role === "impostor" ? "au-pill--impostor" : "au-pill--crewmate"}`, p.role === "impostor" ? "Impostor" : "Crewmate"));
        grid.append(card);
      }
      refs.body.append(grid);

      const backBtn = el("button", "au-btn au-btn--ghost", "Back to lobby");
      backBtn.type = "button";
      backBtn.addEventListener("click", () => api.onBackToLobby && api.onBackToLobby());
      refs.actions.append(backBtn);
      if (isHost) {
        const againBtn = el("button", "au-btn au-btn--task", "New round");
        againBtn.type = "button";
        againBtn.addEventListener("click", () => api.onStartNewRound && api.onStartNewRound());
        refs.actions.append(againBtn);
      }
    }
  }

  return {
    mount(container, hostApi) {
      api = hostApi;
      root = el("div", "au-root");

      const header = el("div", "au-header");
      refs.phasePill = el("span", "au-pill", "Ship Active");
      refs.rolePill = el("span", "au-pill", "Crewmate");
      header.append(refs.phasePill, refs.rolePill);

      const taskWrap = el("div", "au-taskbar-wrap");
      refs.taskText = el("span", "", "Tasks 0/0");
      const taskBar = el("div", "au-taskbar");
      refs.taskFill = el("div", "au-taskbar-fill");
      refs.taskFill.style.width = "0%";
      taskBar.append(refs.taskFill);
      taskWrap.append(refs.taskText, taskBar);

      refs.status = el("div", "au-status", "");
      refs.body = el("div", "");
      refs.actions = el("div", "au-actions");

      root.append(header, taskWrap, refs.status, refs.body, refs.actions);
      container.replaceChildren(root);

      timerId = window.setInterval(updateCooldowns, 500);
      render(api.getView());
    },
    update(view) {
      render(view);
    },
    unmount() {
      if (timerId) window.clearInterval(timerId);
      timerId = null;
      if (root && root.parentNode) root.parentNode.removeChild(root);
      root = null;
      api = null;
      refs = {};
    },
  };
}

export const amongUsUI = createAmongUsUI();
