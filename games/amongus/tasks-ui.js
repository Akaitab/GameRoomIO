// Illustrated, animated interactive mini-games for Skeld tasks + sabotage panels.
// Uses HTML5 Canvas + pure DOM (zero innerHTML, zero external assets) and features the player's own avatar!

import { drawCrewmate } from "./renderer.js";

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

export function renderTaskMiniGame(container, taskDef, onComplete, onClose, avatar = null) {
  container.textContent = "";
  const modal = el("div", "au-modal au-task-modal");
  const header = el("div", "au-modal-header");
  header.appendChild(el("h3", "au-modal-title", taskDef.title));
  const closeBtn = el("button", "au-btn", "Close");
  closeBtn.type = "button";
  closeBtn.addEventListener("click", onClose);
  header.appendChild(closeBtn);
  modal.appendChild(header);

  const body = el("div", "au-modal-body au-task-body");
  modal.appendChild(body);
  container.appendChild(modal);

  let closed = false;
  closeBtn.addEventListener("click", () => { closed = true; });
  const isClosed = () => closed || !body.isConnected;

  const finish = () => {
    closed = true;
    body.textContent = "";
    const msg = el("div", "au-task-done", "✓ TASK COMPLETED!");
    body.appendChild(msg);
    setTimeout(() => onComplete(taskDef.id), 450);
  };

  const id = taskDef.id;
  if (id === "swipe_card") buildSwipeCard(body, avatar, finish);
  else if (id.startsWith("wire_")) buildCanvasWiring(body, finish);
  else if (id === "download_data" || id === "upload_data") buildDataTransfer(body, id === "download_data", isClosed, finish);
  else if (id === "empty_garbage") buildGarbageChute(body, isClosed, finish);
  else if (id === "clean_o2") buildO2Leaves(body, finish);
  else if (id === "clean_vent") buildCleanVent(body, avatar, finish);
  else if (id === "fuel_engines") buildFuelTank(body, isClosed, finish);
  else if (id === "align_engine") buildAlignEngine(body, finish);
  else if (id === "calibrate_dist") buildCalibrateDials(body, isClosed, finish);
  else if (id === "divert_power") buildDivertSlider(body, finish);
  else if (id === "accept_power") buildAcceptPower(body, finish);
  else if (id === "inspect_sample") buildInspectSample(body, finish);
  else if (id === "prime_shields") buildHexShields(body, finish);
  else if (id === "stabilize_steer") buildSteeringCrosshair(body, finish);
  else if (id === "start_reactor") buildStartReactor(body, finish);
  else if (id === "unlock_manifolds") buildUnlockManifolds(body, finish);
  else if (id === "clear_asteroids") buildAsteroidsCanvas(body, isClosed, finish);
  else if (id === "chart_course") buildChartCourseCanvas(body, finish);
  else if (id === "submit_scan") buildMedBayScan(body, avatar, isClosed, finish);
  else buildAcceptPower(body, finish);
}

export function renderSabotageFix(container, sab, stationId, onFix, onClose) {
  container.textContent = "";
  const modal = el("div", "au-modal au-task-modal");
  const header = el("div", "au-modal-header");
  const titles = {
    lights: "Fix Lights (Electrical)",
    comms: "Restore Comms",
    o2: "O2 Depletion Keypad",
    reactor: "Reactor Meltdown Stabilizer",
  };
  header.appendChild(el("h3", "au-modal-title", titles[sab.type] || "Sabotage"));
  let closed = false;
  const closeBtn = el("button", "au-btn", "Close");
  closeBtn.type = "button";
  closeBtn.addEventListener("click", () => {
    closed = true;
    if (sab.type === "reactor") onFix({ type: "reactor", hold: false });
    onClose();
  });
  header.appendChild(closeBtn);
  modal.appendChild(header);
  const body = el("div", "au-modal-body au-task-body");
  modal.appendChild(body);
  container.appendChild(modal);

  if (sab.type === "lights") {
    body.appendChild(el("p", "au-task-hint", "Flip all 5 breaker switches ON (green LEDs)."));
    const row = el("div", "au-switch-row");
    const states = [false, true, false, false, true];
    states.forEach((on, i) => {
      const b = el("button", `au-light-switch${on ? " is-on" : ""}`, on ? "ON" : "OFF");
      b.type = "button";
      b.addEventListener("click", () => {
        states[i] = !states[i];
        b.className = `au-light-switch${states[i] ? " is-on" : ""}`;
        b.textContent = states[i] ? "ON" : "OFF";
        if (states.every(Boolean)) { onFix({ type: "lights" }); onClose(); }
      });
      row.appendChild(b);
    });
    body.appendChild(row);
  } else if (sab.type === "comms") {
    buildCommsWave(body, () => closed || !body.isConnected, () => { onFix({ type: "comms" }); onClose(); });
  } else if (sab.type === "o2") {
    const code = sab.code || "12345";
    body.appendChild(el("p", "au-task-hint", `Today's backup code: ${code}`));
    const display = el("div", "au-code-display", "");
    let entered = "";
    const pad = el("div", "au-numpad");
    for (const d of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"]) {
      const b = el("button", "au-btn au-numpad-btn", d);
      b.type = "button";
      b.addEventListener("click", () => {
        if (d === "C") entered = "";
        else if (d === "OK") {
          if (entered === code) { onFix({ type: "o2", station: stationId, code: entered }); onClose(); }
          else { entered = ""; display.textContent = "WRONG"; return; }
        } else if (entered.length < 5) entered += d;
        display.textContent = entered;
      });
      pad.appendChild(b);
    }
    body.append(display, pad);
  } else if (sab.type === "reactor") {
    body.appendChild(el("p", "au-task-hint", "Hold the biometric scanner! (1 player if <3 alive, else 2.)"));
    const holdBtn = el("button", "au-btn au-btn-danger au-reactor-pad", "✋ HOLD TO STABILIZE");
    holdBtn.type = "button";
    const startHold = () => { holdBtn.classList.add("is-holding"); onFix({ type: "reactor", hold: true }); };
    const endHold = () => { holdBtn.classList.remove("is-holding"); onFix({ type: "reactor", hold: false }); };
    holdBtn.addEventListener("pointerdown", startHold);
    holdBtn.addEventListener("pointerup", endHold);
    holdBtn.addEventListener("pointerleave", endHold);
    body.appendChild(holdBtn);
  }
}

// 1. SWIPE CARD (illustrated ID card with YOUR avatar!)
function buildSwipeCard(body, avatar, done) {
  const status = el("p", "au-task-hint", "Drag your ID card smoothly across the slot.");
  const cv = document.createElement("canvas");
  cv.width = 380; cv.height = 175; cv.style.width = "100%"; cv.style.borderRadius = "10px"; cv.style.touchAction = "none";
  const ctx = cv.getContext("2d");

  let cardX = 16;
  let dragging = false;
  let startAt = 0;
  let ledColor = "#facc15";

  const draw = () => {
    ctx.fillStyle = "#1e293b"; ctx.fillRect(0, 0, cv.width, cv.height);
    // Card reader top bar
    ctx.fillStyle = "#475569"; ctx.fillRect(0, 0, cv.width, 46);
    ctx.fillStyle = "#0f172a"; ctx.fillRect(10, 38, cv.width - 20, 12);
    // LED light
    ctx.fillStyle = ledColor;
    ctx.beginPath(); ctx.arc(cv.width - 26, 22, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e2e8f0"; ctx.font = "700 12px system-ui"; ctx.fillText("ADMIN CARD READER", 16, 26);

    // ID Card body
    ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#334155"; ctx.lineWidth = 2;
    ctx.fillRect(cardX, 46, 130, 86); ctx.strokeRect(cardX, 46, 130, 86);
    ctx.fillStyle = "#0284c7"; ctx.fillRect(cardX, 46, 130, 18);
    ctx.fillStyle = "#fff"; ctx.font = "700 10px system-ui"; ctx.fillText("CREW ID PASS", cardX + 10, 59);
    // Avatar portrait on ID card
    drawCrewmate(ctx, cardX + 34, 102, {
      scale: 0.95,
      color: (avatar && avatar.color) || "red",
      hat: (avatar && avatar.hat) || "none",
      outfit: (avatar && avatar.outfit) || "none",
    });
    ctx.fillStyle = "#334155"; ctx.font = "700 10px system-ui";
    ctx.fillText((avatar && avatar.name) || "CREW", cardX + 64, 92);
    ctx.fillStyle = "#64748b"; ctx.fillRect(cardX + 64, 100, 54, 6); ctx.fillRect(cardX + 64, 112, 40, 6);
  };
  draw();

  const getX = (e) => {
    const r = cv.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * cv.width;
  };
  cv.addEventListener("pointerdown", (e) => {
    dragging = true; startAt = performance.now(); ledColor = "#facc15";
    cv.setPointerCapture(e.pointerId);
    cardX = Math.max(8, Math.min(cv.width - 138, getX(e) - 65));
    draw();
  });
  cv.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    cardX = Math.max(8, Math.min(cv.width - 138, getX(e) - 65));
    draw();
  });
  cv.addEventListener("pointerup", () => {
    if (!dragging) return;
    dragging = false;
    const dt = performance.now() - startAt;
    if (cardX < cv.width - 165) {
      status.textContent = "Bad read — swipe all the way right."; ledColor = "#ef4444"; cardX = 16;
    } else if (dt < 340) {
      status.textContent = "Too fast! Swipe smoothly."; ledColor = "#ef4444"; cardX = 16;
    } else if (dt > 1800) {
      status.textContent = "Too slow! Swipe smoothly."; ledColor = "#ef4444"; cardX = 16;
    } else {
      status.textContent = "ACCEPTED. THANK YOU!"; ledColor = "#22c55e"; draw(); done(); return;
    }
    draw();
  });
  body.append(status, cv);
}

// 2. FIX WIRING (real interactive canvas wire dragging!)
function buildCanvasWiring(body, done) {
  body.appendChild(el("p", "au-task-hint", "Drag each glowing wire across to its matching color!"));
  const cv = document.createElement("canvas");
  cv.width = 360; cv.height = 220; cv.style.width = "100%"; cv.style.borderRadius = "10px"; cv.style.touchAction = "none";
  const ctx = cv.getContext("2d");

  const colors = ["#ef4444", "#3b82f6", "#facc15", "#ec4899"];
  const ys = [38, 86, 134, 182];
  const rightOrder = [2, 0, 3, 1];
  const connected = new Map(); // leftIdx -> rightIdx
  let dragFrom = null;
  let dragX = 0; let dragY = 0;

  const draw = () => {
    ctx.fillStyle = "#111827"; ctx.fillRect(0, 0, cv.width, cv.height);
    // Socket panels
    ctx.fillStyle = "#334155"; ctx.fillRect(0, 0, 48, cv.height); ctx.fillRect(cv.width - 48, 0, 48, cv.height);

    // Connected wires
    for (const [li, ri] of connected.entries()) {
      ctx.strokeStyle = colors[li]; ctx.lineWidth = 10; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(46, ys[li]); ctx.lineTo(cv.width - 46, ys[ri]); ctx.stroke();
    }
    // Dragging wire
    if (dragFrom !== null) {
      ctx.strokeStyle = colors[dragFrom]; ctx.lineWidth = 10; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(46, ys[dragFrom]); ctx.lineTo(dragX, dragY); ctx.stroke();
    }
    // Left terminals
    ys.forEach((y, i) => {
      ctx.fillStyle = colors[i]; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3;
      ctx.fillRect(6, y - 11, 42, 22); ctx.strokeRect(6, y - 11, 42, 22);
    });
    // Right terminals
    rightOrder.forEach((colorIdx, ri) => {
      ctx.fillStyle = colors[colorIdx]; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3;
      ctx.fillRect(cv.width - 48, ys[ri] - 11, 42, 22); ctx.strokeRect(cv.width - 48, ys[ri] - 11, 42, 22);
    });
  };
  draw();

  const pt = (e) => {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height];
  };
  cv.addEventListener("pointerdown", (e) => {
    const [x, y] = pt(e);
    if (x < 68) {
      const idx = ys.findIndex((yy) => Math.abs(y - yy) < 22);
      if (idx !== -1 && !connected.has(idx)) {
        dragFrom = idx; dragX = x; dragY = y;
        cv.setPointerCapture(e.pointerId); draw();
      }
    }
  });
  cv.addEventListener("pointermove", (e) => {
    if (dragFrom === null) return;
    [dragX, dragY] = pt(e); draw();
  });
  cv.addEventListener("pointerup", (e) => {
    if (dragFrom === null) return;
    const [x, y] = pt(e);
    if (x > cv.width - 78) {
      const ri = ys.findIndex((yy) => Math.abs(y - yy) < 22);
      if (ri !== -1 && rightOrder[ri] === dragFrom) {
        connected.set(dragFrom, ri);
      }
    }
    dragFrom = null; draw();
    if (connected.size === 4) done();
  });
  body.appendChild(cv);
}

// 3. MEDBAY SUBMIT SCAN (YOUR animated avatar under glowing green bio-scanner!)
function buildMedBayScan(body, avatar, isClosed, done) {
  body.appendChild(el("p", "au-task-hint", "Bio-scan running — stand still!"));
  const cv = document.createElement("canvas");
  cv.width = 320; cv.height = 190; cv.style.width = "100%"; cv.style.borderRadius = "10px";
  const ctx = cv.getContext("2d");
  const start = performance.now();
  const dur = 3200;

  const loop = () => {
    if (isClosed()) return;
    const t = Math.min(1, (performance.now() - start) / dur);
    ctx.fillStyle = "#0b1526"; ctx.fillRect(0, 0, cv.width, cv.height);
    // Floor pad
    ctx.fillStyle = "rgba(34,197,94,0.22)"; ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(160, 145, 70, 20, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    drawCrewmate(ctx, 160, 112, {
      scale: 1.55,
      color: (avatar && avatar.color) || "cyan",
      hat: (avatar && avatar.hat) || "none",
      outfit: (avatar && avatar.outfit) || "none",
    });

    // Sweeping laser ring
    const sy = 140 - Math.sin(t * Math.PI * 4) * 44 - 40;
    ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(160, sy, 48, 12, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(74,222,128,0.18)";
    ctx.fillRect(112, sy, 96, 14);

    // Progress text
    ctx.fillStyle = "#86efac"; ctx.font = "800 13px monospace"; ctx.textAlign = "center";
    ctx.fillText(`SCANNING ${Math.round(t * 100)}%`, 160, 24);
    if (t >= 1) done();
    else window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
  body.appendChild(cv);
}

// 4. CLEAR ASTEROIDS (live space radar canvas with laser beams!)
function buildAsteroidsCanvas(body, isClosed, done) {
  const hint = el("p", "au-task-hint", "Blast 8 asteroids!");
  const cv = document.createElement("canvas");
  cv.width = 360; cv.height = 200; cv.style.width = "100%"; cv.style.borderRadius = "10px";
  const ctx = cv.getContext("2d");

  let left = 8;
  let laser = null;
  const rocks = Array.from({ length: 4 }, (_, i) => ({
    x: 80 + i * 70, y: 40 + Math.random() * 120,
    vx: -0.7 - Math.random() * 0.8, vy: (Math.random() - 0.5) * 0.6, r: 19,
  }));

  cv.addEventListener("pointerdown", (e) => {
    const r = cv.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * cv.width;
    const my = ((e.clientY - r.top) / r.height) * cv.height;
    laser = { x: mx, y: my, until: performance.now() + 140 };
    for (const rock of rocks) {
      if (Math.hypot(rock.x - mx, rock.y - my) <= rock.r + 12) {
        rock.x = cv.width + 20; rock.y = 30 + Math.random() * 140;
        left--;
        hint.textContent = `Blast ${left} asteroids left!`;
        if (left <= 0) { done(); return; }
      }
    }
  });

  const loop = () => {
    if (isClosed()) return;
    ctx.fillStyle = "#040d0c"; ctx.fillRect(0, 0, cv.width, cv.height);
    // Radar grid
    ctx.strokeStyle = "rgba(34,197,94,0.18)"; ctx.lineWidth = 1;
    for (let x = 0; x < cv.width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cv.height); ctx.stroke(); }
    for (let y = 0; y < cv.height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cv.width, y); ctx.stroke(); }
    // Rocks
    for (const rock of rocks) {
      rock.x += rock.vx; rock.y += rock.vy;
      if (rock.x < -25) { rock.x = cv.width + 25; rock.y = 30 + Math.random() * 140; }
      ctx.fillStyle = "#78716c"; ctx.strokeStyle = "#44403c"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(rock.x, rock.y, rock.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#57534e"; ctx.beginPath(); ctx.arc(rock.x - 5, rock.y - 4, 5, 0, Math.PI * 2); ctx.fill();
    }
    if (laser && performance.now() < laser.until) {
      ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, cv.height); ctx.lineTo(laser.x, laser.y);
      ctx.moveTo(cv.width, cv.height); ctx.lineTo(laser.x, laser.y); ctx.stroke();
    }
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
  body.append(hint, cv);
}

// 5. CALIBRATE DISTRIBUTOR (3 spinning circular dials!)
function buildCalibrateDials(body, isClosed, done) {
  body.appendChild(el("p", "au-task-hint", "Tap LOCK when each spinning dot hits the right notch!"));
  const cv = document.createElement("canvas");
  cv.width = 340; cv.height = 130; cv.style.width = "100%"; cv.style.borderRadius = "10px";
  const ctx = cv.getContext("2d");
  let step = 0;
  const angles = [0, 1, 2];

  const btn = el("button", "au-btn au-btn-primary", "LOCK DIAL 1 / 3");
  btn.type = "button";
  btn.addEventListener("click", () => {
    const a = angles[step] % (Math.PI * 2);
    if (a < 0.55 || a > Math.PI * 2 - 0.55) {
      step++;
      if (step >= 3) done();
      else btn.textContent = `LOCK DIAL ${step + 1} / 3`;
    } else {
      step = 0;
      btn.textContent = "MISSED! LOCK DIAL 1 / 3";
    }
  });

  const loop = () => {
    if (isClosed()) return;
    ctx.fillStyle = "#111827"; ctx.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 3; i++) {
      if (i >= step) angles[i] += 0.045 + i * 0.014;
      else angles[i] = 0;
      const cx = 65 + i * 105; const cy = 65;
      ctx.strokeStyle = i < step ? "#22c55e" : "#475569"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, 36, 0, Math.PI * 2); ctx.stroke();
      // Target notch at angle 0 (right side)
      ctx.fillStyle = "#4ade80"; ctx.fillRect(cx + 30, cy - 8, 12, 16);
      // Spinning node
      const px = cx + Math.cos(angles[i]) * 36;
      const py = cy + Math.sin(angles[i]) * 36;
      ctx.fillStyle = i === step ? "#facc15" : "#94a3b8";
      ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
    }
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
  body.append(cv, btn);
}

// 6. DOWNLOAD / UPLOAD DATA (animated flying file packets)
function buildDataTransfer(body, isDown, isClosed, done) {
  const label = isDown ? "Downloading..." : "Uploading...";
  const btn = el("button", "au-btn au-btn-primary", isDown ? "DOWNLOAD" : "UPLOAD");
  btn.type = "button";
  const cv = document.createElement("canvas");
  cv.width = 340; cv.height = 110; cv.style.width = "100%"; cv.style.borderRadius = "10px";
  const ctx = cv.getContext("2d");
  let started = false;
  let startAt = 0;

  const draw = (pct) => {
    ctx.fillStyle = "#1e293b"; ctx.fillRect(0, 0, cv.width, cv.height);
    // Two tablets
    ctx.fillStyle = "#475569"; ctx.fillRect(24, 22, 54, 42); ctx.fillRect(262, 22, 54, 42);
    ctx.fillStyle = "#38bdf8"; ctx.fillRect(28, 26, 46, 34); ctx.fillRect(266, 26, 46, 34);
    if (started) {
      const fx = 86 + ((performance.now() * 0.22) % 160);
      ctx.fillStyle = "#facc15"; ctx.fillRect(fx, 36, 18, 13);
    }
    ctx.fillStyle = "#0f172a"; ctx.fillRect(24, 78, 292, 18);
    ctx.fillStyle = "#22c55e"; ctx.fillRect(24, 78, 292 * pct, 18);
    ctx.fillStyle = "#fff"; ctx.font = "700 11px monospace"; ctx.textAlign = "center";
    ctx.fillText(started ? `${label} ${Math.round(pct * 100)}%` : "READY", 170, 91);
  };
  draw(0);

  btn.addEventListener("click", () => {
    if (started) return;
    started = true; btn.disabled = true; startAt = performance.now();
    const loop = () => {
      if (isClosed()) return;
      const pct = Math.min(1, (performance.now() - startAt) / 2600);
      draw(pct);
      if (pct >= 1) done();
      else window.requestAnimationFrame(loop);
    };
    window.requestAnimationFrame(loop);
  });
  body.append(cv, btn);
}

// 7. COMMS SABOTAGE (live sine wave oscilloscope)
function buildCommsWave(body, isClosed, done) {
  body.appendChild(el("p", "au-task-hint", "Tune the dial until the yellow wave matches green!"));
  const cv = document.createElement("canvas");
  cv.width = 340; cv.height = 110; cv.style.width = "100%"; cv.style.borderRadius = "10px";
  const ctx = cv.getContext("2d");
  const slider = document.createElement("input");
  slider.type = "range"; slider.min = "1"; slider.max = "100"; slider.value = "18"; slider.className = "au-range";
  const targetFreq = 64;

  const loop = () => {
    if (isClosed()) return;
    const f = Number(slider.value);
    const t = performance.now() * 0.004;
    ctx.fillStyle = "#040d0c"; ctx.fillRect(0, 0, cv.width, cv.height);
    const drawWave = (freq, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath();
      for (let x = 0; x < cv.width; x += 4) {
        const y = 55 + Math.sin(x * (0.02 + freq * 0.0012) + t) * 32;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    drawWave(targetFreq, "#22c55e");
    drawWave(f, "#facc15");
    if (Math.abs(f - targetFreq) <= 5) { done(); return; }
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
  body.append(cv, slider);
}

// Remaining crisp tasks
function buildGarbageChute(body, isClosed, done) {
  const hint = el("p", "au-task-hint", "Hold the lever to dump debris out the chute!");
  const track = el("div", "au-prog-track");
  const fill = el("div", "au-prog-fill");
  track.appendChild(fill);
  const btn = el("button", "au-btn au-btn-accent au-reactor-pad", "⬇ HOLD LEVER");
  btn.type = "button";
  let timer = null; let pct = 0;
  btn.addEventListener("pointerdown", () => {
    clearInterval(timer);
    timer = setInterval(() => {
      if (isClosed()) { clearInterval(timer); return; }
      pct = Math.min(100, pct + 4);
      fill.style.width = `${pct}%`;
      if (pct >= 100) { clearInterval(timer); done(); }
    }, 55);
  });
  const stop = () => clearInterval(timer);
  btn.addEventListener("pointerup", stop); btn.addEventListener("pointerleave", stop);
  body.append(hint, track, btn);
}

function buildFuelTank(body, isClosed, done) { buildGarbageChute(body, isClosed, done); }

function buildO2Leaves(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap all 6 leaves to pull them out of the O2 vent!"));
  const row = el("div", "au-chip-grid");
  let left = 6;
  for (const em of ["🍂", "🍃", "🍂", "🍃", "🍂", "🍃"]) {
    const b = el("button", "au-btn au-clear-item", em); b.type = "button";
    b.addEventListener("click", () => {
      if (b.disabled) return;
      b.disabled = true; b.style.opacity = "0.18";
      if (--left <= 0) done();
    });
    row.appendChild(b);
  }
  body.appendChild(row);
}

function buildCleanVent(body, avatar, done) {
  const cv = document.createElement("canvas");
  cv.width = 240; cv.height = 90; cv.style.borderRadius = "8px";
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#1e293b"; ctx.fillRect(0, 0, 240, 90);
  drawCrewmate(ctx, 120, 56, {
    scale: 1.1,
    color: (avatar && avatar.color) || "green",
    hat: (avatar && avatar.hat) || "none",
    outfit: (avatar && avatar.outfit) || "none",
  });
  body.appendChild(cv);
  body.appendChild(el("p", "au-task-hint", "Tap all 5 debris spots inside the vent!"));
  const row = el("div", "au-chip-grid");
  let left = 5;
  for (const em of ["🪨", "🦠", "🕸️", "🪨", "💨"]) {
    const b = el("button", "au-btn au-clear-item", em); b.type = "button";
    b.addEventListener("click", () => {
      if (b.disabled) return;
      b.disabled = true; b.style.opacity = "0.18";
      if (--left <= 0) done();
    });
    row.appendChild(b);
  }
  body.appendChild(row);
}

function buildAlignEngine(body, done) {
  body.appendChild(el("p", "au-task-hint", "Line up the thruster angle to 0°!"));
  const cv = document.createElement("canvas");
  cv.width = 300; cv.height = 120; cv.style.borderRadius = "10px";
  const ctx = cv.getContext("2d");
  const slider = document.createElement("input");
  slider.type = "range"; slider.min = "-40"; slider.max = "40"; slider.value = "-34"; slider.className = "au-range";
  const draw = () => {
    const ang = Number(slider.value);
    ctx.fillStyle = "#0b1220"; ctx.fillRect(0, 0, 300, 120);
    ctx.strokeStyle = "#22c55e"; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(300, 60); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(150, 60); ctx.rotate((ang * Math.PI) / 180);
    ctx.fillStyle = "#64748b"; ctx.fillRect(-45, -18, 90, 36);
    ctx.fillStyle = "#f97316"; ctx.fillRect(-52, -12, 10, 24);
    ctx.restore();
  };
  draw();
  slider.addEventListener("input", () => { draw(); if (Math.abs(Number(slider.value)) <= 3) done(); });
  body.append(cv, slider);
}

function buildDivertSlider(body, done) {
  body.appendChild(el("p", "au-task-hint", "Slide breaker lever to 100!"));
  const s = document.createElement("input"); s.type = "range"; s.min = "0"; s.max = "100"; s.value = "0"; s.className = "au-range";
  s.addEventListener("input", () => { if (Number(s.value) >= 95) done(); });
  body.appendChild(s);
}

function buildAcceptPower(body, done) {
  body.appendChild(el("p", "au-task-hint", "Flip the power receiver switch!"));
  const b = el("button", "au-btn au-btn-primary au-reactor-pad", "⚡ ACCEPT POWER"); b.type = "button";
  b.addEventListener("click", done);
  body.appendChild(b);
}

function buildInspectSample(body, finish) {
  const hint = el("p", "au-task-hint", "Tap START, then select the RED abnormal vial!");
  const row = el("div", "au-switch-row");
  const startBtn = el("button", "au-btn au-btn-accent", "Start Reagent"); startBtn.type = "button";
  startBtn.addEventListener("click", () => {
    startBtn.disabled = true;
    const redIdx = Math.floor(Math.random() * 5);
    for (let i = 0; i < 5; i++) {
      const b = el("button", "au-vial", String(i + 1)); b.type = "button";
      b.style.background = i === redIdx ? "#ef4444" : "#38bdf8";
      b.addEventListener("click", () => { if (i === redIdx) finish(); else hint.textContent = "Wrong vial — pick the RED one!"; });
      row.appendChild(b);
    }
  });
  body.append(hint, startBtn, row);
}

function buildHexShields(body, done) {
  body.appendChild(el("p", "au-task-hint", "Prime all 5 red shield hexagons."));
  const grid = el("div", "au-numpad");
  let left = 5;
  for (let i = 0; i < 7; i++) {
    const isRed = i < 5;
    const b = el("button", `au-btn${isRed ? " au-btn-danger" : ""}`, isRed ? "⬡ LOW" : "⬡ OK");
    b.type = "button"; b.disabled = !isRed;
    b.addEventListener("click", () => {
      b.disabled = true; b.className = "au-btn au-btn-primary"; b.textContent = "⬡ OK";
      if (--left <= 0) done();
    });
    grid.appendChild(b);
  }
  body.appendChild(grid);
}

function buildSteeringCrosshair(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap the center target ring to lock steering!"));
  const b = el("button", "au-btn au-btn-accent au-steer-target", "◎ LOCK STEERING"); b.type = "button";
  b.addEventListener("click", done);
  body.appendChild(b);
}

function buildStartReactor(body, done) {
  const hint = el("p", "au-task-hint", "Repeat the flashing 3-step pattern!");
  const seq = [0, 4, 8]; let idx = 0;
  const grid = el("div", "au-reactor-grid");
  const btns = [];
  for (let i = 0; i < 9; i++) {
    const b = el("button", "au-btn au-reactor-cell", ""); b.type = "button";
    b.addEventListener("click", () => {
      if (i === seq[idx]) { b.classList.add("is-on"); if (++idx >= seq.length) done(); }
      else { idx = 0; btns.forEach((x) => x.classList.remove("is-on")); hint.textContent = "Wrong tile! Restarting sequence."; }
    });
    btns.push(b); grid.appendChild(b);
  }
  seq.forEach((cell, step) => {
    setTimeout(() => { btns[cell].classList.add("is-flash"); setTimeout(() => btns[cell].classList.remove("is-flash"), 420); }, 300 + step * 520);
  });
  body.append(hint, grid);
}

function buildUnlockManifolds(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap numbers 1 to 10 in order."));
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].sort(() => Math.random() - 0.5);
  let next = 1;
  const grid = el("div", "au-manifold-grid");
  for (const n of nums) {
    const b = el("button", "au-btn", String(n)); b.type = "button";
    b.addEventListener("click", () => { if (n === next) { b.disabled = true; b.classList.add("au-btn-primary"); if (++next > 10) done(); } });
    grid.appendChild(b);
  }
  body.appendChild(grid);
}

function buildChartCourseCanvas(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap the 4 waypoints along the plotted course!"));
  const row = el("div", "au-switch-row");
  let next = 1;
  for (let i = 1; i <= 4; i++) {
    const b = el("button", "au-btn au-btn-accent", `🚀 WP ${i}`); b.type = "button";
    b.addEventListener("click", () => { if (i === next) { b.disabled = true; b.className = "au-btn au-btn-primary"; if (++next > 4) done(); } });
    row.appendChild(b);
  }
  body.appendChild(row);
}
