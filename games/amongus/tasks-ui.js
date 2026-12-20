// Interactive mouse/touch mini-games for all 18 Skeld tasks + 4 sabotage repair panels.
// Pure DOM (zero innerHTML, zero external assets).

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

export function renderTaskMiniGame(container, taskDef, onComplete, onClose) {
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

  const finish = () => {
    const msg = el("div", "au-task-done", "TASK COMPLETED!");
    body.textContent = "";
    body.appendChild(msg);
    setTimeout(() => onComplete(taskDef.id), 450);
  };

  const id = taskDef.id;

  if (id === "swipe_card") {
    buildSwipeCard(body, finish);
  } else if (id.startsWith("wire_")) {
    buildFixWiring(body, finish);
  } else if (id === "download_data" || id === "upload_data") {
    buildProgressTask(body, id === "download_data" ? "Downloading..." : "Uploading...", 2600, finish);
  } else if (id === "empty_garbage") {
    buildHoldLever(body, "Hold to Empty Garbage", 1600, finish);
  } else if (id === "clean_o2") {
    buildClickClear(body, "Tap all 6 leaves to clear the O2 filter", ["🍂", "🍃", "🍂", "🍃", "🍂", "🍃"], finish);
  } else if (id === "clean_vent") {
    buildClickClear(body, "Tap all 5 debris spots to clean the vent", ["🪨", "🦠", "🕸️", "🪨", "💨"], finish);
  } else if (id === "fuel_engines") {
    buildHoldLever(body, "Hold to Fill Engine Tank", 1800, finish);
  } else if (id === "align_engine") {
    buildSliderMatch(body, "Slide to align the engine beam to 0", -50, 50, 0, 5, finish);
  } else if (id === "calibrate_dist") {
    buildCalibrate(body, finish);
  } else if (id === "divert_power") {
    buildSliderMatch(body, "Push the breaker slider all the way up (100)", 0, 100, 100, 8, finish);
  } else if (id === "accept_power") {
    buildSingleSwitch(body, "Flip the receiver switch to accept power", finish);
  } else if (id === "inspect_sample") {
    buildInspectSample(body, finish);
  } else if (id === "prime_shields") {
    buildPrimeShields(body, finish);
  } else if (id === "stabilize_steer") {
    buildStabilizeSteering(body, finish);
  } else if (id === "start_reactor") {
    buildStartReactor(body, finish);
  } else if (id === "unlock_manifolds") {
    buildUnlockManifolds(body, finish);
  } else if (id === "clear_asteroids") {
    buildClearAsteroids(body, finish);
  } else if (id === "chart_course") {
    buildChartCourse(body, finish);
  } else if (id === "submit_scan") {
    buildProgressTask(body, "Scanning bio-signature...", 3200, finish);
  } else {
    buildSingleSwitch(body, "Tap to complete task", finish);
  }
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
  const closeBtn = el("button", "au-btn", "Close");
  closeBtn.type = "button";
  closeBtn.addEventListener("click", () => {
    if (sab.type === "reactor") onFix({ type: "reactor", hold: false });
    onClose();
  });
  header.appendChild(closeBtn);
  modal.appendChild(header);

  const body = el("div", "au-modal-body au-task-body");
  modal.appendChild(body);
  container.appendChild(modal);

  if (sab.type === "lights") {
    body.appendChild(el("p", "au-task-hint", "Flip all 5 switches ON (green)."));
    const row = el("div", "au-switch-row");
    const states = [false, true, false, false, true];
    const btns = [];
    const check = () => {
      if (states.every(Boolean)) {
        onFix({ type: "lights" });
        onClose();
      }
    };
    states.forEach((on, i) => {
      const b = el("button", `au-light-switch${on ? " is-on" : ""}`, on ? "ON" : "OFF");
      b.type = "button";
      b.addEventListener("click", () => {
        states[i] = !states[i];
        b.className = `au-light-switch${states[i] ? " is-on" : ""}`;
        b.textContent = states[i] ? "ON" : "OFF";
        check();
      });
      btns.push(b);
      row.appendChild(b);
    });
    body.appendChild(row);
  } else if (sab.type === "comms") {
    const target = 62;
    buildSliderMatch(body, `Tune radio dial to ${target} MHz to clear static`, 0, 100, target, 6, () => {
      onFix({ type: "comms" });
      onClose();
    });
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
          if (entered === code) {
            onFix({ type: "o2", station: stationId, code: entered });
            onClose();
          } else {
            entered = "";
            display.textContent = "WRONG";
            return;
          }
        } else if (entered.length < 5) {
          entered += d;
        }
        display.textContent = entered;
      });
      pad.appendChild(b);
    }
    body.append(display, pad);
  } else if (sab.type === "reactor") {
    body.appendChild(el("p", "au-task-hint", "Hold the hand scanner to stabilize the reactor! (Needs 1 player if <3 alive, else 2.)"));
    const holdBtn = el("button", "au-btn au-btn-danger au-reactor-pad", "HOLD TO STABILIZE");
    holdBtn.type = "button";
    const startHold = () => {
      holdBtn.classList.add("is-holding");
      onFix({ type: "reactor", hold: true });
    };
    const endHold = () => {
      holdBtn.classList.remove("is-holding");
      onFix({ type: "reactor", hold: false });
    };
    holdBtn.addEventListener("pointerdown", startHold);
    holdBtn.addEventListener("pointerup", endHold);
    holdBtn.addEventListener("pointerleave", endHold);
    body.appendChild(holdBtn);
  }
}

// --- Mini-game builders ---

function buildSwipeCard(body, done) {
  const feedback = el("p", "au-task-hint", "Drag the slider across smoothly (not too fast, not too slow).");
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = "100";
  slider.value = "0";
  slider.className = "au-range";
  let startTime = 0;

  slider.addEventListener("pointerdown", () => {
    startTime = performance.now();
  });
  slider.addEventListener("change", () => {
    const val = Number(slider.value);
    const dt = performance.now() - startTime;
    if (val < 95) {
      feedback.textContent = "Bad read — swipe all the way right.";
    } else if (dt < 380) {
      feedback.textContent = "Too fast! Try again.";
    } else if (dt > 1700) {
      feedback.textContent = "Too slow! Try again.";
    } else {
      feedback.textContent = "Accepted!";
      done();
      return;
    }
    slider.value = "0";
  });
  body.append(feedback, slider);
}

function buildFixWiring(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap a left color, then its matching right terminal."));
  const colors = ["#ef4444", "#3b82f6", "#facc15", "#ec4899"];
  const rightOrder = [2, 0, 3, 1];
  let selectedLeft = null;
  const connected = new Set();

  const grid = el("div", "au-wire-grid");
  const leftCol = el("div", "au-wire-col");
  const rightCol = el("div", "au-wire-col");

  const leftBtns = colors.map((c, idx) => {
    const b = el("button", "au-wire-node", `${idx + 1}`);
    b.type = "button";
    b.style.background = c;
    b.addEventListener("click", () => {
      if (connected.has(idx)) return;
      selectedLeft = idx;
      leftBtns.forEach((btn, i) => btn.classList.toggle("is-selected", i === idx));
    });
    leftCol.appendChild(b);
    return b;
  });

  rightOrder.forEach((colorIdx) => {
    const b = el("button", "au-wire-node", "→");
    b.type = "button";
    b.style.background = colors[colorIdx];
    b.addEventListener("click", () => {
      if (selectedLeft === colorIdx) {
        connected.add(colorIdx);
        leftBtns[colorIdx].disabled = true;
        b.disabled = true;
        b.textContent = "✓";
        selectedLeft = null;
        if (connected.size === colors.length) done();
      }
    });
    rightCol.appendChild(b);
  });

  grid.append(leftCol, rightCol);
  body.appendChild(grid);
}

function buildProgressTask(body, label, durationMs, done) {
  const hint = el("p", "au-task-hint", label);
  const track = el("div", "au-prog-track");
  const fill = el("div", "au-prog-fill");
  track.appendChild(fill);
  const btn = el("button", "au-btn au-btn-primary", "Start");
  btn.type = "button";
  btn.addEventListener("click", () => {
    btn.disabled = true;
    const start = performance.now();
    const step = () => {
      const pct = Math.min(100, ((performance.now() - start) / durationMs) * 100);
      fill.style.width = `${pct}%`;
      if (pct >= 100) done();
      else window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  });
  body.append(hint, track, btn);
}

function buildHoldLever(body, label, durationMs, done) {
  const hint = el("p", "au-task-hint", label);
  const track = el("div", "au-prog-track");
  const fill = el("div", "au-prog-fill");
  track.appendChild(fill);
  const btn = el("button", "au-btn au-btn-accent au-reactor-pad", "HOLD LEVER");
  btn.type = "button";
  let timer = null;
  let pct = 0;

  btn.addEventListener("pointerdown", () => {
    clearInterval(timer);
    timer = setInterval(() => {
      pct = Math.min(100, pct + (100 / (durationMs / 50)));
      fill.style.width = `${pct}%`;
      if (pct >= 100) {
        clearInterval(timer);
        done();
      }
    }, 50);
  });
  const stop = () => clearInterval(timer);
  btn.addEventListener("pointerup", stop);
  btn.addEventListener("pointerleave", stop);
  body.append(hint, track, btn);
}

function buildClickClear(body, label, emojis, done) {
  body.appendChild(el("p", "au-task-hint", label));
  const row = el("div", "au-chip-grid");
  let left = emojis.length;
  for (const em of emojis) {
    const b = el("button", "au-btn au-clear-item", em);
    b.type = "button";
    b.addEventListener("click", () => {
      if (b.disabled) return;
      b.disabled = true;
      b.style.opacity = "0.2";
      left--;
      if (left <= 0) done();
    });
    row.appendChild(b);
  }
  body.appendChild(row);
}

function buildSliderMatch(body, label, min, max, target, tol, done) {
  const hint = el("p", "au-task-hint", label);
  const valTxt = el("div", "au-code-display", String(min));
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = String(min);
  slider.max = String(max);
  slider.value = String(min);
  slider.className = "au-range";
  slider.addEventListener("input", () => {
    const v = Number(slider.value);
    valTxt.textContent = String(v);
    if (Math.abs(v - target) <= tol) done();
  });
  body.append(hint, valTxt, slider);
}

function buildSingleSwitch(body, label, done) {
  body.appendChild(el("p", "au-task-hint", label));
  const btn = el("button", "au-btn au-btn-primary au-reactor-pad", "ACTIVATE");
  btn.type = "button";
  btn.addEventListener("click", done);
  body.appendChild(btn);
}

function buildCalibrate(body, done) {
  const hint = el("p", "au-task-hint", "Tap LOCK when the bar enters the green zone (3 times).");
  let step = 0;
  const track = el("div", "au-cal-track");
  const target = el("div", "au-cal-zone");
  const bar = el("div", "au-cal-bar");
  track.append(target, bar);
  let pos = 0;
  let dir = 1;
  let alive = true;
  const loop = () => {
    if (!alive) return;
    pos += dir * (2.2 + step * 0.7);
    if (pos >= 96 || pos <= 0) dir *= -1;
    bar.style.left = `${pos}%`;
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);

  const btn = el("button", "au-btn au-btn-primary", `LOCK (0 / 3)`);
  btn.type = "button";
  btn.addEventListener("click", () => {
    if (pos >= 40 && pos <= 66) {
      step++;
      btn.textContent = `LOCK (${step} / 3)`;
      if (step >= 3) {
        alive = false;
        done();
      }
    } else {
      step = 0;
      btn.textContent = "MISSED! LOCK (0 / 3)";
    }
  });
  body.append(hint, track, btn);
}

function buildInspectSample(body, done) {
  const hint = el("p", "au-task-hint", "Tap START, then select the RED abnormal sample!");
  const row = el("div", "au-switch-row");
  const startBtn = el("button", "au-btn au-btn-accent", "Start Test");
  startBtn.type = "button";
  startBtn.addEventListener("click", () => {
    startBtn.disabled = true;
    hint.textContent = "Pick the abnormal (red) vial:";
    const redIdx = Math.floor(Math.random() * 5);
    for (let i = 0; i < 5; i++) {
      const b = el("button", "au-vial", String(i + 1));
      b.type = "button";
      b.style.background = i === redIdx ? "#ef4444" : "#38bdf8";
      b.addEventListener("click", () => {
        if (i === redIdx) done();
        else hint.textContent = "Wrong vial — pick the RED one!";
      });
      row.appendChild(b);
    }
  });
  body.append(hint, startBtn, row);
}

function buildPrimeShields(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap all red shield panels to prime them."));
  const grid = el("div", "au-numpad");
  let left = 5;
  for (let i = 0; i < 7; i++) {
    const isRed = i < 5;
    const b = el("button", `au-btn${isRed ? " au-btn-danger" : ""}`, isRed ? "LOW" : "OK");
    b.type = "button";
    b.disabled = !isRed;
    b.addEventListener("click", () => {
      b.disabled = true;
      b.className = "au-btn au-btn-primary";
      b.textContent = "OK";
      left--;
      if (left <= 0) done();
    });
    grid.appendChild(b);
  }
  body.appendChild(grid);
}

function buildStabilizeSteering(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap the center target ring to lock steering."));
  const target = el("button", "au-btn au-btn-accent au-steer-target", "◎ LOCK CENTER");
  target.type = "button";
  target.addEventListener("click", done);
  body.appendChild(target);
}

function buildStartReactor(body, done) {
  const hint = el("p", "au-task-hint", "Repeat the flashing 3-step pattern!");
  const seq = [0, 4, 8];
  let idx = 0;
  const grid = el("div", "au-reactor-grid");
  const btns = [];
  for (let i = 0; i < 9; i++) {
    const b = el("button", "au-btn au-reactor-cell", "");
    b.type = "button";
    b.addEventListener("click", () => {
      if (i === seq[idx]) {
        b.classList.add("is-on");
        idx++;
        if (idx >= seq.length) done();
      } else {
        idx = 0;
        btns.forEach((x) => x.classList.remove("is-on"));
        hint.textContent = "Wrong tile! Pattern restarts from step 1.";
      }
    });
    btns.push(b);
    grid.appendChild(b);
  }
  // Flash hint sequence
  seq.forEach((cell, step) => {
    setTimeout(() => {
      btns[cell].classList.add("is-flash");
      setTimeout(() => btns[cell].classList.remove("is-flash"), 420);
    }, 300 + step * 520);
  });
  body.append(hint, grid);
}

function buildUnlockManifolds(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap numbers 1 to 10 in order."));
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].sort(() => Math.random() - 0.5);
  let next = 1;
  const grid = el("div", "au-manifold-grid");
  for (const n of nums) {
    const b = el("button", "au-btn", String(n));
    b.type = "button";
    b.addEventListener("click", () => {
      if (n === next) {
        b.disabled = true;
        b.classList.add("au-btn-primary");
        next++;
        if (next > 10) done();
      }
    });
    grid.appendChild(b);
  }
  body.appendChild(grid);
}

function buildClearAsteroids(body, done) {
  const hint = el("p", "au-task-hint", "Blast 8 asteroids!");
  const field = el("div", "au-asteroid-field");
  let left = 8;
  const spawn = () => {
    if (left <= 0) return;
    const b = el("button", "au-asteroid", "☄");
    b.type = "button";
    b.style.left = `${10 + Math.random() * 75}%`;
    b.style.top = `${10 + Math.random() * 70}%`;
    b.addEventListener("click", () => {
      b.remove();
      left--;
      hint.textContent = `Blast ${left} asteroids left!`;
      if (left <= 0) done();
      else spawn();
    });
    field.appendChild(b);
  };
  spawn();
  spawn();
  body.append(hint, field);
}

function buildChartCourse(body, done) {
  body.appendChild(el("p", "au-task-hint", "Tap the 4 course waypoints in order."));
  const row = el("div", "au-switch-row");
  let next = 1;
  for (let i = 1; i <= 4; i++) {
    const b = el("button", "au-btn au-btn-accent", `WP ${i}`);
    b.type = "button";
    b.addEventListener("click", () => {
      if (i === next) {
        b.disabled = true;
        b.className = "au-btn au-btn-primary";
        next++;
        if (next > 4) done();
      }
    });
    row.appendChild(b);
  }
  body.appendChild(row);
}
