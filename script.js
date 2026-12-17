/*!
 * TimeGrid
 * Independent Irregular Schedule Generator
 *
 * Copyright © 2026 Eddy David Catucuamba
 *
 * Original project created and developed by Eddy David Catucuamba.
 * See LICENSE for terms of use.
 */

function showToast(message) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast'; toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
}

const THEME_KEY = 'horario_theme';
const THEME_MODE_KEY = 'horario_theme_mode';
let themeMode = localStorage.getItem(THEME_MODE_KEY) || 'auto';
let isLightMode = false;
const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const resolvedTheme = themeMode === 'auto'
    ? (systemDarkQuery.matches ? 'dark' : 'light')
    : themeMode;

  isLightMode = resolvedTheme === 'light';
  document.documentElement.setAttribute('data-theme', resolvedTheme);
  localStorage.setItem(THEME_KEY, resolvedTheme);

  const iconEl = document.getElementById('themeIcon');
  if (!iconEl) return;

  const states = {
    auto:  { icon: '🅰️', title: 'Tema: Automático (clic para Oscuro)' },
    dark:  { icon: '🌙', title: 'Tema: Oscuro (clic para Claro)' },
    light: { icon: '☀️', title: 'Tema: Claro (clic para Automático)' }
  };

  iconEl.textContent = states[themeMode].icon;
  iconEl.title = states[themeMode].title;
}

function toggleTheme() {
  themeMode = themeMode === 'auto' ? 'dark' : themeMode === 'dark' ? 'light' : 'auto';
  localStorage.setItem(THEME_MODE_KEY, themeMode);
  applyTheme();
}

systemDarkQuery.addEventListener('change', () => {
  if (themeMode === 'auto') applyTheme();
});

window.addEventListener('storage', (e) => {
  if (e.key === THEME_MODE_KEY) {
    themeMode = e.newValue || 'auto';
    applyTheme();
  }
});

applyTheme();

let gMode = localStorage.getItem('h_mode') || 'grid';
let gSat = localStorage.getItem('h_sat') === 'true';
let gStartH = parseInt(localStorage.getItem('h_start')) || 7;
let gEndH = parseInt(localStorage.getItem('h_end')) || 20;
let gPin = localStorage.getItem('horario_pin_enabled') === 'true';
let gAdvancedPriority = localStorage.getItem('h_advanced_priority') === 'true';
let pendingGenerationMode = null;

function getActiveDays() { return gSat ? ['LUNES','MARTES','MIÉRCOLES','JUEVES','VIERNES','SÁBADO'] : ['LUNES','MARTES','MIÉRCOLES','JUEVES','VIERNES']; }

function resetAutoResults() {
  generatedCombinations = [];
  const resultsDiv = document.getElementById('autoResults');
  if(resultsDiv) resultsDiv.innerHTML = '<p style="color:var(--muted); font-size:0.9rem;">Selecciona tus materias y presiona "Generar".</p>';
  const scriptBtn = document.getElementById('btnFullScript');
  const catalogBtn = document.getElementById('btnFullCatalog');
  if(scriptBtn) scriptBtn.style.display = 'none';
  if(catalogBtn) catalogBtn.style.display = 'none';
}

function openSettings() {
  document.getElementById('setMode').value = gMode;
  document.getElementById('setSat').checked = gSat;
  document.getElementById('setStartH').value = gStartH;
  document.getElementById('setEndH').value = gEndH;
  document.getElementById('setPin').checked = gPin;
  const advancedToggle = document.getElementById('setAdvancedPriority');
  if(advancedToggle) advancedToggle.checked = gAdvancedPriority;
  renderAdvancedPriorityManager();
  document.getElementById('settingsOverlay').classList.add('show');
}

function closeSettings() {
  document.getElementById('settingsOverlay').classList.remove('show');
}

function saveSettings() {
  const s = parseInt(document.getElementById('setStartH').value);
  const e = parseInt(document.getElementById('setEndH').value);
  if(s >= e) { alert("⚠️ La hora de inicio debe ser menor a la hora de fin."); return; }
  
  gMode = document.getElementById('setMode').value;
  gSat = document.getElementById('setSat').checked;
  gStartH = s; gEndH = e;
  gPin = document.getElementById('setPin').checked;
  const advancedToggle = document.getElementById('setAdvancedPriority');
  gAdvancedPriority = advancedToggle ? advancedToggle.checked : false;
  
  localStorage.setItem('h_mode', gMode);
  localStorage.setItem('h_sat', gSat);
  localStorage.setItem('h_start', gStartH);
  localStorage.setItem('h_end', gEndH);
  localStorage.setItem('horario_pin_enabled', gPin);
  localStorage.setItem('h_advanced_priority', gAdvancedPriority);
  
  closeSettings();
  resetAutoResults();
  renderGrid(); renderManage(); renderSidebar(); renderAdvancedPriorityManager(); 
  if(document.getElementById('viewAuto').style.display === 'flex') renderAutoSelection();
  showToast(gAdvancedPriority ? "⚙️ Modo PRIORIZADO activado" : "⚙️ Modo NORMAL activado");
}

const DB_KEY = 'horario_materias_db';
const SEL_KEY = 'horario_materias_seleccionadas';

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

let subjects = [];
let selected = new Set();
let editingId = null;
let chosenColor = COLORS[0];
let activeGridCells = new Set(); 
let generatedCombinations = [];
let unselectedAutoFilters = new Set(); 

const TARGET_HASH = "MzY1Mg=="; // 3652
const pinInputs = document.querySelectorAll('.pin-input');
const loginScreen = document.getElementById('loginScreen');
const loginError = document.getElementById('loginError');

window.addEventListener('load', () => {
  const splash = document.getElementById('splashScreen');
  const loginScreen = document.getElementById('loginScreen');
  
  setTimeout(() => {
    if (splash) splash.style.opacity = '0';
    
    setTimeout(() => {
      if (splash) splash.style.display = 'none';
      
      if (gPin && loginScreen) { 
        loginScreen.style.display = 'flex'; 
        loginScreen.offsetHeight; 
        loginScreen.style.opacity = '1';
        
        const firstPinInput = document.querySelector('.pin-input');
        if(firstPinInput) firstPinInput.focus();
      }
    }, 600); 
  }, 1800); 
});

pinInputs.forEach((input, index) => {
  input.addEventListener('input', (e) => {
    input.classList.remove('error'); loginError.classList.remove('show');
    if (input.value.length > 1) input.value = input.value.slice(-1); 
    if (input.value.length === 1 && index < pinInputs.length - 1) { pinInputs[index + 1].focus(); }
    validatePIN();
  });
  input.addEventListener('keyup', (e) => {
    if ((e.key === 'Backspace' || e.keyCode === 8) && !input.value && index > 0) { pinInputs[index - 1].focus(); }
  });
});

function validatePIN() {
  const currentPIN = Array.from(pinInputs).map(inp => inp.value).join('');
  if (currentPIN.length === 4) {
    if (btoa(currentPIN) === TARGET_HASH) {
      loginScreen.style.opacity = '0'; setTimeout(() => loginScreen.style.visibility = 'hidden', 400);
      showToast("Bienvenido");
    } else {
      pinInputs.forEach(inp => inp.classList.add('error')); loginError.classList.add('show');
      document.querySelector('.login-box').classList.add('shake');
      setTimeout(() => { document.querySelector('.login-box').classList.remove('shake'); pinInputs.forEach(inp => inp.value = ''); pinInputs[0].focus(); }, 500);
    }
  }
}

document.getElementById('btnForceLogin').addEventListener('click', () => { validatePIN(); });

const easterEggAlert = () => { alert("Uso exclusivamente personal y estudiantil. Prohibida su redistribución pública o comercialización sin autorización del autor."); };
document.getElementById('footerGeminiBtn').addEventListener('click', easterEggAlert);
if(document.getElementById('footerGeminiBtn2')) document.getElementById('footerGeminiBtn2').addEventListener('click', easterEggAlert);

function exportData() {
  if (subjects.length === 0) { alert("No hay materias para exportar."); return; }
  const defaultName = "materias_respaldo.json";
  let fileName = prompt("Ingresa el nombre del archivo de respaldo:", defaultName);
  if (fileName === null) return; 
  if (!fileName.trim()) fileName = defaultName;
  if (!fileName.endsWith('.json')) fileName += '.json';

  const dataStr = JSON.stringify(subjects, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = fileName; link.click();
  showToast("Base de datos exportada");
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const imported = JSON.parse(e.target.result);
      if (Array.isArray(imported)) {
        let maxId = subjects.length > 0 ? Math.max(...subjects.map(s => s.id)) : 0;
        let agregadas = 0;
        imported.forEach(impSubj => {
           impSubj.isMandatory = impSubj.isMandatory === true || impSubj.isPriority === true;
           impSubj.isExtraPriority = impSubj.isExtraPriority === true;
           delete impSubj.isPriority;
           if(impSubj.isExtraPriority) impSubj.isMandatory = true;
           const isDuplicate = subjects.some(s => normalizeSubjectName(s.name) === normalizeSubjectName(impSubj.name) && String(s.course || '') === String(impSubj.course || ''));
           if(!isDuplicate) {
               maxId++; impSubj.id = maxId; subjects.push(impSubj); agregadas++;
           }
        });
        normalizePriorityState();
        saveData(); renderManage(); renderSidebar(); renderGrid(); renderAutoSelection(); renderAdvancedPriorityManager(); updateDatalist(); updateQuickParaleloSelect();
        showToast(`✅ Importación exitosa: Se agregaron ${agregadas} materias.`);
      } else { throw new Error("Formato inválido"); }
    } catch(err) { alert("❌ Error al leer el archivo .json."); }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function deleteAllSubjects() {
  if (subjects.length === 0) {
    showToast("⚠️ La base de datos ya está vacía");
    return;
  }
  document.getElementById('confirmClearOverlay').classList.add('show');
}

function closeConfirmClear() {
  document.getElementById('confirmClearOverlay').classList.remove('show');
}

function confirmDeleteAllSubjects() {
  subjects = [];
  selected.clear();
  saveData();
  closeConfirmClear();
  renderManage();
  renderSidebar();
  renderGrid();
  renderAutoSelection();
  renderAdvancedPriorityManager();
  updateDatalist();
  updateQuickParaleloSelect();
  showToast("🗑️ Base de datos eliminada.");
}

function loadData() {
  const storedDB = localStorage.getItem(DB_KEY);
  if(storedDB) { subjects = JSON.parse(storedDB); } else { subjects = []; }

  subjects = Array.isArray(subjects) ? subjects.map(s => {
    const normalized = { ...s };
    normalized.isMandatory = normalized.isMandatory === true || normalized.isPriority === true;
    normalized.isExtraPriority = normalized.isExtraPriority === true;
    delete normalized.isPriority;
    if(normalized.isExtraPriority) normalized.isMandatory = true;
    return normalized;
  }) : [];
  normalizePriorityState();
  
  const storedSel = localStorage.getItem(SEL_KEY);
  if(storedSel) {
    selected = new Set(JSON.parse(storedSel));
    const validIds = new Set(subjects.map(s => String(s.id)));
    selected.forEach(id => { if(!validIds.has(String(id))) selected.delete(id); });
  }
}

function saveData() {
  localStorage.setItem(DB_KEY, JSON.stringify(subjects));
  localStorage.setItem(SEL_KEY, JSON.stringify(Array.from(selected)));
}

function normalizeSubjectName(name) {
  return String(name || '').trim().toLowerCase();
}

function normalizePriorityState() {
  const mandatoryNames = new Set(
    subjects.filter(s => s.isMandatory === true).map(s => normalizeSubjectName(s.name))
  );
  subjects.forEach(s => {
    const key = normalizeSubjectName(s.name);
    if(mandatoryNames.has(key)) s.isMandatory = true;
    if(s.isExtraPriority === true) s.isMandatory = true;
  });
}

function isSubjectMandatory(name) {
  const key = normalizeSubjectName(name);
  return subjects.some(s => normalizeSubjectName(s.name) === key && s.isMandatory === true);
}

function setSubjectMandatory(name, active) {
  const key = normalizeSubjectName(name);
  const hadExtra = subjects.some(s => normalizeSubjectName(s.name) === key && s.isExtraPriority === true);
  subjects.forEach(s => {
    if(normalizeSubjectName(s.name) === key) {
      s.isMandatory = !!active;
      if(!active) s.isExtraPriority = false;
    }
  });
  saveData();
  renderManage(); renderSidebar(); renderGrid(); renderAutoSelection(); renderAdvancedPriorityManager();
  if(active) {
    showToast(`📌 ${String(name || '').trim()} marcada como OBLIGATORIA`);
  } else if(hadExtra) {
    showToast(`📎 ${String(name || '').trim()} volvió a estado normal; se quitaron sus paralelos priorizados`);
  } else {
    showToast(`📎 ${String(name || '').trim()} volvió a estado normal`);
  }
}

function toggleSubjectMandatory(name, event) {
  if(event) event.stopPropagation();
  setSubjectMandatory(name, !isSubjectMandatory(name));
}

function hasExtraPriority() {
  return subjects.some(s => s.isExtraPriority === true);
}

function getExtraPrioritySubjects() {
  return subjects.filter(s => s.isExtraPriority === true).sort((a,b) => {
    const na = normalizeSubjectName(a.name);
    const nb = normalizeSubjectName(b.name);
    if(na !== nb) return na.localeCompare(nb);
    return String(a.course || '').localeCompare(String(b.course || ''), undefined, {numeric:true});
  });
}

function removeExtraPriority(id) {
  const subject = subjects.find(s => String(s.id) === String(id));
  if(!subject) return;
  subject.isExtraPriority = false;
  saveData();
  renderAdvancedPriorityManager(); renderManage(); renderSidebar(); renderAutoSelection();
  showToast(`📎 ${String(subject.name || '')} ${String(subject.course || '')} volvió a estado normal`);
}

function renderAdvancedPriorityManager() {
  const manager = document.getElementById('advancedPriorityManager');
  const count = document.getElementById('advancedPriorityCount');
  const list = document.getElementById('advancedPriorityList');
  if(!manager || !count || !list) return;

  manager.classList.toggle('show', gAdvancedPriority);
  if(!gAdvancedPriority) {
    count.textContent = '0';
    list.innerHTML = '';
    return;
  }

  const extras = getExtraPrioritySubjects();
  count.textContent = String(extras.length);
  list.innerHTML = extras.length ? extras.map(s => `
    <div class="advanced-priority-item">
      <div class="advanced-priority-item-info">
        <div class="advanced-priority-item-name">${String(s.name || '')}</div>
        <div class="advanced-priority-item-meta">${String(s.level || '')} · <strong class="advanced-priority-course">${String(s.course || '')}</strong>${s.note ? ` · ${String(s.note)}` : ''}</div>
      </div>
      <button type="button" class="advanced-priority-remove" onclick="removeExtraPriority('${String(s.id)}')">Quitar</button>
    </div>
  `).join('') : '<div class="advanced-priority-empty">No hay paralelos priorizados.</div>';
}

function openPriorityGenerationMenu() {
  const overlay = document.getElementById('generationChoiceOverlay');
  if(overlay) overlay.classList.add('show');
}

function closePriorityGenerationMenu() {
  const overlay = document.getElementById('generationChoiceOverlay');
  if(overlay) overlay.classList.remove('show');
  pendingGenerationMode = null;
}

function chooseGenerationMode(mode) {
  closePriorityGenerationMenu();
  runAutoGeneration(mode === 'advanced' ? 'advanced' : 'normal');
}

function getNextId() { return subjects.length === 0 ? 1 : Math.max(...subjects.map(s => s.id)) + 1; }

function updateDatalist() {
  const uniqueNames = [...new Set(subjects.map(s => String(s.name || '').trim()))];
  document.getElementById('subjectNamesDatalist').innerHTML = uniqueNames.map(name => `<option value="${name}">`).join('');
}

function filterSidebar() {
  const query = String(document.getElementById('searchInput').value || '').toLowerCase();
  const groups = document.querySelectorAll('#sidebarList .level-group');
  groups.forEach(group => {
      let hasVisible = false;
      const items = group.querySelectorAll('.subj-item');
      items.forEach(item => {
          if(String(item.textContent || '').toLowerCase().includes(query)) { item.style.display = 'flex'; hasVisible = true; } 
          else { item.style.display = 'none'; }
      });
      group.style.display = hasVisible ? 'block' : 'none';
  });
}

function updateQuickParaleloSelect() {
  const select = document.getElementById('quickParaleloSelect');
  const currentVal = select.value;
  
  const combos = [...new Set(subjects.map(s => JSON.stringify({level: String(s.level || ''), course: String(s.course || '')})))].map(JSON.parse);
  combos.sort((a, b) => {
    if(a.level === b.level) return a.course.localeCompare(b.course);
    return a.level.localeCompare(b.level);
  });

  let html = '<option value="">Revisar paralelo completo...</option>';
  combos.forEach(c => { 
    const val = `${c.level}:::${c.course}`;
    html += `<option value="${val}">${c.level} - ${c.course}</option>`; 
  });
  
  select.innerHTML = html;
  if(combos.some(c => `${c.level}:::${c.course}` === currentVal)) { select.value = currentVal; }
}

function loadFullParalelo(val) {
  if(!val) return;
  const parts = val.split(':::');
  if(parts.length !== 2) return;
  const targetLevel = parts[0];
  const targetCourse = parts[1];

  selected.clear();
  const toAdd = subjects.filter(s => String(s.level || '') === targetLevel && String(s.course || '') === targetCourse);
  toAdd.forEach(s => selected.add(String(s.id))); 
  
  document.getElementById('conflictAlert').classList.remove('show');
  document.getElementById('currentOptionLabel').textContent = ''; 
  saveData(); renderSidebar(); renderGrid();
  showToast(`✅ ${targetLevel} ${targetCourse} cargado visualmente`);
}

function getOnboardingHTML() {
  return `
    <div class="empty-state animate-fade">
      <h3>¡Bienvenido a TimeGrid Studio! 🎓</h3>
      <p>Parece que aún no tienes asignaturas registradas. Sigue estos pasos:</p>
      <div class="empty-steps">
        <div class="empty-step"><div class="empty-step-num">1</div><div class="empty-step-desc">Ve a <b>Gestionar Materias</b> y añade las asignaturas de tu semestre.</div></div>
        <div class="empty-step"><div class="empty-step-num">2</div><div class="empty-step-desc">Abre el <b>Auto-Generador</b> para que el algoritmo cree las combinaciones perfectas.</div></div>
        <div class="empty-step"><div class="empty-step-num">3</div><div class="empty-step-desc">Aplica tu opción favorita y expórtala en la pestaña <b>Construir Horario</b>.</div></div>
      </div>
      <button class="btn primary" style="margin: 20px auto 0;" onclick="switchView('manage'); setTimeout(() => openModal(null), 100);">+ Crear mi primera materia</button>
    </div>
  `;
}

function renderSidebar() {
  const container = document.getElementById('sidebarList');
  if (subjects.length === 0) { container.innerHTML = `<div style="padding:20px; text-align:center; font-size:0.8rem; color:var(--muted);" class="animate-fade">Lista vacía.</div>`; return; }

  const grouped = {};
  subjects.forEach(s => { 
      const lvl = String(s.level || '');
      if(!grouped[lvl]) grouped[lvl] = []; 
      grouped[lvl].push(s); 
  });
  container.innerHTML = '';
  
  let delay = 0;
  Object.entries(grouped).sort((a,b) => a[0].localeCompare(b[0])).forEach(([level, list]) => {
    const grp = document.createElement('div'); grp.className = 'level-group animate-fade';
    grp.style.animationDelay = `${delay}s`; delay += 0.05;
    
    const lbl = document.createElement('div'); lbl.className = 'level-label'; lbl.innerHTML = `${level}`;
    lbl.onclick = () => { bodyDiv.classList.toggle('hidden'); lbl.classList.toggle('collapsed'); };
    grp.appendChild(lbl);
    
    const bodyDiv = document.createElement('div'); bodyDiv.className = 'level-body';
    list.forEach(s => {
      const isSelected = selected.has(String(s.id)) || selected.has(s.id);
      const item = document.createElement('div'); item.className = 'subj-item' + (isSelected ? ' selected' : '');
      item.onclick = () => toggleSubject(String(s.id));
      
      const mandatoryPin = s.isMandatory ? '<span title="Materia Obligatoria" style="color:var(--danger); font-size:0.75rem; margin-right:4px;">📌</span>' : '';
      item.innerHTML = `
        <div class="subj-color" style="background:${s.color}"></div>
        <div class="subj-info"><div class="subj-name">${mandatoryPin}${String(s.name || '')}</div><div class="subj-meta">Paralelo: ${String(s.course || '')}</div></div>
        <div class="subj-check">${isSelected ? '✓' : ''}</div>
      `;
      bodyDiv.appendChild(item);
    });
    grp.appendChild(bodyDiv); container.appendChild(grp);
  });
  filterSidebar(); 
}

let mobileScheduleMode = 'day';
const DAY_SHORT_LABELS = {
  'LUNES': 'LUN',
  'MARTES': 'MAR',
  'MIÉRCOLES': 'MIÉ',
  'JUEVES': 'JUE',
  'VIERNES': 'VIE',
  'SÁBADO': 'SÁB'
};
const jsDayToName = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
let mobileSelectedDay = jsDayToName[new Date().getDay()];
if (!['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'].includes(mobileSelectedDay)) {
  mobileSelectedDay = 'LUNES';
}

function setMobileScheduleMode(mode) {
  mobileScheduleMode = mode === 'week' ? 'week' : 'day';
  syncMobileScheduleVisibility();
}

function selectMobileDay(day) {
  mobileSelectedDay = day;
  renderGrid();
}

function syncMobileScheduleVisibility() {
  const isMobile = window.innerWidth <= 768;
  const controls = document.getElementById('mobileScheduleControls');
  const pills = document.getElementById('mobileDayPills');
  const dayView = document.getElementById('mobileDayView');
  const gridContainer = document.getElementById('gridScrollContainer');
  const btnDay = document.getElementById('btnMobileModeDay');
  const btnWeek = document.getElementById('btnMobileModeWeek');

  if (controls) controls.style.display = isMobile ? 'flex' : 'none';
  if (pills) pills.style.display = (isMobile && mobileScheduleMode === 'day') ? 'flex' : 'none';

  if (btnDay) btnDay.classList.toggle('active', mobileScheduleMode === 'day');
  if (btnWeek) btnWeek.classList.toggle('active', mobileScheduleMode === 'week');

  if (!dayView || !gridContainer) return;

  if (!isMobile || mobileScheduleMode === 'week') {
    dayView.style.display = 'none';
    gridContainer.style.display = 'block';
  } else {
    dayView.style.display = 'flex';
    gridContainer.style.display = 'none';
  }
}

function renderMobileDayView(selectedSubjs, activeDays, dailyHours) {
  const pillsContainer = document.getElementById('mobileDayPills');
  const dayView = document.getElementById('mobileDayView');
  if (!pillsContainer || !dayView) return;

  if (!activeDays.includes(mobileSelectedDay)) {
    mobileSelectedDay = activeDays[0] || 'LUNES';
  }

  pillsContainer.innerHTML = activeDays.map(day => {
    const isActive = day === mobileSelectedDay;
    const hrs = dailyHours[day] || 0;
    return `
      <button type="button" class="m-day-pill ${isActive ? 'active' : ''}" onclick="selectMobileDay('${day}')">
        <span>${DAY_SHORT_LABELS[day] || day.slice(0, 3)}</span>
        <span class="m-day-hrs">${hrs}h</span>
      </button>
    `;
  }).join('');

  const dayBlocks = [];
  selectedSubjs.forEach(s => {
    (s.slots || []).filter(sl => sl.day === mobileSelectedDay).forEach(sl => {
      dayBlocks.push({
        name: s.name,
        course: s.course,
        note: s.note,
        color: s.color,
        start: Number(sl.start),
        end: Number(sl.end)
      });
    });
  });

  dayBlocks.sort((a, b) => a.start - b.start);

  if (dayBlocks.length === 0) {
    dayView.innerHTML = `
      <div class="m-day-empty animate-fade">
        Libre el <strong>${mobileSelectedDay}</strong>.<br>
        Toca <strong>📚 Materias</strong> abajo para agregar clases.
      </div>
    `;
    return;
  }

  dayView.innerHTML = dayBlocks.map(b => `
    <div class="m-day-card animate-fade">
      <div class="m-day-accent" style="background:${b.color};"></div>
      <div class="m-day-time">
        ${b.start}:00
        <span>${b.end}:00</span>
      </div>
      <div class="m-day-info">
        <div class="m-day-subj">${String(b.name || '')}</div>
        <div class="m-day-meta">${String(b.course || '')}${b.note ? ` • ${String(b.note)}` : ''}</div>
      </div>
    </div>
  `).join('');
}

function renderGrid() {
  const gridContainer = document.getElementById('scheduleGrid');
  const selectedSubjs = subjects.filter(s => selected.has(String(s.id)) || selected.has(s.id));
  gridContainer.innerHTML = '';
  
  let totalHours = 0; let totalGaps = 0;
  const activeDays = getActiveDays();
  const slotsByDay = {}; activeDays.forEach(d => slotsByDay[d] = []);
  
  gridContainer.style.gridTemplateColumns = `60px repeat(${activeDays.length}, 1fr)`;
  
  selectedSubjs.forEach(s => {
    (s.slots || []).forEach(sl => {
      totalHours += (Number(sl.end) - Number(sl.start));
      if(slotsByDay[sl.day]) slotsByDay[sl.day].push({ start: Number(sl.start), end: Number(sl.end) });
    });
  });

  const dailyHours = {};
  for (const day in slotsByDay) {
    dailyHours[day] = 0;
    const daySlots = slotsByDay[day].sort((a, b) => a.start - b.start);
    for (let i = 0; i < daySlots.length; i++) {
        dailyHours[day] += (daySlots[i].end - daySlots[i].start);
        if(i < daySlots.length - 1) {
            const gap = daySlots[i+1].start - daySlots[i].end;
            if (gap > 0) totalGaps += gap;
        }
    }
  }
  
  const headCol = document.createElement('div'); headCol.className = 'grid-head hour-col'; gridContainer.appendChild(headCol);
  activeDays.forEach(d => { 
      const h = document.createElement('div'); h.className = 'grid-head'; 
      h.innerHTML = `${d} <div class="day-hours-badge">${dailyHours[d]}h</div>`;
      gridContainer.appendChild(h); 
  });
  
  const hCol = document.createElement('div'); hCol.className = 'hour-col';
  for (let h = gStartH; h < gEndH; h++) { 
      hCol.innerHTML += `<div class="hour-cell">${h}:00<br>-<br>${h+1}:00</div>`; 
  }
  gridContainer.appendChild(hCol);
  
  activeDays.forEach(day => {
    const col = document.createElement('div'); col.className = 'grid-col';
    const dayCol = document.createElement('div'); dayCol.className = 'day-col';
    dayCol.style.height = `calc(var(--grid-hour) * ${gEndH - gStartH})`;
    
    for (let i = 0; i < (gEndH - gStartH); i++) {
        dayCol.innerHTML += `<div class="day-stripe" style="top:${i*52}px;height:52px"></div>`;
    }
    
    selectedSubjs.forEach(s => {
      (s.slots || []).filter(sl => sl.day === day).forEach(sl => {
        if(sl.end <= gStartH || sl.start >= gEndH) return;
        
        const st = Math.max(sl.start, gStartH);
        const en = Math.min(sl.end, gEndH);
        const top = (st - gStartH) * 52 + 2;
        const height = ((en - st) * 52) - 4;
        const noteHtml = s.note ? `<div class="block-note">${String(s.note || '')}</div>` : '';
        
        dayCol.innerHTML += `<div class="block animate-fade" style="top:${top}px;height:${height}px;background:${s.color};border-left:4px solid rgba(0,0,0,0.2);">
            <div class="block-name">${String(s.name || '')}</div><div class="block-detail">${String(s.course || '')} | ${sl.start}:00–${sl.end}:00</div>${noteHtml}</div>`;
      });
    });
    col.appendChild(dayCol); gridContainer.appendChild(col);
  });
  
  updateTimeLine();
  
  document.getElementById('statCount').textContent = selectedSubjs.length;
  document.getElementById('statHours').textContent = totalHours;
  document.getElementById('statGaps').textContent = totalGaps;
  
  const tooltipText = selectedSubjs.length > 0 ? selectedSubjs.map(s => `- ${String(s.name || '')} (${String(s.course || '')})`).join('\n') : 'Ninguna materia seleccionada';
  document.getElementById('counterTooltip').title = tooltipText;

  const fabCount = document.getElementById('fabSelectedCount');
  if (fabCount) fabCount.textContent = selectedSubjs.length;
  renderMobileDayView(selectedSubjs, activeDays, dailyHours);
  syncMobileScheduleVisibility();
}

function updateTimeLine() {
  document.querySelectorAll('.current-time-line').forEach(e => e.remove());
  const now = new Date(); const day = now.getDay(); 
  if(day >= 1 && day <= (gSat ? 6 : 5)) {
      const h = now.getHours(); const m = now.getMinutes();
      if(h >= gStartH && h < gEndH) {
          const topPx = Math.round((h - gStartH) * 52 + (m / 60) * 52);
          const cols = document.querySelectorAll('#scheduleGrid .day-col');
          if(cols[day-1]) {
              const line = document.createElement('div'); line.className = 'current-time-line';
              line.style.cssText = `position:absolute; top:${topPx}px; left:0; right:0; height:2px; background:var(--danger); z-index:20; pointer-events:none; box-shadow: 0 0 5px rgba(255,0,0,0.5);`;
              line.innerHTML = `<div style="position:absolute; left:-4px; top:-3px; width:8px; height:8px; border-radius:50%; background:var(--danger);"></div>`;
              cols[day-1].appendChild(line);
          }
      }
  }
}
setInterval(updateTimeLine, 60000);

function renderManage() {
  const container = document.getElementById('manageGrid');
  if(subjects.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1;">${getOnboardingHTML()}</div>`;
    return;
  }

  const groupedByName = {};
  subjects.forEach(s => {
    const key = String(s.name || '').trim();
    if(!groupedByName[key]) groupedByName[key] = [];
    groupedByName[key].push(s);
  });

  let html = '';
  Object.entries(groupedByName).sort((a,b) => a[0].localeCompare(b[0])).forEach(([name, list], idx) => {
    const level = String(list[0].level || '');
    const color = list[0].color || COLORS[0];
    const hasMandatory = list.some(s => s.isMandatory === true);
    const encodedName = encodeURIComponent(name);

    html += `
      <div class="manage-card animate-fade" style="animation-delay: ${idx * 0.05}s;">
        <div class="manage-card-actions">
          <button type="button" class="global-rm-btn" onclick="deleteEntireSubject(decodeURIComponent('${encodedName}')); event.stopPropagation();" title="Borrar toda la materia">🗑️</button>
          <button type="button" class="subject-priority-toggle ${hasMandatory ? 'active' : ''}" onclick="toggleSubjectMandatory(decodeURIComponent('${encodedName}'), event)" title="${hasMandatory ? 'Quitar OBLIGATORIO' : 'Marcar como OBLIGATORIO'}">${hasMandatory ? '📌' : '📎'}</button>
        </div>

        <div class="manage-card-header">
          <div class="card-dot" style="background:${color};" aria-hidden="true"></div>
          <div class="manage-card-title-wrap">
            <div class="card-name">${name}</div>
            <div class="card-level">
              ${hasMandatory ? `<span class="mandatory-badge">OBLIGATORIO</span>` : ''}
              ${level}
            </div>
          </div>
        </div>

        <div class="parallel-heading">PARALELOS DISPONIBLES:</div>
        <div class="parallel-list">
          ${list.sort((a,b) => String(a.course||'').localeCompare(String(b.course||''), undefined, {numeric:true})).map(s => `
            <button type="button" class="parallel-btn ${gAdvancedPriority && s.isExtraPriority ? 'parallel-extra-priority' : ''}" onclick="editSubject('${String(s.id)}')" title="Editar paralelo ${String(s.course||'')}">${String(s.course||'N/A')}</button>
          `).join('')}
        </div>
      </div>`;
  });

  container.innerHTML = html;
}

function deleteEntireSubject(targetName) {
  if(confirm(`⚠️ ¿Borrar por completo la materia "${targetName}" y todos sus paralelos?`)) {
    const idsToRemove = subjects.filter(s => String(s.name || '').trim() === targetName).map(s => String(s.id));
    subjects = subjects.filter(s => String(s.name || '').trim() !== targetName);
    idsToRemove.forEach(id => selected.delete(id));
    saveData(); renderManage(); renderSidebar(); renderGrid(); renderAdvancedPriorityManager(); updateQuickParaleloSelect();
    if(document.getElementById('viewAuto').style.display === 'flex') renderAutoSelection();
    showToast(`🗑️ ${targetName} eliminada`);
  }
}

function renderAutoSelection() {
  const uniqueNames = [...new Set(subjects.map(s => String(s.name || '').trim()))];
  const container = document.getElementById('autoSubjectFilter');
  if(uniqueNames.length === 0) {
    container.innerHTML = '<p style="color:var(--muted); font-size:0.85rem; grid-column:1/-1;" class="animate-fade">Agrega materias primero para generar horarios.</p>'; return;
  }
  container.innerHTML = uniqueNames.map((name, index) => {
    const isMandatory = isSubjectMandatory(name);
    const pinHtml = isMandatory ? '<span style="color:var(--danger);" title="Obligatoria (Fija en el horario)">📌</span>' : '';
    const isChecked = !unselectedAutoFilters.has(name);
    return `
    <label class="filter-lbl animate-fade" style="animation-delay: ${index * 0.03}s">
      <input type="checkbox" value="${name}" ${isChecked ? 'checked' : ''} class="auto-filter-cb" onchange="toggleAutoFilter('${name}', this.checked)">
      <span>${pinHtml} ${name}</span>
    </label>
  `}).join('');
}

function toggleAutoFilter(name, isChecked) {
    if(isChecked) unselectedAutoFilters.delete(name);
    else unselectedAutoFilters.add(name);
}

function slotsOverlap(slotsA, slotsB) {
  for(const a of slotsA) { 
    for(const b of slotsB) { 
      if(a.day === b.day && Number(a.start) < Number(b.end) && Number(b.start) < Number(a.end)) return true; 
    } 
  } 
  return false;
}

function toggleSubject(id) {
  const targetId = String(id);
  const alertBox = document.getElementById('conflictAlert');
  if(selected.has(targetId)) { 
    selected.delete(targetId); alertBox.classList.remove('show'); 
  } else {
    const subjectToAdd = subjects.find(s => String(s.id) === targetId);
    if(!subjectToAdd) return;
    const currentSelected = subjects.filter(s => selected.has(String(s.id)));
    let conflictNames = []; let duplicateName = false;

    for(const sel of currentSelected) { 
      if(slotsOverlap(subjectToAdd.slots, sel.slots)) conflictNames.push(String(sel.name || '')); 
      if(String(sel.name || '').trim().toLowerCase() === String(subjectToAdd.name || '').trim().toLowerCase()) duplicateName = true;
    }
    
    if(duplicateName) {
      alertBox.textContent = `⚠️ Acción bloqueada: Ya tienes seleccionada "${String(subjectToAdd.name || '')}" en tu horario.`; alertBox.classList.add('show'); return;
    }
    if(conflictNames.length > 0) {
      alertBox.textContent = `⚠️ Acción bloqueada: "${String(subjectToAdd.name || '')}" cruza con "${conflictNames.join(', ')}".`; alertBox.classList.add('show'); return; 
    } 
    selected.add(targetId); alertBox.classList.remove('show'); 
  }
  document.getElementById('currentOptionLabel').textContent = ''; 
  saveData(); renderSidebar(); renderGrid();
}

function clearSelection() { 
  selected.clear(); 
  document.getElementById('conflictAlert').classList.remove('show'); 
  document.getElementById('currentOptionLabel').textContent = '';
  const sel = document.getElementById('quickParaleloSelect');
  sel.value = ''; sel.selectedIndex = 0;
  saveData(); renderSidebar(); renderGrid(); 
}

function exportSchedule() {
  if (selected.size === 0) { alert("¡El horario está vacío! Agrega materias antes de exportar."); return; }

  const grid = document.getElementById('scheduleGrid');
  const gridContainer = document.getElementById('gridScrollContainer');

  document.querySelectorAll('.current-time-line').forEach(e => e.style.display = 'none');
  if (gridContainer) gridContainer.style.display = 'block';

  const currentTheme = document.documentElement.getAttribute('data-theme');
  document.documentElement.setAttribute('data-theme', 'light');

  setTimeout(() => {
    html2canvas(grid, {
      backgroundColor: '#ffffff',
      scale: 2
    }).then(async canvas => {
      document.documentElement.setAttribute('data-theme', currentTheme);
      document.querySelectorAll('.current-time-line').forEach(e => e.style.display = 'block');
      syncMobileScheduleVisibility();

      const defaultName = "Horario_Academico.png";
      let fileName = prompt("Ingresa el nombre para la imagen:", defaultName);
      if (fileName === null) return;
      if (!fileName.trim()) fileName = defaultName;
      if (!fileName.endsWith('.png')) fileName += '.png';

      if (window.innerWidth <= 768 && navigator.canShare && navigator.share) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          const file = new File([blob], fileName, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({ files: [file], title: 'Horario Académico' });
              showToast("📸 Horario listo para compartir");
              return;
            } catch (shareErr) {
              if (shareErr && shareErr.name === 'AbortError') return;
            }
          }
        }
      }

      const link = document.createElement('a');
      link.download = fileName;
      link.href = canvas.toDataURL('image/png');
      link.click();

      showToast("📸 Horario exportado con éxito");
    }).catch(err => {
      document.documentElement.setAttribute('data-theme', currentTheme);
      document.querySelectorAll('.current-time-line').forEach(e => e.style.display = 'block');
      syncMobileScheduleVisibility();
      console.error(err);
    });
  }, 100);
}

function calculateGaps(combo) {
  let gaps = 0; const activeDays = getActiveDays(); const slotsByDay = {}; activeDays.forEach(d => slotsByDay[d] = []);
  combo.forEach(s => (s.slots||[]).forEach(sl => { if(slotsByDay[sl.day]) slotsByDay[sl.day].push({ start: Number(sl.start), end: Number(sl.end) }) }));
  for (const day in slotsByDay) {
      const ds = slotsByDay[day].sort((a,b) => a.start - b.start);
      for(let i=0; i<ds.length-1; i++) {
          const gap = ds[i+1].start - ds[i].end;
          if(gap > 0) gaps += gap;
      }
  }
  return gaps;
}

function generateAutoSchedules() {
  if(gAdvancedPriority) {
    openPriorityGenerationMenu();
    return;
  }
  runAutoGeneration('normal');
}

function runAutoGeneration(generationMode) {
  const resultsDiv = document.getElementById('autoResults');
  resultsDiv.innerHTML = '<p style="color:var(--accent);">Calculando combinaciones óptimas...</p>';
  
  const checkboxes = document.querySelectorAll('.auto-filter-cb:checked');
  const allowedSubjects = Array.from(checkboxes).map(cb => cb.value.toLowerCase());
  const mandatoryNames = [];

  setTimeout(() => {
    const groups = {};
    subjects.forEach(s => {
      const bName = String(s.name || '').trim().toLowerCase();
      if(allowedSubjects.includes(bName)) {
        if(!groups[bName]) groups[bName] = [];
        groups[bName].push(s);
        if(s.isMandatory && !mandatoryNames.includes(bName)) { mandatoryNames.push(bName); }
      }
    });
    
    const groupKeys = Object.keys(groups);
    let allValid = [];
    let iterations = 0; const MAX_ITERATIONS = 100000; 

    function backtrack(index, currentCombo) {
      if (iterations > MAX_ITERATIONS) return; 
      iterations++;
      
      if(index === groupKeys.length) {
        if(currentCombo.length >= 1) allValid.push([...currentCombo]); return;
      }
      
      const currentGroupName = groupKeys[index];
      const isMandatoryGroup = mandatoryNames.includes(currentGroupName);

      if (!isMandatoryGroup) { backtrack(index + 1, currentCombo); }

      const parallels = groups[currentGroupName];
      for(let p of parallels) {
        let conflict = false;
        for(let c of currentCombo) { if(slotsOverlap(p.slots, c.slots)) { conflict = true; break; } }
        if(!conflict) { currentCombo.push(p); backtrack(index + 1, currentCombo); currentCombo.pop(); }
      }
    }
    
    backtrack(0, []);
    
    allValid.sort((a, b) => {
      if(b.length !== a.length) return b.length - a.length;

      if(generationMode === 'advanced') {
        const extraA = a.filter(s => s.isExtraPriority === true).length;
        const extraB = b.filter(s => s.isExtraPriority === true).length;
        if(extraB !== extraA) return extraB - extraA;
      }

      const mandatoryA = a.filter(s => s.isMandatory === true).length;
      const mandatoryB = b.filter(s => s.isMandatory === true).length;
      if(mandatoryB !== mandatoryA) return mandatoryB - mandatoryA;

      const gapsA = calculateGaps(a); const gapsB = calculateGaps(b);
      if (gapsA !== gapsB) return gapsA - gapsB;
      const hA = a.reduce((acc, s) => acc + (s.slots||[]).reduce((sum,sl) => sum + (Number(sl.end) - Number(sl.start)), 0), 0);
      const hB = b.reduce((acc, s) => acc + (s.slots||[]).reduce((sum,sl) => sum + (Number(sl.end) - Number(sl.start)), 0), 0);
      return hA - hB; 
    });

    generatedCombinations = allValid;
    if (iterations > MAX_ITERATIONS) { alert("⚠️ El cálculo se detuvo por seguridad para no colgar el navegador. Mostrando los mejores resultados hallados."); }
    renderAutoResults(generationMode);
  }, 100);
}

function applyAutoCombo(idsArray, indexOption) {
  selected = new Set(idsArray.map(String)); 
  document.getElementById('currentOptionLabel').textContent = `(Viendo Opción #${indexOption})`;
  document.getElementById('quickParaleloSelect').value = '';
  saveData(); renderSidebar(); renderGrid();
  showToast(`✅ Opción #${indexOption} aplicada correctamente`); switchView('schedule');
}

function renderAutoResults(generationMode = 'normal') {
  const resultsDiv = document.getElementById('autoResults');
  document.getElementById('btnFullScript').style.display = generatedCombinations.length ? 'block' : 'none';
  document.getElementById('btnFullCatalog').style.display = generatedCombinations.length ? 'block' : 'none';

  if(generatedCombinations.length === 0) { resultsDiv.innerHTML = '<p style="color:var(--danger);" class="animate-fade">No se encontraron combinaciones viables.</p>'; return; }

  const limit = Math.min(generatedCombinations.length, 50);
  const intro = generationMode === 'advanced'
    ? `✅ [PRIORIDAD AVANZADA] - Se generaron ${generatedCombinations.length} horarios compatibles.`
    : `✅ Se generaron ${generatedCombinations.length} horarios compatibles.`;
  let html = `<p style="color:var(--accent2); font-size:0.85rem; font-weight:600; margin-bottom:8px;" class="animate-fade">${intro}</p>`;
  
  for(let i = 0; i < limit; i++) {
    const combo = generatedCombinations[i];
    const totalHours = combo.reduce((acc, s) => acc + (s.slots||[]).reduce((a,sl) => a + (Number(sl.end) - Number(sl.start)), 0), 0);
    const gaps = calculateGaps(combo);
    const idsJson = JSON.stringify(combo.map(s => String(s.id)));
    
    let subjectsHtml = combo.map(s => {
       const pinHtml = s.isMandatory ? '<span style="color:var(--danger); font-size:0.7rem; margin-right:4px;" title="Obligatoria">📌</span>' : '';
       const extraClass = generationMode === 'advanced' && s.isExtraPriority ? ' auto-extra-course' : '';
       return `<div class="auto-subject"><span class="auto-subject-name">${pinHtml}${String(s.name||'')}</span><span class="auto-subject-course${extraClass}">Paralelo: ${String(s.course||'')}</span></div>`;
    }).join('');
    
    html += `
      <div class="auto-card animate-fade" style="animation-delay: ${(i % 50) * 0.03}s">
        <div class="auto-card-header">
          <div class="auto-card-title">Opción #${i+1}</div>
          <div class="auto-card-stats">${combo.length} Materias • ${totalHours} hrs clase • ${gaps} hrs huecas</div>
        </div>
        <div>${subjectsHtml}</div>
        <button class="btn primary" style="width: 100%; margin-top: 12px; font-size:0.8rem;" onclick='applyAutoCombo(${idsJson}, ${i+1})'>Aplicar este horario</button>
      </div>`;
  }
  if(generatedCombinations.length > 50) html += `<div style="text-align:center; color:var(--muted); font-size:0.8rem; margin-top:10px;">Mostrando las 50 mejores opciones.</div>`;
  resultsDiv.innerHTML = html;
}

function downloadFullScript() {
  if(!generatedCombinations.length) return;
  let txt = `TODAS LAS POSIBILIDADES DE HORARIOS\n===============================================\n\n`;
  generatedCombinations.forEach((combo, index) => {
    const totalHours = combo.reduce((acc, s) => acc + (s.slots||[]).reduce((a,sl) => a + (Number(sl.end) - Number(sl.start)), 0), 0);
    const gaps = calculateGaps(combo);
    txt += `--- OPCIÓN #${index + 1} ---\nResumen: ${combo.length} Materias | ${totalHours} Horas totales | ${gaps} Horas huecas\n`;
    combo.forEach(s => { txt += ` > ${String(s.name||'')} - ${String(s.course||'')}\n`; }); txt += `\n`;
  });
  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'Posibilidades_Horarios.txt'; link.click();
}

function downloadHTMLCatalog() {
  if(!generatedCombinations.length) return;
  const expBg = isLightMode ? '#f8f9fa' : '#131314'; const expSurf = isLightMode ? '#ffffff' : '#1e1f20'; const expSurf2 = isLightMode ? '#f1f3f4' : '#282a2c'; const expBorder = isLightMode ? '#dadce0' : '#444746'; const expText = isLightMode ? '#202124' : '#e3e3e3'; const expAccent = isLightMode ? '#1a73e8' : '#e5c07b'; const expGridBg = isLightMode ? '#ffffff' : 'rgb(255, 247, 247)';

  const activeDays = getActiveDays();
  const activeHours = Array.from({length: gEndH - gStartH}, (_,i) => gStartH + i);

  let htmlContent = `
  <!DOCTYPE html>
  <html lang="es">
  <head>
    <meta charset="UTF-8"><title>Catálogo de Horarios Generados</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { background: ${expBg}; color: ${expText}; font-family: sans-serif; padding: 40px; margin: 0; }
      h1 { text-align: center; color: ${isLightMode ? '#1a73e8' : '#a8c7fa'}; margin-bottom: 40px; }
      .schedule-container { margin-bottom: 60px; background: ${expSurf}; padding: 20px; border-radius: 12px; border: 1px solid ${expBorder}; overflow-x: auto; }
      .schedule-title { font-size: 1.2rem; font-weight: bold; margin-bottom: 15px; color: ${expAccent}; }
      .grid-wrap { display:grid; grid-template-columns:60px repeat(${activeDays.length},1fr); border:1px solid ${expBorder}; border-radius:12px; overflow:hidden; background:${expGridBg}; min-width: 700px; }
      .grid-head { background:${expSurf2}; padding:12px 6px; text-align:center; font-size:12px; font-weight:bold; color:${isLightMode?'#5f6368':'#c4c7c5'}; text-transform:uppercase; border-bottom:1px solid ${expBorder}; }
      .grid-head:first-child { border-right:1px solid rgba(0,0,0,0.08); }
      .grid-col { position:relative; border-right:1px solid rgba(0,0,0,0.08); }
      .grid-col:last-child { border-right:none; }
      .hour-col { border-right:1px solid rgba(0,0,0,0.08); }
      .hour-cell { height:52px; max-height:52px; overflow:hidden; border-bottom:1px solid rgba(0,0,0,0.08); display:flex; align-items:center; justify-content:center; padding:0 4px; font-size:10px; color:#666; font-weight:bold; text-align:center; line-height:1.2; }
      .hour-cell:last-child { border-bottom:none; }
      .day-col { position:relative; height:calc(52px * ${activeHours.length}); }
      .day-stripe { position:absolute; left:0; right:0; border-bottom:1px solid rgba(0,0,0,0.08); }
      .block { position:absolute; left:4px; right:4px; border-radius:6px; padding:6px 8px; font-size:11px; overflow:hidden; border:1px solid rgba(0,0,0,0.1); box-shadow:0 2px 6px rgba(0,0,0,.3); color:#131314; display:flex; flex-direction:column; border-left:4px solid rgba(0,0,0,0.2);}
      .block-name { font-size:13px; font-weight:bold; margin-bottom:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; line-height:1.1;}
      .block-detail { color:#333; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:11px; line-height:1.1;}
    </style>
  </head>
  <body><h1>Catálogo de Horarios Generados</h1>
  `;

  generatedCombinations.forEach((combo, index) => {
    const totalHours = combo.reduce((acc, s) => acc + (s.slots||[]).reduce((a,sl) => a + (Number(sl.end) - Number(sl.start)), 0), 0);
    const gaps = calculateGaps(combo);
    let gridHTML = `<div class="grid-head hour-col"></div>`;
    activeDays.forEach(d => gridHTML += `<div class="grid-head">${d}</div>`);
    gridHTML += `<div class="hour-col">`;
    activeHours.forEach(h => gridHTML += `<div class="hour-cell">${h}:00<br>-<br>${h+1}:00</div>`);
    gridHTML += `</div>`;
    activeDays.forEach(day => {
      gridHTML += `<div class="grid-col"><div class="day-col">`;
      activeHours.forEach((_,i) => gridHTML += `<div class="day-stripe" style="top:${i*52}px;height:52px"></div>`);
      combo.forEach(s => {
        (s.slots||[]).filter(sl => sl.day === day).forEach(sl => {
          if(sl.end <= gStartH || sl.start >= gEndH) return;
          const st = Math.max(sl.start, gStartH); const en = Math.min(sl.end, gEndH);
          const top = (st - gStartH) * 52 + 2; const height = ((en - st) * 52) - 4;
          gridHTML += `<div class="block" style="top:${top}px;height:${height}px;background:${s.color};border-left:4px solid rgba(0,0,0,0.2);"><div class="block-name">${String(s.name||'')}</div><div class="block-detail">${String(s.course||'')} | ${sl.start}:00–${sl.end}:00</div></div>`;
        });
      });
      gridHTML += `</div></div>`;
    });
    htmlContent += `<div class="schedule-container"><div class="schedule-title">Opción #${index + 1} - ${combo.length} Materias (${totalHours}h, ${gaps}h huecas)</div><div class="grid-wrap">${gridHTML}</div></div>`;
  });
  htmlContent += `</body></html>`;
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'Catalogo_Horarios.html'; link.click();
}

document.addEventListener('keydown', e => {
    if(e.key !== 'Escape') return;
    if(document.getElementById('confirmClearOverlay')?.classList.contains('show')) { closeConfirmClear(); return; }
    if(document.getElementById('generationChoiceOverlay')?.classList.contains('show')) { closePriorityGenerationMenu(); return; }
    if(document.getElementById('overlay').classList.contains('show')) { closeModal(); return; }
    if(document.getElementById('settingsOverlay').classList.contains('show')) closeSettings();
});

function syncMandatoryFieldVisibility() {
  const group = document.getElementById('mandatoryFieldGroup');
  const checkbox = document.getElementById('fMandatory');
  const input = document.getElementById('fName');
  if(!group || !checkbox || !input) return;

  const name = String(input.value || '').trim();
  const exists = subjects.some(s => normalizeSubjectName(s.name) === normalizeSubjectName(name));
  const shouldShow = !editingId && !exists;
  group.style.display = shouldShow ? 'flex' : 'none';
}

document.getElementById('fName').addEventListener('input', function(e) {
  const inputName = String(e.target.value || '').trim();
  const existingSubject = subjects.find(s => normalizeSubjectName(s.name) === normalizeSubjectName(inputName));
  if (existingSubject) {
      document.getElementById('fLevel').value = String(existingSubject.level || '').replace(/\D/g, '');
      chosenColor = existingSubject.color || COLORS[0];
      document.getElementById('fMandatory').checked = existingSubject.isMandatory === true;
      renderColorRow();
      if(gMode === 'grid') buildInputGrid();
  } else if (!editingId) {
      document.getElementById('fMandatory').checked = false;
  }
  syncMandatoryFieldVisibility();
});

document.getElementById('fName').addEventListener('change', syncMandatoryFieldVisibility);

function editSubject(id) { openModal(String(id)); }

function openModal(id) {
  if (id === 'undefined' || id === 'null' || typeof id === 'object') id = null;
  editingId = id || null; slots = []; chosenColor = COLORS[0]; activeGridCells.clear();
  updateDatalist(); 
  
  if(editingId) {
    const s = subjects.find(x => String(x.id) === String(editingId));
    if(!s) { showToast("⚠️ Error: Paralelo no encontrado."); return; }
    
    document.getElementById('modalTitle').textContent = 'Editar Paralelo';
    document.getElementById('fName').value = String(s.name || '');
    document.getElementById('fLevel').value = String(s.level || '').replace(/\D/g, '');
    document.getElementById('fCourse').value = String(s.course || '').replace('P-', '').replace('(Copia)', '').trim();
    document.getElementById('fNote').value = String(s.note || '');
    document.getElementById('fMandatory').checked = isSubjectMandatory(s.name);
    const extraToggle = document.getElementById('fExtraPriority');
    if(extraToggle) extraToggle.checked = s.isExtraPriority === true;
    chosenColor = s.color || COLORS[0]; 
    slots = (s.slots || []).map(sl => ({...sl}));
    document.getElementById('btnModalDelete').style.display = 'block'; 
  } else {
    document.getElementById('modalTitle').textContent = 'Nueva Materia / Paralelo';
    document.getElementById('fName').value = ''; document.getElementById('fLevel').value = ''; 
    document.getElementById('fCourse').value = ''; document.getElementById('fNote').value = '';
    document.getElementById('fMandatory').checked = false;
    const extraToggle = document.getElementById('fExtraPriority');
    if(extraToggle) extraToggle.checked = false;
    slots = [{day:'LUNES', start:7, end:8}];
    document.getElementById('btnModalDelete').style.display = 'none'; 
  }
  renderColorRow();
  syncMandatoryFieldVisibility();

  const advancedSetting = document.getElementById('advancedParallelSetting');
  if(advancedSetting) advancedSetting.style.display = gAdvancedPriority ? 'flex' : 'none';
  if(!gAdvancedPriority) {
    const extraToggle = document.getElementById('fExtraPriority');
    if(extraToggle) extraToggle.checked = false;
  }
  
  document.getElementById('lblModeIndicator').textContent = gMode === 'grid' ? '(Modo Cuadrícula)' : '(Modo Lista)';
  document.getElementById('containerGridMode').style.display = gMode === 'grid' ? 'block' : 'none';
  document.getElementById('containerListMode').style.display = gMode === 'list' ? 'block' : 'none';
  
  if (gMode === 'grid') { 
      slots.forEach(sl => { for(let h = sl.start; h < sl.end; h++) activeGridCells.add(`${sl.day}-${h}`); }); 
      buildInputGrid(); 
  } 
  else { renderSlots(slots); }

  document.getElementById('mainSidebar')?.classList.remove('show');
  document.getElementById('sidebarOverlay')?.classList.remove('show');
  document.getElementById('overlay').classList.add('show');
}

function closeModal() { document.getElementById('overlay').classList.remove('show'); editingId = null; }

function renderColorRow() {
  const row = document.getElementById('colorRow');
  row.innerHTML = COLORS.map(c => `<div class="color-dot ${c===chosenColor?'selected':''}" style="background:${c}" onclick="selectColor('${c}')"></div>`).join('');
}

function selectColor(c) { chosenColor = c; renderColorRow(); if(gMode === 'grid') buildInputGrid(); }

let isModalPainting = false;
let modalPaintMode = 'paint';

function buildInputGrid() {
  const activeDays = getActiveDays();
  let html = '<tr><th>Hora</th>' + activeDays.map(d => `<th>${d.substring(0,3)}</th>`).join('') + '</tr>';
  for(let h = 7; h <= 19; h++) {
    html += `<tr><td class="time-lbl">${h}:00 - ${h+1}:00</td>`;
    activeDays.forEach(d => {
      const cellId = `${d}-${h}`; const isActive = activeGridCells.has(cellId);
      html += `<td data-cell="${cellId}" style="${isActive ? `background-color: ${chosenColor};` : ''}" class="${isActive?'active':''}"></td>`;
    });
    html += '</tr>';
  }
  document.getElementById('inputGridTable').innerHTML = html;
}

function toggleGridCell(cellId) { activeGridCells.has(cellId) ? activeGridCells.delete(cellId) : activeGridCells.add(cellId); buildInputGrid(); }

const inputGridTableEl = document.getElementById('inputGridTable');
if (inputGridTableEl) {
  inputGridTableEl.addEventListener('pointerdown', (e) => {
    const td = e.target.closest('td[data-cell]');
    if (!td) return;
    e.preventDefault();
    const cellId = td.dataset.cell;
    isModalPainting = true;
    modalPaintMode = activeGridCells.has(cellId) ? 'erase' : 'paint';
    if (modalPaintMode === 'paint') activeGridCells.add(cellId);
    else activeGridCells.delete(cellId);
    buildInputGrid();
  });

  inputGridTableEl.addEventListener('pointermove', (e) => {
    if (!isModalPainting) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const td = el ? el.closest('td[data-cell]') : null;
    if (!td) return;
    const cellId = td.dataset.cell;
    if (modalPaintMode === 'paint' && !activeGridCells.has(cellId)) {
      activeGridCells.add(cellId);
      buildInputGrid();
    } else if (modalPaintMode === 'erase' && activeGridCells.has(cellId)) {
      activeGridCells.delete(cellId);
      buildInputGrid();
    }
  });
}

window.addEventListener('pointerup', () => { isModalPainting = false; });
window.addEventListener('pointercancel', () => { isModalPainting = false; });

function toggleGridCell(cellId) { activeGridCells.has(cellId) ? activeGridCells.delete(cellId) : activeGridCells.add(cellId); buildInputGrid(); }

function renderSlots(slotsToRender) {
  const activeDays = getActiveDays();
  const list = document.getElementById('slotList');
  list.innerHTML = (slotsToRender||[]).map(sl => `<div class="slot-row"><select class="s-day">${activeDays.map(d=>`<option ${sl.day===d?'selected':''}>${d}</option>`).join('')}</select><input type="number" min="7" max="19" class="s-start" value="${sl.start}" placeholder="Inicio"><input type="number" min="8" max="20" class="s-end" value="${sl.end}" placeholder="Fin"><button class="rm-btn" onclick="this.closest('.slot-row').remove()">✕</button></div>`).join('');
}

function addSlot() {
  const activeDays = getActiveDays();
  const list = document.getElementById('slotList');
  const lastRow = list.lastElementChild;
  let defaultDay = 'LUNES';
  if (lastRow) { const sel = lastRow.querySelector('.s-day'); if (sel) defaultDay = sel.value; }

  const div = document.createElement('div'); div.className = 'slot-row animate-fade';
  div.innerHTML = `<select class="s-day">${activeDays.map(d=>`<option ${d===defaultDay?'selected':''}>${d}</option>`).join('')}</select><input type="number" min="7" max="19" class="s-start" value="7" placeholder="Inicio"><input type="number" min="8" max="20" class="s-end" value="8" placeholder="Fin"><button class="rm-btn" onclick="this.closest('.slot-row').remove()">✕</button>`;
  list.appendChild(div);
}

function saveSubject() {
  const name = String(document.getElementById('fName').value || '').trim();
  if(!name) { alert('Ingresa el nombre de la materia'); return; }
  
  const courseInput = String(document.getElementById('fCourse').value || '').trim() || '1';
  const formattedCourse = 'P-' + courseInput;
  const levelInput = String(document.getElementById('fLevel').value || '').trim() || '1';
  const formattedLevel = 'Semestre ' + levelInput;
  
  const isDuplicate = subjects.some(s => String(s.id) !== String(editingId) && normalizeSubjectName(s.name) === normalizeSubjectName(name) && String(s.course || '') === formattedCourse);
  if(isDuplicate) {
      alert(`⚠️ Ya existe "${name}" en el paralelo ${formattedCourse}.\\nSi deseas cambiar sus horas, edita el paralelo existente.`);
      return;
  }

  let currentSlots = [];
  if (gMode === 'grid') {
    getActiveDays().forEach(day => {
      let hoursActive = []; for(let h=7; h<=19; h++) { if(activeGridCells.has(`${day}-${h}`)) hoursActive.push(h); }
      if(hoursActive.length === 0) return;
      hoursActive.sort((a,b)=>a-b); let start = hoursActive[0], prev = hoursActive[0];
      for(let i=1;i<hoursActive.length;i++) { if(hoursActive[i] === prev + 1) prev = hoursActive[i]; else { currentSlots.push({day: day, start: start, end: prev + 1}); start = hoursActive[i]; prev = hoursActive[i]; } }
      currentSlots.push({day: day, start: start, end: prev + 1});
    });
  } else {
      const slotRows = document.querySelectorAll('.slot-row');
      let invalidTime = false; let internalConflict = false;
      slotRows.forEach(row => {
        const d = row.querySelector('.s-day').value;
        const st = parseInt(row.querySelector('.s-start').value, 10);
        const en = parseInt(row.querySelector('.s-end').value, 10);
        if(isNaN(st) || isNaN(en) || st < 7 || en > 20 || st >= en) { invalidTime = true; } 
        else {
            currentSlots.forEach(existing => { if(existing.day === d && st < existing.end && en > existing.start) internalConflict = true; });
            currentSlots.push({day: d, start: st, end: en});
        }
      });
      if(invalidTime) { alert('⚠️ Hay horas inválidas. Asegúrate de usar formato 24h (7 a 20), sin decimales, y que la hora de inicio sea menor a la de fin.'); return; }
      if(internalConflict) { alert('⚠️ Hay bloques de horas que se cruzan entre sí en este mismo paralelo. Corrige las horas.'); return; }
  }

  if(currentSlots.length === 0) { alert('Agrega al menos un bloque horario válido'); return; }

  const noteVal = String(document.getElementById('fNote').value || '').trim();
  const editingSubject = editingId ? subjects.find(x => String(x.id) === String(editingId)) : null;
  const nameAlreadyExists = subjects.some(s => String(s.id) !== String(editingId) && normalizeSubjectName(s.name) === normalizeSubjectName(name));
  const groupMandatory = nameAlreadyExists ? isSubjectMandatory(name) : false;
  const requestedMandatory = !nameAlreadyExists && !editingId ? document.getElementById('fMandatory').checked : groupMandatory;
  const extraToggle = document.getElementById('fExtraPriority');
  const sameOriginalName = editingSubject && normalizeSubjectName(editingSubject.name) === normalizeSubjectName(name);
  const isExtraPriority = gAdvancedPriority
    ? (extraToggle ? extraToggle.checked : false)
    : (sameOriginalName ? editingSubject.isExtraPriority === true : false);
  const finalMandatory = isExtraPriority ? true : requestedMandatory;

  const s = {
    id: editingId || getNextId(), name,
    level: formattedLevel,
    course: formattedCourse, color: chosenColor, slots: currentSlots, note: noteVal,
    isMandatory: finalMandatory,
    isExtraPriority: isExtraPriority
  };

  if(editingId) { 
      const idx = subjects.findIndex(x => String(x.id) === String(editingId)); 
      if(idx !== -1) subjects[idx] = s; 
  } else { 
      subjects.push(s); 
  }

  if(finalMandatory || isExtraPriority) {
    subjects.forEach(item => {
      if(normalizeSubjectName(item.name) === normalizeSubjectName(name)) item.isMandatory = true;
    });
  }
  normalizePriorityState();
  
  saveData(); closeModal(); renderSidebar(); renderGrid(); renderManage(); renderAutoSelection(); renderAdvancedPriorityManager(); updateDatalist(); updateQuickParaleloSelect();
  showToast("✅ Materia guardada con éxito");
}

function deleteSubjectFromModal() {
  if(!editingId) return;
  if(!confirm('¿Eliminar este paralelo permanentemente?')) return;
  subjects = subjects.filter(s => String(s.id) !== String(editingId)); 
  selected.delete(String(editingId)); 
  selected.delete(Number(editingId)); 
  saveData(); closeModal(); renderSidebar(); renderGrid(); renderManage(); renderAutoSelection(); renderAdvancedPriorityManager(); updateDatalist(); updateQuickParaleloSelect();
  showToast("🗑️ Paralelo eliminado");
}

function updateMobileFloatingControls() {
  const fab = document.getElementById('mobileFabSubjects');
  if (!fab) return;
  const isMobile = window.innerWidth <= 768;
  const isScheduleView = document.getElementById('viewSchedule').style.display !== 'none';
  fab.style.display = (isMobile && isScheduleView) ? 'inline-flex' : 'none';
}

function switchView(v) {
  document.getElementById('viewSchedule').style.display = v==='schedule' ? 'flex' : 'none';
  document.getElementById('viewManage').style.display   = v==='manage'   ? 'flex' : 'none';
  document.getElementById('viewAuto').style.display     = v==='auto'     ? 'flex' : 'none';

  document.getElementById('mainSidebar')?.classList.remove('show');
  document.getElementById('sidebarOverlay')?.classList.remove('show');

  document.querySelectorAll('.tab').forEach((t,i) => { t.classList.toggle('active', (v==='schedule'&&i===0)||(v==='auto'&&i===1)||(v==='manage'&&i===2)); });
  document.querySelectorAll('.mobile-nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === v);
  });

  updateMobileFloatingControls();

  if(v==='manage') renderManage();
  if(v==='auto') renderAutoSelection();
  if(v==='schedule') {
    updateTimeLine();
    syncMobileScheduleVisibility();
  }
}

function toggleMobileSidebar() {
  const sidebar = document.getElementById('mainSidebar');
  const overlay = document.getElementById('sidebarOverlay');
  sidebar.classList.toggle('show'); overlay.classList.toggle('show');
}

window.addEventListener('resize', () => {
  updateMobileFloatingControls();
  syncMobileScheduleVisibility();
});

document.getElementById('overlay').addEventListener('click', e => { if(e.target === document.getElementById('overlay')) closeModal(); });
document.getElementById('generationChoiceOverlay')?.addEventListener('click', e => { if(e.target === document.getElementById('generationChoiceOverlay')) closePriorityGenerationMenu(); });
document.getElementById('settingsOverlay')?.addEventListener('click', e => { if(e.target === document.getElementById('settingsOverlay')) closeSettings(); });
document.getElementById('confirmClearOverlay')?.addEventListener('click', e => { if(e.target === document.getElementById('confirmClearOverlay')) closeConfirmClear(); });

loadData(); renderSidebar(); renderGrid(); renderAutoSelection(); renderManage(); renderAdvancedPriorityManager(); updateDatalist(); updateQuickParaleloSelect();
updateMobileFloatingControls();

// TimeGrid source privado
