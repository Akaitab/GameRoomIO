// Browser-only UI for Cambio (Cabo). Pure DOM APIs + textContent only (never innerHTML).

import { CAMBIO_EVENTS, cardValue } from "./rules.js";
import { renderAvatarSvg } from "../../client/avatar.js";

const SUIT_SYMBOLS = { S: "♠", H: "♥", D: "♦", C: "♣", R: "★", B: "★" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function isRedCard(card) {
  return Boolean(card && (card.suit === "H" || card.suit === "D" || card.suit === "R"));
}

function renderCard(card, opts = {}) {
  const btn = el(opts.clickable ? "button" : "div", "cb-card");
  if (opts.clickable) {
    btn.type = "button";
    btn.disabled = Boolean(opts.disabled);
    if (opts.onClick) btn.addEventListener("click", opts.onClick);
  }
  if (!card) {
    btn.classList.add("cb-card--back");
    btn.textContent = "?";
  } else {
    if (isRedCard(card)) btn.classList.add("cb-card--red");
    const sym = card.rank === "JK" ? "JKR" : `${card.rank}${SUIT_SYMBOLS[card.suit] || ""}`;
    btn.append(el("span", "", sym));
    btn.append(el("span", "cb-card-val", `${cardValue(card)} pts`));
  }
  if (opts.selected) btn.classList.add("cb-card--selected");
  if (opts.peek) btn.classList.add("cb-card--peek");
  return btn;
}

function createCambioUI() {
  let root = null;
  let api = null;
  let refs = {};
  let blindSwapMySlot = null;
  let stickMode = false;

  function skinForPlayer(playerId) {
    const list = api && typeof api.getPlayers === "function" ? api.getPlayers() : [];
    const found = list.find((p) => p.id === playerId);
    return found ? found.skin : null;
  }

  function render(view) {
    if (!root || !view) return;
    const youId = api.getYouId();
    const isHost = api.isOwner();
    const me = view.players.find((p) => p.id === youId);

    if (view.phase === "peek") {
      refs.turnPill.textContent = "Peek Phase";
    } else if (view.phase === "finished") {
      refs.turnPill.textContent = "Round Over";
    } else {
      refs.turnPill.textContent = view.isMyTurn ? "Your Turn" : `${view.turnPlayerName}'s Turn`;
    }

    refs.cambioPill.hidden = !view.cambioCallerId;
    if (view.cambioCallerId) {
      const caller = view.players.find((p) => p.id === view.cambioCallerId);
      refs.cambioPill.textContent = `CAMBIO: ${caller ? caller.nickname : "?"}`;
    }

    refs.status.textContent = (view.lastAction && view.lastAction.text) ? view.lastAction.text : "";

    // Center draw / discard / drawn card area
    refs.center.replaceChildren();
    if (view.phase === "finished") {
      const rankList = el("div", "cb-rank-list");
      const medals = { 1: "🥇", 2: "🥈", 3: "🥉" };
      for (const r of view.rankings || []) {
        const row = el("div", `cb-rank-row${r.rank === 1 ? " is-rank-1" : ""}`);
        row.append(el("span", "", medals[r.rank] || `#${r.rank}`));
        row.append(renderAvatarSvg(skinForPlayer(r.playerId), 30));
        row.append(el("span", "", `${r.nickname}${r.calledCambio ? " (Cambio)" : ""}`));
        const sc = el("strong", "", `${r.score} pts`);
        sc.style.marginLeft = "auto";
        row.append(sc);
        rankList.append(row);
      }
      refs.center.append(rankList);
    } else {
      const drawBox = el("div", "cb-pile-box");
      drawBox.append(el("span", "cb-pile-label", `Deck (${view.drawPileCount})`));
      drawBox.append(renderCard(null, {
        clickable: view.isMyTurn && view.turnStage === "draw",
        disabled: !(view.isMyTurn && view.turnStage === "draw"),
        onClick: () => {
          stickMode = false;
          api.sendEvent(CAMBIO_EVENTS.DRAW, { source: "draw" });
        },
      }));
      refs.center.append(drawBox);

      const discBox = el("div", "cb-pile-box");
      discBox.append(el("span", "cb-pile-label", "Discard"));
      discBox.append(renderCard(view.topDiscard, {
        clickable: view.isMyTurn && view.turnStage === "draw" && Boolean(view.topDiscard),
        disabled: !(view.isMyTurn && view.turnStage === "draw" && Boolean(view.topDiscard)),
        onClick: () => {
          stickMode = false;
          api.sendEvent(CAMBIO_EVENTS.DRAW, { source: "discard" });
        },
      }));
      refs.center.append(discBox);

      if (view.isMyTurn && view.drawnCard) {
        const drawnBox = el("div", "cb-pile-box");
        drawnBox.append(el("span", "cb-pile-label", "Drawn Card"));
        drawnBox.append(renderCard(view.drawnCard, { selected: true }));
        refs.center.append(drawnBox);
      }
    }

    // Action buttons
    refs.actions.replaceChildren();
    if (view.phase === "peek" && me && !me.peekReady) {
      const readyBtn = el("button", "cb-btn cb-btn--primary", "Ready (Memorized!)");
      readyBtn.type = "button";
      readyBtn.addEventListener("click", () => api.sendEvent(CAMBIO_EVENTS.READY_PEEK, {}));
      refs.actions.append(readyBtn);
    } else if (view.phase === "playing") {
      if (view.isMyTurn && view.turnStage === "draw" && !view.cambioCallerId) {
        const cambioBtn = el("button", "cb-btn cb-btn--danger", "Call CAMBIO!");
        cambioBtn.type = "button";
        cambioBtn.addEventListener("click", () => api.sendEvent(CAMBIO_EVENTS.CALL_CAMBIO, {}));
        refs.actions.append(cambioBtn);
      }
      if (view.isMyTurn && view.turnStage === "act" && view.drawnSource === "draw") {
        const discardBtn = el("button", "cb-btn cb-btn--primary", "Discard Drawn Card");
        discardBtn.type = "button";
        discardBtn.addEventListener("click", () => api.sendEvent(CAMBIO_EVENTS.DISCARD, {}));
        refs.actions.append(discardBtn);
      }
      if (view.isMyTurn && view.turnStage === "power") {
        const labels = {
          peek_self: "Queen: Tap 1 of YOUR cards to look at it",
          peek_other: "10: Tap 1 OPPONENT card to look at it",
          discard_self: "King: Tap 1 of YOUR cards to discard it",
          blind_swap: blindSwapMySlot === null
            ? "Jack: Tap 1 of YOUR cards to blindly swap"
            : "Jack: Now tap 1 OPPONENT card to swap",
        };
        refs.actions.append(el("span", "cb-pill", labels[view.pendingPower] || "Use power"));
        const skipBtn = el("button", "cb-btn cb-btn--ghost", "Skip Power");
        skipBtn.type = "button";
        skipBtn.addEventListener("click", () => {
          blindSwapMySlot = null;
          api.sendEvent(CAMBIO_EVENTS.POWER_SKIP, {});
        });
        refs.actions.append(skipBtn);
      }
      if (view.topDiscard && (!view.isMyTurn || view.turnStage === "draw")) {
        const stickBtn = el("button", `cb-btn ${stickMode ? "cb-btn--primary" : "cb-btn--ghost"}`, stickMode ? "Cancel Stick" : `Stick ${view.topDiscard.rank}`);
        stickBtn.type = "button";
        stickBtn.addEventListener("click", () => {
          stickMode = !stickMode;
          render(api.getView());
        });
        refs.actions.append(stickBtn);
      }
    } else if (view.phase === "finished") {
      const backBtn = el("button", "cb-btn cb-btn--ghost", "Back to lobby");
      backBtn.type = "button";
      backBtn.addEventListener("click", () => api.onBackToLobby && api.onBackToLobby());
      refs.actions.append(backBtn);
      if (isHost) {
        const againBtn = el("button", "cb-btn cb-btn--primary", "New round");
        againBtn.type = "button";
        againBtn.addEventListener("click", () => api.onStartNewRound && api.onStartNewRound());
        refs.actions.append(againBtn);
      }
    }

    // Player seats & 2x2 grids
    refs.players.replaceChildren();
    for (const p of view.players) {
      if (p.left) continue;
      const isMe = p.id === youId;
      const isTurn = view.phase === "playing" && view.turnPlayerId === p.id;
      const seat = el("div", `cb-seat${isTurn ? " is-turn" : ""}${isMe ? " is-me" : ""}`);
      const head = el("div", "cb-seat-head");
      head.append(renderAvatarSvg(skinForPlayer(p.id), 32));
      head.append(el("span", "", `${p.nickname}${isMe ? " (You)" : ""}`));
      if (view.phase === "finished" && Number.isFinite(p.score)) {
        head.append(el("span", "cb-pill", `${p.score} pts`));
      } else if (view.phase === "peek" && p.peekReady) {
        head.append(el("span", "cb-pill", "Ready"));
      }
      seat.append(head);

      const grid = el("div", "cb-hand-grid");
      p.cards.forEach((card, slotIdx) => {
        const isActivePeek = Boolean(
          view.activePeek && view.activePeek.targetPlayerId === p.id && view.activePeek.slotIndex === slotIdx,
        );
        const canSwapSelf = isMe && view.isMyTurn && view.turnStage === "act";
        const canStickSelf = isMe && stickMode && view.phase === "playing";
        const canPeekSelf = isMe && view.isMyTurn && view.turnStage === "power" && view.pendingPower === "peek_self";
        const canDiscardSelf = isMe && view.isMyTurn && view.turnStage === "power" && view.pendingPower === "discard_self";
        const canBlindSwapSelf = isMe && view.isMyTurn && view.turnStage === "power" && view.pendingPower === "blind_swap";
        const canPeekOther = !isMe && view.isMyTurn && view.turnStage === "power" && view.pendingPower === "peek_other";
        const canBlindSwapOther = !isMe && view.isMyTurn && view.turnStage === "power"
          && view.pendingPower === "blind_swap" && blindSwapMySlot !== null;

        const clickable = canSwapSelf || canStickSelf || canPeekSelf || canDiscardSelf || canBlindSwapSelf || canPeekOther || canBlindSwapOther;
        grid.append(renderCard(card, {
          clickable,
          peek: isActivePeek,
          selected: canBlindSwapSelf && blindSwapMySlot === slotIdx,
          onClick: () => {
            if (canStickSelf) {
              stickMode = false;
              api.sendEvent(CAMBIO_EVENTS.STICK, { slotIndex: slotIdx });
            } else if (canSwapSelf) {
              api.sendEvent(CAMBIO_EVENTS.SWAP, { slotIndex: slotIdx });
            } else if (canPeekSelf) {
              api.sendEvent(CAMBIO_EVENTS.POWER_PEEK_SELF, { slotIndex: slotIdx });
            } else if (canDiscardSelf) {
              api.sendEvent(CAMBIO_EVENTS.POWER_DISCARD_SELF, { slotIndex: slotIdx });
            } else if (canBlindSwapSelf) {
              blindSwapMySlot = slotIdx;
              render(api.getView());
            } else if (canPeekOther) {
              api.sendEvent(CAMBIO_EVENTS.POWER_PEEK_OTHER, { targetPlayerId: p.id, slotIndex: slotIdx });
            } else if (canBlindSwapOther) {
              const mySlot = blindSwapMySlot;
              blindSwapMySlot = null;
              api.sendEvent(CAMBIO_EVENTS.POWER_BLIND_SWAP, {
                mySlotIndex: mySlot,
                targetPlayerId: p.id,
                targetSlotIndex: slotIdx,
              });
            }
          },
        }));
      });
      seat.append(grid);
      refs.players.append(seat);
    }
  }

  return {
    mount(container, hostApi) {
      api = hostApi;
      blindSwapMySlot = null;
      stickMode = false;

      root = el("div", "cb-root");
      const header = el("div", "cb-header");
      refs.turnPill = el("span", "cb-pill", "Cambio");
      refs.cambioPill = el("span", "cb-pill cb-pill--cambio", "CAMBIO!");
      refs.cambioPill.hidden = true;
      header.append(refs.turnPill, refs.cambioPill);

      refs.status = el("div", "cb-status", "");
      refs.center = el("div", "cb-center");
      refs.actions = el("div", "cb-actions");
      refs.players = el("div", "cb-players-grid");
      const legend = el(
        "div",
        "cb-rules-chip",
        "Goal: LOWEST score • Joker -1 • Red K 0 • A 1 • J/Q 10 • Black K 13 • Discard Powers: 10 Look Other · J Blind Swap · Q Look Self · K Discard Self",
      );

      root.append(header, refs.status, refs.center, refs.actions, refs.players, legend);
      container.replaceChildren(root);
      render(api.getView());
    },
    update(view) {
      render(view);
    },
    unmount() {
      if (root && root.parentNode) root.parentNode.removeChild(root);
      root = null;
      api = null;
      refs = {};
    },
  };
}

export const cambioUI = createCambioUI();
