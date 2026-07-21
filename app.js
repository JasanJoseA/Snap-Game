(function(){
"use strict";
 
/* =========================================================
   CONFIG / CONSTANTS
========================================================= */
const GRID_SIZE = 10;
const COLORS = [ 
  {name:'red',    base:'#ff4d5e'},
  {name:'orange', base:'#ff9d2e'},
  {name:'yellow', base:'#ffd23f'},
  {name:'lime',   base:'#57e34d'},
  {name:'teal',   base:'#1fd6c1'},
  {name:'blue',   base:'#4d8dff'},
  {name:'purple', base:'#a463ff'},
  {name:'pink',   base:'#ff5fb0'},
];

const FUN_WORDS = {
  1: ['Nice!', 'Cool!', 'Sweet!', 'Snap!'],
  2: ['Great!', 'Awesome!', 'Combo!', 'Bam!'],
  3: ['Epic!', 'Amazing!', 'On Fire!'],
  4: ['Legendary!', 'Incredible!', 'Unreal!']
};
function funWordFor(n){
  const key = n>=4?4:n;
  const arr = FUN_WORDS[key];
  return arr[Math.floor(Math.random()*arr.length)];
}

/* =========================================================
   SHAPES: base shapes + rotation generation
========================================================= */
const BASE_SHAPES = {
  single:        [[0,0]],
  domino:        [[0,0],[0,1]],
  tromino_line:  [[0,0],[0,1],[0,2]],
  tromino_corner:[[0,0],[0,1],[1,0]],
  square:        [[0,0],[0,1],[1,0],[1,1]],
  tetro_L:       [[0,0],[1,0],[2,0],[2,1]],
  tetro_T:       [[0,0],[0,1],[0,2],[1,1]],
  tetro_S:       [[0,1],[0,2],[1,0],[1,1]],
  bar4:          [[0,0],[0,1],[0,2],[0,3]],
  bar5:          [[0,0],[0,1],[0,2],[0,3],[0,4]],
  plus:          [[0,1],[1,0],[1,1],[1,2],[2,1]],
  big_L:         [[0,0],[1,0],[2,0],[3,0],[3,1]],
  u_shape:       [[0,0],[0,2],[1,0],[1,1],[1,2]],
  p_shape:       [[0,0],[0,1],[1,0],[1,1],[2,0]],
};

function normalize(cells){
  const minR = Math.min(...cells.map(c=>c[0]));
  const minC = Math.min(...cells.map(c=>c[1]));
  return cells.map(([r,c])=>[r-minR, c-minC]).sort((a,b)=> a[0]-b[0] || a[1]-b[1]);
}
function rotate90(cells){
  const maxR = Math.max(...cells.map(c=>c[0]));
  return normalize(cells.map(([r,c])=>[c, maxR-r]));
}
function key(cells){ return cells.map(c=>c[0]+','+c[1]).join('|'); }

const SHAPE_POOL = [];
for(const name in BASE_SHAPES){
  let cells = normalize(BASE_SHAPES[name]);
  const seen = new Set();
  let cur = cells;
  for(let i=0;i<4;i++){
    const k = key(cur);
    if(!seen.has(k)){
      seen.add(k);
      SHAPE_POOL.push({ name, cells: cur });
    }
    cur = rotate90(cur);
  }
}

const SMALL_SHAPES = SHAPE_POOL.filter(s=>s.cells.length<=3);
const BIG_SHAPES = SHAPE_POOL.filter(s=>s.cells.length>=5);
const MID_SHAPES = SHAPE_POOL.filter(s=>s.cells.length===4);

const DIFFICULTY = {
  easy:   { targetSolvable: 3, bigChance: 0.12 },
  normal: { targetSolvable: 2, bigChance: 0.30 },
  hard:   { targetSolvable: 1, bigChance: 0.50 },
};
let difficulty = 'normal';

function randomShape(){
  const conf = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  const roll = Math.random();
  let pool;
  if(roll < conf.bigChance && BIG_SHAPES.length){
    pool = BIG_SHAPES;
  } else if(roll < conf.bigChance + 0.35){
    pool = MID_SHAPES.length ? MID_SHAPES : SHAPE_POOL;
  } else {
    pool = SMALL_SHAPES.length ? SMALL_SHAPES : SHAPE_POOL;
  }
  return pool[Math.floor(Math.random()*pool.length)];
}
function randomColor(){
  return COLORS[Math.floor(Math.random()*COLORS.length)];
}
function makePiece(){
  const shape = randomShape();
  const color = randomColor();
  return { id: 'p'+Math.random().toString(36).slice(2), shape: shape.cells, colorName: color.name, colorBase: color.base };
}

/* =========================================================
   AUDIO — synthesized sound effects (Web Audio API)
========================================================= */
let actx = null;
let masterGain = null;
let masterVolume = 0.8;
function getCtx(){
  if(!actx){
    try{
      actx = new (window.AudioContext||window.webkitAudioContext)();
      masterGain = actx.createGain();
      masterGain.gain.value = masterVolume;
      masterGain.connect(actx.destination);
    }catch(e){ actx=null; }
  }
  if(actx && actx.state === 'suspended'){ actx.resume(); }
  return actx;
}
function setMasterVolume(v){
  masterVolume = Math.max(0, Math.min(1, v));
  if(masterGain) masterGain.gain.value = masterVolume;
}
function noiseBuffer(ctx, dur){
  const n = ctx.sampleRate*dur;
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for(let i=0;i<n;i++){ d[i] = (Math.random()*2-1) * Math.pow(1 - i/n, 1.6); }
  return buf;
}
let masterReverb = null, reverbGain = null;
function makeImpulse(ctx, dur, decay){
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate*dur));
  const imp = ctx.createBuffer(2, len, rate);
  for(let ch=0; ch<2; ch++){
    const d = imp.getChannelData(ch);
    for(let i=0;i<len;i++){ d[i] = (Math.random()*2-1) * Math.pow(1-i/len, decay); }
  }
  return imp;
}
function ensureReverb(ctx){
  if(masterReverb) return;
  masterReverb = ctx.createConvolver();
  masterReverb.buffer = makeImpulse(ctx, 1.3, 3.1);
  reverbGain = ctx.createGain();
  reverbGain.gain.value = 0.32;
  masterReverb.connect(reverbGain).connect(masterGain);
}
function sendToReverb(node, ctx, amount){
  ensureReverb(ctx);
  const send = ctx.createGain();
  send.gain.value = amount;
  node.connect(send).connect(masterReverb);
}
function playTone(ctx, freq, t, {gain=0.22, attack=0.008, decay=0.35, partial=0.28, lowpass=2600} = {}){
  const o1 = ctx.createOscillator();
  o1.type = 'sine';
  o1.frequency.setValueAtTime(freq, t);
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.setValueAtTime(freq*2, t);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = lowpass; lp.Q.value = 0.4;

  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.0001, t);
  g1.gain.linearRampToValueAtTime(gain, t+attack);
  g1.gain.exponentialRampToValueAtTime(0.0001, t+attack+decay);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(gain*partial, t+attack);
  g2.gain.exponentialRampToValueAtTime(0.0001, t+attack+decay*0.7);

  o1.connect(g1).connect(lp);
  o2.connect(g2).connect(lp);
  lp.connect(masterGain);
  sendToReverb(lp, ctx, 0.28);
  o1.start(t); o1.stop(t+attack+decay+0.05);
  o2.start(t); o2.stop(t+attack+decay*0.7+0.05);
}
function playSnap(){
  const ctx = getCtx(); if(!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(420, t);
  o.frequency.exponentialRampToValueAtTime(210, t+0.09);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.22, t+0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t+0.13);
  o.connect(g).connect(masterGain);
  sendToReverb(g, ctx, 0.12);
  o.start(t); o.stop(t+0.14);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.05);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.035, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t+0.05);
  const lp = ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value = 1100;
  src.connect(lp).connect(ng).connect(masterGain);
  src.start(t);
}
function playCrunch(lines){
  const ctx = getCtx(); if(!ctx) return;
  const t = ctx.currentTime;
  const scale = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  const count = Math.min(2 + lines, scale.length);
  for(let i=0;i<count;i++){
    playTone(ctx, scale[i], t + i*0.07, { gain: 0.24, decay: 0.45, lowpass: 3200 });
  }
}
function playInvalid(){
  const ctx = getCtx(); if(!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(200, t);
  o.frequency.exponentialRampToValueAtTime(130, t+0.1);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.14, t+0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t+0.14);
  const lp = ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value = 900;
  o.connect(lp).connect(g).connect(masterGain);
  o.start(t); o.stop(t+0.15);
}
function playFanfare(){
  const ctx = getCtx(); if(!ctx) return;
  const t0 = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f,i)=>{
    playTone(ctx, f, t0 + i*0.14, { gain: 0.24, decay: 0.5, lowpass: 3400 });
  });
}
function playGameOver(){
  const ctx = getCtx(); if(!ctx) return;
  const t0 = ctx.currentTime;
  const notes = [392, 349.23, 293.66, 261.63];
  notes.forEach((f,i)=>{
    playTone(ctx, f, t0 + i*0.18, { gain: 0.18, decay: 0.55, partial: 0.18, lowpass: 2000 });
  });
}

/* =========================================================
   STORAGE (persistent high score, stats, and settings)
========================================================= */
let highScore = 0;
async function loadHighScore(){
  try{
    const res = await window.storage.get('snap_highscore', false);
    if(res && res.value){ highScore = parseInt(res.value,10)||0; }
  }catch(e){ }
  hsValue.textContent = highScore;
}
async function saveHighScore(v){
  highScore = v;
  hsValue.textContent = highScore;
  try{ await window.storage.set('snap_highscore', String(v), false); }catch(e){}
}

let stats = { snapsMade: 0, timesPlayed: 0 };
async function loadStats(){
  try{
    const res = await window.storage.get('snap_stats', false);
    if(res && res.value){ stats = JSON.parse(res.value); }
  }catch(e){ }
}
async function saveStats(){
  try{ await window.storage.set('snap_stats', JSON.stringify(stats), false);}catch(e){}
}
async function recordGameStart(){
  stats.timesPlayed = (stats.timesPlayed||0) + 1;
  await saveStats();
}
async function recordSnaps(n){
  stats.snapsMade = (stats.snapsMade||0) + n;
  await saveStats();
}

async function loadSettings(){
  try{
    const res = await window.storage.get('snap_settings', false);
    if(res && res.value){
      const s = JSON.parse(res.value);
      if(s.difficulty) difficulty = s.difficulty;
      if(typeof s.volume === 'number') masterVolume = s.volume;
    }
  }catch(e){ }
}
async function saveSettings(){
  try{ await window.storage.set('snap_settings', JSON.stringify({ difficulty, volume: masterVolume }), false);}catch(e){}
}

/* =========================================================
   GAME STATE
========================================================= */
const boardEl = document.getElementById('board');
const trayEl = document.getElementById('tray');
const scoreValueEl = document.getElementById('scoreValue');
const hsValue = document.getElementById('hsValue');
const popupLayer = document.getElementById('popup-layer');
const overlayEl = document.getElementById('overlay');

let grid = [];
let cellEls = [];
let tray = [];
let trayUsed = [];
let score = 0;
let piecesPlaced = 0;
let linesCleared = 0;
let history = null;
let gameOver = false;

function initGrid(){
  grid = Array.from({length:GRID_SIZE}, ()=> Array(GRID_SIZE).fill(null));
}

function buildBoardDOM(){
  boardEl.innerHTML = '';
  cellEls = [];
  for(let r=0;r<GRID_SIZE;r++){
    const row = [];
    for(let c=0;c<GRID_SIZE;c++){
      const cell = document.createElement('div');
      cell.className = 'cell' + (((r+c)%2===0)?'':' dim');
      cell.dataset.r = r; cell.dataset.c = c;
      boardEl.appendChild(cell);
      row.push(cell);
    }
    cellEls.push(row);
  }
}

function renderGrid(){
  for(let r=0;r<GRID_SIZE;r++){
    for(let c=0;c<GRID_SIZE;c++){
      const cell = cellEls[r][c];
      const color = grid[r][c];
      const existingFace = cell.querySelector('.face');
      if(color){
        if(!existingFace){
          const face = document.createElement('div');
          face.className='face';
          face.style.background = color;
          cell.appendChild(face);
        } else {
          existingFace.style.background = color;
        }
        cell.classList.add('filled');
      } else {
        if(existingFace) existingFace.remove();
        cell.classList.remove('filled');
      }
    }
  }
}

function canPlaceAt(shape, r0, c0, g){
  for(const [dr,dc] of shape){
    const r = r0+dr, c = c0+dc;
    if(r<0||r>=GRID_SIZE||c<0||c>=GRID_SIZE) return false;
    if(g[r][c]) return false;
  }
  return true;
}
function canPlaceAnywhere(shape, g){
  for(let r=0;r<GRID_SIZE;r++){
    for(let c=0;c<GRID_SIZE;c++){
      if(canPlaceAt(shape, r, c, g)) return true;
    }
  }
  return false;
}

function generateTray(){
  const target = (DIFFICULTY[difficulty] || DIFFICULTY.normal).targetSolvable;
  let best = null;
  let bestCount = -1;
  const attempts = 250;
  for(let i=0;i<attempts;i++){
    const candidate = [makePiece(), makePiece(), makePiece()];
    const count = candidate.filter(p=>canPlaceAnywhere(p.shape, grid)).length;
    if(count > bestCount){ bestCount = count; best = candidate; }
    if(count >= target) break;
  }
  tray = best;
  trayUsed = [false,false,false];
  renderTray();
}

function gridCellPx(){
  if(cellEls && cellEls[0] && cellEls[0][0]){
    const r = cellEls[0][0].getBoundingClientRect();
    if(r.width > 0) return r.width;
  }
  return 34;
}

function shapeCentroidPx(shape, cellPx){
  let sumX = 0, sumY = 0;
  shape.forEach(([r,c])=>{
    sumX += (c + 0.5) * cellPx;
    sumY += (r + 0.5) * cellPx;
  });
  return { cx: sumX/shape.length, cy: sumY/shape.length };
}

function renderTray(){
  trayEl.innerHTML = '';
  const baseCellPx = gridCellPx();
  const slots = [];
  tray.forEach(()=>{
    const slot = document.createElement('div');
    slot.className = 'tray-slot';
    trayEl.appendChild(slot);
    slots.push(slot);
  });
  const active = [];
  tray.forEach((piece, idx)=>{
    if(piece && !trayUsed[idx]){
      const maxR = Math.max(...piece.shape.map(c=>c[0]))+1;
      const maxC = Math.max(...piece.shape.map(c=>c[1]))+1;
      const availW = slots[idx].clientWidth * 0.9;
      const availH = slots[idx].clientHeight * 0.9;
      const neededW = maxC * baseCellPx;
      const neededH = maxR * baseCellPx;
      const pieceScale = Math.min(1, availW/neededW, availH/neededH);
      active.push({piece, idx, maxR, maxC, neededW, neededH, pieceScale});
    }
  });
  const sharedScale = active.length ? Math.min(...active.map(a=>a.pieceScale)) : 1;

  active.forEach(({piece, idx, neededW, neededH})=>{
    const slot = slots[idx];
    const el = buildPieceEl(piece, baseCellPx);
    el.classList.add('tray-piece');
    el.dataset.idx = idx;

    const outer = document.createElement('div');
    const outerW = neededW*sharedScale, outerH = neededH*sharedScale;
    outer.style.width = outerW + 'px';
    outer.style.height = outerH + 'px';
    outer.style.position = 'relative';
    outer.style.flex = '0 0 auto';

    const {cx, cy} = shapeCentroidPx(piece.shape, baseCellPx);
    el.style.position = 'absolute';
    el.style.left = (outerW/2 - cx) + 'px';
    el.style.top = (outerH/2 - cy) + 'px';
    el.style.transformOrigin = `${cx}px ${cy}px`;
    el.style.transform = `scale(${sharedScale})`;
    el._fitScale = sharedScale;
    el._basePx = baseCellPx;
    outer.appendChild(el);

    attachDragHandlers(el, piece, idx);
    slot.appendChild(outer);
  });
}

function buildPieceEl(piece, cellPx){
  const maxR = Math.max(...piece.shape.map(c=>c[0]))+1;
  const maxC = Math.max(...piece.shape.map(c=>c[1]))+1;
  const wrap = document.createElement('div');
  wrap.style.gridTemplateColumns = `repeat(${maxC}, ${cellPx}px)`;
  wrap.style.gridTemplateRows = `repeat(${maxR}, ${cellPx}px)`;
  wrap.style.display = 'grid';
  wrap.style.gap = '0px';
  const filled = new Set(piece.shape.map(c=>c[0]+','+c[1]));
  const borderW = Math.max(3, Math.round(cellPx*0.14));
  for(let r=0;r<maxR;r++){
    for(let c=0;c<maxC;c++){
      const b = document.createElement('div');
      if(filled.has(r+','+c)){
        b.className = 'tblock';
        const face = document.createElement('div');
        face.className='face';
        face.style.background = piece.colorBase;
        const hasTop = filled.has((r-1)+','+c);
        const hasBottom = filled.has((r+1)+','+c);
        const hasLeft = filled.has(r+','+(c-1));
        const hasRight = filled.has(r+','+(c+1));
        face.style.borderTopWidth = hasTop ? '0px' : borderW+'px';
        face.style.borderBottomWidth = hasBottom ? '0px' : borderW+'px';
        face.style.borderLeftWidth = hasLeft ? '0px' : borderW+'px';
        face.style.borderRightWidth = hasRight ? '0px' : borderW+'px';
        face.style.top = '0';
        face.style.bottom = '0';
        face.style.left = '0';
        face.style.right = '0';
        face.style.borderTopLeftRadius = (hasTop||hasLeft) ? '0px' : '6px';
        face.style.borderTopRightRadius = (hasTop||hasRight) ? '0px' : '6px';
        face.style.borderBottomLeftRadius = (hasBottom||hasLeft) ? '0px' : '6px';
        face.style.borderBottomRightRadius = (hasBottom||hasRight) ? '0px' : '6px';
        b.appendChild(face);
      } else {
        b.style.visibility='hidden';
      }
      b.style.width = cellPx+'px';
      b.style.height = cellPx+'px';
      b.style.position = 'relative';
      wrap.appendChild(b);
    }
  }
  wrap._maxR = maxR; wrap._maxC = maxC; wrap._cellPx = cellPx;
  return wrap;
}

/* =========================================================
   DRAG & DROP (pointer events, mouse + touch unified)
========================================================= */
let dragState = null;

function attachDragHandlers(el, piece, idx){
  el.addEventListener('pointerdown', (e)=>{
    if(gameOver) return;
    e.preventDefault();
    startDrag(e, el, piece, idx);
  });
}

function boardRect(){ return boardEl.getBoundingClientRect(); }

function startDrag(e, sourceEl, piece, idx){
  getCtx();
  const rect = sourceEl.getBoundingClientRect();
  const ghostCellPx = rect.width / sourceEl._maxC;
  const ghost = buildPieceEl(piece, ghostCellPx);
  ghost.classList.add('drag-ghost');
  document.body.appendChild(ghost);
  sourceEl.classList.add('dragging');

  const grabDX = e.clientX - rect.left;
  const grabDY = e.clientY - rect.top;
  const extraLift = (e.pointerType === 'touch') ? 26 : 0;

  dragState = {
    piece, idx, ghost,
    sourceEl,
    cellPx: ghostCellPx,
    offsetX: grabDX,
    offsetY: grabDY + extraLift,
    pointerId: e.pointerId
  };
  moveGhost(e.clientX, e.clientY);
  clearPreview();
  updateDragPreview(e.clientX, e.clientY);

  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragEnd);
  window.addEventListener('pointercancel', onDragEnd);
}
function moveGhost(x,y){
  if(!dragState) return;
  const g = dragState.ghost;
  g.style.left = (x - dragState.offsetX) + 'px';
  g.style.top = (y - dragState.offsetY) + 'px';
}
function onDragMove(e){
  if(!dragState) return;
  moveGhost(e.clientX, e.clientY);
  updateDragPreview(e.clientX, e.clientY);
}
function anchorFromPointer(x,y){
  const rect = boardRect();
  const inset = 5 + 6;
  const gap = 2.4;
  const innerW = rect.width - inset*2 - gap*(GRID_SIZE-1);
  const cellSize = innerW/GRID_SIZE;
  const stride = cellSize + gap;
  const targetX = x - dragState.offsetX - rect.left - inset;
  const targetY = y - dragState.offsetY - rect.top - inset;
  const c0 = Math.round(targetX/stride);
  const r0 = Math.round(targetY/stride);
  return {r0, c0};
}
function clearPreview(){
  for(let r=0;r<GRID_SIZE;r++)for(let c=0;c<GRID_SIZE;c++){
    cellEls[r][c].classList.remove('preview-ok','preview-bad');
  }
}
function updateDragPreview(x,y){
  clearPreview();
  const {r0,c0} = anchorFromPointer(x,y);
  const shape = dragState.piece.shape;
  const valid = canPlaceAt(shape, r0, c0, grid);
  for(const [dr,dc] of shape){
    const r=r0+dr, c=c0+dc;
    if(r>=0&&r<GRID_SIZE&&c>=0&&c<GRID_SIZE){
      cellEls[r][c].classList.add(valid?'preview-ok':'preview-bad');
    }
  }
  dragState.lastR0 = r0; dragState.lastC0 = c0; dragState.lastValid = valid;
}
function onDragEnd(e){
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  window.removeEventListener('pointercancel', onDragEnd);
  if(!dragState) return;
  clearPreview();
  const {piece, idx, ghost, sourceEl, lastR0, lastC0, lastValid} = dragState;
  ghost.remove();
  sourceEl.classList.remove('dragging');
  dragState = null;

  if(lastValid){
    commitPlacement(piece, idx, lastR0, lastC0);
  } else {
    playInvalid();
  }
}

function snapshotState(){
  return {
    grid: grid.map(row=>row.slice()),
    tray: tray.map(p=>p?{...p, shape: p.shape.map(c=>c.slice())}:null),
    trayUsed: trayUsed.slice(),
    score, piecesPlaced, linesCleared
  };
}
function restoreSnapshot(s){
  grid = s.grid.map(row=>row.slice());
  tray = s.tray;
  trayUsed = s.trayUsed.slice();
  score = s.score; piecesPlaced = s.piecesPlaced; linesCleared = s.linesCleared;
  renderGrid();
  renderTray();
  updateScoreDisplay();
}

function commitPlacement(piece, idx, r0, c0){
  history = snapshotState();

  const placedCells = [];
  for(const [dr,dc] of piece.shape){
    const r=r0+dr, c=c0+dc;
    grid[r][c] = piece.colorBase;
    placedCells.push([r,c]);
  }
  trayUsed[idx] = true;
  piecesPlaced++;
  renderGrid();
  renderTray();
  playSnap();

  placedCells.forEach(([r,c])=>{
    const cell = cellEls[r][c];
    cell.classList.add('just-placed');
    setTimeout(()=>cell.classList.remove('just-placed'), 260);
  });

  setTimeout(()=>{ resolveLines(); }, 90);
}

function findCompleteLines(){
  const rows = [];
  const cols = [];
  for(let r=0;r<GRID_SIZE;r++){
    if(grid[r].every(v=>v)) rows.push(r);
  }
  for(let c=0;c<GRID_SIZE;c++){
    let full = true;
    for(let r=0;r<GRID_SIZE;r++){ if(!grid[r][c]){ full=false; break; } }
    if(full) cols.push(c);
  }
  return {rows, cols};
}

function resolveLines(){
  const {rows, cols} = findCompleteLines();
  const totalLines = rows.length + cols.length;
  if(totalLines === 0){
    afterMoveSettled();
    return;
  }
  const cellsToClear = new Set();
  rows.forEach(r=>{ for(let c=0;c<GRID_SIZE;c++) cellsToClear.add(r+','+c); });
  cols.forEach(c=>{ for(let r=0;r<GRID_SIZE;r++) cellsToClear.add(r+','+c); });

  cellsToClear.forEach(k=>{
    const [r,c] = k.split(',').map(Number);
    cellEls[r][c].classList.add('clearing');
  });

  playCrunch(totalLines);
  showFunText(funWordFor(totalLines));

  setTimeout(()=>{
    cellsToClear.forEach(k=>{
      const [r,c] = k.split(',').map(Number);
      grid[r][c] = null;
      cellEls[r][c].classList.remove('clearing');
    });
    score += cellsToClear.size * 10;
    linesCleared += totalLines;
    updateScoreDisplay();
    renderGrid();
    recordSnaps(totalLines);
    afterMoveSettled();
  }, 430);
}

function showFunText(word){
  const el = document.createElement('div');
  el.className = 'fun-text';
  el.textContent = word;
  popupLayer.appendChild(el);
  setTimeout(()=>el.remove(), 1000);
}

function updateScoreDisplay(){
  scoreValueEl.textContent = score;
}

function afterMoveSettled(){
  const remaining = tray.filter((p,i)=>p && !trayUsed[i]);
  if(remaining.length === 0){
    generateTray();
    checkGameOverAfterTray();
  } else {
    const anyPlayable = remaining.some(p=>canPlaceAnywhere(p.shape, grid));
    if(!anyPlayable){
      triggerGameOver();
    }
  }
}
function checkGameOverAfterTray(){
  const anyPlayable = tray.some((p,i)=>p && !trayUsed[i] && canPlaceAnywhere(p.shape, grid));
  if(!anyPlayable){
    triggerGameOver();
  }
}

async function triggerGameOver(){
  gameOver = true;
  playGameOver();
  document.getElementById('goScore').textContent = score;
  document.getElementById('goPieces').textContent = piecesPlaced;
  document.getElementById('goLines').textContent = linesCleared;

  let isNewBest = false;
  if(score > highScore){
    isNewBest = true;
    await saveHighScore(score);
  }
  document.getElementById('goBest').textContent = highScore;
  const sub = document.getElementById('goSub');
  if(isNewBest){
    sub.textContent = 'You beat your record!';
    sub.style.color = '#7CFF6B';
  } else {
    sub.textContent = 'Better luck next time!';
    sub.style.color = '#c7d0ff';
  }

  overlayEl.classList.add('show');
  if(isNewBest){
    setTimeout(()=>{ playFanfare(); launchConfetti(); }, 200);
  }
}

function resetGame(){
  gameOver = false;
  score = 0; piecesPlaced = 0; linesCleared = 0; history = null;
  overlayEl.classList.remove('show');
  initGrid();
  renderGrid();
  updateScoreDisplay();
  generateTray();
  recordGameStart();
}

function undoMove(){
  if(!history || gameOver) return;
  restoreSnapshot(history);
  history = null;
}

function launchConfetti(){
  const canvas = document.getElementById('confetti-canvas-2');
  const wrap = overlayEl;
  const rect = wrap.getBoundingClientRect();
  canvas.width = rect.width; canvas.height = rect.height;
  const ctx = canvas.getContext('2d');
  const colors = COLORS.map(c=>c.base);
  const pieces = [];
  for(let i=0;i<140;i++){
    pieces.push({
      x: Math.random()*canvas.width,
      y: -20 - Math.random()*canvas.height*0.5,
      w: 6+Math.random()*6,
      h: 8+Math.random()*8,
      color: colors[Math.floor(Math.random()*colors.length)],
      vy: 2+Math.random()*3,
      vx: -2+Math.random()*4,
      rot: Math.random()*360,
      vr: -8+Math.random()*16
    });
  }
  let frame = 0;
  const maxFrames = 220;
  function step(){
    frame++;
    ctx.clearRect(0,0,canvas.width, canvas.height);
    pieces.forEach(p=>{
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot*Math.PI/180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w/2, -p.h/2, p.w, p.h);
      ctx.restore();
    });
    if(frame < maxFrames){
      requestAnimationFrame(step);
    } else {
      ctx.clearRect(0,0,canvas.width, canvas.height);
    }
  }
  step();
}

document.getElementById('btnBack').addEventListener('click', undoMove);
document.getElementById('btnReset').addEventListener('click', resetGame);
document.getElementById('btnPlayAgain').addEventListener('click', resetGame);
window.addEventListener('resize', ()=>{
  if(!dragState && tray && tray.length) renderTray();
});

const settingsTab = document.getElementById('settingsTab');
const settingsPanel = document.getElementById('settingsPanel');
const settingsOverlay = document.getElementById('settingsOverlay');
const difficultySeg = document.getElementById('difficultySeg');
const volumeSlider = document.getElementById('volumeSlider');

function refreshStatsDisplay(){
  document.getElementById('statHigh').textContent = highScore;
  document.getElementById('statSnaps').textContent = stats.snapsMade || 0;
  document.getElementById('statPlays').textContent = stats.timesPlayed || 0;
}
function refreshDifficultyUI(){
  Array.from(difficultySeg.children).forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.val === difficulty);
  });
}
function applyLoadedSettingsToUI(){
  refreshDifficultyUI();
  volumeSlider.value = Math.round(masterVolume*100);
}

function openSettings(){
  refreshStatsDisplay();
  refreshDifficultyUI();
  settingsPanel.classList.add('open');
  settingsOverlay.classList.add('show');
}
function closeSettings(){
  settingsPanel.classList.remove('open');
  settingsOverlay.classList.remove('show');
}
settingsTab.addEventListener('click', openSettings);
settingsOverlay.addEventListener('click', closeSettings);
document.getElementById('settingsClose').addEventListener('click', closeSettings);

difficultySeg.addEventListener('click', (e)=>{
  const btn = e.target.closest('button');
  if(!btn) return;
  difficulty = btn.dataset.val;
  refreshDifficultyUI();
  saveSettings();
});

volumeSlider.addEventListener('input', ()=>{
  setMasterVolume(volumeSlider.value/100);
});
volumeSlider.addEventListener('change', ()=>{
  getCtx();
  saveSettings();
});

async function init(){
  buildBoardDOM();
  initGrid();
  renderGrid();
  updateScoreDisplay();
  await loadHighScore();
  await loadStats();
  await loadSettings();
  applyLoadedSettingsToUI();
  generateTray();
  recordGameStart();
}
init();

})();
