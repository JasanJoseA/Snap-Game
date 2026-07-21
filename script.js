const GRID_SIZE = 10;
const storageKey = 'snapHighScore';

const shapes = [
  { name: 'Single', color: '#ff5c8a', cells: [[0,0]] },
  { name: 'Domino', color: '#ffd966', cells: [[0,0],[1,0]] },
  { name: 'L Shape', color: '#67e8f9', cells: [[0,0],[0,1],[0,2],[1,2]] },
  { name: 'T Shape', color: '#ffa74b', cells: [[0,1],[1,0],[1,1],[1,2]] },
  { name: 'Square', color: '#8b5cf6', cells: [[0,0],[1,0],[0,1],[1,1]] },
  { name: 'Long Bar', color: '#4ade80', cells: [[0,0],[0,1],[0,2],[0,3]] },
  { name: 'Zig-Zag', color: '#fb7185', cells: [[0,0],[1,0],[1,1],[2,1]] },
  { name: 'Plus', color: '#38bdf8', cells: [[1,0],[0,1],[1,1],[2,1],[1,2]] },
  { name: 'Corner', color: '#facc15', cells: [[0,0],[1,0],[2,0],[2,1]] },
  { name: 'Big L', color: '#c084fc', cells: [[0,0],[0,1],[0,2],[0,3],[1,3]] },
  { name: 'Skewed S', color: '#06b6d4', cells: [[1,0],[2,0],[0,1],[1,1]] },
  { name: 'Bridge', color: '#f97316', cells: [[0,0],[1,0],[2,0],[0,1],[2,1]] }
];

let board = [];
let currentPieces = [];
let score = 0;
let highScore = 0;
let linesCleared = 0;
let isGameOver = false;

const gridShell = document.getElementById('gridShell');
const pieceRow = document.getElementById('pieceRow');
const scoreValue = document.getElementById('scoreValue');
const highScoreValue = document.getElementById('highScoreValue');
const progressFill = document.getElementById('progressFill');
const gameMessage = document.getElementById('gameMessage');
const overlay = document.getElementById('overlay');
const overlayMessage = document.getElementById('overlayMessage');
const overlayScore = document.getElementById('overlayScore');
const overlayHighScore = document.getElementById('overlayHighScore');
const playAgainButton = document.getElementById('playAgainButton');
const backButton = document.getElementById('backButton');
const resetButton = document.getElementById('resetButton');
const confettiContainer = document.getElementById('confettiContainer');

function createBoard() {
  board = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  gridShell.innerHTML = '';

  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const cell = document.createElement('div');
      cell.classList.add('grid-cell');
      cell.dataset.row = row;
      cell.dataset.col = col;
      cell.addEventListener('dragover', handleDragOver);
      cell.addEventListener('drop', handleDrop);
      gridShell.appendChild(cell);
    }
  }
}

function getHighScore() {
  const saved = parseInt(localStorage.getItem(storageKey), 10);
  highScore = Number.isFinite(saved) ? saved : 0;
  highScoreValue.textContent = highScore;
}

function saveHighScore() {
  localStorage.setItem(storageKey, highScore);
}

function updateUI() {
  scoreValue.textContent = score;
  highScoreValue.textContent = highScore;
  const progress = Math.min(100, Math.floor(score / 1000) * 10);
  progressFill.style.width = `${progress}%`;

  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const index = row * GRID_SIZE + col;
      const cell = gridShell.children[index];
      if (board[row][col]) {
        cell.classList.add('filled');
        cell.style.background = board[row][col];
      } else {
        cell.classList.remove('filled');
        cell.style.background = '';
      }
    }
  }
}

function showMessage(text, type = 'neutral') {
  gameMessage.textContent = text;
  gameMessage.className = 'message-card';
  if (type === 'success') gameMessage.classList.add('success');
  if (type === 'warning') gameMessage.classList.add('warning');
  if (type === 'error') gameMessage.classList.add('error');
}

function setPieceData(piece, index) {
  piece.dataset.index = index;
  piece.draggable = true;
  piece.addEventListener('dragstart', handleDragStart);
}

function renderPiecePreview(pieceElement, shape) {
  const preview = document.createElement('div');
  preview.className = 'piece-preview';

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const dot = document.createElement('div');
      dot.className = 'piece-block';
      const hasCell = shape.cells.some(([x, y]) => x === col && y === row);
      dot.style.background = hasCell ? shape.color : 'transparent';
      if (hasCell) dot.style.filter = 'drop-shadow(0 0 16px rgba(255,255,255,0.24))';
      preview.appendChild(dot);
    }
  }

  pieceElement.appendChild(preview);
}

function createPieceCards() {
  pieceRow.innerHTML = '';
  currentPieces.forEach((shape, index) => {
    const card = document.createElement('div');
    card.className = 'piece-card';
    setPieceData(card, index);

    const label = document.createElement('div');
    label.className = 'piece-label';
    label.textContent = shape.name;

    renderPiecePreview(card, shape);
    card.appendChild(label);
    pieceRow.appendChild(card);
  });
}

function selectLegalPieces() {
  const validShapes = shapes.filter(shape => hasPossiblePlacement(shape));
  const pieces = [];

  if (validShapes.length <= 2) {
    pieces.push(...validShapes);
    while (pieces.length < 3) {
      const random = shapes[Math.floor(Math.random() * shapes.length)];
      pieces.push(random);
    }
    return pieces.slice(0, 3);
  }

  const shuffled = [...validShapes].sort(() => 0.5 - Math.random());
  pieces.push(shuffled[0], shuffled[1]);

  const remaining = shapes.filter(shape => !pieces.includes(shape));
  pieces.push(remaining[Math.floor(Math.random() * remaining.length)]);
  return pieces;
}

function hasPossiblePlacement(shape) {
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (canPlaceShape(shape, row, col)) return true;
    }
  }
  return false;
}

function canPlaceShape(shape, row, col) {
  return shape.cells.every(([dx, dy]) => {
    const x = col + dx;
    const y = row + dy;
    return x >= 0 && y >= 0 && x < GRID_SIZE && y < GRID_SIZE && !board[y][x];
  });
}

function handleDragStart(event) {
  const index = event.currentTarget.dataset.index;
  event.dataTransfer.setData('text/plain', index);
  event.dataTransfer.effectAllowed = 'move';
}

function handleDragOver(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  event.currentTarget.classList.add('highlight');
}

function clearHighlights() {
  document.querySelectorAll('.grid-cell.highlight').forEach(cell => cell.classList.remove('highlight'));
}

function handleDrop(event) {
  event.preventDefault();
  clearHighlights();
  const target = event.currentTarget;
  const shapeIndex = parseInt(event.dataTransfer.getData('text/plain'), 10);
  if (Number.isNaN(shapeIndex)) return;

  const row = parseInt(target.dataset.row, 10);
  const col = parseInt(target.dataset.col, 10);
  const shape = currentPieces[shapeIndex];
  if (!shape) return;

  if (canPlaceShape(shape, row, col)) {
    placeShape(shape, row, col);
    playSound('snap');
    currentPieces.splice(shapeIndex, 1);
    if (currentPieces.length === 0) {
      currentPieces = selectLegalPieces();
      createPieceCards();
    } else {
      createPieceCards();
    }
    updateUI();
    if (checkGameOver()) {
      endGame();
    }
  } else {
    showMessage('That piece cannot fit there. Try another spot.', 'warning');
    playSound('error');
  }
}

function placeShape(shape, row, col) {
  shape.cells.forEach(([dx, dy]) => {
    board[row + dy][col + dx] = shape.color;
  });

  const cleared = collectClears();
  if (cleared.size) {
    clearCells(cleared);
    const scoreGain = cleared.size * 10;
    score += scoreGain;
    linesCleared += 1;
    showClearMessage(scoreGain, cleared.size);
    playSound('crunch');
  } else {
    showMessage('Piece placed! Keep snapping to clear rows.', 'success');
  }

  if (score > highScore) {
    highScore = score;
    saveHighScore();
    highScoreValue.textContent = highScore;
    launchConfetti();
    overlayMessage.textContent = 'You beat your record! Keep going for more snaps.';
  }
}

function collectClears() {
  const toClear = new Set();

  for (let row = 0; row < GRID_SIZE; row++) {
    const fullRow = board[row].every(cell => cell);
    if (fullRow) {
      for (let col = 0; col < GRID_SIZE; col++) {
        toClear.add(`${row},${col}`);
      }
    }
  }

  for (let col = 0; col < GRID_SIZE; col++) {
    let fullCol = true;
    for (let row = 0; row < GRID_SIZE; row++) {
      if (!board[row][col]) {
        fullCol = false;
        break;
      }
    }
    if (fullCol) {
      for (let row = 0; row < GRID_SIZE; row++) {
        toClear.add(`${row},${col}`);
      }
    }
  }

  return toClear;
}

function clearCells(cells) {
  cells.forEach(key => {
    const [row, col] = key.split(',').map(Number);
    board[row][col] = false;
  });
}

function showClearMessage(scoreGain, count) {
  let title = 'Cool!';
  if (count >= 20) title = 'Legendary!';
  else if (count >= 10) title = 'Epic!';
  showMessage(`${title} You cleared ${count} squares for +${scoreGain} points.`, 'success');
}

function checkGameOver() {
  if (isGameOver) return true;
  const hasLegal = currentPieces.some(shape => hasPossiblePlacement(shape));
  if (hasLegal) return false;

  const anyPlacementsExist = shapes.some(shape => hasPossiblePlacement(shape));
  return !anyPlacementsExist;
}

function endGame() {
  isGameOver = true;
  overlay.classList.remove('hidden');
  overlayScore.textContent = score;
  overlayHighScore.textContent = highScore;
  if (score >= highScore) {
    overlayMessage.textContent = 'You beat your record! Grand win effect unlocked.';
    launchConfetti();
  }
}

function resetGame() {
  score = 0;
  linesCleared = 0;
  isGameOver = false;
  showMessage('Welcome back! Drag a block into the grid and snap to begin.');
  createBoard();
  currentPieces = selectLegalPieces();
  createPieceCards();
  updateUI();
}

function handleButtonActions() {
  backButton.addEventListener('click', () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      showMessage('No previous page found, try resetting the game.', 'warning');
    }
  });

  resetButton.addEventListener('click', () => {
    resetGame();
    playSound('snap');
  });

  playAgainButton.addEventListener('click', () => {
    overlay.classList.add('hidden');
    resetGame();
  });
}

function launchConfetti() {
  confettiContainer.innerHTML = '';
  const colors = ['#ffe64e', '#ff6b6b', '#5b93ff', '#67e8f9', '#d946ef'];
  for (let i = 0; i < 40; i++) {
    const confetti = document.createElement('div');
    confetti.className = 'confetti';
    confetti.style.background = colors[Math.floor(Math.random() * colors.length)];
    confetti.style.left = `${Math.random() * 100}%`;
    confetti.style.top = `${Math.random() * 10}%`;
    confetti.style.transform = `rotate(${Math.random() * 360}deg)`;
    confetti.style.animationDuration = `${1.2 + Math.random() * 1}s`;
    confetti.style.animationDelay = `${Math.random() * 0.6}s`;
    confettiContainer.appendChild(confetti);
  }
}

function playSound(type) {
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.connect(gain);
  gain.connect(audioContext.destination);

  if (type === 'snap') {
    oscillator.type = 'triangle';
    oscillator.frequency.value = 700;
    gain.gain.value = 0.18;
    oscillator.frequency.setValueAtTime(700, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(240, audioContext.currentTime + 0.15);
  } else if (type === 'crunch') {
    oscillator.type = 'square';
    oscillator.frequency.value = 320;
    gain.gain.value = 0.22;
    oscillator.frequency.setValueAtTime(320, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(120, audioContext.currentTime + 0.18);
  } else {
    oscillator.type = 'sine';
    oscillator.frequency.value = 220;
    gain.gain.value = 0.12;
    oscillator.frequency.exponentialRampToValueAtTime(140, audioContext.currentTime + 0.2);
  }

  gain.gain.setValueAtTime(gain.gain.value, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.18);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.2);
}

function attachGlobalDragListeners() {
  document.addEventListener('dragend', clearHighlights);
  document.addEventListener('drop', clearHighlights);
}

window.addEventListener('DOMContentLoaded', () => {
  getHighScore();
  createBoard();
  currentPieces = selectLegalPieces();
  createPieceCards();
  updateUI();
  resetGame();
  handleButtonActions();
  attachGlobalDragListeners();
});
