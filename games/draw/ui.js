// Browser-only UI for Draw & Guess (skribbl.io-style). Pure DOM + Canvas APIs, zero innerHTML.

import { DRAW_EVENTS } from "./rules.js";
import { renderAvatarSvg } from "../../client/avatar.js";

const PALETTE = [
  "#000000", "#ffffff", "#ef4444", "#f97316", "#facc15",
  "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#78350f",
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function createDrawUI() {
  let root = null;
  let api = null;
  let refs = {};
  let timerId = null;
  let currentColor = "#000000";
  let currentSize = 6;
  let currentTool = "brush"; // "brush" | "eraser" | "fill"
  let isDrawing = false;
  let activePoints = [];
  let lastCanvasSeq = -1;

  function skinForPlayer(playerId) {
    const list = api && typeof api.getPlayers === "function" ? api.getPlayers() : [];
    const found = list.find((p) => p.id === playerId);
    return found ? found.skin : null;
  }

  function redrawCanvas(view) {
    const canvas = refs.canvas;
    if (!canvas || !view) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = view.canvasFill || "#ffffff";
    ctx.fillRect(0, 0, w, h);

    const strokes = Array.isArray(view.strokes) ? view.strokes : [];
    for (const s of strokes) {
      if (!s || !Array.isArray(s.points) || s.points.length === 0) continue;
      ctx.strokeStyle = s.color || "#000000";
      ctx.fillStyle = s.color || "#000000";
      ctx.lineWidth = s.size || 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x * w, s.points[0].y * h, (s.size || 4) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
        for (let i = 1; i < s.points.length; i += 1) {
          ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
        }
        ctx.stroke();
      }
    }
  }

  function getNormPoint(e) {
    const rect = refs.canvas.getBoundingClientRect();
    return {
      x: Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1),
      y: Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1),
    };
  }

  function updateTimer() {
    const view = api ? api.getView() : null;
    if (!view || !refs.timerPill) return;
    if (!view.phaseEndsAt) {
      refs.timerPill.textContent = "--s";
      return;
    }
    const left = Math.max(0, Math.ceil((view.phaseEndsAt - Date.now()) / 1000));
    refs.timerPill.textContent = `${left}s`;
  }

  function render(view) {
    if (!root || !view) return;

    refs.drawerPill.textContent = view.phase === "finished"
      ? "Game Over"
      : `${view.drawerName} drawing`;
    refs.wordDisplay.textContent = view.wordDisplay
      ? view.wordDisplay
      : view.phase === "choosing"
        ? "Picking word..."
        : "";
    updateTimer();

    // Redraw canvas only when sequence changed
    if (view.canvasSeq !== lastCanvasSeq) {
      lastCanvasSeq = view.canvasSeq;
      redrawCanvas(view);
    }

    // Toolbar visible only when I am drawing
    refs.toolbar.hidden = !(view.isDrawer && view.phase === "drawing");

    // Overlay for choosing / reveal / finished
    refs.overlay.replaceChildren();
    if (view.phase === "choosing") {
      refs.overlay.hidden = false;
      if (view.isDrawer && Array.isArray(view.wordChoices)) {
        refs.overlay.append(el("h3", "", "Choose a word to draw!"));
        const row = el("div", "dr-word-choices");
        for (const w of view.wordChoices) {
          const btn = el("button", "dr-choice-btn", w);
          btn.type = "button";
          btn.addEventListener("click", () => api.sendEvent(DRAW_EVENTS.CHOOSE_WORD, { word: w }));
          row.append(btn);
        }
        refs.overlay.append(row);
      } else {
        refs.overlay.append(el("h3", "", `${view.drawerName} is choosing a word...`));
      }
    } else if (view.phase === "reveal") {
      refs.overlay.hidden = false;
      refs.overlay.append(el("p", "", "The word was:"));
      refs.overlay.append(el("div", "dr-word-display", view.wordDisplay || ""));
    } else if (view.phase === "finished") {
      refs.overlay.hidden = false;
      refs.overlay.append(el("h3", "", "Final Rankings"));
      for (const r of view.rankings || []) {
        refs.overlay.append(el("div", "", `#${r.rank} ${r.nickname} — ${r.score} pts`));
      }
      const actions = el("div", "dr-word-choices");
      const back = el("button", "dr-tool-btn", "Back to lobby");
      back.type = "button";
      back.addEventListener("click", () => api.onBackToLobby && api.onBackToLobby());
      actions.append(back);
      if (api.isOwner()) {
        const again = el("button", "dr-choice-btn", "New round");
        again.type = "button";
        again.addEventListener("click", () => api.onStartNewRound && api.onStartNewRound());
        actions.append(again);
      }
      refs.overlay.append(actions);
    } else {
      refs.overlay.hidden = true;
    }

    // Players scoreboard
    const sorted = [...view.players].sort((a, b) => (b.score || 0) - (a.score || 0));
    const pFrag = document.createDocumentFragment();
    for (const p of sorted) {
      const row = el("div", `dr-player-row${p.hasGuessed ? " is-guessed" : ""}`);
      row.append(renderAvatarSvg(skinForPlayer(p.id), 30));
      row.append(el("span", "dr-player-name", p.nickname));
      row.append(el("strong", "", `${p.score} pts`));
      pFrag.append(row);
    }
    refs.players.replaceChildren(pFrag);

    // Guesses feed
    const gFrag = document.createDocumentFragment();
    for (const g of view.guesses || []) {
      const line = el("div", `dr-guess-line${g.correct ? " is-correct" : ""}`);
      line.textContent = g.correct ? g.text : `${g.nickname}: ${g.text}`;
      gFrag.append(line);
    }
    refs.guesses.replaceChildren(gFrag);
    refs.guesses.scrollTop = refs.guesses.scrollHeight;

    // Disable guessing if drawer, already guessed correctly, or not drawing phase
    const canGuess = view.phase === "drawing" && !view.isDrawer && !view.hasGuessed;
    refs.guessInput.disabled = !canGuess;
    refs.guessBtn.disabled = !canGuess;
    refs.guessInput.placeholder = view.isDrawer
      ? "You are drawing!"
      : view.hasGuessed
        ? "You guessed it!"
        : "Type your guess...";
  }

  return {
    mount(container, hostApi) {
      api = hostApi;
      lastCanvasSeq = -1;
      currentColor = "#000000";
      currentSize = 6;
      currentTool = "brush";

      root = el("div", "dr-root");
      const header = el("div", "dr-header");
      refs.drawerPill = el("span", "dr-pill", "Drawing");
      refs.wordDisplay = el("div", "dr-word-display", "");
      refs.timerPill = el("span", "dr-pill", "--s");
      header.append(refs.drawerPill, refs.wordDisplay, refs.timerPill);

      const layout = el("div", "dr-layout");
      const stage = el("div", "dr-stage");
      const canvasWrap = el("div", "dr-canvas-wrap");
      refs.canvas = el("canvas", "dr-canvas");
      refs.canvas.width = 800;
      refs.canvas.height = 600;
      refs.overlay = el("div", "dr-overlay");
      refs.overlay.hidden = true;
      canvasWrap.append(refs.canvas, refs.overlay);

      // Drawing toolbar (brush thickness, colors, fill, eraser, clear)
      refs.toolbar = el("div", "dr-toolbar");
      const colorsDiv = el("div", "dr-colors");
      const swatchBtns = [];
      for (const hex of PALETTE) {
        const sw = el("button", `dr-swatch${hex === currentColor ? " is-active" : ""}`);
        sw.type = "button";
        sw.style.background = hex;
        sw.setAttribute("aria-label", `Color ${hex}`);
        sw.addEventListener("click", () => {
          currentColor = hex;
          if (currentTool === "eraser") currentTool = "brush";
          for (const b of swatchBtns) b.classList.remove("is-active");
          sw.classList.add("is-active");
          syncToolBtns();
        });
        swatchBtns.push(sw);
        colorsDiv.append(sw);
      }

      const brushBtn = el("button", "dr-tool-btn is-active", "Brush");
      brushBtn.type = "button";
      const fillBtn = el("button", "dr-tool-btn", "Fill");
      fillBtn.type = "button";
      const eraseBtn = el("button", "dr-tool-btn", "Eraser");
      eraseBtn.type = "button";
      const clearBtn = el("button", "dr-tool-btn", "Clear");
      clearBtn.type = "button";
      const sizeInput = el("input", "dr-size");
      sizeInput.type = "range";
      sizeInput.min = "2";
      sizeInput.max = "30";
      sizeInput.value = String(currentSize);
      sizeInput.addEventListener("input", () => {
        currentSize = Number(sizeInput.value) || 6;
      });

      function syncToolBtns() {
        brushBtn.classList.toggle("is-active", currentTool === "brush");
        fillBtn.classList.toggle("is-active", currentTool === "fill");
        eraseBtn.classList.toggle("is-active", currentTool === "eraser");
      }

      brushBtn.addEventListener("click", () => { currentTool = "brush"; syncToolBtns(); });
      fillBtn.addEventListener("click", () => { currentTool = "fill"; syncToolBtns(); });
      eraseBtn.addEventListener("click", () => { currentTool = "eraser"; syncToolBtns(); });
      clearBtn.addEventListener("click", () => api.sendEvent(DRAW_EVENTS.CLEAR_CANVAS, {}));

      refs.toolbar.append(colorsDiv, brushBtn, fillBtn, eraseBtn, sizeInput, clearBtn);
      stage.append(canvasWrap, refs.toolbar);

      // Canvas pointer events
      refs.canvas.addEventListener("pointerdown", (e) => {
        const view = api.getView();
        if (!view || !view.isDrawer || view.phase !== "drawing") return;
        if (currentTool === "fill") {
          api.sendEvent(DRAW_EVENTS.FILL, { color: currentColor });
          return;
        }
        isDrawing = true;
        activePoints = [getNormPoint(e)];
        refs.canvas.setPointerCapture(e.pointerId);
      });
      refs.canvas.addEventListener("pointermove", (e) => {
        if (!isDrawing) return;
        const pt = getNormPoint(e);
        activePoints.push(pt);
        // Local immediate preview
        const ctx = refs.canvas.getContext("2d");
        const prev = activePoints[activePoints.length - 2];
        ctx.strokeStyle = currentTool === "eraser" ? "#ffffff" : currentColor;
        ctx.lineWidth = currentSize;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(prev.x * refs.canvas.width, prev.y * refs.canvas.height);
        ctx.lineTo(pt.x * refs.canvas.width, pt.y * refs.canvas.height);
        ctx.stroke();
      });
      const finishStroke = () => {
        if (!isDrawing) return;
        isDrawing = false;
        if (activePoints.length > 0) {
          api.sendEvent(DRAW_EVENTS.STROKE, {
            stroke: {
              color: currentTool === "eraser" ? "#ffffff" : currentColor,
              size: currentSize,
              points: activePoints,
            },
          });
        }
        activePoints = [];
      };
      refs.canvas.addEventListener("pointerup", finishStroke);
      refs.canvas.addEventListener("pointercancel", finishStroke);

      // Sidebar: player scores + guesses chat
      const sidebar = el("div", "dr-sidebar");
      refs.players = el("div", "dr-players");
      refs.guesses = el("div", "dr-guesses");
      const form = el("form", "dr-guess-form");
      refs.guessInput = el("input", "dr-guess-input");
      refs.guessInput.type = "text";
      refs.guessInput.maxLength = 80;
      refs.guessInput.autocomplete = "off";
      refs.guessBtn = el("button", "dr-guess-btn", "Guess");
      refs.guessBtn.type = "submit";
      form.append(refs.guessInput, refs.guessBtn);
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = refs.guessInput.value.trim();
        if (!text) return;
        refs.guessInput.value = "";
        api.sendEvent(DRAW_EVENTS.GUESS, { text });
      });

      sidebar.append(refs.players, refs.guesses, form);
      layout.append(stage, sidebar);
      root.append(header, layout);
      container.replaceChildren(root);

      timerId = window.setInterval(updateTimer, 500);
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

export const drawUI = createDrawUI();
