'use strict';

const $ = id => document.getElementById(id);

const SCREENS = {
  intro: $('screen-intro'),
  game: $('screen-game'),
  pause: $('screen-pause'),
  levelup: $('screen-levelup'),
  gameover: $('screen-gameover'),
};

const DIFF = {
  easy:   { timeLimit: 40, baseScore: 100, hintCount: 5 },
  medium: { timeLimit: 25, baseScore: 200, hintCount: 3 },
  hard:   { timeLimit: 15, baseScore: 400, hintCount: 1 },
};

let state = {};

function showScreen(name) {
  Object.values(SCREENS).forEach(s => s.classList.remove('active'));
  SCREENS[name].classList.add('active');
}

function padScore(n) { return String(Math.max(0, Math.floor(n))).padStart(6, '0'); }

function initState(diff) {
  state = {
    diff,
    level: 1,
    score: 0,
    lives: 3,
    hints: DIFF[diff].hintCount,
    timerInterval: null,
    timeLeft: 0,
    totalTime: 0,
    wrongAttempts: 0,
    paused: false,
    puzzle: null,
  };
}

function updateHUD() {
  $('hud-level').textContent = String(state.level).padStart(2, '0');
  $('hud-score').textContent = padScore(state.score);
  const hearts = '♦'.repeat(state.lives) + '◇'.repeat(Math.max(0, 3 - state.lives));
  $('hud-lives').textContent = hearts;
  $('hint-count').textContent = `(${state.hints})`;
}

function showFeedback(msg, type) {
  const el = $('feedback-msg');
  el.textContent = msg;
  el.className = 'feedback-msg ' + type;
  setTimeout(() => { el.textContent = ''; el.className = 'feedback-msg'; }, 1200);
}

function startTimer() {
  clearInterval(state.timerInterval);
  const cfg = DIFF[state.diff];
  state.totalTime = cfg.timeLimit + Math.min(state.level * 2, 20);
  if (state.diff === 'hard') state.totalTime = Math.max(cfg.timeLimit, cfg.timeLimit - state.level);
  state.timeLeft = state.totalTime;

  const bar = $('timer-bar');
  bar.style.width = '100%';
  bar.classList.remove('warning');

  state.timerInterval = setInterval(() => {
    if (state.paused) return;
    state.timeLeft -= 0.1;
    const pct = Math.max(0, (state.timeLeft / state.totalTime) * 100);
    bar.style.width = pct + '%';
    if (pct < 30) bar.classList.add('warning');
    if (state.timeLeft <= 0) {
      clearInterval(state.timerInterval);
      onWrongAnswer(true);
    }
  }, 100);
}

function stopTimer() { clearInterval(state.timerInterval); }

function onCorrectAnswer() {
  stopTimer();
  const timeBonus = Math.floor(state.timeLeft * 10);
  const accuracyBonus = state.wrongAttempts === 0 ? 50 : 0;
  const levelScore = DIFF[state.diff].baseScore + timeBonus + accuracyBonus;
  state.score += levelScore;
  showFeedback('CORRECT — CIPHER DECODED', 'correct');

  const best = parseInt(localStorage.getItem('nexusBest') || '0');
  if (state.score > best) localStorage.setItem('nexusBest', state.score);

  setTimeout(() => {
    $('time-bonus').textContent = '+' + timeBonus;
    $('accuracy-stat').textContent = state.wrongAttempts === 0 ? '100%' : Math.max(0, 100 - state.wrongAttempts * 20) + '%';
    $('total-score-lu').textContent = padScore(state.score);
    showScreen('levelup');
  }, 800);
}

function onWrongAnswer(timeout = false) {
  state.lives--;
  state.wrongAttempts++;
  updateHUD();
  showFeedback(timeout ? 'TIME OUT — SEQUENCE LOST' : 'WRONG — RECALIBRATING', 'wrong');

  if (state.lives <= 0) {
    stopTimer();
    setTimeout(showGameOver, 900);
  }
}

function showGameOver() {
  const best = parseInt(localStorage.getItem('nexusBest') || '0');
  $('final-score').textContent = padScore(state.score);
  $('final-level').textContent = String(state.level).padStart(2, '0');
  $('best-score-go').textContent = padScore(Math.max(state.score, best));
  showScreen('gameover');
}

function nextLevel() {
  state.level++;
  state.wrongAttempts = 0;
  updateHUD();
  loadPuzzle();
}

function loadPuzzle() {
  const container = $('puzzle-container');
  container.innerHTML = '';
  $('feedback-msg').textContent = '';

  const types = ['mcq', 'sequence', 'memory'];
  let type;
  if (state.level % 3 === 1) type = 'mcq';
  else if (state.level % 3 === 2) type = 'sequence';
  else type = 'memory';

  const labels = { mcq: 'CIPHER DECODE', sequence: 'SEQUENCE LOCK', memory: 'NEURAL MATCH' };
  $('puzzle-type-label').textContent = labels[type];

  if (type === 'mcq')      loadMCQ(container);
  else if (type === 'sequence') loadSequence(container);
  else                     loadMemory(container);

  startTimer();
}

function loadMCQ(container) {
  const pool = generateMCQPuzzles();
  const puzzle = pool[Math.floor(Math.random() * pool.length)];

  const q = document.createElement('div');
  q.className = 'puzzle-question';
  q.textContent = puzzle.question;
  container.appendChild(q);

  const grid = document.createElement('div');
  grid.className = 'options-grid';

  const shuffled = [...puzzle.options].sort(() => Math.random() - 0.5);
  shuffled.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = opt;
    btn.onclick = () => {
      grid.querySelectorAll('.option-btn').forEach(b => b.disabled = true);
      if (opt === puzzle.answer) {
        btn.classList.add('correct');
        onCorrectAnswer();
      } else {
        btn.classList.add('wrong');
        grid.querySelectorAll('.option-btn').forEach(b => {
          if (b.textContent === puzzle.answer) b.classList.add('correct');
        });
        onWrongAnswer();
      }
    };
    grid.appendChild(btn);
  });

  container.appendChild(grid);
}

function generateMCQPuzzles() {
  const lvl = state.level;
  const puzzles = [];

  const a = lvl + 3, b = lvl + 7;
  puzzles.push({
    question: `DECRYPT: If CODE[ ${a} × ${b} ] = ?, resolve the cipher.`,
    answer: String(a * b),
    options: [String(a * b), String(a * b + lvl), String(a * b - lvl + 1), String(a * b + 2 * lvl)]
  });

  const n = lvl * 3 + 5;
  puzzles.push({
    question: `BINARY LOCK: What is ${n} in binary?`,
    answer: n.toString(2),
    options: [n.toString(2), (n+1).toString(2), (n-1).toString(2), (n+2).toString(2)]
  });

  const hex = (lvl * 7 + 15);
  puzzles.push({
    question: `HEX PROTOCOL: Decode 0x${hex.toString(16).toUpperCase()} to decimal.`,
    answer: String(hex),
    options: [String(hex), String(hex+3), String(hex-2), String(hex+5)]
  });

  const x = lvl + 4;
  puzzles.push({
    question: `LOGIC GATE: x² + ${x} = ${x*x + x}. Solve for x.`,
    answer: String(x),
    options: [String(x), String(x+1), String(x-1), String(x+2)]
  });

  const val = lvl * 11 + 13;
  puzzles.push({
    question: `SYSTEM CHECK: ${val} % 8 = ?`,
    answer: String(val % 8),
    options: [String(val % 8), String((val+1) % 8), String((val+2) % 8), String((val+3) % 8)]
  });

  return puzzles;
}

function loadSequence(container) {
  const { seq, answer, display } = generateSequence();

  const seqWrap = document.createElement('div');
  seqWrap.className = 'sequence-display';
  display.forEach((v, i) => {
    const cell = document.createElement('div');
    cell.className = 'seq-cell' + (v === '?' ? ' unknown highlight' : '');
    cell.textContent = v;
    seqWrap.appendChild(cell);
  });
  container.appendChild(seqWrap);

  const q = document.createElement('div');
  q.className = 'puzzle-question';
  q.textContent = 'IDENTIFY THE MISSING VALUE IN THE SEQUENCE';
  container.appendChild(q);

  const options = generateSeqOptions(answer);
  const grid = document.createElement('div');
  grid.className = 'options-grid';
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = opt;
    btn.onclick = () => {
      grid.querySelectorAll('.option-btn').forEach(b => b.disabled = true);
      if (opt === answer) {
        btn.classList.add('correct');
        onCorrectAnswer();
      } else {
        btn.classList.add('wrong');
        grid.querySelectorAll('.option-btn').forEach(b => {
          if (b === answer || b.textContent === answer) b.classList.add('correct');
        });
        onWrongAnswer();
      }
    };
    grid.appendChild(btn);
  });
  container.appendChild(grid);
}

function generateSequence() {
  const lvl = state.level;
  const types = ['arithmetic', 'geometric', 'fibonacci', 'square'];
  const t = types[lvl % types.length];
  let seq = [], answer, display, missingIdx;

  if (t === 'arithmetic') {
    const start = lvl * 2 + 1;
    const step = lvl + 2;
    seq = Array.from({ length: 6 }, (_, i) => start + i * step);
  } else if (t === 'geometric') {
    const start = 2;
    const ratio = (lvl % 3) + 2;
    seq = Array.from({ length: 5 }, (_, i) => start * Math.pow(ratio, i));
  } else if (t === 'fibonacci') {
    let a = lvl, b = lvl + 1;
    seq = [a, b];
    for (let i = 0; i < 4; i++) { const c = a + b; seq.push(c); a = b; b = c; }
  } else {
    seq = Array.from({ length: 6 }, (_, i) => (i + lvl) * (i + lvl));
  }

  missingIdx = Math.floor(seq.length / 2) + (lvl % 2);
  answer = String(seq[missingIdx]);
  display = seq.map((v, i) => i === missingIdx ? '?' : String(v));

  return { seq, answer, display };
}

function generateSeqOptions(answer) {
  const n = parseInt(answer);
  const opts = new Set([answer]);
  const deltas = [1, 2, 3, -1, -2, 5, -5, 7];
  while (opts.size < 4) {
    const d = deltas[Math.floor(Math.random() * deltas.length)];
    opts.add(String(n + d));
  }
  return [...opts].sort(() => Math.random() - 0.5);
}

function loadMemory(container) {
  const size = Math.min(3 + Math.floor(state.level / 2), 5);
  const cols = size;
  const total = size * size;
  const pairCount = Math.floor(total / 2);

  const values = [];
  for (let i = 0; i < pairCount; i++) {
    const v = String(i + 1).padStart(2, '0');
    values.push(v, v);
  }
  if (total % 2 !== 0) values.push('★');
  while (values.length < total) values.push('??');
  values.sort(() => Math.random() - 0.5);

  const grid = document.createElement('div');
  grid.className = 'memory-grid';
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  grid.style.maxWidth = `${cols * 70 + (cols - 1) * 8}px`;

  let revealed = [];
  let matched = new Set();
  let locked = false;

  const q = document.createElement('div');
  q.className = 'puzzle-question';
  q.textContent = `MATCH ALL ${pairCount} PAIRS TO DECODE`;
  container.appendChild(q);

  const cells = values.map((val, idx) => {
    const cell = document.createElement('div');
    cell.className = 'mem-cell hidden-cell';
    cell.dataset.val = val;
    cell.dataset.idx = idx;
    cell.textContent = '◆';

    cell.onclick = () => {
      if (locked || matched.has(idx) || revealed.find(r => r.idx === idx)) return;

      cell.textContent = val;
      cell.classList.remove('hidden-cell');
      cell.classList.add('flipped');
      revealed.push({ cell, val, idx });

      if (revealed.length === 2) {
        locked = true;
        const [a, b] = revealed;
        if (a.val === b.val && a.idx !== b.idx) {
          setTimeout(() => {
            a.cell.classList.remove('flipped');
            b.cell.classList.remove('flipped');
            a.cell.classList.add('matched');
            b.cell.classList.add('matched');
            matched.add(a.idx);
            matched.add(b.idx);
            revealed = [];
            locked = false;
            if (matched.size >= pairCount * 2) onCorrectAnswer();
          }, 400);
        } else {
          a.cell.classList.add('wrong-flip');
          b.cell.classList.add('wrong-flip');
          setTimeout(() => {
            a.cell.textContent = '◆';
            b.cell.textContent = '◆';
            a.cell.classList.remove('flipped', 'wrong-flip');
            b.cell.classList.remove('flipped', 'wrong-flip');
            a.cell.classList.add('hidden-cell');
            b.cell.classList.add('hidden-cell');
            revealed = [];
            locked = false;
            onWrongAnswer();
          }, 700);
        }
      }
    };
    grid.appendChild(cell);
    return cell;
  });

  state.memoryHintCells = cells;
  state.memoryValues = values;
  container.appendChild(grid);
}

function useHint() {
  if (state.hints <= 0) { showFeedback('NO HINTS REMAINING', 'wrong'); return; }

  const type = $('puzzle-type-label').textContent;

  if (type === 'NEURAL MATCH') {
    const cells = document.querySelectorAll('.mem-cell.hidden-cell');
    if (cells.length === 0) return;
    state.hints--;
    updateHUD();
    const cell = cells[Math.floor(Math.random() * cells.length)];
    const val = cell.dataset.val;
    cell.textContent = val;
    cell.classList.remove('hidden-cell');
    cell.classList.add('revealed');
    setTimeout(() => {
      if (!cell.classList.contains('matched')) {
        cell.textContent = '◆';
        cell.classList.remove('revealed');
        cell.classList.add('hidden-cell');
      }
    }, 1500);
  } else {
    state.hints--;
    updateHUD();
    const btns = document.querySelectorAll('.option-btn:not(:disabled)');
    const wrong = [...btns].filter(b => !b.classList.contains('correct'));
    if (wrong.length > 0) {
      const toRemove = wrong[Math.floor(Math.random() * wrong.length)];
      toRemove.style.opacity = '0.2';
      toRemove.disabled = true;
    }
  }
}

function drawBG() {
  const canvas = $('bgCanvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const cols = Math.ceil(canvas.width / 20);
  const rows = Math.ceil(canvas.height / 20);
  const chars = '01アイウエオカキクケコサシスセソ<>[]{}#$%&';

  ctx.fillStyle = '#020409';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const drops = Array.from({ length: cols }, () => Math.floor(Math.random() * rows));

  function frame() {
    ctx.fillStyle = 'rgba(2,4,9,0.05)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(0,245,255,0.3)';
    ctx.font = '14px Share Tech Mono';
    drops.forEach((y, x) => {
      const char = chars[Math.floor(Math.random() * chars.length)];
      ctx.fillText(char, x * 20, y * 20);
      if (y * 20 > canvas.height && Math.random() > 0.975) drops[x] = 0;
      else drops[x]++;
    });
    requestAnimationFrame(frame);
  }
  frame();
}

function loadBestScore() {
  const best = parseInt(localStorage.getItem('nexusBest') || '0');
  $('best-score-intro').textContent = padScore(best);
}

document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  };
});

$('btn-start').onclick = () => {
  const diff = document.querySelector('.diff-btn.active').dataset.diff;
  initState(diff);
  updateHUD();
  showScreen('game');
  loadPuzzle();
};

$('btn-hint').onclick = useHint;

$('btn-pause').onclick = () => {
  state.paused = true;
  showScreen('pause');
};

$('btn-resume').onclick = () => {
  state.paused = false;
  showScreen('game');
};

$('btn-quit').onclick = () => {
  stopTimer();
  showScreen('intro');
  loadBestScore();
};

$('btn-next').onclick = () => {
  showScreen('game');
  nextLevel();
};

$('btn-restart').onclick = () => {
  const diff = state.diff;
  initState(diff);
  updateHUD();
  showScreen('game');
  loadPuzzle();
};

$('btn-menu').onclick = () => {
  showScreen('intro');
  loadBestScore();
};

window.addEventListener('resize', () => {
  const canvas = $('bgCanvas');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
});

drawBG();
loadBestScore();
