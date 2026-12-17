/*!
 * TimeGrid Canvas
 * Module of TimeGrid - Independent Irregular Schedule Generator
 *
 * Copyright © 2026 Eddy David Catucuamba
 *
 * Original project created and developed by Eddy David Catucuamba.
 * See LICENSE for terms of use.
 */

// --- ALMACENAMIENTO PERSISTENTE ---
const STORAGE_KEYS = {
  SAVED_PARALLELS: 'tg_canvas_saved',
  ACTIVE_WORKSPACE: 'tg_canvas_workspace',
  THEME_MODE: 'horario_theme_mode',
  LEGACY_THEME: 'horario_theme',
  SAT: 'h_sat',
  START_H: 'tg_canvas_start_h',
  END_H: 'tg_canvas_end_h'
};

const memoryStorage = {};
function safeGetStorage(key, fallback = null) {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : (key in memoryStorage ? memoryStorage[key] : fallback);
  } catch (e) {
    return key in memoryStorage ? memoryStorage[key] : fallback;
  }
}
function safeSetStorage(key, value) {
  memoryStorage[key] = value;
  try {
    window.localStorage.setItem(key, value);
  } catch (e) {}
}

// Paleta exacta de TimeGrid Studio
const COLORS = [
  "#A8C7FA",
  "#E8B66D",
  "#81C995",
  "#FDE293",
  "#F28B82",
  "#78D9EC",
  "#E7A6D7",
  "#B7C98B",
  "#B39DDB",
  "#80CBC4"
];


// Ajustes globales (por defecto 7:00-8:00 a 18:00-19:00, extensible hasta 20:00)
let gSat = safeGetStorage(STORAGE_KEYS.SAT, 'false') === 'true';
let gStartH = parseInt(safeGetStorage(STORAGE_KEYS.START_H, '7'), 10) || 7;
let gEndH = parseInt(safeGetStorage(STORAGE_KEYS.END_H, '19'), 10) || 19;
if (gEndH > 20) gEndH = 20;
if (gStartH >= gEndH) gStartH = 7;

// Estado del lienzo activo
let activeParallelMeta = {
  level: '',
  course: ''
};
let parallelSubjects = [];
let activeBrushId = null;
let canvasCells = {};
let hasUnsavedChanges = false;
let editingExistingKey = null;
let clonedFromKey = null;

// Estado del Modo Consecutivo
let consecutiveModeActive = false;
let setupModalContext = 'normal';
let isGridAnimating = false;

// Pilas silenciosas Undo / Redo
let canvasUndoStack = [];
let canvasRedoStack = [];
let savedUndoStack = [];
let savedRedoStack = [];

let currentTool = 'brush';
let isDrawing = false;
let drawMode = 'paint';
let activeTab = 'canvas';
let pendingDeleteKey = null;
let pendingCloneSourceKey = null;
let importRedirectToSaved = false;

// Splash Screen idéntica a TimeGrid Studio
window.addEventListener('load', () => {
  const splash = document.getElementById('splashScreen');
  setTimeout(() => {
    if (splash) splash.style.opacity = '0';
    setTimeout(() => {
      if (splash) splash.style.display = 'none';
    }, 600);
  }, 1800);
});

// Cargar paralelos guardados
let savedParallels = {};
try {
  const rawSaved = safeGetStorage(STORAGE_KEYS.SAVED_PARALLELS, '{}');
  const parsedSaved = JSON.parse(rawSaved);
  if (parsedSaved && typeof parsedSaved === 'object' && !Array.isArray(parsedSaved)) {
    savedParallels = parsedSaved;
  }
} catch (e) {
  savedParallels = {};
}

function restoreWorkspaceFromStorage() {
  try {
    const rawWs = safeGetStorage(STORAGE_KEYS.ACTIVE_WORKSPACE, null);
    if (!rawWs) return false;
    const ws = JSON.parse(rawWs);
    if (ws && typeof ws === 'object') {
      if (ws.activeParallelMeta) {
        activeParallelMeta = {
          level: ws.activeParallelMeta.level || '',
          course: ws.activeParallelMeta.course || ''
        };
      }
      if (Array.isArray(ws.parallelSubjects)) parallelSubjects = ws.parallelSubjects;
      if (ws.canvasCells && typeof ws.canvasCells === 'object') canvasCells = ws.canvasCells;
      activeBrushId = ws.activeBrushId || (parallelSubjects[0]?.id ?? null);
      hasUnsavedChanges = Boolean(ws.hasUnsavedChanges);
      editingExistingKey = ws.editingExistingKey || null;
      clonedFromKey = ws.clonedFromKey || null;
      consecutiveModeActive = Boolean(ws.consecutiveModeActive);
      return true;
    }
  } catch (e) {}
  return false;
}

function persistWorkspace() {
  const payload = {
    activeParallelMeta,
    parallelSubjects,
    canvasCells,
    activeBrushId,
    hasUnsavedChanges,
    editingExistingKey,
    clonedFromKey,
    consecutiveModeActive
  };
  safeSetStorage(STORAGE_KEYS.ACTIVE_WORKSPACE, JSON.stringify(payload));
}

function resetActiveCanvasCompletely() {
  canvasCells = {};
  parallelSubjects = [];
  activeBrushId = null;
  activeParallelMeta = { level: '', course: '' };
  editingExistingKey = null;
  clonedFromKey = null;
  hasUnsavedChanges = false;
  consecutiveModeActive = false;
  canvasUndoStack = [];
  canvasRedoStack = [];
}

// --- TEMA SINCRONIZADO CON TIMEGRID STUDIO (AUTOMÁTICO / OSCURO / CLARO) ---
let themeMode = safeGetStorage(STORAGE_KEYS.THEME_MODE, 'auto');
const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  let resolvedTheme = themeMode;
  if (themeMode === 'auto') {
    resolvedTheme = systemDarkQuery.matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', resolvedTheme);
  safeSetStorage(STORAGE_KEYS.LEGACY_THEME, resolvedTheme);

  const btn = document.getElementById('themeBtn');
  if (!btn) return;
  if (themeMode === 'auto') {
    btn.textContent = '🅰️';
    btn.title = 'Tema: Automático (clic para Oscuro)';
  } else if (themeMode === 'dark') {
    btn.textContent = '🌙';
    btn.title = 'Tema: Oscuro (clic para Claro)';
  } else {
    btn.textContent = '☀️';
    btn.title = 'Tema: Claro (clic para Automático)';
  }
}

function cycleThemeMode() {
  if (themeMode === 'auto') themeMode = 'dark';
  else if (themeMode === 'dark') themeMode = 'light';
  else themeMode = 'auto';

  safeSetStorage(STORAGE_KEYS.THEME_MODE, themeMode);
  applyTheme();
}

systemDarkQuery.addEventListener('change', () => {
  if (themeMode === 'auto') applyTheme();
});
applyTheme();

window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEYS.THEME_MODE) {
    themeMode = e.newValue || 'auto';
    applyTheme();
  }
});

function showToast(msg) {
  const container = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0';
    setTimeout(() => t.remove(), 300);
  }, 3000);
}

// --- ANIMACIÓN TRANSITIVA EXCLUSIVA DE LA TABLA LIENZO (#paintGrid) ---
function animateGridTableTransition(onSwapContentCallback) {
  const grid = document.getElementById('paintGrid');
  const wrapper = document.getElementById('gridScrollWrapper');

  if (!grid || !wrapper || isGridAnimating) {
    if (typeof onSwapContentCallback === 'function') onSwapContentCallback();
    return;
  }

  isGridAnimating = true;
  wrapper.classList.add('is-transitioning');
  grid.classList.remove('grid-slide-in', 'grid-slide-in-prep');
  grid.classList.add('grid-slide-out');

  setTimeout(() => {
    if (typeof onSwapContentCallback === 'function') onSwapContentCallback();

    grid.classList.remove('grid-slide-out');
    grid.classList.add('grid-slide-in-prep');

    void grid.offsetWidth;

    requestAnimationFrame(() => {
      grid.classList.remove('grid-slide-in-prep');
      grid.classList.add('grid-slide-in');

      setTimeout(() => {
        grid.classList.remove('grid-slide-in');
        wrapper.classList.remove('is-transitioning');
        isGridAnimating = false;
      }, 290);
    });
  }, 165);
}

// --- MODO CONSECUTIVO INSTANTÁNEO ---
function getNextConsecutiveCourse(levelStr, currentCourseStr) {
  const curNum = extractNumber(currentCourseStr);
  const baseNext = curNum < 999 ? curNum + 1 : 1;
  const existingNums = new Set(
    Object.values(savedParallels)
      .filter(p => p.level === levelStr)
      .map(p => extractNumber(p.course))
  );
  let candidate = baseNext;
  while (existingNums.has(candidate)) {
    candidate++;
  }
  return `P-${candidate}`;
}

function updateConsecutiveHeaderUI() {
  const group = document.getElementById('consecutiveControlGroup');
  const btnMain = document.getElementById('btnConsecutiveMain');
  const pillBadge = document.getElementById('consecutivePillBadge');

  if (consecutiveModeActive && activeParallelMeta.level && activeParallelMeta.course) {
    const nextCourse = getNextConsecutiveCourse(activeParallelMeta.level, activeParallelMeta.course);
    group.classList.add('active-mode');
    btnMain.innerHTML = `⏭️ Siguiente paralelo (${nextCourse}) →`;
    pillBadge.classList.add('visible');
  } else {
    group.classList.remove('active-mode');
    btnMain.innerHTML = `🔁 Modo Consecutivo`;
    pillBadge.classList.remove('visible');
  }
}

function renderDockFooter() {
  const footer = document.getElementById('dockSaveFooter');
  if (!footer) return;

  if (!consecutiveModeActive) {
    footer.innerHTML = `
      <button type="button" class="btn primary btn-save-parallel" onclick="handleSaveParallelClick()">
        💾 Guardar Paralelo
      </button>
    `;
    return;
  }

  const sameSemParallels = Object.values(savedParallels)
    .filter(p => p.level === activeParallelMeta.level)
    .map(p => p.course)
    .sort((a, b) => extractNumber(a) - extractNumber(b));

  const pillsHtml = sameSemParallels
    .filter(c => c !== activeParallelMeta.course)
    .map(c => `<span class="csb-pill">${escapeHtml(c)} ✓</span>`)
    .join('');

  footer.innerHTML = `
    <div class="consecutive-series-box">
      <div class="csb-head">
        <span>${escapeHtml(activeParallelMeta.level || 'Serie')}</span>
        <span>Auto-guardado</span>
      </div>
      <div class="csb-pills">
        ${pillsHtml}
        <span class="csb-pill current">${escapeHtml(activeParallelMeta.course || 'P-#')} • Pintando</span>
      </div>
      <div class="csb-hint">Pulsa <strong>Siguiente paralelo</strong> arriba para guardar y pasar directo al siguiente lienzo.</div>
    </div>
  `;
}

function handleConsecutiveHeaderClick() {
  if (isGridAnimating) return;

  if (!consecutiveModeActive) {
    if (parallelSubjects.length > 0 && activeParallelMeta.level && activeParallelMeta.course) {
      consecutiveModeActive = true;
      clonedFromKey = null;
      persistWorkspace();
      refreshAllCanvasUI();
      showToast(`🔁 Modo Consecutivo activado en ${activeParallelMeta.level} • ${activeParallelMeta.course}`);
      return;
    }

    switchTab('canvas');
    openSetupModal('consecutive_init');
    return;
  }

  const currentLevel = activeParallelMeta.level;
  const currentCourse = activeParallelMeta.course;
  const compiledSubjects = compileCurrentCanvasSubjects(currentLevel, currentCourse);

  if (compiledSubjects.length === 0) {
    alert(`⚠️ Pinta al menos una hora en ${currentLevel} • ${currentCourse} antes de avanzar (o pulsa "✓ Finalizar" para salir).`);
    return;
  }

  const key = `${currentLevel}:::${currentCourse}`;
  pushSavedUndo();
  savedParallels[key] = {
    level: currentLevel,
    course: currentCourse,
    subjects: compiledSubjects
  };
  persistSaved();

  const nextCourse = getNextConsecutiveCourse(currentLevel, currentCourse);

  animateGridTableTransition(() => {
    activeParallelMeta.course = nextCourse;
    canvasCells = {};
    canvasUndoStack = [];
    canvasRedoStack = [];
    editingExistingKey = null;
    clonedFromKey = null;
    hasUnsavedChanges = false;

    parallelSubjects = parallelSubjects.map((s, idx) => ({
      ...s,
      id: 'b_seq_' + idx + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)
    }));
    activeBrushId = parallelSubjects[0]?.id || null;

    persistWorkspace();
    refreshAllCanvasUI();
  });

  showToast(`✅ ${currentCourse} guardado → Pintando ${currentLevel} • ${nextCourse}`);
}

function exitConsecutiveMode(saveCurrentIfPainted = false) {
  let savedMsg = '';
  if (saveCurrentIfPainted && activeParallelMeta.level && activeParallelMeta.course) {
    const compiled = compileCurrentCanvasSubjects(activeParallelMeta.level, activeParallelMeta.course);
    if (compiled.length > 0) {
      const key = `${activeParallelMeta.level}:::${activeParallelMeta.course}`;
      pushSavedUndo();
      savedParallels[key] = {
        level: activeParallelMeta.level,
        course: activeParallelMeta.course,
        subjects: compiled
      };
      editingExistingKey = key;
      clonedFromKey = null;
      hasUnsavedChanges = false;
      persistSaved();
      savedMsg = ` (${activeParallelMeta.course} guardado)`;
    }
  }

  consecutiveModeActive = false;
  persistWorkspace();
  refreshAllCanvasUI();
  showToast(`🏁 Modo Consecutivo finalizado${savedMsg}`);
}

// --- PANTALLA DE BIENVENIDA ---
function openWelcomeScreen() {
  document.getElementById('welcomeEditSuboptions').classList.remove('open');
  document.getElementById('btnWelcomeEdit').classList.remove('selected-branch');

  const count = Object.keys(savedParallels).length;
  const subDesc = document.getElementById('freeModeSubDesc');
  if (count > 0) {
    subDesc.textContent = `Memoria guardada (${count} ${count === 1 ? 'paralelo' : 'paralelos'})`;
  } else {
    subDesc.textContent = 'Empezar libremente';
  }

  document.getElementById('welcomeOverlay').classList.add('show');
}

function handleWelcomeStartConsecutive() {
  resetActiveCanvasCompletely();
  consecutiveModeActive = true;
  document.getElementById('welcomeOverlay').classList.remove('show');
  switchTab('canvas');
  openSetupModal('consecutive_init');
}

function toggleWelcomeEditOptions() {
  const sub = document.getElementById('welcomeEditSuboptions');
  const btn = document.getElementById('btnWelcomeEdit');
  const isOpen = sub.classList.toggle('open');
  btn.classList.toggle('selected-branch', isOpen);
}

function handleWelcomeImport() {
  consecutiveModeActive = false;
  importRedirectToSaved = true;
  document.getElementById('importJsonInput').click();
}

function handleWelcomeFreeMode() {
  consecutiveModeActive = false;
  persistWorkspace();
  document.getElementById('welcomeOverlay').classList.remove('show');
  refreshAllCanvasUI();
  switchTab('canvas');
}

// --- AJUSTES GLOBALES (7:00-8:00 a 18:00-19:00 por defecto, máximo 20:00) ---
function initSettingsSelects() {
  const startSel = document.getElementById('setStartH');
  const endSel = document.getElementById('setEndH');
  let sHtml = '';
  for (let i = 6; i <= 17; i++) sHtml += `<option value="${i}">${i}:00</option>`;
  let eHtml = '';
  for (let i = 10; i <= 20; i++) eHtml += `<option value="${i}">${i}:00</option>`;
  startSel.innerHTML = sHtml;
  endSel.innerHTML = eHtml;
}
initSettingsSelects();

function openSettings() {
  document.getElementById('setSat').checked = gSat;
  document.getElementById('setStartH').value = gStartH;
  document.getElementById('setEndH').value = Math.min(20, gEndH);
  document.getElementById('settingsOverlay').classList.add('show');
}

function closeSettings() {
  document.getElementById('settingsOverlay').classList.remove('show');
}

function saveSettings() {
  const s = parseInt(document.getElementById('setStartH').value, 10);
  const e = Math.min(20, parseInt(document.getElementById('setEndH').value, 10));
  if (s >= e) {
    alert('⚠️ La hora de inicio debe ser menor a la hora de fin.');
    return;
  }
  gSat = document.getElementById('setSat').checked;
  gStartH = s;
  gEndH = e;

  safeSetStorage(STORAGE_KEYS.SAT, String(gSat));
  safeSetStorage(STORAGE_KEYS.START_H, String(gStartH));
  safeSetStorage(STORAGE_KEYS.END_H, String(gEndH));

  closeSettings();
  buildGridStructure();
  showToast('⚙️ Ajustes globales aplicados');
}

// --- MINI POP-UP DE CONFIRMACIÓN DE BORRADO ---
function openConfirmDeleteModal(key) {
  pendingDeleteKey = key;
  const titleEl = document.getElementById('confirmDeleteTitle');
  const descEl = document.getElementById('confirmDeleteDesc');

  if (key === '__ALL__') {
    titleEl.textContent = '¿Vaciar base de datos?';
    descEl.textContent = 'Se eliminarán todos los paralelos guardados. Podrás revertirlo con Ctrl + Z.';
  } else {
    const p = savedParallels[key];
    if (!p) return;
    titleEl.textContent = '¿Eliminar paralelo?';
    descEl.textContent = `Se eliminará ${p.level} • ${p.course} de tus paralelos guardados.`;
  }

  document.getElementById('confirmDeleteOverlay').classList.add('show');
}

function closeConfirmDeleteModal() {
  pendingDeleteKey = null;
  document.getElementById('confirmDeleteOverlay').classList.remove('show');
}

document.getElementById('btnConfirmDeleteAction').addEventListener('click', () => {
  if (!pendingDeleteKey) return;

  pushSavedUndo();

  if (pendingDeleteKey === '__ALL__') {
    savedParallels = {};
    resetActiveCanvasCompletely();
    closeSettings();
  } else {
    const activeKey = `${activeParallelMeta.level}:::${activeParallelMeta.course}`;
    const isViewingDeleted = (editingExistingKey === pendingDeleteKey) || (activeKey === pendingDeleteKey);

    delete savedParallels[pendingDeleteKey];
    if (clonedFromKey === pendingDeleteKey) clonedFromKey = null;

    if (isViewingDeleted) {
      if (Object.keys(savedParallels).length === 0) {
        resetActiveCanvasCompletely();
      } else {
        canvasCells = {};
        canvasUndoStack = [];
        canvasRedoStack = [];
        editingExistingKey = null;
        clonedFromKey = null;
        hasUnsavedChanges = false;
        activeParallelMeta.course = '';
      }
    }
  }

  closeConfirmDeleteModal();
  persistSaved();
  persistWorkspace();
  refreshAllCanvasUI();
});

// --- CONTROL Z / CONTROL Y SILENCIOSOS ---
function pushCanvasUndo() {
  canvasUndoStack.push(JSON.stringify(canvasCells));
  if (canvasUndoStack.length > 40) canvasUndoStack.shift();
  canvasRedoStack = [];
}

function undoCanvas() {
  if (canvasUndoStack.length === 0) return;
  canvasRedoStack.push(JSON.stringify(canvasCells));
  canvasCells = JSON.parse(canvasUndoStack.pop());
  markUnsaved();
  renderMergedBlocks();
  renderBrushPalette();
}

function redoCanvas() {
  if (canvasRedoStack.length === 0) return;
  canvasUndoStack.push(JSON.stringify(canvasCells));
  canvasCells = JSON.parse(canvasRedoStack.pop());
  markUnsaved();
  renderMergedBlocks();
  renderBrushPalette();
}

function pushSavedUndo() {
  savedUndoStack.push(JSON.stringify(savedParallels));
  if (savedUndoStack.length > 30) savedUndoStack.shift();
  savedRedoStack = [];
}

function undoSaved() {
  if (savedUndoStack.length === 0) return;
  savedRedoStack.push(JSON.stringify(savedParallels));
  savedParallels = JSON.parse(savedUndoStack.pop());
  persistSaved();
  refreshAllCanvasUI();
}

function redoSaved() {
  if (savedRedoStack.length === 0) return;
  savedUndoStack.push(JSON.stringify(savedParallels));
  savedParallels = JSON.parse(savedRedoStack.pop());
  persistSaved();
  refreshAllCanvasUI();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && document.getElementById('setupOverlay').classList.contains('show')) {
    e.preventDefault();
    confirmSetupAndOpenCanvas();
    return;
  }

  if (e.key === 'Enter' && document.getElementById('cloneOverlay').classList.contains('show')) {
    e.preventDefault();
    confirmCloneParallel();
    return;
  }

  if (e.key === 'Escape') {
    if (document.getElementById('confirmDeleteOverlay').classList.contains('show')) {
      closeConfirmDeleteModal();
      return;
    }
    if (document.getElementById('cloneOverlay').classList.contains('show')) {
      closeCloneModal();
      return;
    }
    if (document.getElementById('saveConflictOverlay').classList.contains('show')) {
      closeSaveConflictModal();
      return;
    }
    if (document.getElementById('settingsOverlay').classList.contains('show')) {
      closeSettings();
      return;
    }
  }

  const activeTag = document.activeElement ? document.activeElement.tagName : '';
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

  const anyModalOpen =
    document.getElementById('welcomeOverlay').classList.contains('show') ||
    document.getElementById('setupOverlay').classList.contains('show') ||
    document.getElementById('settingsOverlay').classList.contains('show') ||
    document.getElementById('confirmDeleteOverlay').classList.contains('show') ||
    document.getElementById('cloneOverlay').classList.contains('show') ||
    document.getElementById('saveConflictOverlay').classList.contains('show');
  if (anyModalOpen) return;

  const isCtrlOrCmd = e.ctrlKey || e.metaKey;
  if (!isCtrlOrCmd) return;

  const key = e.key.toLowerCase();

  if (key === 'z' && !e.shiftKey) {
    e.preventDefault();
    if (activeTab === 'canvas') undoCanvas();
    else if (activeTab === 'saved') undoSaved();
  } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
    e.preventDefault();
    if (activeTab === 'canvas') redoCanvas();
    else if (activeTab === 'saved') redoSaved();
  }
});

function markUnsaved() {
  hasUnsavedChanges = true;
  persistWorkspace();
  updateSavedBadgeIndicator();
}

function updateSavedBadgeIndicator() {
  const badge = document.getElementById('savedStatusBadge');
  const cloneBadge = document.getElementById('clonedPillBadge');

  if (cloneBadge) {
    cloneBadge.classList.toggle('visible', Boolean(clonedFromKey));
  }

  if (!activeParallelMeta.level || !activeParallelMeta.course) {
    badge.classList.remove('visible');
    return;
  }

  const key = `${activeParallelMeta.level}:::${activeParallelMeta.course}`;
  if (clonedFromKey) {
    badge.classList.remove('visible');
    return;
  }

  if (savedParallels[key] && !hasUnsavedChanges) {
    badge.textContent = 'Guardado ✓';
    badge.style.background = 'var(--success-bg)';
    badge.style.color = 'var(--success)';
    badge.classList.add('visible');
  } else if (savedParallels[key] && hasUnsavedChanges) {
    badge.textContent = 'Sin guardar •';
    badge.style.background = 'var(--danger-bg)';
    badge.style.color = 'var(--danger)';
    badge.classList.add('visible');
  } else {
    badge.classList.remove('visible');
  }
}

// --- MODAL DE CONFIGURACIÓN DE PARALELO Y MATERIAS ---
function getNextAvailableColor(usedSet) {
  for (const c of COLORS) {
    if (!usedSet.has(c)) return c;
  }
  return COLORS[usedSet.size % COLORS.length];
}

function openSetupModal(context = 'normal') {
  setupModalContext = context;

  const titleEl = document.getElementById('setupModalTitle');
  const closeBtn = document.getElementById('btnCloseSetup');
  const bannerEl = document.getElementById('consecutiveBannerNote');
  const confirmBtn = document.getElementById('btnConfirmSetup');

  bannerEl.classList.remove('show');

  if (context === 'consecutive_init') {
    titleEl.innerHTML = `Iniciar Serie <span class="modal-mode-tag">Modo Consecutivo</span>`;
    closeBtn.textContent = '← Volver';
    bannerEl.classList.add('show');
    confirmBtn.textContent = 'Comenzar serie →';
  } else if (context === 'edit_canvas') {
    titleEl.textContent = 'Configurar Paralelo y Materias';
    closeBtn.textContent = '✕ Volver al lienzo';
    confirmBtn.textContent = 'Guardar y volver al lienzo →';
  } else {
    titleEl.textContent = 'Configurar Paralelo';
    closeBtn.textContent = '← Inicio';
    confirmBtn.textContent = 'Guardar y pasar al lienzo →';
  }

  const semInput = document.getElementById('setupSem');
  const courseInput = document.getElementById('setupCourse');

  semInput.value = activeParallelMeta.level ? activeParallelMeta.level.replace(/\D/g, '') : '';
  courseInput.value = activeParallelMeta.course ? activeParallelMeta.course.replace(/^P-/i, '') : '';

  const listEl = document.getElementById('subjSetupList');
  listEl.innerHTML = '';

  if (parallelSubjects.length > 0) {
    parallelSubjects.forEach(s => {
      addSetupSubjectRow(s.name, s.color, s.note, s.id);
    });
  } else {
    addSetupSubjectRow('', COLORS[0], '');
    addSetupSubjectRow('', COLORS[1], '');
  }

  document.getElementById('setupOverlay').classList.add('show');
  setTimeout(() => {
    if (!semInput.value) semInput.focus();
    else if (!courseInput.value) courseInput.focus();
  }, 40);
}

function handleSetupBackOrClose() {
  document.getElementById('setupOverlay').classList.remove('show');

  if (setupModalContext === 'consecutive_init') {
    consecutiveModeActive = false;
    persistWorkspace();
    refreshAllCanvasUI();
  } else if (setupModalContext === 'normal') {
    openWelcomeScreen();
  }
}

function addSetupSubjectRow(name = '', color = null, note = '', existingId = null) {
  const listEl = document.getElementById('subjSetupList');
  const usedColors = new Set(Array.from(listEl.querySelectorAll('.color-picker-btn')).map(b => b.dataset.color));
  const chosenColor = color || getNextAvailableColor(usedColors);
  const rowId = existingId || ('b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));

  const row = document.createElement('div');
  row.className = 'subj-setup-row animate-fade';
  row.dataset.id = rowId;

  const paletteDots = COLORS.map(c => `
    <div class="pop-dot ${c === chosenColor ? 'selected' : ''}"
         style="background:${c}"
         onclick="pickRowColor(this, '${c}')"></div>
  `).join('');

  row.innerHTML = `
    <button type="button" class="color-picker-btn" data-color="${chosenColor}" style="background:${chosenColor};" onclick="toggleRowPalette(this)" title="Cambiar color">🎨</button>
    <div class="color-popover">${paletteDots}</div>
    <input type="text" class="row-input inp-subj-name" list="knownSubjectsList" value="${escapeHtml(name)}" placeholder="Nombre de la materia...">
    <input type="text" class="row-input note-col inp-subj-note" value="${escapeHtml(note)}" placeholder="Docente / Aula (Opc.)">
    <button type="button" class="rm-btn" onclick="this.closest('.subj-setup-row').remove()" title="Quitar materia">✕</button>
  `;

  listEl.appendChild(row);
}

function toggleRowPalette(btn) {
  const popover = btn.nextElementSibling;
  const wasOpen = popover.classList.contains('open');
  document.querySelectorAll('.color-popover.open').forEach(p => p.classList.remove('open'));
  if (!wasOpen) popover.classList.add('open');
}

function pickRowColor(dotEl, hexColor) {
  const popover = dotEl.closest('.color-popover');
  const btn = popover.previousElementSibling;
  btn.style.background = hexColor;
  btn.dataset.color = hexColor;
  popover.querySelectorAll('.pop-dot').forEach(d => d.classList.remove('selected'));
  dotEl.classList.add('selected');
  popover.classList.remove('open');
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.color-picker-btn') && !e.target.closest('.color-popover')) {
    document.querySelectorAll('.color-popover.open').forEach(p => p.classList.remove('open'));
  }
});

function confirmSetupAndOpenCanvas() {
  const semNum = String(document.getElementById('setupSem').value || '').trim();
  const courseNum = String(document.getElementById('setupCourse').value || '').trim().replace(/^P-/i, '');

  if (!semNum || !courseNum) {
    alert('⚠️ Ingresa el número de Semestre y el Paralelo.');
    return;
  }

  const candidateLevel = `Semestre ${semNum}`;
  const candidateCourse = `P-${courseNum}`;
  const candidateKey = `${candidateLevel}:::${candidateCourse}`;

  if (clonedFromKey && (candidateKey === clonedFromKey || savedParallels[candidateKey])) {
    alert(`⚠️ Este lienzo proviene de una copia (${clonedFromKey.replace(':::', ' • ')}). No puedes usar el nombre de un paralelo ya guardado; asigna un número distinto.`);
    document.getElementById('setupCourse').focus();
    return;
  }

  const rows = document.querySelectorAll('#subjSetupList .subj-setup-row');
  const parsedSubjects = [];
  const seenNames = new Set();

  for (const row of rows) {
    const name = String(row.querySelector('.inp-subj-name').value || '').trim();
    const note = String(row.querySelector('.inp-subj-note').value || '').trim();
    const color = row.querySelector('.color-picker-btn').dataset.color || COLORS[0];
    const id = row.dataset.id;

    if (!name) continue;
    const lower = name.toLowerCase();
    if (seenNames.has(lower)) {
      alert(`⚠️ La materia "${name}" está repetida en este mismo paralelo.`);
      return;
    }
    seenNames.add(lower);
    parsedSubjects.push({ id, name, color, note });
  }

  if (parsedSubjects.length === 0) {
    alert('⚠️ Agrega al menos una materia con nombre.');
    return;
  }

  activeParallelMeta = {
    level: candidateLevel,
    course: candidateCourse
  };

  parallelSubjects = parsedSubjects;

  const validIds = new Set(parallelSubjects.map(s => s.id));
  Object.keys(canvasCells).forEach(cellKey => {
    if (!validIds.has(canvasCells[cellKey])) delete canvasCells[cellKey];
  });

  if (!activeBrushId || !validIds.has(activeBrushId)) {
    activeBrushId = parallelSubjects[0].id;
  }

  if (setupModalContext === 'consecutive_init') {
    consecutiveModeActive = true;
  }

  markUnsaved();
  document.getElementById('setupOverlay').classList.remove('show');
  refreshAllCanvasUI();
  switchTab('canvas');
}

// --- MOTOR DE PINTADO ---
function getActiveDays() {
  return gSat
    ? ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO']
    : ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES'];
}

function selectBrush(brushId) {
  activeBrushId = brushId;
  setTool('brush');
  persistWorkspace();
  renderBrushPalette();
}

function setTool(tool) {
  currentTool = tool;
  isDrawing = false;

  const btnBrush = document.getElementById('toolBrush');
  const btnEye = document.getElementById('toolEyedropper');
  const btnEraser = document.getElementById('toolEraser');
  const grid = document.getElementById('paintGrid');
  const hint = document.getElementById('toolHintText');

  btnBrush.classList.toggle('active', tool === 'brush');
  btnEye.classList.toggle('active', tool === 'eyedropper');
  btnEraser.classList.toggle('eraser-active', tool === 'eraser');

  grid.classList.remove('mode-brush', 'mode-eraser', 'mode-eyedropper');
  grid.classList.add(`mode-${tool}`);

  if (tool === 'brush') {
    hint.textContent = 'Clic para pintar/borrar • Arrastra para bloques largos • Ctrl+Z / Ctrl+Y';
  } else if (tool === 'eraser') {
    hint.textContent = 'Borrador activo: Clic o arrastra sobre cualquier bloque para borrarlo';
  } else if (tool === 'eyedropper') {
    hint.textContent = 'Cuentagotas activo: Haz clic sobre un bloque pintado para capturar su materia';
  }

  renderBrushPalette();
}

function stopDrawing() {
  isDrawing = false;
}

window.addEventListener('pointerup', stopDrawing);
window.addEventListener('mouseup', stopDrawing);
window.addEventListener('pointercancel', stopDrawing);
window.addEventListener('blur', stopDrawing);
document.addEventListener('mouseleave', stopDrawing);

const paintGridEl = document.getElementById('paintGrid');

paintGridEl.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

paintGridEl.addEventListener('pointerdown', (e) => {
  const cell = e.target.closest('.paint-cell');
  if (!cell) return;
  e.preventDefault();

  const day = cell.dataset.day;
  const hour = Number(cell.dataset.hour);
  const key = `${day}-${hour}`;

  if (currentTool === 'eyedropper') {
    const targetId = canvasCells[key];
    if (targetId) {
      selectBrush(targetId);
    }
    return;
  }

  if (e.button === 2) {
    if (canvasCells[key]) {
      pushCanvasUndo();
      isDrawing = true;
      drawMode = 'erase';
      delete canvasCells[key];
      markUnsaved();
      renderMergedBlocks();
      renderBrushPalette();
    }
    return;
  }

  if (e.button !== 0) return;

  if (currentTool === 'eraser') {
    pushCanvasUndo();
    isDrawing = true;
    drawMode = 'erase';
    if (canvasCells[key]) {
      delete canvasCells[key];
      markUnsaved();
      renderMergedBlocks();
      renderBrushPalette();
    }
    return;
  }

  if (!activeBrushId) {
    showToast('Agrega o selecciona una materia primero');
    return;
  }

  pushCanvasUndo();
  isDrawing = true;

  if (canvasCells[key] === activeBrushId) {
    drawMode = 'erase';
    delete canvasCells[key];
  } else {
    drawMode = 'paint';
    canvasCells[key] = activeBrushId;
  }

  markUnsaved();
  renderMergedBlocks();
  renderBrushPalette();
});

paintGridEl.addEventListener('pointermove', (e) => {
  if (!isDrawing) return;

  if (typeof e.buttons === 'number' && e.buttons === 0) {
    isDrawing = false;
    return;
  }

  const el = document.elementFromPoint(e.clientX, e.clientY);
  const cell = el ? el.closest('.paint-cell') : null;
  if (!cell) return;

  const day = cell.dataset.day;
  const hour = Number(cell.dataset.hour);
  const key = `${day}-${hour}`;

  if (drawMode === 'erase') {
    if (canvasCells[key]) {
      delete canvasCells[key];
      markUnsaved();
      renderMergedBlocks();
      renderBrushPalette();
    }
  } else if (drawMode === 'paint' && activeBrushId) {
    if (canvasCells[key] !== activeBrushId) {
      canvasCells[key] = activeBrushId;
      markUnsaved();
      renderMergedBlocks();
      renderBrushPalette();
    }
  }
});

function buildGridStructure() {
  const days = getActiveDays();
  const grid = document.getElementById('paintGrid');
  grid.style.gridTemplateColumns = `60px repeat(${days.length}, 1fr)`;

  let html = `<div class="grid-head hour-col"></div>`;
  days.forEach(d => {
    html += `<div class="grid-head">${d} <div class="day-hours-badge" id="dayHours_${d}">0h</div></div>`;
  });

  html += `<div class="hour-col-body">`;
  for (let h = gStartH; h < gEndH; h++) {
    html += `<div class="hour-cell">${h}:00<br>-<br>${h + 1}:00</div>`;
  }
  html += `</div>`;

  days.forEach(day => {
    html += `<div class="day-column" data-col-day="${day}">`;
    for (let h = gStartH; h < gEndH; h++) {
      html += `<div class="paint-cell" data-day="${day}" data-hour="${h}"></div>`;
    }
    html += `<div class="blocks-layer" data-layer-day="${day}"></div>`;
    html += `</div>`;
  });

  grid.innerHTML = html;
  renderMergedBlocks();
}

function renderMergedBlocks() {
  const subjMap = {};
  parallelSubjects.forEach(s => { subjMap[s.id] = s; });

  const courseLabel = activeParallelMeta.course || 'P-#';
  const ROW_HEIGHT = 52;

  document.querySelectorAll('.blocks-layer').forEach(layer => {
    const day = layer.dataset.layerDay;
    const intervals = compileDayIntervals(day);
    let blocksHtml = '';
    let totalDayHours = 0;

    intervals.forEach(iv => {
      const s = subjMap[iv.brushId];
      if (!s) return;

      totalDayHours += (iv.end - iv.start);

      if (iv.end <= gStartH || iv.start >= gEndH) return;

      const st = Math.max(iv.start, gStartH);
      const en = Math.min(iv.end, gEndH);
      const top = (st - gStartH) * ROW_HEIGHT + 2;
      const height = (en - st) * ROW_HEIGHT - 4;

      blocksHtml += `
        <div class="block" style="top:${top}px; height:${height}px; background:${s.color};">
          <div class="block-name">${escapeHtml(s.name)}</div>
          <div class="block-detail">${escapeHtml(courseLabel)} | ${iv.start}:00–${iv.end}:00</div>
          ${s.note ? `<div class="block-note">${escapeHtml(s.note)}</div>` : ''}
        </div>
      `;
    });

    layer.innerHTML = blocksHtml;

    const badge = document.getElementById(`dayHours_${day}`);
    if (badge) badge.textContent = `${totalDayHours}h`;
  });
}

function refreshAllCanvasUI() {
  const pillEl = document.getElementById('activeParallelPill');
  const lblEl = document.getElementById('lblActiveParallel');

  if (activeParallelMeta.level && activeParallelMeta.course) {
    lblEl.textContent = `${activeParallelMeta.level} • ${activeParallelMeta.course}`;
    pillEl.classList.remove('unassigned');
  } else if (activeParallelMeta.level) {
    lblEl.textContent = `${activeParallelMeta.level} • P-#`;
    pillEl.classList.add('unassigned');
  } else {
    lblEl.textContent = 'Semestre # • P-#';
    pillEl.classList.add('unassigned');
  }

  updateConsecutiveHeaderUI();
  updateSavedBadgeIndicator();
  renderBrushPalette();
  renderDockFooter();

  if (!document.querySelector('.paint-cell')) {
    buildGridStructure();
  } else {
    renderMergedBlocks();
  }
}

function renderBrushPalette() {
  const container = document.getElementById('brushPaletteList');
  if (parallelSubjects.length === 0) {
    container.innerHTML = `
      <div class="empty-brushes-box animate-fade">
        <div style="font-size:0.85rem; color:var(--muted); line-height:1.45;">
          Sin materias configuradas aún.
        </div>
        <button type="button" class="btn primary compact-btn" onclick="openSetupModal('edit_canvas')">+ Agregar materias</button>
      </div>
    `;
    return;
  }

  container.innerHTML = parallelSubjects.map(subj => {
    const hrs = Object.values(canvasCells).filter(id => id === subj.id).length;
    const isActive = subj.id === activeBrushId && currentTool === 'brush';
    return `
      <div class="brush-select-card ${isActive ? 'active' : ''}" onclick="selectBrush('${subj.id}')">
        <div class="bsc-swatch" style="background:${subj.color};"></div>
        <div class="bsc-info">
          <div class="bsc-name">${escapeHtml(subj.name)}</div>
          <div class="bsc-note">${escapeHtml(subj.note || 'Sin nota')}</div>
        </div>
        <div class="bsc-badge">${hrs}h</div>
      </div>
    `;
  }).join('');
}

function compileDayIntervals(day) {
  const intervals = [];
  let current = null;
  for (let h = 6; h < 20; h++) {
    const brushId = canvasCells[`${day}-${h}`];
    if (brushId) {
      if (current && current.brushId === brushId && current.end === h) {
        current.end = h + 1;
      } else {
        if (current) intervals.push(current);
        current = { day, start: h, end: h + 1, brushId };
      }
    } else {
      if (current) { intervals.push(current); current = null; }
    }
  }
  if (current) intervals.push(current);
  return intervals;
}

function clearGridCells() {
  if (Object.keys(canvasCells).length === 0) return;
  pushCanvasUndo();
  canvasCells = {};
  markUnsaved();
  renderMergedBlocks();
  renderBrushPalette();
}

function suggestNextParallelNumber(levelStr) {
  const existingNums = new Set(
    Object.values(savedParallels)
      .filter(p => p.level === levelStr)
      .map(p => extractNumber(p.course))
      .filter(n => n < 999)
  );
  const curNum = extractNumber(activeParallelMeta.course);
  if (curNum < 999) existingNums.add(curNum);

  let candidate = 1;
  while (existingNums.has(candidate)) {
    candidate++;
  }
  return candidate;
}

function startNewParallel() {
  consecutiveModeActive = false;
  clonedFromKey = null;
  canvasCells = {};
  canvasUndoStack = [];
  canvasRedoStack = [];
  hasUnsavedChanges = false;
  editingExistingKey = null;
  activeParallelMeta.course = '';
  persistWorkspace();
  refreshAllCanvasUI();
  switchTab('canvas');
  openSetupModal('edit_canvas');
}

// --- CLONAR DESDE PARALELO ---
function initiateCloneFromSaved(val) {
  if (!val || !savedParallels[val]) return;
  pendingCloneSourceKey = val;
  document.getElementById('cloneSelect').value = '';

  const source = savedParallels[val];
  const semNum = source.level.replace(/\D/g, '') || '';
  const suggestedCourseNum = suggestNextParallelNumber(source.level);

  document.getElementById('cloneSourceDesc').innerHTML =
    `Plantilla base: <strong>${escapeHtml(source.level)} • ${escapeHtml(source.course)}</strong>.<br>Asigna un paralelo nuevo (ej. <strong>P-${suggestedCourseNum}</strong>); no se permite guardar sobre el original.`;
  document.getElementById('cloneTargetSem').value = semNum;
  document.getElementById('cloneTargetCourse').value = '';

  document.getElementById('cloneOverlay').classList.add('show');
  setTimeout(() => document.getElementById('cloneTargetCourse').focus(), 40);
}

function closeCloneModal() {
  pendingCloneSourceKey = null;
  document.getElementById('cloneOverlay').classList.remove('show');
}

function confirmCloneParallel() {
  if (!pendingCloneSourceKey || !savedParallels[pendingCloneSourceKey]) return;
  const source = savedParallels[pendingCloneSourceKey];

  const targetSem = String(document.getElementById('cloneTargetSem').value || '').trim();
  const targetCourseRaw = String(document.getElementById('cloneTargetCourse').value || '').trim().replace(/^P-/i, '');

  if (!targetSem || !targetCourseRaw) {
    alert('⚠️ Ingresa el Semestre destino y el número del Nuevo Paralelo.');
    return;
  }

  const candidateLevel = `Semestre ${targetSem}`;
  const candidateCourse = `P-${targetCourseRaw}`;
  const candidateKey = `${candidateLevel}:::${candidateCourse}`;

  if (candidateKey === pendingCloneSourceKey || savedParallels[candidateKey]) {
    alert(`⚠️ "${candidateLevel} • ${candidateCourse}" ya existe. Debes ingresar un paralelo diferente para no alterar el original.`);
    const courseInput = document.getElementById('cloneTargetCourse');
    courseInput.value = '';
    courseInput.focus();
    return;
  }

  pushCanvasUndo();
  canvasCells = {};
  parallelSubjects = [];

  activeParallelMeta.level = candidateLevel;
  activeParallelMeta.course = candidateCourse;
  editingExistingKey = null;
  clonedFromKey = pendingCloneSourceKey;
  hasUnsavedChanges = true;

  let needsSaturday = false;
  source.subjects.forEach((s, idx) => {
    const bId = 'b_clone_' + idx + '_' + Date.now();
    const color = s.color || COLORS[idx % COLORS.length];
    parallelSubjects.push({
      id: bId,
      name: s.name,
      color,
      note: s.note || ''
    });
    (s.slots || []).forEach(sl => {
      if (sl.day === 'SÁBADO') needsSaturday = true;
      for (let h = sl.start; h < sl.end; h++) {
        canvasCells[`${sl.day}-${h}`] = bId;
      }
    });
  });

  if (needsSaturday && !gSat) {
    gSat = true;
    safeSetStorage(STORAGE_KEYS.SAT, 'true');
  }

  activeBrushId = parallelSubjects[0]?.id || null;
  closeCloneModal();
  persistWorkspace();
  buildGridStructure();
  refreshAllCanvasUI();
  showToast(`📋 Copia lista en ${activeParallelMeta.level} • ${activeParallelMeta.course}`);
}

// --- GUARDADO CON PROTECCIÓN ESTRICTA DE COPIAS Y DETECCIÓN DE CONFLICTO ---
function compileCurrentCanvasSubjects(targetLevel, targetCourse) {
  const days = getActiveDays();
  const slotsByBrush = {};
  parallelSubjects.forEach(s => { slotsByBrush[s.id] = []; });

  days.forEach(day => {
    compileDayIntervals(day).forEach(iv => {
      if (slotsByBrush[iv.brushId]) {
        slotsByBrush[iv.brushId].push({ day: iv.day, start: iv.start, end: iv.end });
      }
    });
  });

  const compiledSubjects = [];
  parallelSubjects.forEach((s, idx) => {
    const slots = slotsByBrush[s.id];
    if (slots && slots.length > 0) {
      compiledSubjects.push({
        id: idx + 1,
        name: s.name,
        level: targetLevel,
        course: targetCourse,
        color: s.color,
        slots,
        note: s.note || ''
      });
    }
  });
  return compiledSubjects;
}

function handleSaveParallelClick() {
  if (!activeParallelMeta.level || !activeParallelMeta.course) {
    showToast('Define el Semestre y Paralelo antes de guardar');
    openSetupModal('edit_canvas');
    return;
  }

  const targetLevel = activeParallelMeta.level;
  const targetCourse = activeParallelMeta.course;
  const compiled = compileCurrentCanvasSubjects(targetLevel, targetCourse);

  if (compiled.length === 0) {
    alert('⚠️ Pinta al menos una hora en la tabla antes de guardar el paralelo.');
    return;
  }

  const targetKey = `${targetLevel}:::${targetCourse}`;
  const alreadyExists = Boolean(savedParallels[targetKey]);

  if (clonedFromKey && alreadyExists) {
    const nextNum = suggestNextParallelNumber(targetLevel);
    const nextCourse = `P-${nextNum}`;

    document.getElementById('saveConflictTitle').textContent = `${targetLevel} • ${targetCourse} ya está guardado`;
    document.getElementById('saveConflictDesc').textContent =
      `Este lienzo proviene de una copia y no puede sobrescribir paralelos existentes. Guárdalo bajo un número nuevo (${nextCourse}) o cambia el paralelo.`;

    const btnNew = document.getElementById('btnSaveAsNewParallel');
    const btnOverwrite = document.getElementById('btnOverwriteParallel');

    btnNew.textContent = `✨ Guardar como ${nextCourse} (Nuevo)`;
    btnOverwrite.textContent = `✏️ Elegir otro número de paralelo`;

    btnNew.onclick = () => {
      activeParallelMeta.course = nextCourse;
      closeSaveConflictModal();
      executeSaveParallel(targetLevel, nextCourse);
    };

    btnOverwrite.onclick = () => {
      closeSaveConflictModal();
      openSetupModal('edit_canvas');
    };

    document.getElementById('saveConflictOverlay').classList.add('show');
    return;
  }

  if (alreadyExists && editingExistingKey !== targetKey) {
    const nextNum = suggestNextParallelNumber(targetLevel);
    const nextCourse = `P-${nextNum}`;

    document.getElementById('saveConflictTitle').textContent = `${targetLevel} • ${targetCourse} ya existe`;
    document.getElementById('saveConflictDesc').textContent = `¿Deseas actualizar el paralelo existente o guardar esta modificación como un paralelo nuevo (${nextCourse})?`;

    const btnNew = document.getElementById('btnSaveAsNewParallel');
    const btnOverwrite = document.getElementById('btnOverwriteParallel');

    btnNew.textContent = `✨ Guardar como ${nextCourse} (Nuevo)`;
    btnOverwrite.textContent = `🔄 Actualizar ${targetCourse} existente`;

    btnNew.onclick = () => {
      activeParallelMeta.course = nextCourse;
      closeSaveConflictModal();
      executeSaveParallel(targetLevel, nextCourse);
    };

    btnOverwrite.onclick = () => {
      closeSaveConflictModal();
      executeSaveParallel(targetLevel, targetCourse);
    };

    document.getElementById('saveConflictOverlay').classList.add('show');
    return;
  }

  executeSaveParallel(targetLevel, targetCourse);
}

function closeSaveConflictModal() {
  document.getElementById('saveConflictOverlay').classList.remove('show');
}

function executeSaveParallel(targetLevel, targetCourse) {
  const compiledSubjects = compileCurrentCanvasSubjects(targetLevel, targetCourse);
  const key = `${targetLevel}:::${targetCourse}`;

  pushSavedUndo();
  savedParallels[key] = {
    level: targetLevel,
    course: targetCourse,
    subjects: compiledSubjects
  };

  editingExistingKey = key;
  clonedFromKey = null;
  hasUnsavedChanges = false;
  persistSaved();
  persistWorkspace();
  refreshAllCanvasUI();
  showToast(`✅ ${targetLevel} (${targetCourse}) guardado`);
}

function persistSaved() {
  safeSetStorage(STORAGE_KEYS.SAVED_PARALLELS, JSON.stringify(savedParallels));
  updateSavedViews();
  if (consecutiveModeActive) renderDockFooter();
}

function extractNumber(str) {
  const m = String(str || '').match(/\d+/);
  return m ? parseInt(m[0], 10) : 999;
}

function formatParallelCardTitle(courseStr) {
  const cleanNum = String(courseStr || '').replace(/^P-/i, '').trim();
  return cleanNum ? `Paralelo ${cleanNum}` : 'Paralelo';
}

// --- GESTIONAR PARALELOS ---
function updateSavedViews() {
  const keys = Object.keys(savedParallels);

  const cloneSel = document.getElementById('cloneSelect');
  cloneSel.innerHTML = `<option value="">📋 Clonar desde paralelo</option>` +
    keys.sort().map(k => `<option value="${escapeHtml(k)}">${escapeHtml(savedParallels[k].level)} - ${escapeHtml(savedParallels[k].course)}</option>`).join('');

  const allNames = new Set();
  keys.forEach(k => savedParallels[k].subjects.forEach(s => allNames.add(s.name)));
  document.getElementById('knownSubjectsList').innerHTML = [...allNames].map(n => `<option value="${escapeHtml(n)}">`).join('');

  const container = document.getElementById('savedContainer');
  if (keys.length === 0) {
    container.innerHTML = `
      <div class="empty-state animate-fade">
        <h3>¡Bienvenido a TimeGrid Canvas! 🎓</h3>
        <p>Parece que aún no tienes paralelos registrados. Sigue estos pasos:</p>
        <div class="empty-steps">
          <div class="empty-step">
            <div class="empty-step-num">1</div>
            <div class="empty-step-desc">Ve al <b>Lienzo</b>, define el semestre, el paralelo y añade las materias con sus colores.</div>
          </div>
          <div class="empty-step">
            <div class="empty-step-num">2</div>
            <div class="empty-step-desc">Pinta las horas sobre la cuadrícula o usa el <b>Modo Consecutivo</b> para avanzar rápido.</div>
          </div>
          <div class="empty-step">
            <div class="empty-step-num">3</div>
            <div class="empty-step-desc">Guarda cada paralelo en memoria y expórtalos en <b>JSON</b> para usarlos en TimeGrid Studio.</div>
          </div>
        </div>
        <button type="button" class="btn primary" style="margin: 24px auto 0;" onclick="startNewParallel()">+ Crear mi primer paralelo</button>
      </div>
    `;
    return;
  }

  const bySemester = {};
  keys.forEach(k => {
    const p = savedParallels[k];
    const sem = p.level || 'Sin Semestre';
    if (!bySemester[sem]) bySemester[sem] = [];
    bySemester[sem].push({ key: k, ...p });
  });

  const sortedSemesters = Object.keys(bySemester).sort((a, b) => {
    const diff = extractNumber(a) - extractNumber(b);
    return diff !== 0 ? diff : a.localeCompare(b);
  });

  container.innerHTML = sortedSemesters.map(sem => {
    const parallels = bySemester[sem].sort((a, b) => {
      const diff = extractNumber(a.course) - extractNumber(b.course);
      return diff !== 0 ? diff : a.course.localeCompare(b.course);
    });

    const cardsHtml = parallels.map((p, idx) => {
      const badgeColor = (p.subjects[0] && p.subjects[0].color) ? p.subjects[0].color : 'var(--accent)';
      return `
        <div class="manage-card animate-fade" style="animation-delay: ${idx * 0.05}s">
          <div class="saved-card-head">
            <div class="saved-card-title-wrap">
              <span class="saved-card-badge-sq" style="background:${badgeColor};"></span>
              <span class="saved-card-title">${escapeHtml(formatParallelCardTitle(p.course))}</span>
            </div>
            <button type="button" class="global-rm-btn" data-key="${escapeHtml(p.key)}" onclick="openConfirmDeleteModal(this.dataset.key)" title="Eliminar paralelo">🗑️</button>
          </div>
          <div class="saved-subj-list">
            ${p.subjects.map(s => {
              const totalHrs = (s.slots || []).reduce((acc, sl) => acc + Math.max(0, (sl.end || 0) - (sl.start || 0)), 0);
              return `
                <div class="saved-subj-row">
                  <span class="saved-subj-dot" style="background:${s.color};"></span>
                  <span class="saved-subj-name">${escapeHtml(s.name)}</span>
                  <span class="saved-subj-hrs">${totalHrs}h</span>
                </div>
              `;
            }).join('')}
          </div>
          <button type="button" class="btn compact-btn" style="width:100%; margin-top:auto;" data-key="${escapeHtml(p.key)}" onclick="loadParallelIntoCanvas(this.dataset.key)">✏️ Editar en Lienzo</button>
        </div>
      `;
    }).join('');

    return `
      <div class="semester-section">
        <h3 class="semester-subtitle">
          <span>${escapeHtml(sem)}</span>
          <span class="semester-count-pill">${parallels.length} ${parallels.length === 1 ? 'paralelo' : 'paralelos'}</span>
        </h3>
        <div class="manage-grid">${cardsHtml}</div>
      </div>
    `;
  }).join('');
}

function loadParallelIntoCanvas(key) {
  const p = savedParallels[key];
  if (!p) return;

  consecutiveModeActive = false;
  clonedFromKey = null;
  pushCanvasUndo();
  canvasCells = {};
  parallelSubjects = [];

  activeParallelMeta.level = p.level;
  activeParallelMeta.course = p.course;
  editingExistingKey = key;
  hasUnsavedChanges = false;

  let needsSaturday = false;
  p.subjects.forEach((s, idx) => {
    const bId = 'b_loaded_' + idx + '_' + Date.now();
    const color = s.color || COLORS[idx % COLORS.length];
    parallelSubjects.push({
      id: bId,
      name: s.name,
      color,
      note: s.note || ''
    });
    (s.slots || []).forEach(sl => {
      if (sl.day === 'SÁBADO') needsSaturday = true;
      for (let h = sl.start; h < sl.end; h++) {
        canvasCells[`${sl.day}-${h}`] = bId;
      }
    });
  });

  if (needsSaturday && !gSat) {
    gSat = true;
    safeSetStorage(STORAGE_KEYS.SAT, 'true');
  }

  activeBrushId = parallelSubjects[0]?.id || null;
  persistWorkspace();
  document.getElementById('welcomeOverlay').classList.remove('show');
  document.getElementById('setupOverlay').classList.remove('show');
  buildGridStructure();
  refreshAllCanvasUI();
  switchTab('canvas');
}

const settingsOverlay = document.getElementById('settingsOverlay');

if (settingsOverlay) {
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) closeSettings();
  });
}

const STUDIO_STORAGE_KEYS = {
  SUBJECTS: 'horario_materias_db',
  SELECTED: 'horario_materias_seleccionadas'
};

function applyToTimeGridStudio() {
  const keys = Object.keys(savedParallels);
  if (keys.length === 0) {
    alert('No hay paralelos guardados para aplicar en TimeGrid Studio.');
    return;
  }

  const flatSubjects = [];
  let idCounter = 1;
  keys.sort((a, b) => {
    const pa = savedParallels[a];
    const pb = savedParallels[b];
    const levelDiff = extractNumber(pa.level) - extractNumber(pb.level);
    if (levelDiff !== 0) return levelDiff;
    return extractNumber(pa.course) - extractNumber(pb.course);
  }).forEach(key => {
    const parallel = savedParallels[key];
    (parallel.subjects || []).forEach(subject => {
      flatSubjects.push({
        id: idCounter++,
        name: subject.name,
        level: parallel.level,
        course: parallel.course,
        color: subject.color || COLORS[(idCounter - 2) % COLORS.length],
        slots: Array.isArray(subject.slots) ? subject.slots : [],
        note: subject.note || '',
        isMandatory: subject.isMandatory === true,
        isExtraPriority: subject.isExtraPriority === true
      });
    });
  });

  if (flatSubjects.length === 0) {
    alert('Los paralelos guardados no contienen materias. No se modificó TimeGrid Studio.');
    return;
  }

  const confirmMessage = `Se actualizará la base de materias de TimeGrid Studio con ${flatSubjects.length} registros de ${keys.length} paralelo(s).\n\nLa base actual de Studio será reemplazada por esta versión corregida.\n\n¿Aplicar los cambios y volver a Studio?`;
  if (!window.confirm(confirmMessage)) return;

  try {
    // Es la misma clave que Studio lee mediante loadData().
    localStorage.setItem(STUDIO_STORAGE_KEYS.SUBJECTS, JSON.stringify(flatSubjects));
    // Evita que una selección antigua apunte a IDs que acaban de cambiar.
    localStorage.setItem(STUDIO_STORAGE_KEYS.SELECTED, JSON.stringify([]));

    safeSetStorage(STORAGE_KEYS.ACTIVE_WORKSPACE, JSON.stringify({
      activeParallelMeta: { level: '', course: '' },
      parallelSubjects: [],
      canvasCells: {},
      activeBrushId: null,
      hasUnsavedChanges: false,
      editingExistingKey: null,
      clonedFromKey: null,
      consecutiveModeActive: false
    }));

    showToast(`✓ ${flatSubjects.length} materias aplicadas. Volviendo a Studio…`);
    // Canvas está en /modules/canvas/; ../../ vuelve a la raíz del proyecto,
    // también cuando el sitio se publica bajo una subruta de GitHub Pages.
    const studioUrl = new URL('../../', window.location.href);
    window.setTimeout(() => { window.location.assign(studioUrl.href); }, 650);
  } catch (error) {
    console.error('No se pudo sincronizar con TimeGrid Studio:', error);
    alert('No se pudieron guardar los cambios en el almacenamiento compartido. Comprueba que ambas aplicaciones estén bajo el mismo origen y que el navegador permita almacenamiento local.');
  }
}

function importExistingJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const arr = JSON.parse(e.target.result);
      if (!Array.isArray(arr)) throw new Error();
      consecutiveModeActive = false;
      clonedFromKey = null;      
      pushSavedUndo();
      let cargados = 0;
      arr.forEach(s => {
        const name = String(s.name || '').trim();
        if (!name) return;
        const level = s.level || 'Semestre 1';
        const course = s.course || 'P-1';
        const key = `${level}:::${course}`;
        if (!savedParallels[key]) savedParallels[key] = { level, course, subjects: [] };

        const entry = {
          id: s.id || 1,
          name,
          level,
          course,
          color: s.color || COLORS[0],
          slots: Array.isArray(s.slots) ? s.slots : [],
          note: s.note || ''
        };

        const existingIdx = savedParallels[key].subjects.findIndex(
          item => String(item.name || '').trim().toLowerCase() === name.toLowerCase()
        );
        if (existingIdx !== -1) {
          savedParallels[key].subjects[existingIdx] = entry;
        } else {
          savedParallels[key].subjects.push(entry);
        }
        cargados++;
      });
      persistSaved();
      persistWorkspace();
      refreshAllCanvasUI();
      document.getElementById('welcomeOverlay').classList.remove('show');
      if (importRedirectToSaved) {
        importRedirectToSaved = false;
        switchTab('saved');
      }
      showToast(`📥 ${cargados} registros cargados`);
    } catch {
      importRedirectToSaved = false;
      alert('❌ El archivo no tiene el formato JSON válido de TimeGrid.');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function switchTab(tab) {
  activeTab = tab;
  document.getElementById('viewCanvas').style.display = tab === 'canvas' ? 'flex' : 'none';
  document.getElementById('viewSaved').style.display = tab === 'saved' ? 'flex' : 'none';
  document.getElementById('tabCanvasBtn').classList.toggle('active', tab === 'canvas');
  document.getElementById('tabSavedBtn').classList.toggle('active', tab === 'saved');
  const activeView = tab === 'canvas' ? document.getElementById('viewCanvas') : document.getElementById('viewSaved');
  if (activeView) activeView.scrollTop = 0;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

restoreWorkspaceFromStorage();
buildGridStructure();
refreshAllCanvasUI();
updateSavedViews();
openWelcomeScreen();