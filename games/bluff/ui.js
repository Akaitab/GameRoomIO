// Browser-only UI for Bluff.
// Uses DOM APIs and textContent only (never innerHTML). No external assets or libraries.

import {
  RANKS,
  RANK_PLURALS,
  SUIT_SYMBOLS,
  BLUFF_CONFIG,
  BLUFF_EVENTS,
} from "./rules.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function isRedSuit(suit) {
  return suit === "H" || suit === "D";
}

function rankLabel(rankIndex, count) {
  if (count === 1) {
    const map = ["Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Queen", "King"];
    return map[rankIndex] || RANKS[rankIndex] || "?";
  }
  return RANK_PLURALS[rankIndex] || RANKS[rankIndex] || "?";
}

function buildCardFace(card, extraClass = "") {
  const node = el("div", `bluff-card${isRedSuit(card.suit) ? " bluff-card--red" : ""}${extraClass ? ` ${extraClass}` : ""}`);
  node.dataset.cardId = card.id;

  const corner = el("div", "bluff-card-corner");
  const rank = el("span", "bluff-card-rank", RANKS[card.rankIndex] || "?");
  const suitSm = el("span", "bluff-card-suit-sm", SUIT_SYMBOLS[card.suit] || "");
  corner.append(rank, suitSm);

  const center = el("span", "bluff-card-center", SUIT_SYMBOLS[card.suit] || "");
  center.setAttribute("aria-hidden", "true");

  node.append(corner, center);
  return node;
}

function buildOpponentFan(cardCount, centerAngleDeg, totalPlayers) {
  const fan = el("div", "bluff-opp-fan");
  if (cardCount <= 0) return fan;

  // Shrink card dimensions slightly for larger tables or big hands so every card remains countable.
  const crowded = totalPlayers >= 11 || cardCount > 14;
  const cardW = crowded ? 10 : (cardCount > 8 ? 12 : 14);
  const cardH = crowded ? 15 : (cardCount > 8 ? 18 : 21);

  const maxSpreadDeg = Math.min(82, Math.max(24, cardCount * (crowded ? 3.4 : 6)));
  const startDeg = -maxSpreadDeg / 2;
  const stepDeg = cardCount > 1 ? maxSpreadDeg / (cardCount - 1) : 0;

  // Rotate the whole fan so the card faces point toward the table center.
  fan.style.transform = `rotate(${Math.round(centerAngleDeg)}deg)`;

  for (let i = 0; i < cardCount; i += 1) {
    const back = el("span", "bluff-opp-back");
    back.style.width = `${cardW}px`;
    back.style.height = `${cardH}px`;
    const angle = startDeg + stepDeg * i;
    back.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    back.style.zIndex = String(i + 1);
    fan.append(back);
  }

  return fan;
}

function computeSeatPosition(opponentIndex, opponentCount) {
  // Position opponents evenly along an arc around the top/sides of the ellipse.
  // 1 opponent sits directly at top (270 deg).
  if (opponentCount === 1) {
    return { xPct: 50, yPct: 12, angleToCenterDeg: 180 };
  }
  const startDeg = 148; // bottom-left
  const endDeg = 392;   // bottom-right (going clockwise across top)
  const step = (endDeg - startDeg) / (opponentCount - 1);
  const deg = startDeg + step * opponentIndex;
  const rad = (deg * Math.PI) / 180;

  // Wider horizontal radius so 15 opponents have breathing room around the oval table.
  const rx = opponentCount >= 10 ? 45 : 42;
  const ry = opponentCount >= 10 ? 39 : 36;
  const xPct = 50 + Math.cos(rad) * rx;
  const yPct = 47 + Math.sin(rad) * ry;

  // Angle from seat to center (50, 47) so the card fan faces inward.
  const dx = 50 - xPct;
  const dy = 47 - yPct;
  const angleToCenterDeg = (Math.atan2(dy, dx) * 180) / Math.PI - 90;

  return { xPct, yPct, angleToCenterDeg };
}

function createBluffUI() {
  let root = null;
  let api = null;
  let currentView = null;
  let selectedIds = [];
  let selectionNotice = "";
  let lastPointerType = "mouse";
  let lastAnimatedSeq = 0;
  let timerInterval = null;
  let fxLayer = null;

  // Cached element refs
  let refs = {};

  function getSeatElement(playerId) {
    if (!root) return null;
    if (playerId === api.getYouId()) {
      return refs.handArea;
    }
    return refs.seatsLayer.querySelector(`[data-player-id="${CSS.escape(playerId)}"]`);
  }

  function animateCards(fromEl, toEl, count) {
    if (!fxLayer || !fromEl || !toEl) return;
    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();
    const fromX = fromRect.left + fromRect.width / 2;
    const fromY = fromRect.top + fromRect.height / 2;
    const toX = toRect.left + toRect.width / 2;
    const toY = toRect.top + toRect.height / 2;

    const animCount = Math.min(Math.max(count, 1), 12);
    for (let i = 0; i < animCount; i += 1) {
      const card = el("div", "bluff-flying-card");
      const jitterX = (i - (animCount - 1) / 2) * 5;
      const jitterY = ((i % 3) - 1) * 4;
      card.style.left = `${fromX + jitterX}px`;
      card.style.top = `${fromY + jitterY}px`;
      card.style.transitionDelay = `${i * 38}ms`;
      card.style.transform = `translate(-50%, -50%) rotate(${(i - 2) * 5}deg)`;
      fxLayer.append(card);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          card.style.left = `${toX + jitterX * 0.4}px`;
          card.style.top = `${toY + jitterY * 0.4}px`;
          card.style.transform = `translate(-50%, -50%) rotate(${(i % 2 === 0 ? 1 : -1) * 8}deg) scale(0.92)`;
          card.style.opacity = "0.95";
        });
      });

      setTimeout(() => {
        card.remove();
      }, 650 + i * 40);
    }
  }

  function updateTimerText() {
    if (!refs.timerChip || !currentView) return;
    if (currentView.phase !== "playing" || !currentView.turnDeadlineAt) {
      refs.timerChip.textContent = currentView.phase === "reveal" ? "Reveal" : "--";
      refs.timerChip.classList.remove("is-urgent");
      return;
    }
    const remainingSec = Math.max(0, Math.ceil((currentView.turnDeadlineAt - Date.now()) / 1000));
    refs.timerChip.textContent = `${remainingSec}s`;
    refs.timerChip.classList.toggle("is-urgent", remainingSec <= 7);
  }

  function clearSelection() {
    selectedIds = [];
    selectionNotice = "";
    if (currentView) render(currentView);
  }

  function selectCard(cardId) {
    if (selectedIds.includes(cardId)) return;
    if (selectedIds.length >= BLUFF_CONFIG.MAX_PLAY_CARDS) {
      selectionNotice = "You can select at most 4 cards.";
      renderActions();
      return;
    }
    selectionNotice = "";
    selectedIds.push(cardId);
    renderHand();
    renderActions();
  }

  function deselectCard(cardId) {
    const idx = selectedIds.indexOf(cardId);
    if (idx === -1) return;
    selectedIds.splice(idx, 1);
    selectionNotice = "";
    renderHand();
    renderActions();
  }

  function toggleCard(cardId) {
    if (selectedIds.includes(cardId)) deselectCard(cardId);
    else selectCard(cardId);
  }

  function renderInfoBar() {
    const view = currentView;
    const youId = api.getYouId();
    const isMyTurn = view.phase === "playing" && view.currentTurnPlayerId === youId;
    const turnPlayer = view.players.find((p) => p.id === view.currentTurnPlayerId);

    refs.rankChip.textContent = `Play: ${RANK_PLURALS[view.currentRankIndex] || "Aces"}`;
    refs.pileChip.textContent = `Pile: ${view.pileCount}`;

    if (view.phase === "finished") {
      refs.turnChip.textContent = "Game over";
      refs.turnChip.classList.remove("bluff-chip--you");
    } else if (view.phase === "reveal") {
      refs.turnChip.textContent = "Checking bluff...";
      refs.turnChip.classList.remove("bluff-chip--you");
    } else if (isMyTurn) {
      refs.turnChip.textContent = "Your turn!";
      refs.turnChip.classList.add("bluff-chip--you");
    } else {
      refs.turnChip.textContent = turnPlayer ? `${turnPlayer.nickname}'s turn` : "Waiting...";
      refs.turnChip.classList.remove("bluff-chip--you");
    }

    updateTimerText();

    if (view.lastPlay) {
      const lp = view.lastPlay;
      const autoTag = lp.autoPlayed ? " (auto)" : "";
      refs.lastClaim.textContent = `${lp.nickname} played ${lp.count} card${lp.count === 1 ? "" : "s"} as ${rankLabel(lp.rankIndex, lp.count)}${autoTag}`;
    } else {
      refs.lastClaim.textContent = `${view.deckCount} deck${view.deckCount === 1 ? "" : "s"} • No plays yet`;
    }
  }

  function renderPileAndReveal() {
    const view = currentView;
    const stack = refs.pileStack;
    stack.replaceChildren();

    if (view.pileCount === 0) {
      stack.append(el("div", "bluff-pile-empty", "Empty"));
    } else {
      const layers = Math.min(view.pileCount, 8);
      for (let i = 0; i < layers; i += 1) {
        const card = el("div", "bluff-pile-card");
        const offset = (i - (layers - 1) / 2) * 1.4;
        const rot = ((i % 5) - 2) * 3.5;
        card.style.transform = `translate(${offset.toFixed(1)}px, ${(-i * 1.2).toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`;
        stack.append(card);
      }
    }
    refs.pileBadge.textContent = `${view.pileCount} card${view.pileCount === 1 ? "" : "s"}`;

    if (view.phase === "reveal" && view.reveal) {
      const rv = view.reveal;
      refs.revealOverlay.hidden = false;
      refs.revealCards.replaceChildren();
      for (let i = 0; i < rv.cards.length; i += 1) {
        const wrap = el("div", "bluff-reveal-card-wrap");
        wrap.style.animationDelay = `${i * 90}ms`;
        wrap.append(buildCardFace(rv.cards[i], "bluff-card--reveal"));
        refs.revealCards.append(wrap);
      }
      refs.revealBanner.textContent = rv.wasBluff ? "Bluff!" : "Truth!";
      refs.revealBanner.className = `bluff-reveal-banner ${rv.wasBluff ? "bluff-reveal-banner--bluff" : "bluff-reveal-banner--truth"}`;
      refs.revealDetail.textContent = `${rv.callerNickname} called ${rv.playedByNickname}'s ${rankLabel(rv.claimedRankIndex, rv.cards.length)} — ${rv.loserNickname} takes ${rv.pileCount} card${rv.pileCount === 1 ? "" : "s"}.`;
    } else {
      refs.revealOverlay.hidden = true;
    }
  }

  function renderSeats() {
    const view = currentView;
    const youId = api.getYouId();
    const myIdx = view.players.findIndex((p) => p.id === youId);

    // Order opponents clockwise starting right after viewer.
    const opponents = [];
    if (myIdx >= 0) {
      for (let step = 1; step < view.players.length; step += 1) {
        opponents.push(view.players[(myIdx + step) % view.players.length]);
      }
    } else {
      for (const p of view.players) opponents.push(p);
    }

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < opponents.length; i += 1) {
      const opp = opponents[i];
      const pos = computeSeatPosition(i, opponents.length);
      const seat = el("div", "bluff-seat");
      seat.dataset.playerId = opp.id;
      seat.style.left = `${pos.xPct.toFixed(2)}%`;
      seat.style.top = `${pos.yPct.toFixed(2)}%`;

      if (!opp.connected) seat.classList.add("bluff-seat--offline");
      if (opp.status === "won") seat.classList.add("bluff-seat--won");
      if (view.phase === "playing" && view.currentTurnPlayerId === opp.id) {
        seat.classList.add("bluff-seat--turn");
      }

      const pill = el("div", "bluff-seat-pill");
      pill.append(el("span", "bluff-seat-name", opp.nickname));
      pill.append(el("span", "bluff-seat-count", opp.cardCount));
      seat.append(pill);

      if (opp.status === "won" && opp.finishRank) {
        seat.append(el("span", "bluff-seat-tag", `#${opp.finishRank} Out`));
      } else if (opp.status === "pending_win") {
        seat.append(el("span", "bluff-seat-tag", "0 cards!"));
      } else if (!opp.connected) {
        seat.append(el("span", "bluff-seat-tag", "Offline"));
      }

      if (opp.cardCount > 0) {
        seat.append(buildOpponentFan(opp.cardCount, pos.angleToCenterDeg, view.players.length));
      }

      fragment.append(seat);
    }

    refs.seatsLayer.replaceChildren(fragment);
  }

  function renderActions() {
    const view = currentView;
    const youId = api.getYouId();
    const isMyTurn = view.phase === "playing" && view.currentTurnPlayerId === youId;
    const canCallBluff = Boolean(
      view.phase === "playing"
      && view.lastPlay
      && view.lastPlay.canCallBluff
      && view.lastPlay.playerId !== youId,
    );
    const me = view.players.find((p) => p.id === youId);
    const iAmLeft = me && me.status === "left";

    const bar = refs.actionsBar;
    bar.replaceChildren();

    if (canCallBluff && !iAmLeft) {
      const bluffBtn = el("button", "bluff-bluff-btn", "BLUFF!");
      bluffBtn.type = "button";
      bluffBtn.addEventListener("click", () => {
        api.sendEvent(BLUFF_EVENTS.CALL_BLUFF, {});
      });
      bar.append(bluffBtn);
    }

    if (selectedIds.length > 0) {
      if (isMyTurn) {
        const menu = el("div", "bluff-play-menu");
        const count = selectedIds.length;
        const summary = el(
          "span",
          "bluff-play-summary",
          `Play ${count} card${count === 1 ? "" : "s"} as ${RANK_PLURALS[view.currentRankIndex].toUpperCase()}`,
        );
        const playBtn = el("button", "bluff-btn bluff-btn--play", "Play");
        playBtn.type = "button";
        playBtn.addEventListener("click", () => {
          const toPlay = selectedIds.slice();
          selectedIds = [];
          selectionNotice = "";
          api.sendEvent(BLUFF_EVENTS.PLAY, { cardIds: toPlay });
        });

        const cancelBtn = el("button", "bluff-btn bluff-btn--cancel", "Cancel");
        cancelBtn.type = "button";
        cancelBtn.addEventListener("click", clearSelection);

        menu.append(summary, playBtn, cancelBtn);
        bar.append(menu);
      } else {
        const clearBtn = el("button", "bluff-btn bluff-btn--clear", `Clear selection (${selectedIds.length})`);
        clearBtn.type = "button";
        clearBtn.addEventListener("click", clearSelection);
        bar.append(clearBtn);
      }
    }

    if (selectionNotice) {
      bar.append(el("span", "bluff-select-msg", selectionNotice));
    }
  }

  function renderHand() {
    const view = currentView;
    const youId = api.getYouId();
    const me = view.players.find((p) => p.id === youId);
    const hand = Array.isArray(view.myHand) ? view.myHand : [];

    // Drop any selected card IDs that are no longer in hand.
    const validIds = new Set(hand.map((c) => c.id));
    selectedIds = selectedIds.filter((id) => validIds.has(id));

    refs.handCountText.textContent = me && me.status === "won"
      ? `You finished #${me.finishRank}! Watching...`
      : `Your hand (${hand.length} card${hand.length === 1 ? "" : "s"}) — Left-click select • Right-click deselect • Tap to toggle`;

    if (hand.length === 0) {
      refs.handFan.replaceChildren(
        el("div", "bluff-hand-empty", me && me.status === "pending_win"
          ? "No cards left! Waiting to see if anyone calls Bluff..."
          : "You're out of cards!"),
      );
      return;
    }

    const total = hand.length;
    const maxFanDeg = Math.min(34, Math.max(8, total * 1.9));
    const startDeg = -maxFanDeg / 2;
    const stepDeg = total > 1 ? maxFanDeg / (total - 1) : 0;

    // Dynamic overlap so every card's rank & suit corner remains visible and readable.
    const overlapPx = total > 24 ? -34 : (total > 16 ? -29 : (total > 10 ? -24 : -18));
    const groupGapPx = overlapPx + 14;

    const fragment = document.createDocumentFragment();
    let prevRank = null;

    for (let i = 0; i < total; i += 1) {
      const card = hand[i];
      const isSelected = selectedIds.includes(card.id);
      const isGroupStart = prevRank !== null && card.rankIndex !== prevRank;
      prevRank = card.rankIndex;

      const angle = startDeg + stepDeg * i;
      const norm = total > 1 ? (i / (total - 1)) * 2 - 1 : 0;
      const drop = (norm * norm) * Math.min(18, total * 0.9);

      const cardEl = buildCardFace(
        card,
        `bluff-card--in-hand${isGroupStart ? " bluff-card--group-start" : ""}${isSelected ? " bluff-card--selected" : ""}`,
      );
      cardEl.style.setProperty("--fan-angle", `${angle.toFixed(1)}deg`);
      cardEl.style.setProperty("--fan-drop", `${drop.toFixed(1)}px`);
      cardEl.style.setProperty("--card-overlap", `${overlapPx}px`);
      cardEl.style.setProperty("--group-gap", `${groupGapPx}px`);
      cardEl.setAttribute("role", "button");
      cardEl.setAttribute("tabindex", "0");
      cardEl.setAttribute("aria-pressed", String(isSelected));
      cardEl.setAttribute("aria-label", `${RANKS[card.rankIndex]} of ${card.suit}`);

      cardEl.addEventListener("pointerdown", (e) => {
        lastPointerType = e.pointerType || "mouse";
      });

      cardEl.addEventListener("click", (e) => {
        e.preventDefault();
        if (lastPointerType === "touch" || lastPointerType === "pen") {
          toggleCard(card.id);
        } else {
          selectCard(card.id);
        }
      });

      cardEl.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        deselectCard(card.id);
      });

      cardEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleCard(card.id);
        }
      });

      fragment.append(cardEl);
    }

    refs.handFan.replaceChildren(fragment);
  }

  function renderFinishOverlay() {
    const view = currentView;
    if (view.phase !== "finished") {
      refs.finishOverlay.hidden = true;
      return;
    }

    refs.finishOverlay.hidden = false;
    const list = refs.rankingsList;
    list.replaceChildren();

    const sorted = view.rankings.slice().sort((a, b) => a.rank - b.rank);
    const total = sorted.length;
    for (let i = 0; i < sorted.length; i += 1) {
      const r = sorted[i];
      const row = el("li", "bluff-ranking-row");
      if (r.rank === 1) row.classList.add("bluff-ranking-row--first");
      if (r.reason === "lost") row.classList.add("bluff-ranking-row--loser");

      const left = el("span", "", `${r.rank}. ${r.nickname}`);
      const badgeText = r.reason === "lost"
        ? "Loser"
        : (r.reason === "left" ? "Left" : (r.rank === 1 ? "Winner!" : `Safe (${r.rank}/${total})`));
      const right = el("span", "", badgeText);
      row.append(left, right);
      list.append(row);
    }

    refs.newRoundBtn.hidden = !api.isOwner();
  }

  function triggerAnimations(view) {
    const action = view.lastAction;
    if (!action || typeof action.seq !== "number") return;
    if (action.seq <= lastAnimatedSeq) return;
    lastAnimatedSeq = action.seq;

    if (action.type === "play" || action.type === "auto_play") {
      const fromEl = getSeatElement(action.playerId);
      animateCards(fromEl, refs.pileStack, action.count || 1);
    } else if (action.type === "pickup") {
      const toEl = getSeatElement(action.playerId);
      animateCards(refs.pileStack, toEl, action.count || 1);
    }
  }

  function render(view) {
    currentView = view;
    if (!root || !view) return;
    renderInfoBar();
    renderPileAndReveal();
    renderSeats();
    renderActions();
    renderHand();
    renderFinishOverlay();
    triggerAnimations(view);
  }

  return {
    mount(container, gameApi) {
      api = gameApi;
      selectedIds = [];
      selectionNotice = "";
      lastAnimatedSeq = 0;

      root = el("div", "bluff-root");

      // Info bar
      const infoBar = el("div", "bluff-info-bar");
      const chips = el("div", "bluff-info-chips");
      refs.rankChip = el("span", "bluff-chip bluff-chip--rank", "Play: Aces");
      refs.turnChip = el("span", "bluff-chip bluff-chip--turn", "Waiting...");
      refs.timerChip = el("span", "bluff-chip bluff-chip--timer", "30s");
      refs.pileChip = el("span", "bluff-chip", "Pile: 0");
      chips.append(refs.rankChip, refs.turnChip, refs.timerChip, refs.pileChip);
      refs.lastClaim = el("span", "bluff-last-claim", "");
      infoBar.append(chips, refs.lastClaim);

      // Stage
      const stage = el("div", "bluff-stage");
      const tableWrap = el("div", "bluff-table-wrap");
      const table = el("div", "bluff-table");
      const felt = el("div", "bluff-felt");

      const pileZone = el("div", "bluff-pile-zone");
      refs.pileStack = el("div", "bluff-pile-stack");
      refs.pileBadge = el("span", "bluff-pile-badge", "0 cards");
      pileZone.append(refs.pileStack, refs.pileBadge);

      refs.revealOverlay = el("div", "bluff-reveal-overlay");
      refs.revealOverlay.hidden = true;
      refs.revealCards = el("div", "bluff-reveal-cards");
      refs.revealBanner = el("div", "bluff-reveal-banner", "");
      refs.revealDetail = el("div", "bluff-reveal-detail", "");
      refs.revealOverlay.append(refs.revealCards, refs.revealBanner, refs.revealDetail);

      felt.append(pileZone, refs.revealOverlay);
      table.append(felt);

      refs.seatsLayer = el("div", "bluff-seats-layer");
      tableWrap.append(table, refs.seatsLayer);

      refs.actionsBar = el("div", "bluff-actions-bar");

      refs.handArea = el("div", "bluff-hand-area");
      const handLabel = el("div", "bluff-hand-label");
      refs.handCountText = el("span", "", "Your hand");
      handLabel.append(refs.handCountText);
      refs.handFan = el("div", "bluff-hand-fan");
      refs.handArea.append(handLabel, refs.handFan);

      stage.append(tableWrap, refs.actionsBar, refs.handArea);

      // Finish overlay
      refs.finishOverlay = el("div", "bluff-finish-overlay");
      refs.finishOverlay.hidden = true;
      const finishCard = el("div", "bluff-finish-card");
      finishCard.append(el("h3", "", "Final Rankings"));
      refs.rankingsList = el("ol", "bluff-rankings");
      const finishActions = el("div", "bluff-finish-actions");
      refs.backBtn = el("button", "btn btn-ghost", "Back to lobby");
      refs.backBtn.type = "button";
      refs.backBtn.addEventListener("click", () => {
        if (api.onBackToLobby) api.onBackToLobby();
      });
      refs.newRoundBtn = el("button", "btn btn-primary", "New round");
      refs.newRoundBtn.type = "button";
      refs.newRoundBtn.addEventListener("click", () => {
        if (api.onStartNewRound) api.onStartNewRound();
      });
      finishActions.append(refs.backBtn, refs.newRoundBtn);
      finishCard.append(refs.rankingsList, finishActions);
      refs.finishOverlay.append(finishCard);

      // FX layer for sliding cards
      fxLayer = el("div", "bluff-fx-layer");
      document.body.append(fxLayer);

      root.append(infoBar, stage, refs.finishOverlay);
      container.replaceChildren(root);

      const initial = api.getView();
      if (initial) render(initial);

      timerInterval = setInterval(updateTimerText, 250);
    },

    update(view) {
      render(view);
    },

    unmount() {
      if (timerInterval !== null) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
      if (fxLayer) {
        fxLayer.remove();
        fxLayer = null;
      }
      if (root) {
        root.remove();
        root = null;
      }
      refs = {};
      currentView = null;
      selectedIds = [];
      selectionNotice = "";
    },
  };
}

export const bluffUI = createBluffUI();
