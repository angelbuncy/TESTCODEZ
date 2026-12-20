/* ═══════════════════════════════════════════════════════════
   Connect 4  —  Alpha-Beta Pruning  v3
   ═══════════════════════════════════════════════════════════ */

// ── Constants ──────────────────────────────────────────────
const ROWS = 6, COLS = 7;

// ── State ──────────────────────────────────────────────────
let board        = [];
let curPlayer    = 1;
let gameOver     = false;
let gameMode     = 'ai';
let aiDepth      = 5;
let soundOn      = true;
let scores       = { 1: 0, 2: 0 };
let colors       = { 1: '#7C3A1E', 2: '#4A7C59' };
let aiThinking   = false;
let hoveredCol   = -1;

// ── Audio ──────────────────────────────────────────────────
let ctx = null;
function ac() { return ctx || (ctx = new (window.AudioContext || window.webkitAudioContext)()); }

function beep(type) {
  if (!soundOn) return;
  try {
    const c = ac(), now = c.currentTime;
    const g = c.createGain();
    g.connect(c.destination);
    const o = c.createOscillator();
    o.connect(g);

    if (type === 'drop') {
      o.type = 'sine';
      o.frequency.setValueAtTime(520, now);
      o.frequency.exponentialRampToValueAtTime(200, now + .13);
      g.gain.setValueAtTime(.14, now);
      g.gain.exponentialRampToValueAtTime(.001, now + .15);
      o.start(now); o.stop(now + .15);

    } else if (type === 'win') {
      [523, 659, 784, 1047].forEach((f, i) => {
        const oo = c.createOscillator(), gg = c.createGain();
        oo.connect(gg); gg.connect(c.destination);
        oo.type = 'triangle';
        oo.frequency.value = f;
        gg.gain.setValueAtTime(.18, now + i*.09);
        gg.gain.exponentialRampToValueAtTime(.001, now + i*.09 + .22);
        oo.start(now + i*.09); oo.stop(now + i*.09 + .25);
      });

    } else if (type === 'draw') {
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(280, now);
      o.frequency.exponentialRampToValueAtTime(80, now + .4);
      g.gain.setValueAtTime(.09, now);
      g.gain.exponentialRampToValueAtTime(.001, now + .4);
      o.start(now); o.stop(now + .4);

    } else if (type === 'hover') {
      o.type = 'sine';
      o.frequency.value = 700;
      g.gain.setValueAtTime(.025, now);
      g.gain.exponentialRampToValueAtTime(.001, now + .04);
      o.start(now); o.stop(now + .05);
    }
  } catch(_) {}
}

// ── Board Helpers ──────────────────────────────────────────
function freshBoard() {
  board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function colFull(c) { return board[0][c] !== 0; }

function drop(col, player) {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) { board[r][col] = player; return r; }
  }
  return -1;
}

function undo(col) {
  for (let r = 0; r < ROWS; r++) {
    if (board[r][col] !== 0) { board[r][col] = 0; return; }
  }
}

function boardFull() { return board[0].every(v => v !== 0); }

// ── Win Detection ──────────────────────────────────────────
function checkWin(p) {
  // Horizontal
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c <= COLS-4; c++)
      if (board[r][c]===p && board[r][c+1]===p && board[r][c+2]===p && board[r][c+3]===p)
        return [[r,c],[r,c+1],[r,c+2],[r,c+3]];
  // Vertical
  for (let r = 0; r <= ROWS-4; r++)
    for (let c = 0; c < COLS; c++)
      if (board[r][c]===p && board[r+1][c]===p && board[r+2][c]===p && board[r+3][c]===p)
        return [[r,c],[r+1,c],[r+2,c],[r+3,c]];
  // Diag /
  for (let r = 3; r < ROWS; r++)
    for (let c = 0; c <= COLS-4; c++)
      if (board[r][c]===p && board[r-1][c+1]===p && board[r-2][c+2]===p && board[r-3][c+3]===p)
        return [[r,c],[r-1,c+1],[r-2,c+2],[r-3,c+3]];
  // Diag \
  for (let r = 0; r <= ROWS-4; r++)
    for (let c = 0; c <= COLS-4; c++)
      if (board[r][c]===p && board[r+1][c+1]===p && board[r+2][c+2]===p && board[r+3][c+3]===p)
        return [[r,c],[r+1,c+1],[r+2,c+2],[r+3,c+3]];
  return null;
}

// ── Heuristic ──────────────────────────────────────────────
function scoreWindow(w, p) {
  const opp = p === 2 ? 1 : 2;
  const pc = w.filter(v => v === p).length;
  const ec = w.filter(v => v === 0).length;
  const oc = w.filter(v => v === opp).length;
  if (pc===4) return 100;
  if (pc===3 && ec===1) return 5;
  if (pc===2 && ec===2) return 2;
  if (oc===3 && ec===1) return -4;
  return 0;
}

function evaluate(p) {
  let s = 0;
  // Centre preference
  s += board.map(r => r[3]).filter(v => v === p).length * 3;
  // All windows
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c <= COLS-4; c++)
      s += scoreWindow([board[r][c],board[r][c+1],board[r][c+2],board[r][c+3]], p);
  for (let c = 0; c < COLS; c++)
    for (let r = 0; r <= ROWS-4; r++)
      s += scoreWindow([board[r][c],board[r+1][c],board[r+2][c],board[r+3][c]], p);
  for (let r = 3; r < ROWS; r++)
    for (let c = 0; c <= COLS-4; c++)
      s += scoreWindow([board[r][c],board[r-1][c+1],board[r-2][c+2],board[r-3][c+3]], p);
  for (let r = 0; r <= ROWS-4; r++)
    for (let c = 0; c <= COLS-4; c++)
      s += scoreWindow([board[r][c],board[r+1][c+1],board[r+2][c+2],board[r+3][c+3]], p);
  return s;
}

// ── Alpha-Beta ──────────────────────────────────────────────
function ab(depth, alpha, beta, maxing) {
  if (checkWin(2)) return { s:  1e6 + depth };
  if (checkWin(1)) return { s: -1e6 - depth };
  if (boardFull() || depth === 0) return { s: evaluate(2) - evaluate(1) };

  const cols = [...Array(COLS).keys()].filter(c => !colFull(c));
  // Centre-first ordering
  cols.sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3));

  if (maxing) {
    let best = { s: -Infinity, c: cols[0] };
    for (const c of cols) {
      drop(c, 2);
      const r = ab(depth-1, alpha, beta, false);
      undo(c);
      if (r.s > best.s) best = { s: r.s, c };
      alpha = Math.max(alpha, best.s);
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = { s: Infinity, c: cols[0] };
    for (const c of cols) {
      drop(c, 1);
      const r = ab(depth-1, alpha, beta, true);
      undo(c);
      if (r.s < best.s) best = { s: r.s, c };
      beta = Math.min(beta, best.s);
      if (alpha >= beta) break;
    }
    return best;
  }
}

// ── Render ─────────────────────────────────────────────────
function render() {
  const el = document.getElementById('board');
  el.innerHTML = '';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell' + (board[r][c] === 1 ? ' p1' : board[r][c] === 2 ? ' p2' : '');
      el.appendChild(cell);
    }
  }
  syncCSS();
}

function syncCSS() {
  const root = document.documentElement.style;
  root.setProperty('--p1', colors[1]);
  root.setProperty('--p2', colors[2]);
  document.getElementById('pdot-1').style.background = colors[1];
  document.getElementById('pdot-2').style.background = colors[2];
  document.getElementById('sdot-1').style.background = colors[1];
  document.getElementById('sdot-2').style.background = colors[2];
}

function buildColZones() {
  const container = document.getElementById('col-zones');
  container.innerHTML = '';
  for (let c = 0; c < COLS; c++) {
    const div = document.createElement('div');
    div.className = 'col-zone';
    div.dataset.col = c;
    div.addEventListener('mouseenter', () => onHover(c));
    div.addEventListener('mouseleave', () => onHover(-1));
    div.addEventListener('click', () => onColClick(c));
    container.appendChild(div);
  }

  // Preview circles
  const prev = document.getElementById('preview-row');
  prev.innerHTML = '';
  for (let c = 0; c < COLS; c++) {
    const div = document.createElement('div');
    div.className = 'preview-circle';
    div.id = `prev-${c}`;
    prev.appendChild(div);
  }
}

function updateColZones() {
  for (let c = 0; c < COLS; c++) {
    const zone = document.querySelector(`.col-zone[data-col="${c}"]`);
    if (zone) zone.classList.toggle('col-blocked', colFull(c));
  }
}

// ── Hover ───────────────────────────────────────────────────
function onHover(col) {
  if (gameOver || aiThinking) { clearPreviews(); return; }
  hoveredCol = col;

  for (let c = 0; c < COLS; c++) {
    const el = document.getElementById(`prev-${c}`);
    if (!el) continue;
    el.classList.remove('show', 'show-p2');
    if (c === col && !colFull(c)) {
      el.classList.add(curPlayer === 1 ? 'show' : 'show-p2');
    }
  }

  if (col >= 0 && !colFull(col)) beep('hover');
}

function clearPreviews() {
  for (let c = 0; c < COLS; c++) {
    const el = document.getElementById(`prev-${c}`);
    if (el) el.classList.remove('show', 'show-p2');
  }
}

// ── Click ───────────────────────────────────────────────────
function onColClick(col) {
  if (gameOver || aiThinking) return;
  if (colFull(col)) return;
  if (gameMode === 'ai' && curPlayer !== 1) return;
  makeMove(col, curPlayer);
}

function makeMove(col, player) {
  const row = drop(col, player);
  if (row === -1) return;

  beep('drop');
  render();
  updateColZones();
  clearPreviews();

  const won = checkWin(player);
  if (won) {
    gameOver = true;
    scores[player]++;
    updateScores();
    markWinCells(won);
    setTimeout(() => {
      beep('win');
      showWin(player);
    }, 320);
    return;
  }

  if (boardFull()) {
    gameOver = true;
    beep('draw');
    setTimeout(showDraw, 200);
    return;
  }

  curPlayer = player === 1 ? 2 : 1;
  updateTurn();

  if (gameMode === 'ai' && curPlayer === 2) scheduleAI();
}

// ── AI ──────────────────────────────────────────────────────
function scheduleAI() {
  aiThinking = true;
  setThinking(true);
  // requestAnimationFrame → setTimeout gives browser a chance to paint first
  requestAnimationFrame(() => setTimeout(() => {
    const result = ab(aiDepth, -Infinity, Infinity, true);
    setThinking(false);
    aiThinking = false;
    makeMove(result.c, 2);
  }, 0));
}

// ── UI helpers ──────────────────────────────────────────────
function updateTurn() {
  const dot  = document.getElementById('turn-dot');
  const text = document.getElementById('turn-text');
  dot.style.background  = colors[curPlayer];
  dot.style.boxShadow   = `0 0 0 3px ${colors[curPlayer]}33`;
  if (gameMode === 'ai') {
    text.textContent = curPlayer === 1 ? "Your Turn" : "AI Thinking…";
  } else {
    text.textContent = `Player ${curPlayer}'s Turn`;
  }
}

function setThinking(on) {
  document.getElementById('think-bar').classList.toggle('hidden', !on);
}

function markWinCells(cells) {
  const els = document.getElementById('board').children;
  cells.forEach(([r, c]) => {
    const el = els[r * COLS + c];
    if (el) el.classList.add('winner');
  });
}

function showWin(player) {
  const overlay = document.getElementById('win-overlay');
  const title   = document.getElementById('win-title');
  const sub     = document.getElementById('win-sub');
  const icon    = document.getElementById('win-icon');
  const glow    = document.getElementById('win-glow');

  title.textContent = gameMode === 'ai'
    ? (player === 1 ? 'YOU WIN!' : 'AI WINS!')
    : `PLAYER ${player} WINS!`;
  sub.textContent = gameMode === 'ai'
    ? (player === 2 ? `depth ${aiDepth} beats you` : `you beat depth ${aiDepth}!`)
    : 'well played';

  icon.style.stroke    = colors[player];
  title.style.color    = colors[player];
  glow.style.background = `radial-gradient(circle, ${colors[player]}44 0%, transparent 70%)`;

  overlay.classList.remove('hidden');
}

function showDraw() {
  const overlay = document.getElementById('win-overlay');
  document.getElementById('win-title').textContent = "IT'S A DRAW";
  document.getElementById('win-title').style.color = '#8B6E55';
  document.getElementById('win-sub').textContent   = 'no winners today';
  document.getElementById('win-icon').style.stroke = '#8B6E55';
  overlay.classList.remove('hidden');
}

function updateScores() {
  document.getElementById('sv-1').textContent = scores[1];
  document.getElementById('sv-2').textContent = scores[2];
}

// ── Public controls ─────────────────────────────────────────
function newGame() {
  document.getElementById('win-overlay').classList.add('hidden');
  freshBoard();
  curPlayer  = 1;
  gameOver   = false;
  aiThinking = false;
  hoveredCol = -1;
  setThinking(false);
  clearPreviews();
  render();
  updateColZones();
  updateTurn();
}

function resetScores() {
  scores = { 1: 0, 2: 0 };
  updateScores();
  newGame();
}

function setMode(mode) {
  gameMode = mode;
  // Segment UI
  document.querySelectorAll('#seg-mode .seg-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.val === mode));
  // AI section visibility
  document.getElementById('ai-section').style.display = mode === 'ai' ? '' : 'none';
  // Labels
  document.getElementById('p2-label').textContent    = mode === 'ai' ? 'AI' : 'P2';
  document.getElementById('s-p2-name').textContent   = mode === 'ai' ? 'AI' : 'P2';
  newGame();
}

function setDepth(d) {
  aiDepth = d;
  document.getElementById('depth-label').textContent = d;
  document.querySelectorAll('#seg-depth .seg-btn').forEach(b =>
    b.classList.toggle('active', Number(b.dataset.val) === d));
}

function pickColor(player, color, el) {
  colors[player] = color;
  const container = document.getElementById(`swatches-${player}`);
  container.querySelectorAll('.sw').forEach(s => s.classList.remove('active'));
  el.classList.add('active');
  syncCSS();
  render(); // refresh cell colors
  onHover(hoveredCol); // refresh preview color
}

function toggleSound() {
  soundOn = !soundOn;
  const btn = document.getElementById('sound-btn');
  const svg = document.getElementById('sound-svg');

  btn.classList.toggle('muted', !soundOn);
  btn.title = soundOn ? 'Mute sound' : 'Unmute sound';

  if (soundOn) {
    svg.innerHTML = `
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>`;
  } else {
    svg.innerHTML = `
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
      <line x1="23" y1="9" x2="17" y2="15"/>
      <line x1="17" y1="9" x2="23" y2="15"/>`;
  }
}

// ── Init ────────────────────────────────────────────────────
(function init() {
  freshBoard();
  buildColZones();
  render();
  updateColZones();
  updateTurn();
  updateScores();
  syncCSS();
  document.getElementById('ai-section').style.display = '';
})();
