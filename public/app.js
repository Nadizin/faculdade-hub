/* =========================================================================
   Faculdade Hub — Moodle Mobile API Dashboard & Boletim
   ========================================================================= */

const state = {
  currentView: 'dashboard', // dashboard | tasks | aps | assignments | its-over | courses | course-detail | boletim | calendar | notifications | hidden | tokens
  dashboard: null,
  tokenData: null,
  selectedCourseId: null,
  courseDetailCache: {},
  courseActiveTab: 'contents', // contents | tasks | grades
  courseFocusOnly: true,
  revealTokens: false,
  respondState: null,
  searchQuery: '',
  boletimFilter: 'all', // all | graded | pending
  tasksSubTab: 'all', // all | aps | assignments | completed | its_over
  tasksUrgency: 'all', // all | overdue | urgent | week | nodate
  coursesSubTab: 'list', // list | boletim
  taskFilters: {
    bucket: 'todo',
    courseId: 'all',
    type: 'all',
    layout: 'list'
  },
  courseFilter: 'active',
  notifFilter: 'all',
  calendarDate: new Date(),
  calendarCourseId: 'all',
  calendarShowOpens: false,
  calendarHideDone: true,
  selectedCalendarDay: null,
  activeSnippetTab: 'url'
};

/* ------------------------- SVG Icon Helper ------------------------- */

const SVG_PATHS = {
  assign: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  quiz: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h6"/><path d="M9 11h6"/>',
  resource: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  page: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  forum: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  url: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  custom: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
  key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  file: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-5"/><path d="M12 16V8"/><path d="M17 16v-3"/>',
  eyeOff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
};

function svgIcon(name, size = 14) {
  const path = SVG_PATHS[name] || SVG_PATHS.page;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;">${path}</svg>`;
}

function getModIcon(modname) {
  const map = {
    assign: 'assign',
    quiz: 'quiz',
    resource: 'resource',
    folder: 'folder',
    page: 'page',
    forum: 'forum',
    url: 'url',
    book: 'book',
    custom: 'custom'
  };
  return svgIcon(map[modname] || 'page', 13);
}

function getModTypeLabel(modname, itemtype) {
  if (itemtype === 'manual') return 'Manual';
  const labels = {
    assign: 'Tarefa',
    quiz: 'Questionário',
    forum: 'Fórum',
    workshop: 'Laboratório',
    lesson: 'Lição',
    h5pactivity: 'H5P',
    scorm: 'SCORM',
    attendance: 'Presença'
  };
  return labels[modname] || 'Avaliação';
}

/* ------------------------- Utility Helpers ------------------------- */

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPtBrNumber(num) {
  if (num === null || num === undefined || Number.isNaN(Number(num))) return '-';
  return Number(num).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = String(message || '');
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
    setTimeout(() => el.remove(), 200);
  }, 3200);
}

async function copyToClipboard(text, label = 'Texto') {
  if (!text) {
    showToast(`Nenhum ${label} configurado para copiar.`);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} copiado.`);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(`${label} copiado.`);
  }
}

function maskToken(token) {
  if (!token) return 'Não configurado';
  if (state.revealTokens) return token;
  if (token.length <= 10) return '••••••••';
  return `${token.slice(0, 6)}••••••••••••${token.slice(-4)}`;
}

function formatDateTime(unixSec) {
  if (!unixSec || Number(unixSec) <= 0) return 'Sem prazo';
  const d = new Date(Number(unixSec) * 1000);
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatRelativeTime(unixSec) {
  if (!unixSec || Number(unixSec) <= 0) return 'Sem prazo';
  const nowSec = Math.floor(Date.now() / 1000);
  const diff = Number(unixSec) - nowSec;
  const abs = Math.abs(diff);

  const hours = Math.floor(abs / 3600);
  const days = Math.floor(abs / 86400);
  const mins = Math.max(1, Math.floor((abs % 3600) / 60));

  if (diff < 0) {
    if (days >= 1) return `atrasada há ${days}d ${hours % 24}h`;
    if (hours >= 1) return `atrasada há ${hours}h ${mins}min`;
    return `atrasada há ${mins} min`;
  }
  if (days >= 1) return `faltam ${days}d ${hours % 24}h`;
  if (hours >= 1) return `faltam ${hours}h ${mins}min`;
  return `faltam ${mins} min`;
}

function formatFileSize(bytes) {
  if (!bytes || Number(bytes) <= 0) return '';
  const b = Number(bytes);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

window.openModal = openModal;
window.closeModal = closeModal;

/**
 * Resolve gradeSummary for a course from detail response, course object, or flat grades fallback
 */
function resolveGradeSummary(rawGrades, gradeSummary, course) {
  if (gradeSummary && Array.isArray(gradeSummary.groups) && gradeSummary.finalGrade) {
    return gradeSummary;
  }
  if (course?.gradeSummary && Array.isArray(course.gradeSummary.groups) && course.gradeSummary.finalGrade) {
    return course.gradeSummary;
  }

  const list = Array.isArray(rawGrades) ? rawGrades : [];
  if (list.length === 0) {
    return {
      groups: [],
      items: [],
      categoryTotals: [],
      finalGrade: {
        label: 'Nota Final',
        moodleRaw: null,
        moodleFormatted: course?.currentGrade || '-',
        hasOfficialFinal: Boolean(course?.currentGrade && course.currentGrade !== '-'),
        grademin: null,
        grademax: null,
        percentageformatted: course?.currentPercentage || '-',
        accumulatedSum: null,
        gradedCount: 0,
        totalItemsCount: 0
      }
    };
  }

  const courseItem = list.find(i => i.itemtype === 'course') || null;
  const individual = list.filter(i => i.itemtype === 'mod' || i.itemtype === 'manual' || !i.itemtype);
  const categoryMap = new Map();
  for (const gi of list) {
    if (gi.itemtype === 'category' && gi.cmid === undefined) {
      categoryMap.set(Number(gi.categoryid || gi.id), gi);
    }
  }

  let sum = null;
  let gradedCount = 0;
  const normalized = individual.map(gi => {
    const gf = String(gi.gradeformatted || '-').trim() || '-';
    const raw = typeof gi.graderaw === 'number' && !Number.isNaN(gi.graderaw) ? gi.graderaw : null;
    const hasGrade = raw !== null || gf !== '-';
    if (hasGrade) gradedCount += 1;
    if (raw !== null) sum = Math.round(((sum || 0) + raw) * 100) / 100;
    return {
      ...gi,
      gradeformatted: gf,
      graderaw: raw,
      hasGrade
    };
  });

  const moodleFmt = courseItem ? String(courseItem.gradeformatted || '-').trim() || '-' : course?.currentGrade || '-';
  return {
    groups: normalized.length > 0 ? [{ key: 'all', categoryId: null, groupName: 'Avaliações', items: normalized, subtotal: null, gradedCount, totalCount: normalized.length, sumGraded: sum }] : [],
    items: normalized,
    categoryTotals: [...categoryMap.values()],
    finalGrade: {
      label: courseItem?.itemname || 'Nota Final',
      moodleRaw: courseItem && typeof courseItem.graderaw === 'number' ? courseItem.graderaw : null,
      moodleFormatted: moodleFmt,
      hasOfficialFinal: moodleFmt !== '-' && moodleFmt !== '',
      grademin: courseItem?.grademin ?? null,
      grademax: courseItem?.grademax ?? null,
      percentageformatted: courseItem?.percentageformatted || '-',
      accumulatedSum: gradedCount > 0 ? sum : null,
      gradedCount,
      totalItemsCount: normalized.length
    }
  };
}

function getCourseGradeDisplay(course) {
  const gs = resolveGradeSummary(null, course?.gradeSummary, course);
  const fg = gs.finalGrade;
  if (fg.hasOfficialFinal) {
    return { text: fg.moodleFormatted, isOfficial: true, isPartial: false, hasAny: true, fg, gs };
  }
  if (fg.accumulatedSum !== null && fg.gradedCount > 0) {
    return { text: `${formatPtBrNumber(fg.accumulatedSum)} pts`, isOfficial: false, isPartial: true, hasAny: true, fg, gs };
  }
  return { text: '—', isOfficial: false, isPartial: false, hasAny: false, fg, gs };
}

/* ------------------------- API Fetching ------------------------- */

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

async function loadInitialData(forceRefresh = false) {
  try {
    const [dash, tok] = await Promise.all([
      apiFetch(`/api/dashboard${forceRefresh ? '?refresh=1' : ''}`),
      apiFetch('/api/tokens')
    ]);
    state.dashboard = dash;
    state.tokenData = tok;
    updateShellUI();
    renderCurrentView();
    if (dash.syncWarning) {
      showToast(`Aviso na sincronização: ${dash.syncWarning}`);
    } else if (dash.syncError) {
      showToast(`Erro ao conectar no Moodle: ${dash.syncError}`);
    }
  } catch (err) {
    showToast(`Falha ao carregar dados: ${err.message}`);
  }
}

/* ------------------------- Shell & Sidebar UI ------------------------- */

function updateShellUI() {
  const dash = state.dashboard;
  const tok = state.tokenData;
  if (!dash) return;

  const activeCourses = (dash.courses || []).filter(c => !c.hidden);

  const dashBadge = document.getElementById('nav-badge-dashboard');
  if (dashBadge) dashBadge.textContent = dash.stats.pendingCount;
  const tasksBadge = document.getElementById('nav-badge-tasks');
  if (tasksBadge) tasksBadge.textContent = dash.stats.pendingCount;
  const apsPending = (dash.tasks || []).filter(t => !t.hidden && !t.completed && t.urgency !== 'its_over' && t.type === 'quiz').length;
  const assignPending = (dash.tasks || []).filter(t => !t.hidden && !t.completed && t.urgency !== 'its_over' && ['assign', 'workshop', 'custom'].includes(t.type)).length;
  const apsBadge = document.getElementById('nav-badge-aps');
  if (apsBadge) apsBadge.textContent = apsPending;
  const assignBadge = document.getElementById('nav-badge-assignments');
  if (assignBadge) assignBadge.textContent = assignPending;
  const hiddenCoursesCount = (dash.courses || []).filter(c => c.hidden).length;
  const hiddenBadge = document.getElementById('nav-badge-hidden');
  if (hiddenBadge) hiddenBadge.textContent = (dash.stats.hiddenCount || 0) + hiddenCoursesCount;
  const coursesBadge = document.getElementById('nav-badge-courses');
  if (coursesBadge) coursesBadge.textContent = dash.stats.totalCourses;
  const notifBadge = document.getElementById('nav-badge-notifications');
  if (notifBadge) {
    const unreadCount = dash.stats.unreadNotificationsCount || 0;
    notifBadge.textContent = unreadCount;
    notifBadge.style.display = unreadCount > 0 ? 'inline-flex' : 'none';
  }

  const boletimBadge = document.getElementById('nav-badge-boletim');
  if (boletimBadge) {
    const gradedCourses = activeCourses.filter(c => getCourseGradeDisplay(c).hasAny).length;
    boletimBadge.textContent = gradedCourses;
  }

  const siteInfo = dash.siteInfo || {};
  const initials = (siteInfo.fullname || 'Estudante')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0].toUpperCase())
    .join('');

  document.getElementById('sidebar-user-avatar').textContent = initials || 'FH';
  document.getElementById('sidebar-user-name').textContent = siteInfo.fullname || 'Estudante';

  const dot = document.getElementById('sidebar-status-dot');
  const statusText = document.getElementById('sidebar-status-text');
  if (dash.isDemo) {
    dot.className = 'status-indicator demo';
    statusText.textContent = 'Modo demo';
  } else {
    dot.className = 'status-indicator';
    statusText.textContent = 'Conectado';
  }

  const activeToken = tok?.config?.wstoken || '';
  const tokenPreviewEl = document.getElementById('sidebar-token-preview');
  if (tokenPreviewEl) {
    tokenPreviewEl.textContent = activeToken ? maskToken(activeToken) : 'Configure seu token';
  }

  const ctCourse = document.getElementById('ct-course');
  if (ctCourse) {
    ctCourse.innerHTML =
      `<option value="0">Geral / Pessoal</option>` +
      activeCourses.map(c => `<option value="${c.id}">${escapeHtml(c.alias || c.fullname)}</option>`).join('');
  }
}

function switchView(viewName, courseId = null) {
  let targetView = viewName;
  if (viewName === 'aps') {
    state.tasksSubTab = 'aps';
    state.tasksUrgency = 'all';
    targetView = 'tasks';
  } else if (viewName === 'assignments') {
    state.tasksSubTab = 'assignments';
    state.tasksUrgency = 'all';
    targetView = 'tasks';
  } else if (viewName === 'its-over') {
    state.tasksSubTab = 'its_over';
    state.tasksUrgency = 'all';
    targetView = 'tasks';
  } else if (viewName === 'boletim') {
    state.coursesSubTab = 'boletim';
    targetView = 'courses';
  }

  state.currentView = targetView;
  if (courseId !== null) state.selectedCourseId = Number(courseId);

  document.querySelectorAll('.nav-item').forEach(btn => {
    const v = btn.getAttribute('data-view');
    const isActive =
      v === targetView ||
      (targetView === 'course-detail' && v === 'courses');
    btn.classList.toggle('active', isActive);
  });

  document.getElementById('sidebar')?.classList.remove('open');

  const headings = {
    dashboard: ['Visão Geral', 'Entregas pendentes, notas das matérias e avisos do Moodle'],
    tasks: ['Atividades', 'Todas as tarefas, APs, trabalhos, concluídas e prazos encerrados'],
    courses: ['Matérias', 'Disciplinas ativas, materiais e boletim consolidado'],
    'course-detail': ['Detalhes da Matéria', 'Conteúdos essenciais, tarefas e boletim individual'],
    calendar: ['Calendário', 'Agenda cronológica de prazos e mini-calendário mensal'],
    notifications: ['Notificações', 'Alertas de prazo e mensagens do Moodle'],
    hidden: ['Itens Ocultos', 'Matérias e atividades removidas da visualização principal'],
    tokens: ['Tokens e API', 'Credenciais, endpoints e exportação de autenticação']
  };

  const [title, sub] = headings[targetView] || headings.dashboard;
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-subtitle').textContent = sub;

  renderCurrentView();
}

window.switchView = switchView;

function renderCurrentView() {
  const container = document.getElementById('main-content');
  if (!container || !state.dashboard) return;

  if (state.currentView === 'dashboard') {
    renderDashboard(container);
  } else if (state.currentView === 'tasks') {
    renderTasksView(container);
  } else if (state.currentView === 'courses') {
    renderCoursesView(container);
  } else if (state.currentView === 'course-detail') {
    renderCourseDetailView(container);
  } else if (state.currentView === 'calendar') {
    renderCalendarView(container);
  } else if (state.currentView === 'notifications') {
    renderNotificationsView(container);
  } else if (state.currentView === 'hidden') {
    renderHiddenTasksView(container);
  } else if (state.currentView === 'tokens') {
    renderTokensView(container);
  }
}

/* ------------------------- 1. Dashboard View ------------------------- */

function renderDashboard(container) {
  const dash = state.dashboard;
  const stats = dash.stats;
  const tok = state.tokenData?.config || {};
  const q = state.searchQuery.trim().toLowerCase();

  const pendingTasks = (dash.tasks || []).filter(t => {
    if (t.hidden || t.completed || t.urgency === 'its_over') return false;
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.courseAlias.toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q)
    );
  });

  const activeCourses = (dash.courses || []).filter(c => !c.hidden);
  const unreadNotifs = (dash.notifications || []).filter(n => !n.read).slice(0, 6);

  container.innerHTML = `
    ${
      dash.isDemo
        ? `
      <div class="setup-banner" style="flex-direction:column; align-items:stretch; gap:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
          <div class="setup-banner-info">
            <span class="setup-banner-icon">${svgIcon('key', 18)}</span>
            <div>
              <h3>Conecte seu Moodle</h3>
              <p>Informe a URL do Moodle e seu wstoken abaixo para carregar suas matérias e notas reais.</p>
            </div>
          </div>
          <button type="button" class="btn btn-sm" onclick="openSetupModal()">Opções avançadas</button>
        </div>

        <div class="quick-connect-row">
          <div>
            <label for="home-quick-url" class="sr-only">URL do Moodle</label>
            <input type="url" id="home-quick-url" class="input-control" style="width:100%;" placeholder="https://moodle.faculdade.edu.br" value="${escapeHtml(tok.moodleUrl || '')}" />
          </div>
          <div>
            <label for="home-quick-token" class="sr-only">WSToken ou link moodlemobile</label>
            <input type="text" id="home-quick-token" class="input-control" style="width:100%; font-family:var(--font-mono);" placeholder="Cole seu wstoken ou moodlemobile://token=..." />
          </div>
          <button type="button" class="btn btn-primary" id="btn-home-quick-connect" onclick="quickConnectFromHome()">Conectar e salvar</button>
        </div>
      </div>
    `
        : ''
    }

    <div class="kpi-grid">
      <button type="button" class="kpi-card" onclick="switchView('tasks')">
        <span class="kpi-label">Faltando fazer</span>
        <span class="kpi-value">${stats.pendingCount}</span>
        <span class="kpi-sub">${stats.thisWeekCount} vencem nesta semana</span>
      </button>

      <button type="button" class="kpi-card" onclick="setTaskBucketAndGo('overdue')">
        <span class="kpi-label">Atrasadas e urgentes</span>
        <span class="kpi-value ${stats.overdueCount + stats.urgentCount > 0 ? 'kpi-value-danger' : ''}">
          ${stats.overdueCount + stats.urgentCount}
        </span>
        <span class="kpi-sub">${stats.overdueCount} atrasada(s), ${stats.urgentCount} em menos de 48h</span>
      </button>

      <button type="button" class="kpi-card" onclick="setTaskBucketAndGo('completed')">
        <span class="kpi-label">Concluídas</span>
        <span class="kpi-value">${stats.completedCount}</span>
        <span class="kpi-sub">${stats.completionRate}% de conclusão</span>
      </button>

      <button type="button" class="kpi-card" onclick="switchView('boletim')">
        <span class="kpi-label">Matérias ativas</span>
        <span class="kpi-value">${stats.totalCourses}</span>
        <span class="kpi-sub">Abrir boletim de notas</span>
      </button>
    </div>

    <div class="dashboard-grid">
      <div>
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">O que falta fazer</div>
              <div class="panel-subtitle">Ordenado por atraso e prazo</div>
            </div>
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-sm" onclick="openModal('modal-custom-task')">Adicionar</button>
              <button type="button" class="btn btn-sm btn-primary" onclick="switchView('tasks')">Ver todas (${stats.pendingCount})</button>
            </div>
          </div>

          ${
            pendingTasks.length === 0
              ? `
            <div class="empty-state">
              <h3>Nenhuma tarefa pendente</h3>
              <p>Tudo em dia ou nenhum item corresponde à busca.</p>
            </div>
          `
              : `
            <div class="task-list">
              ${pendingTasks.slice(0, 8).map(t => renderTaskCardHtml(t)).join('')}
            </div>
          `
          }
        </div>
      </div>

      <div>
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">Suas matérias</div>
              <div class="panel-subtitle">Clique para abrir conteúdos e notas</div>
            </div>
            <button type="button" class="btn btn-sm" onclick="switchView('boletim')">Boletim</button>
          </div>

          <div class="course-mini-list">
            ${activeCourses
              .slice(0, 6)
              .map(c => {
                const gd = getCourseGradeDisplay(c);
                return `
                  <button type="button" class="course-mini-row" onclick="openCourse(${c.id})">
                    <div class="course-mini-top">
                      <span class="course-mini-name">${escapeHtml(c.alias)}</span>
                      <div style="display:flex; gap:6px; flex-shrink:0; align-items:center;">
                        ${
                          gd.hasAny
                            ? `<span class="urgency-badge ${gd.isOfficial ? 'urgency-completed' : 'urgency-this_week'}">${escapeHtml(gd.text)}</span>`
                            : ''
                        }
                        ${
                          c.pendingTasksCount > 0
                            ? `<span class="nav-badge danger">${c.pendingTasksCount}</span>`
                            : `<span class="nav-badge">ok</span>`
                        }
                      </div>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="transform:scaleX(${Math.max(0, Math.min(100, c.progress || 0)) / 100}); background:${c.color};"></div>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">Alertas recentes</div>
              <div class="panel-subtitle">Prazos próximos e mensagens</div>
            </div>
            <button type="button" class="btn btn-sm" onclick="switchView('notifications')">Ver todos</button>
          </div>

          ${
            unreadNotifs.length === 0
              ? `<div class="empty-state" style="padding:18px;"><p>Nenhuma notificação pendente.</p></div>`
              : `<div class="alert-list">
                  ${unreadNotifs
                    .map(
                      n => `
                    <div class="alert-row" style="border-left-color:${
                      n.severity === 'critical'
                        ? 'var(--accent-danger)'
                        : n.severity === 'warning'
                        ? 'var(--accent-warn)'
                        : n.severity === 'success'
                        ? 'var(--accent-ok)'
                        : 'var(--border-strong)'
                    };">
                      <div class="alert-row-title">${escapeHtml(n.title)}</div>
                      <div class="alert-row-msg">${escapeHtml(n.message)}</div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
          }
        </div>

        <div class="card-panel">
          <div class="panel-header" style="margin-bottom:10px;">
            <div class="panel-title">Credenciais API</div>
            <button type="button" class="btn btn-sm" onclick="switchView('tokens')">Gerenciar</button>
          </div>
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:10px;">
            <label for="dash-endpoint-preview" class="sr-only">Endpoint REST do Moodle</label>
            <input id="dash-endpoint-preview" type="text" readonly class="token-mono-input" value="${escapeHtml(tok.restEndpoint || tok.moodleUrl || 'Configure seu Moodle')}" />
            <button type="button" class="btn btn-primary btn-sm" onclick="downloadAuthFile(null, 'json')">Salvar Auth</button>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; color:var(--text-secondary);">
            <span>Token: <code>${escapeHtml(tok.wstoken ? maskToken(tok.wstoken) : 'Não configurado')}</code></span>
            <span class="tabular">ID: <strong>${escapeHtml(dash.siteInfo?.userid || '-')}</strong></span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function setTaskBucketAndGo(bucket) {
  if (bucket === 'completed') {
    state.tasksSubTab = 'completed';
    state.tasksUrgency = 'all';
  } else if (bucket === 'overdue') {
    state.tasksSubTab = 'all';
    state.tasksUrgency = 'overdue';
  } else {
    state.tasksSubTab = 'all';
    state.tasksUrgency = 'all';
  }
  switchView('tasks');
}
window.setTaskBucketAndGo = setTaskBucketAndGo;

async function quickConnectFromHome() {
  const moodleUrl = document.getElementById('home-quick-url')?.value.trim() || '';
  const wstoken = document.getElementById('home-quick-token')?.value.trim() || '';
  if (!moodleUrl || !wstoken) {
    showToast('Informe a URL do Moodle e o seu token da API.');
    return;
  }

  const btn = document.getElementById('btn-home-quick-connect');
  const orig = btn ? btn.textContent : '';
  if (btn) {
    btn.textContent = 'Conectando...';
    btn.disabled = true;
  }

  try {
    const res = await apiFetch('/api/config', {
      method: 'POST',
      body: JSON.stringify({
        moodleUrl,
        wstoken,
        label: 'Token Principal (Moodle Mobile)',
        demoMode: false
      })
    });
    if (res.syncError) {
      showToast(`Token salvo, mas houve erro ao conectar: ${res.syncError}`);
    } else {
      showToast('Token salvo e Moodle sincronizado.');
    }
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro: ${err.message}`);
  } finally {
    if (btn) {
      btn.textContent = orig;
      btn.disabled = false;
    }
  }
}
window.quickConnectFromHome = quickConnectFromHome;

/* ------------------------- Render Task Card HTML ------------------------- */

function renderTaskCardHtml(t) {
  const submissionLabels = {
    new: 'Não entregue',
    pending: 'Pendente',
    draft: 'Rascunho salvo (falta enviar)',
    submitted: 'Enviado no Moodle',
    reopened: 'Reaberto'
  };
  const subLabel = submissionLabels[t.submissionStatus] || t.submissionStatus;

  return `
    <div class="task-card ${t.completed ? 'completed' : ''}" style="border-left-color:${t.courseColor};">
      <div class="task-left">
        <div class="task-body">
          <div class="task-meta-top">
            <button type="button" class="course-chip" onclick="openCourse(${t.courseId})">
              ${getModIcon(t.type)} ${escapeHtml(t.courseShortname || t.courseAlias)}
            </button>
            <span class="urgency-badge urgency-${t.urgency}">
              ${escapeHtml(t.urgencyLabel)}${t.dueDate && !t.completed ? `, ${formatRelativeTime(t.dueDate)}` : ''}
            </span>
            <span style="font-size:0.74rem; color:var(--text-muted);">
              ${escapeHtml(t.typeLabel)}
            </span>
            ${
              t.grade
                ? `<span class="urgency-badge urgency-completed">Nota: ${escapeHtml(t.grade)}</span>`
                : ''
            }
          </div>

          <div class="task-title">${escapeHtml(t.title)}</div>

          ${t.description ? `<div class="task-desc">${escapeHtml(t.description)}</div>` : ''}

          ${
            t.feedback
              ? `<div class="task-feedback"><strong>Feedback:</strong> ${escapeHtml(t.feedback)}</div>`
              : ''
          }

          ${
            t.attachments && t.attachments.length > 0
              ? `<div class="file-attachment-list" style="margin-bottom:8px;">
                  ${t.attachments
                    .map(
                      att => `
                    <button type="button" class="file-chip" onclick="previewOrDownloadFile('${escapeHtml(att.fileurl)}', '${escapeHtml(att.filename)}', '${escapeHtml(att.mimetype || '')}')">
                      ${svgIcon('file', 12)} ${escapeHtml(att.filename)} <span style="color:var(--text-muted);">(${formatFileSize(att.filesize)})</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>`
              : ''
          }

          <div class="task-footer-meta">
            ${t.openDate ? `<span>Início: <strong>${formatDateTime(t.openDate)}</strong></span>` : ''}
            <span>Prazo: <strong>${formatDateTime(t.dueDate)}</strong></span>
            <span>Status: <strong>${escapeHtml(subLabel)}</strong></span>
          </div>
        </div>
      </div>

      <div class="task-actions">
        <button type="button" class="btn btn-sm ${t.hidden ? 'btn-primary' : ''}" onclick="toggleTaskHidden('${escapeHtml(t.key)}', ${!t.hidden})" title="${t.hidden ? 'Restaurar item' : 'Ocultar item'}">
          ${t.hidden ? 'Desocultar' : 'Ocultar'}
        </button>

        ${
          t.url
            ? `<a href="${escapeHtml(t.url)}" target="_blank" rel="noopener" class="btn btn-sm" title="Abrir atividade no Moodle">Moodle ${svgIcon('external', 12)}</a>`
            : ''
        }

        ${
          t.isCustom
            ? `<button type="button" class="btn btn-sm btn-danger btn-icon" aria-label="Excluir tarefa pessoal" onclick="deleteCustomTask('${escapeHtml(String(t.id))}')" title="Excluir tarefa pessoal">${svgIcon('trash', 13)}</button>`
            : ''
        }
      </div>
    </div>
  `;
}

async function toggleTaskHidden(taskKey, hidden) {
  try {
    await apiFetch('/api/tasks/override', {
      method: 'POST',
      body: JSON.stringify({ taskKey, hidden: Boolean(hidden) })
    });
    showToast(hidden ? 'Item ocultado. Restaure em Itens Ocultos.' : 'Item restaurado.');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro ao atualizar item: ${err.message}`);
  }
}
window.toggleTaskHidden = toggleTaskHidden;

async function unhideAllTasks() {
  try {
    await apiFetch('/api/tasks/unhide-all', { method: 'POST' });
    const hiddenCourses = (state.dashboard?.courses || []).filter(c => c.hidden);
    for (const c of hiddenCourses) {
      await apiFetch('/api/courses/prefs', {
        method: 'POST',
        body: JSON.stringify({ courseId: c.id, hidden: false })
      });
    }
    showToast('Todos os itens e matérias ocultos foram restaurados.');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  }
}
window.unhideAllTasks = unhideAllTasks;

function renderHiddenTasksView(container) {
  const dash = state.dashboard;
  const q = state.searchQuery.trim().toLowerCase();

  const hiddenCourses = (dash.courses || []).filter(c => {
    if (!c.hidden) return false;
    if (q) return `${c.alias} ${c.shortname} ${c.categoryname}`.toLowerCase().includes(q);
    return true;
  });

  const hiddenTasks = (dash.tasks || []).filter(t => {
    if (!t.hidden) return false;
    if (q) return `${t.title} ${t.courseAlias}`.toLowerCase().includes(q);
    return true;
  });

  const totalHidden = hiddenCourses.length + hiddenTasks.length;

  container.innerHTML = `
    <div class="setup-banner" style="border-left-color:var(--border-strong);">
      <div class="setup-banner-info">
        <span class="setup-banner-icon">${svgIcon('eyeOff', 18)}</span>
        <div>
          <h3>Itens ocultos (${totalHidden})</h3>
          <p>Matérias e atividades ocultadas ficam guardadas aqui até você restaurar.</p>
        </div>
      </div>
      ${
        totalHidden > 0
          ? `<button type="button" class="btn btn-primary btn-sm" onclick="unhideAllTasks()">Desocultar tudo</button>`
          : ''
      }
    </div>

    ${
      totalHidden === 0
        ? `
      <div class="card-panel">
        <div class="empty-state">
          <h3>Nenhum item oculto</h3>
          <p>Use o botão Ocultar em qualquer matéria ou atividade para removê-la da lista principal.</p>
        </div>
      </div>
    `
        : `
      ${
        hiddenCourses.length > 0
          ? `
        <div class="card-panel">
          <div class="panel-header">
            <div class="panel-title">Matérias ocultas (${hiddenCourses.length})</div>
          </div>
          <div class="task-list">
            ${hiddenCourses
              .map(
                c => `
              <div class="task-card" style="border-left-color:${c.color};">
                <div class="task-body">
                  <div class="task-meta-top">
                    <span class="course-code">${escapeHtml(c.shortname)}</span>
                    <span style="font-size:0.75rem; color:var(--text-secondary);">${escapeHtml(c.categoryname || 'Disciplina')}</span>
                  </div>
                  <div class="task-title">${escapeHtml(c.alias)}</div>
                  <div class="task-footer-meta">
                    <span>Progresso: <strong>${c.progress || 0}%</strong></span>
                    ${c.currentGrade ? `<span>Nota: <strong>${escapeHtml(c.currentGrade)}</strong></span>` : ''}
                  </div>
                </div>
                <div class="task-actions">
                  <button type="button" class="btn btn-primary btn-sm" onclick="toggleCoursePref(${c.id}, 'hidden', false)">
                    Desocultar matéria
                  </button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }

      ${
        hiddenTasks.length > 0
          ? `
        <div class="card-panel">
          <div class="panel-header">
            <div class="panel-title">Atividades ocultas (${hiddenTasks.length})</div>
          </div>
          <div class="task-list">${hiddenTasks.map(t => renderTaskCardHtml(t)).join('')}</div>
        </div>
      `
          : ''
      }
    `
    }
  `;
}

async function toggleTaskCompleted(taskKey, cmid, completed) {
  try {
    await apiFetch('/api/tasks/override', {
      method: 'POST',
      body: JSON.stringify({ taskKey, cmid, completed, syncMoodle: true })
    });
    showToast(completed ? 'Atividade marcada como concluída.' : 'Atividade marcada como pendente.');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro ao atualizar tarefa: ${err.message}`);
  }
}
window.toggleTaskCompleted = toggleTaskCompleted;

async function changeTaskStatus(taskKey, status) {
  try {
    await apiFetch('/api/tasks/override', {
      method: 'POST',
      body: JSON.stringify({ taskKey, status, completed: status === 'done' })
    });
    showToast('Status atualizado.');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  }
}
window.changeTaskStatus = changeTaskStatus;

async function deleteCustomTask(id) {
  try {
    await apiFetch(`/api/tasks/custom/${encodeURIComponent(id)}`, { method: 'DELETE' });
    showToast('Tarefa pessoal removida.');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  }
}
window.deleteCustomTask = deleteCustomTask;

/* ------------------------- 2. Unified Atividades View ------------------------- */

function setTasksSubTab(tab) {
  state.tasksSubTab = tab;
  if (tab === 'completed' || tab === 'its_over') {
    state.tasksUrgency = 'all';
  }
  renderCurrentView();
}
window.setTasksSubTab = setTasksSubTab;

function setTasksUrgency(urg) {
  state.tasksUrgency = urg;
  renderCurrentView();
}
window.setTasksUrgency = setTasksUrgency;

function renderTasksView(container) {
  const dash = state.dashboard;
  const f = state.taskFilters;
  const sub = state.tasksSubTab || 'all';
  const urg = state.tasksUrgency || 'all';
  const q = state.searchQuery.trim().toLowerCase();
  const activeCourses = (dash.courses || []).filter(c => !c.hidden);

  const visibleTasks = (dash.tasks || []).filter(t => !t.hidden);

  const subCounts = {
    all: visibleTasks.filter(t => !t.completed && t.urgency !== 'its_over').length,
    aps: visibleTasks.filter(t => !t.completed && t.urgency !== 'its_over' && t.type === 'quiz').length,
    assignments: visibleTasks.filter(t => !t.completed && t.urgency !== 'its_over' && ['assign', 'workshop', 'custom'].includes(t.type)).length,
    completed: visibleTasks.filter(t => t.completed).length,
    its_over: visibleTasks.filter(t => !t.completed && t.urgency === 'its_over').length
  };

  const scopedTasks = visibleTasks.filter(t => {
    if (sub === 'aps') return !t.completed && t.urgency !== 'its_over' && t.type === 'quiz';
    if (sub === 'assignments') return !t.completed && t.urgency !== 'its_over' && ['assign', 'workshop', 'custom'].includes(t.type);
    if (sub === 'completed') return t.completed;
    if (sub === 'its_over') return !t.completed && t.urgency === 'its_over';
    return !t.completed && t.urgency !== 'its_over';
  });

  const urgCounts = {
    all: scopedTasks.length,
    overdue: scopedTasks.filter(t => t.urgency === 'overdue').length,
    urgent: scopedTasks.filter(t => ['overdue', 'urgent_24h', 'urgent_48h'].includes(t.urgency)).length,
    week: scopedTasks.filter(t => ['urgent_24h', 'urgent_48h', 'this_week'].includes(t.urgency)).length,
    nodate: scopedTasks.filter(t => t.urgency === 'no_date').length
  };

  const isPendingTab = sub === 'all' || sub === 'aps' || sub === 'assignments';

  const filtered = scopedTasks.filter(t => {
    if (isPendingTab) {
      if (urg === 'overdue' && t.urgency !== 'overdue') return false;
      if (urg === 'urgent' && !['overdue', 'urgent_24h', 'urgent_48h'].includes(t.urgency)) return false;
      if (urg === 'week' && !['urgent_24h', 'urgent_48h', 'this_week'].includes(t.urgency)) return false;
      if (urg === 'nodate' && t.urgency !== 'no_date') return false;
    }

    if (f.courseId !== 'all' && Number(t.courseId) !== Number(f.courseId)) return false;
    if (sub === 'all' && f.type !== 'all' && t.type !== f.type) return false;

    if (q) {
      const hay = `${t.title} ${t.courseAlias} ${t.description || ''} ${t.typeLabel}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const kanbanScopeTasks = visibleTasks.filter(t => {
    if (sub === 'aps') return t.type === 'quiz';
    if (sub === 'assignments') return ['assign', 'workshop', 'custom'].includes(t.type);
    return true;
  });

  container.innerHTML = `
    <div class="subtab-bar" role="tablist" aria-label="Categorias de atividades">
      <button type="button" role="tab" aria-selected="${sub === 'all'}" class="subtab-btn ${sub === 'all' ? 'active' : ''}" onclick="setTasksSubTab('all')">
        Todas <span class="subtab-count">${subCounts.all}</span>
      </button>
      <button type="button" role="tab" aria-selected="${sub === 'aps'}" class="subtab-btn ${sub === 'aps' ? 'active' : ''}" onclick="setTasksSubTab('aps')">
        APs / Questionários <span class="subtab-count">${subCounts.aps}</span>
      </button>
      <button type="button" role="tab" aria-selected="${sub === 'assignments'}" class="subtab-btn ${sub === 'assignments' ? 'active' : ''}" onclick="setTasksSubTab('assignments')">
        Trabalhos e Entregas <span class="subtab-count">${subCounts.assignments}</span>
      </button>
      <button type="button" role="tab" aria-selected="${sub === 'completed'}" class="subtab-btn ${sub === 'completed' ? 'active' : ''}" onclick="setTasksSubTab('completed')">
        Concluídas <span class="subtab-count">${subCounts.completed}</span>
      </button>
      <button type="button" role="tab" aria-selected="${sub === 'its_over'}" class="subtab-btn ${sub === 'its_over' ? 'active' : ''}" onclick="setTasksSubTab('its_over')">
        It's Over <span class="subtab-count">${subCounts.its_over}</span>
      </button>
    </div>

    ${
      sub === 'its_over'
        ? `
      <div class="setup-banner" style="margin-bottom:16px;">
        <div class="setup-banner-info">
          <span class="setup-banner-icon">${svgIcon('alert', 16)}</span>
          <div>
            <h3>Prazos encerrados</h3>
            <p>Atividades vencidas que não aceitam mais envio no Moodle. Ficam separadas das pendentes.</p>
          </div>
        </div>
      </div>
    `
        : ''
    }

    <div class="card-panel">
      <div class="panel-header">
        ${
          isPendingTab
            ? `
          <div class="filter-bar" style="margin-bottom:0;">
            <button type="button" class="filter-pill ${urg === 'all' ? 'active' : ''}" onclick="setTasksUrgency('all')">
              Todos os prazos (${urgCounts.all})
            </button>
            <button type="button" class="filter-pill ${urg === 'overdue' ? 'active' : ''}" onclick="setTasksUrgency('overdue')">
              Atrasadas (${urgCounts.overdue})
            </button>
            <button type="button" class="filter-pill ${urg === 'urgent' ? 'active' : ''}" onclick="setTasksUrgency('urgent')">
              Urgentes &lt;48h (${urgCounts.urgent})
            </button>
            <button type="button" class="filter-pill ${urg === 'week' ? 'active' : ''}" onclick="setTasksUrgency('week')">
              Esta semana (${urgCounts.week})
            </button>
            <button type="button" class="filter-pill ${urg === 'nodate' ? 'active' : ''}" onclick="setTasksUrgency('nodate')">
              Sem prazo (${urgCounts.nodate})
            </button>
          </div>
        `
            : `<div class="panel-subtitle">${filtered.length} atividade(s)</div>`
        }

        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <label for="filter-task-course" class="sr-only">Filtrar por matéria</label>
          <select id="filter-task-course" class="select-control" onchange="updateTaskFilter('courseId', this.value)">
            <option value="all">Todas as matérias</option>
            ${activeCourses
              .map(
                c =>
                  `<option value="${c.id}" ${String(f.courseId) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.alias)}</option>`
              )
              .join('')}
          </select>

          ${
            isPendingTab
              ? `
            <button type="button" class="btn btn-sm ${f.layout === 'list' ? 'btn-primary' : ''}" onclick="updateTaskFilter('layout', 'list')">
              Lista
            </button>
            <button type="button" class="btn btn-sm ${f.layout === 'kanban' ? 'btn-primary' : ''}" onclick="updateTaskFilter('layout', 'kanban')">
              Kanban
            </button>
          `
              : ''
          }
        </div>
      </div>

      ${
        filtered.length === 0
          ? `
        <div class="empty-state">
          <h3>Nenhuma atividade nesta aba</h3>
          <p>Troque o filtro acima ou adicione uma tarefa manual.</p>
        </div>
      `
          : isPendingTab && f.layout === 'kanban'
          ? renderKanbanHtml(kanbanScopeTasks, f, q)
          : `<div class="task-list">${filtered.map(t => renderTaskCardHtml(t)).join('')}</div>`
      }
    </div>
  `;
}

function renderKanbanHtml(allTasks, f, q) {
  const baseTasks = allTasks.filter(t => {
    if (f.courseId !== 'all' && Number(t.courseId) !== Number(f.courseId)) return false;
    if (f.type !== 'all' && t.type !== f.type) return false;
    if (q && !`${t.title} ${t.courseAlias}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const todo = baseTasks.filter(t => !t.completed && t.urgency !== 'its_over' && t.status !== 'doing');
  const doing = baseTasks.filter(t => !t.completed && t.urgency !== 'its_over' && t.status === 'doing');
  const done = baseTasks.filter(t => t.completed);

  return `
    <div class="kanban-board">
      <div class="kanban-col">
        <div class="kanban-col-header">
          <span>A fazer</span>
          <span class="nav-badge danger">${todo.length}</span>
        </div>
        ${todo.map(t => renderTaskCardHtml(t)).join('')}
      </div>
      <div class="kanban-col">
        <div class="kanban-col-header">
          <span>Em andamento / Rascunho</span>
          <span class="nav-badge warning">${doing.length}</span>
        </div>
        ${doing.map(t => renderTaskCardHtml(t)).join('')}
      </div>
      <div class="kanban-col">
        <div class="kanban-col-header">
          <span>Concluídas</span>
          <span class="nav-badge">${done.length}</span>
        </div>
        ${done.slice(0, 15).map(t => renderTaskCardHtml(t)).join('')}
      </div>
    </div>
  `;
}

function updateTaskFilter(key, val) {
  state.taskFilters[key] = val;
  renderCurrentView();
}
window.updateTaskFilter = updateTaskFilter;

/* ------------------------- 2B. It's Over View ------------------------- */

function renderItsOverView(container) {
  const dash = state.dashboard;
  const q = state.searchQuery.trim().toLowerCase();
  const activeCourses = (dash.courses || []).filter(c => !c.hidden);
  const fCourse = state.taskFilters.courseId;

  const itsOverTasks = (dash.tasks || []).filter(t => {
    if (t.completed || t.urgency !== 'its_over') return false;
    if (fCourse !== 'all' && Number(t.courseId) !== Number(fCourse)) return false;
    if (q) {
      return `${t.title} ${t.courseAlias} ${t.description || ''}`.toLowerCase().includes(q);
    }
    return true;
  });

  container.innerHTML = `
    <div class="setup-banner" style="border-left-color:var(--border-strong);">
      <div class="setup-banner-info">
        <span class="setup-banner-icon">${svgIcon('alert', 18)}</span>
        <div>
          <h3>It's Over (${itsOverTasks.length})</h3>
          <p>Atividades vencidas que não aceitam mais envio no Moodle. Elas ficam separadas da lista de urgentes.</p>
        </div>
      </div>
      <div>
        <label for="filter-itsover-course" class="sr-only">Filtrar por matéria</label>
        <select id="filter-itsover-course" class="select-control" onchange="updateTaskFilter('courseId', this.value)">
          <option value="all">Todas as matérias</option>
          ${activeCourses
            .map(
              c =>
                `<option value="${c.id}" ${String(fCourse) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.alias)}</option>`
            )
            .join('')}
        </select>
      </div>
    </div>

    <div class="card-panel">
      ${
        itsOverTasks.length === 0
          ? `
        <div class="empty-state">
          <h3>Nenhuma atividade encerrada</h3>
          <p>Todas as atividades vencidas ainda aceitam envio ou já foram concluídas.</p>
        </div>
      `
          : `<div class="task-list">${itsOverTasks.map(t => renderTaskCardHtml(t)).join('')}</div>`
      }
    </div>
  `;
}

/* ------------------------- 3. Unified Matérias View (Disciplinas + Boletim) ------------------------- */

function setCoursesSubTab(tab) {
  state.coursesSubTab = tab;
  renderCurrentView();
}
window.setCoursesSubTab = setCoursesSubTab;

function buildBoletimHtml() {
  const dash = state.dashboard;
  const q = state.searchQuery.trim().toLowerCase();
  const activeCourses = (dash.courses || []).filter(c => !c.hidden);

  const rows = activeCourses.map(c => {
    const gd = getCourseGradeDisplay(c);
    return { course: c, ...gd };
  });

  const officialScores = rows
    .filter(r => r.isOfficial && typeof r.fg.moodleRaw === 'number' && !Number.isNaN(r.fg.moodleRaw))
    .map(r => r.fg.moodleRaw);
  const avgGeneral =
    officialScores.length > 0
      ? formatPtBrNumber(officialScores.reduce((acc, v) => acc + v, 0) / officialScores.length)
      : '—';

  const coursesWithAnyGrade = rows.filter(r => r.hasAny).length;
  const totalGradedItems = rows.reduce((acc, r) => acc + (r.fg.gradedCount || 0), 0);
  const totalItems = rows.reduce((acc, r) => acc + (r.fg.totalItemsCount || 0), 0);

  const filtered = rows.filter(r => {
    if (state.boletimFilter === 'graded' && !r.hasAny) return false;
    if (state.boletimFilter === 'pending' && r.hasAny) return false;
    if (q) {
      return `${r.course.alias} ${r.course.shortname} ${r.course.categoryname || ''}`.toLowerCase().includes(q);
    }
    return true;
  });

  return `
    <div class="kpi-grid cols-3">
      <div class="kpi-card kpi-card-static">
        <span class="kpi-label">Média geral oficial</span>
        <span class="kpi-value ${officialScores.length > 0 ? 'kpi-value-ok' : ''}">${avgGeneral}</span>
        <span class="kpi-sub">${officialScores.length > 0 ? `Baseada em ${officialScores.length} matéria(s) fechada(s)` : 'Nenhuma média final fechada ainda'}</span>
      </div>
      <div class="kpi-card kpi-card-static">
        <span class="kpi-label">Matérias com nota</span>
        <span class="kpi-value">${coursesWithAnyGrade} / ${activeCourses.length}</span>
        <span class="kpi-sub">Disciplinas ativas no semestre</span>
      </div>
      <div class="kpi-card kpi-card-static">
        <span class="kpi-label">Avaliações lançadas</span>
        <span class="kpi-value">${totalGradedItems} / ${totalItems}</span>
        <span class="kpi-sub">Itens com nota registrada no Moodle</span>
      </div>
    </div>

    <div class="card-panel">
      <div class="panel-header">
        <div>
          <div class="panel-title">Boletim por matéria</div>
          <div class="panel-subtitle">Clique em uma matéria para abrir cada nota separada e o fechamento final</div>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <button type="button" class="filter-pill ${state.boletimFilter === 'all' ? 'active' : ''}" onclick="setBoletimFilter('all')">
            Todas (${rows.length})
          </button>
          <button type="button" class="filter-pill ${state.boletimFilter === 'graded' ? 'active' : ''}" onclick="setBoletimFilter('graded')">
            Com notas (${coursesWithAnyGrade})
          </button>
          <button type="button" class="filter-pill ${state.boletimFilter === 'pending' ? 'active' : ''}" onclick="setBoletimFilter('pending')">
            Sem notas (${rows.length - coursesWithAnyGrade})
          </button>
        </div>
      </div>

      ${
        filtered.length === 0
          ? `
        <div class="empty-state">
          <h3>Nenhuma matéria encontrada</h3>
          <p>Ajuste o filtro ou sincronize com o Moodle.</p>
        </div>
      `
          : `
        <div class="table-scroll">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>Matéria</th>
                <th>Etapas / Parciais</th>
                <th class="num">Lançadas</th>
                <th class="num">Nota Final</th>
                <th class="num">Ação</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map(r => {
                  const { course, fg, gs, isOfficial, isPartial, hasAny, text } = r;
                  const namedGroups = (gs.groups || []).filter(g => g.categoryId !== null && g.groupName && g.groupName !== 'Avaliações');
                  const chipsHtml =
                    namedGroups.length > 0
                      ? namedGroups
                          .map(g => {
                            const subVal =
                              g.subtotal && g.subtotal.hasGrade
                                ? g.subtotal.gradeformatted
                                : g.sumGraded !== null && g.gradedCount > 0
                                ? formatPtBrNumber(g.sumGraded)
                                : '—';
                            return `<span class="grade-chip">${escapeHtml(g.groupName)} <strong>${escapeHtml(subVal)}</strong></span>`;
                          })
                          .join('')
                      : `<span style="font-size:0.78rem; color:var(--text-muted);">${fg.totalItemsCount > 0 ? `${fg.gradedCount} de ${fg.totalItemsCount} avaliações` : 'Sem itens cadastrados'}</span>`;

                  return `
                    <tr class="ledger-row-clickable">
                      <td>
                        <button type="button" class="ledger-course-btn" onclick="openCourse(${course.id}, 'grades')">
                          ${escapeHtml(course.alias)}
                        </button>
                        <div class="ledger-meta">${escapeHtml(course.shortname)}</div>
                      </td>
                      <td>
                        <div class="grade-chips-row">${chipsHtml}</div>
                      </td>
                      <td class="num">${fg.gradedCount}/${fg.totalItemsCount}</td>
                      <td class="num">
                        <span class="grade-value-main ${isOfficial ? '' : isPartial ? 'grade-value-partial' : 'grade-value-empty'}">${escapeHtml(text)}</span>
                        ${
                          isOfficial
                            ? `<span class="grade-tag">Média final Moodle</span>`
                            : isPartial
                            ? `<span class="grade-tag">Soma parcial</span>`
                            : hasAny
                            ? ''
                            : `<span class="grade-tag">Aguardando notas</span>`
                        }
                      </td>
                      <td class="num">
                        <button type="button" class="btn btn-sm" onclick="openCourse(${course.id}, 'grades')">
                          Ver detalhes
                        </button>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;
}

function renderBoletimView(container) {
  container.innerHTML = buildBoletimHtml();
}

function setBoletimFilter(val) {
  state.boletimFilter = val;
  renderCurrentView();
}
window.setBoletimFilter = setBoletimFilter;

function renderCoursesView(container) {
  const dash = state.dashboard;
  const sub = state.coursesSubTab || 'list';
  const cf = state.courseFilter;
  const q = state.searchQuery.trim().toLowerCase();

  const activeCount = (dash.courses || []).filter(c => !c.hidden).length;
  const gradedCount = (dash.courses || []).filter(c => !c.hidden && getCourseGradeDisplay(c).hasAny).length;

  const subtabHtml = `
    <div class="subtab-bar" role="tablist" aria-label="Visualização de matérias">
      <button type="button" role="tab" aria-selected="${sub === 'list'}" class="subtab-btn ${sub === 'list' ? 'active' : ''}" onclick="setCoursesSubTab('list')">
        Disciplinas <span class="subtab-count">${activeCount}</span>
      </button>
      <button type="button" role="tab" aria-selected="${sub === 'boletim'}" class="subtab-btn ${sub === 'boletim' ? 'active' : ''}" onclick="setCoursesSubTab('boletim')">
        Boletim <span class="subtab-count">${gradedCount}</span>
      </button>
    </div>
  `;

  if (sub === 'boletim') {
    container.innerHTML = subtabHtml + buildBoletimHtml();
    return;
  }

  const courses = (dash.courses || []).filter(c => {
    if (cf === 'active' && c.hidden) return false;
    if (cf === 'favorites' && !c.isfavourite) return false;
    if (cf === 'hidden' && !c.hidden) return false;
    if (q && !`${c.alias} ${c.shortname} ${c.categoryname}`.toLowerCase().includes(q)) return false;
    return true;
  });

  container.innerHTML = `
    ${subtabHtml}
    <div class="filter-bar">
      <button type="button" class="filter-pill ${cf === 'active' ? 'active' : ''}" onclick="setCourseFilter('active')">
        Ativas (${activeCount})
      </button>
      <button type="button" class="filter-pill ${cf === 'favorites' ? 'active' : ''}" onclick="setCourseFilter('favorites')">
        Favoritas (${dash.courses.filter(c => c.isfavourite).length})
      </button>
      <button type="button" class="filter-pill ${cf === 'hidden' ? 'active' : ''}" onclick="setCourseFilter('hidden')">
        Ocultas (${dash.courses.filter(c => c.hidden).length})
      </button>
      <button type="button" class="filter-pill ${cf === 'all' ? 'active' : ''}" onclick="setCourseFilter('all')">
        Todas (${dash.courses.length})
      </button>
    </div>

    ${
      courses.length === 0
        ? `
      <div class="card-panel empty-state">
        <h3>Nenhuma matéria encontrada</h3>
      </div>
    `
        : `
      <div class="courses-grid">
        ${courses
          .map(c => {
            const gd = getCourseGradeDisplay(c);
            return `
          <div class="course-card">
            <div class="course-banner" style="background:${c.color};"></div>
            <div class="course-card-body">
              <div class="course-top-row">
                <span class="course-code">${escapeHtml(c.shortname)}</span>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="btn btn-sm btn-icon" aria-label="${c.isfavourite ? 'Remover dos favoritos' : 'Favoritar matéria'}" onclick="toggleCoursePref(${c.id}, 'favorite', ${!c.isfavourite})" title="Favoritar matéria" style="color:${c.isfavourite ? 'var(--accent-warn)' : 'var(--text-muted)'};">
                    ${svgIcon('star', 13)}
                  </button>
                  <button type="button" class="btn btn-sm" onclick="toggleCoursePref(${c.id}, 'hidden', ${!c.hidden})" title="Ocultar ou desocultar matéria">
                    ${c.hidden ? 'Desocultar' : 'Ocultar'}
                  </button>
                </div>
              </div>

              <button type="button" class="course-title" onclick="openCourse(${c.id})">
                ${escapeHtml(c.alias)}
              </button>

              <div class="course-category">${escapeHtml(c.categoryname || 'Disciplina')}</div>

              <div class="progress-row">
                <div class="progress-labels">
                  <span>Progresso</span>
                  <strong>${c.progress || 0}%</strong>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="transform:scaleX(${Math.max(0, Math.min(100, c.progress || 0)) / 100}); background:${c.color};"></div>
                </div>
              </div>

              <div class="course-stats-row">
                ${
                  c.pendingTasksCount > 0
                    ? `<span class="urgency-badge ${c.urgentTasksCount > 0 ? 'urgency-overdue' : 'urgency-this_week'}">
                        ${c.pendingTasksCount} pendência(s)
                       </span>`
                    : `<span class="urgency-badge urgency-completed">Em dia</span>`
                }
                ${
                  gd.hasAny
                    ? `<span class="urgency-badge ${gd.isOfficial ? 'urgency-completed' : 'urgency-this_week'}">Nota: ${escapeHtml(gd.text)}</span>`
                    : ''
                }
              </div>
            </div>

            <div class="course-card-footer">
              <span class="tabular" style="font-size:0.75rem; color:var(--text-secondary);">
                ${c.completedTasksCount}/${c.totalTasksCount} tarefas
              </span>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn btn-sm" onclick="openCourse(${c.id}, 'grades')">Notas</button>
                <button type="button" class="btn btn-primary btn-sm" onclick="openCourse(${c.id}, 'contents')">Conteúdo</button>
              </div>
            </div>
          </div>
        `;
          })
          .join('')}
      </div>
    `
    }
  `;
}

function setCourseFilter(val) {
  state.courseFilter = val;
  renderCurrentView();
}
window.setCourseFilter = setCourseFilter;

async function toggleCoursePref(courseId, field, value) {
  try {
    await apiFetch('/api/courses/prefs', {
      method: 'POST',
      body: JSON.stringify({ courseId, [field]: value })
    });
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  }
}
window.toggleCoursePref = toggleCoursePref;

async function openCourse(courseId, initialTab = null) {
  if (!courseId) return;
  state.selectedCourseId = Number(courseId);
  state.courseActiveTab = initialTab || 'contents';
  switchView('course-detail', courseId);

  try {
    const detail = await apiFetch(`/api/course/${courseId}`);
    state.courseDetailCache[courseId] = detail;
    if (state.currentView === 'course-detail') {
      renderCurrentView();
    }
  } catch (err) {
    showToast(`Erro ao carregar matéria: ${err.message}`);
  }
}
window.openCourse = openCourse;

function renderCourseDetailView(container) {
  const cid = Number(state.selectedCourseId);
  const course = (state.dashboard?.courses || []).find(c => Number(c.id) === cid);
  const detail = state.courseDetailCache[cid];
  const courseTasks = (state.dashboard?.tasks || []).filter(t => !t.hidden && Number(t.courseId) === cid);
  const q = state.searchQuery.trim().toLowerCase();

  if (!course) {
    container.innerHTML = `<div class="card-panel"><button type="button" class="btn" onclick="switchView('courses')">Voltar às matérias</button></div>`;
    return;
  }

  const gradeSummary = resolveGradeSummary(detail?.grades, detail?.gradeSummary, course);
  const fg = gradeSummary.finalGrade;
  const headerGradeText = fg.hasOfficialFinal
    ? `Nota final: ${fg.moodleFormatted}`
    : fg.accumulatedSum !== null && fg.gradedCount > 0
    ? `Parcial: ${formatPtBrNumber(fg.accumulatedSum)} pts`
    : null;

  container.innerHTML = `
    <div class="card-panel" style="border-top: 3px solid ${course.color};">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap;">
        <div>
          <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" onclick="switchView('courses')">Voltar para matérias</button>
            <button type="button" class="btn btn-sm" onclick="switchView('boletim')">Ir para boletim</button>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span class="course-code">${escapeHtml(course.shortname)}</span>
            <h2 style="font-size:1.22rem; font-weight:700;">${escapeHtml(course.alias)}</h2>
          </div>
        </div>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          ${
            headerGradeText
              ? `<div class="urgency-badge ${fg.hasOfficialFinal ? 'urgency-completed' : 'urgency-this_week'}" style="font-size:0.82rem; padding:6px 11px;">${escapeHtml(headerGradeText)}</div>`
              : ''
          }
          <a href="${escapeHtml(state.dashboard.siteInfo?.siteurl || '#')}/course/view.php?id=${course.id}" target="_blank" rel="noopener" class="btn btn-sm">
            Abrir no Moodle ${svgIcon('external', 12)}
          </a>
        </div>
      </div>

      <div class="filter-bar" style="margin-top:16px; margin-bottom:0; justify-content:space-between;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="filter-pill ${state.courseActiveTab === 'contents' ? 'active' : ''}" onclick="setCourseTab('contents')">
            Conteúdos
          </button>
          <button type="button" class="filter-pill ${state.courseActiveTab === 'tasks' ? 'active' : ''}" onclick="setCourseTab('tasks')">
            Tarefas (${courseTasks.filter(t => !t.completed).length} pend. / ${courseTasks.length})
          </button>
          <button type="button" class="filter-pill ${state.courseActiveTab === 'grades' ? 'active' : ''}" onclick="setCourseTab('grades')">
            Boletim da matéria (${fg.gradedCount}/${fg.totalItemsCount})
          </button>
        </div>

        ${
          state.courseActiveTab === 'contents'
            ? `<button type="button" class="btn btn-sm ${state.courseFocusOnly ? 'btn-emerald' : ''}" onclick="toggleCourseFocusOnly()">
                ${state.courseFocusOnly ? 'Modo foco: importante' : 'Mostrando tudo'}
               </button>`
            : ''
        }
      </div>
    </div>

    ${
      state.courseActiveTab === 'grades'
        ? renderCourseGradesHtml(detail?.grades || [], gradeSummary, course)
        : !detail
        ? `<div class="card-panel empty-state"><h3>Carregando conteúdos do Moodle...</h3></div>`
        : state.courseActiveTab === 'tasks'
        ? `<div class="card-panel">
            ${
              courseTasks.length === 0
                ? `<div class="empty-state"><h3>Nenhuma tarefa vinculada a esta matéria.</h3></div>`
                : `<div class="task-list">${courseTasks.map(t => renderTaskCardHtml(t)).join('')}</div>`
            }
           </div>`
        : renderCourseSectionsHtml(detail.sections || [], q, courseTasks)
    }
  `;
}

function toggleCourseFocusOnly() {
  state.courseFocusOnly = !state.courseFocusOnly;
  renderCurrentView();
}
window.toggleCourseFocusOnly = toggleCourseFocusOnly;

function setCourseTab(tab) {
  state.courseActiveTab = tab;
  renderCurrentView();
}
window.setCourseTab = setCourseTab;

function renderCourseSectionsHtml(sections, q, courseTasks = []) {
  const focusOnly = state.courseFocusOnly;
  let totalModules = 0;
  let hiddenCount = 0;

  const pendingCourseTasks = courseTasks.filter(t => !t.completed && t.urgency !== 'its_over');

  const filteredSections = sections
    .map(sec => {
      const mods = (sec.modules || []).filter(m => {
        if (m.hidden) return false;
        totalModules++;
        const isImp = m.isImportant !== false;
        if (focusOnly && !isImp) {
          hiddenCount++;
          return false;
        }
        if (q) {
          return `${m.name} ${m.description || ''} ${(m.contents || []).map(c => c.filename).join(' ')}`.toLowerCase().includes(q);
        }
        return true;
      });
      return { ...sec, modules: mods };
    })
    .filter(sec => (sec.modules && sec.modules.length > 0) || (!focusOnly && sec.summaryText));

  const focusBannerHtml = `
    <div class="focus-banner">
      <div style="font-size:0.82rem; color:var(--text-secondary);">
        ${
          focusOnly
            ? `<strong style="color:var(--text-primary);">Modo foco ativo.</strong> Exibindo pendências, avaliações, materiais e avisos.${
                hiddenCount > 0 ? ` (${hiddenCount} secundário(s) oculto(s))` : ''
              }`
            : `<strong style="color:var(--text-primary);">Visão completa.</strong> Exibindo todos os ${totalModules} módulos da matéria.`
        }
      </div>
      <button type="button" class="btn btn-sm" onclick="toggleCourseFocusOnly()">
        ${focusOnly ? 'Mostrar tudo' : 'Somente importante'}
      </button>
    </div>
  `;

  const pendingHighlightHtml =
    pendingCourseTasks.length > 0
      ? `
      <div class="card-panel" style="border-left:3px solid var(--accent-danger); margin-bottom:16px;">
        <div class="panel-header" style="margin-bottom:10px;">
          <div>
            <div class="panel-title">Pendências desta matéria (${pendingCourseTasks.length})</div>
            <div class="panel-subtitle">Atividades aguardando entrega</div>
          </div>
        </div>
        <div class="task-list">
          ${pendingCourseTasks.map(t => renderTaskCardHtml(t)).join('')}
        </div>
      </div>
    `
      : '';

  if (filteredSections.length === 0) {
    return `${focusBannerHtml}${pendingHighlightHtml}<div class="card-panel empty-state"><h3>Nenhum módulo encontrado neste filtro.</h3></div>`;
  }

  return `${focusBannerHtml}${pendingHighlightHtml}` + filteredSections
    .map(
      sec => `
    <div class="section-card">
      <div class="section-header">
        <h3>${escapeHtml(sec.name || `Seção ${sec.section}`)}</h3>
        <span class="nav-badge">${(sec.modules || []).length}</span>
      </div>
      <div class="section-body">
        ${!focusOnly && sec.summaryText ? `<div class="section-summary">${escapeHtml(sec.summaryText)}</div>` : ''}

        ${(sec.modules || [])
          .map(
            mod => `
          <div class="module-item">
            <div style="flex:1; min-width:0;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:2px;">
                <span style="color:var(--text-muted); display:inline-flex;">${getModIcon(mod.modname)}</span>
                <strong style="font-size:0.9rem; ${mod.completed ? 'text-decoration:line-through; color:var(--text-secondary);' : ''}">
                  ${escapeHtml(mod.name)}
                </strong>
                <span class="course-code" style="font-size:0.68rem;">${escapeHtml(mod.modplural || mod.modname)}</span>
                ${
                  mod.importanceCategory === 'pending_task' && !mod.completed
                    ? `<span class="urgency-badge urgency-overdue">Pendente</span>`
                    : ''
                }
              </div>

              ${
                mod.description
                  ? `<div style="font-size:0.8rem; color:var(--text-secondary); margin-top:4px;">${mod.description}</div>`
                  : ''
              }

              ${
                mod.contents && mod.contents.length > 0
                  ? `<div class="file-attachment-list">
                      ${mod.contents
                        .filter(c => c.filename)
                        .map(
                          c => `
                        <button type="button" class="file-chip" onclick="previewOrDownloadFile('${escapeHtml(c.fileurl || '')}', '${escapeHtml(c.filename)}', '${escapeHtml(c.mimetype || '')}')">
                          ${svgIcon('resource', 12)} ${escapeHtml(c.filename)}
                          ${c.filesize ? `<span style="color:var(--text-muted);">(${formatFileSize(c.filesize)})</span>` : ''}
                        </button>
                      `
                        )
                        .join('')}
                     </div>`
                  : ''
              }
            </div>

            <div style="display:flex; gap:6px; flex-shrink:0; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" onclick="toggleTaskHidden('${escapeHtml(mod.taskKey || `module-${mod.id}`)}', true)" title="Ocultar este módulo">
                Ocultar
              </button>
              ${
                mod.pageHtml
                  ? `<button type="button" class="btn btn-sm" onclick="openPageContentModal('${escapeHtml(mod.name)}', ${mod.id})">Ler página</button>`
                  : ''
              }
              ${
                mod.modname === 'forum' && mod.forumId
                  ? `<button type="button" class="btn btn-sm" onclick="openForumDiscussionsModal('${escapeHtml(mod.name)}', ${mod.forumId})">Ver avisos</button>`
                  : ''
              }
              ${
                mod.url
                  ? `<a href="${escapeHtml(mod.url)}" target="_blank" rel="noopener" class="btn btn-sm">Abrir ${svgIcon('external', 12)}</a>`
                  : ''
              }
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `
    )
    .join('');
}

function renderCourseGradesHtml(rawGrades, gradeSummary, course) {
  const gs = resolveGradeSummary(rawGrades, gradeSummary, course);
  const groups = gs.groups || [];
  const fg = gs.finalGrade;

  if (groups.length === 0 && !fg.hasOfficialFinal) {
    return `
      <div class="card-panel empty-state">
        <h3>Nenhuma nota lançada nesta matéria ainda</h3>
        <p>Quando o professor publicar notas no Moodle, cada avaliação aparecerá separada aqui.</p>
      </div>
    `;
  }

  const showGroupHeaders = groups.length > 1 || (groups.length === 1 && groups[0].categoryId !== null);

  const tableRowsHtml = groups
    .map(g => {
      const headerRow = showGroupHeaders
        ? `
          <tr class="grade-group-header">
            <td colspan="5">${escapeHtml(g.groupName)} <span class="tabular" style="color:var(--text-muted); font-weight:400; margin-left:6px;">(${g.gradedCount}/${g.totalCount})</span></td>
          </tr>
        `
        : '';

      const itemRows = (g.items || [])
        .map(item => {
          const gradeVal = item.hasGrade ? item.gradeformatted : '—';
          const rangeText =
            item.grademax !== null && item.grademax !== undefined
              ? `${item.grademin ?? 0} – ${item.grademax}`
              : '—';
          const pctText = item.percentageformatted && item.percentageformatted !== '-' ? item.percentageformatted : '—';
          const feedbackText = item.feedback ? escapeHtml(item.feedback) : '—';

          return `
            <tr>
              <td>
                <div style="font-weight:500;">${escapeHtml(item.itemname)}</div>
                <div class="grade-item-type">${escapeHtml(getModTypeLabel(item.itemmodule, item.itemtype))}</div>
              </td>
              <td class="num">
                <span class="${item.hasGrade ? 'grade-value-main' : 'grade-value-empty'}" style="font-size:0.88rem;">${escapeHtml(gradeVal)}</span>
              </td>
              <td class="num" style="color:var(--text-secondary);">${escapeHtml(rangeText)}</td>
              <td class="num" style="color:var(--text-secondary);">${escapeHtml(pctText)}</td>
              <td style="color:var(--text-secondary); font-size:0.8rem;">${feedbackText}</td>
            </tr>
          `;
        })
        .join('');

      const hasCatSubtotal = g.subtotal && g.subtotal.hasGrade;
      const computedSubtotal = !hasCatSubtotal && g.sumGraded !== null && g.gradedCount > 0 ? formatPtBrNumber(g.sumGraded) : null;
      const subtotalRow = showGroupHeaders
        ? `
          <tr class="grade-group-subtotal">
            <td>Subtotal ${escapeHtml(g.groupName)}</td>
            <td class="num">${escapeHtml(hasCatSubtotal ? g.subtotal.gradeformatted : computedSubtotal ? `${computedSubtotal} pts` : '—')}</td>
            <td class="num">${
              g.subtotal && g.subtotal.grademax !== null && g.subtotal.grademax !== undefined
                ? escapeHtml(`${g.subtotal.grademin ?? 0} – ${g.subtotal.grademax}`)
                : '—'
            }</td>
            <td class="num">${
              hasCatSubtotal && g.subtotal.percentageformatted && g.subtotal.percentageformatted !== '-'
                ? escapeHtml(g.subtotal.percentageformatted)
                : '—'
            }</td>
            <td style="font-weight:400; color:var(--text-muted); font-size:0.74rem;">
              ${hasCatSubtotal ? 'Total da etapa (Moodle)' : computedSubtotal ? 'Soma das notas lançadas na etapa' : 'Aguardando notas'}
            </td>
          </tr>
        `
        : '';

      return headerRow + itemRows + subtotalRow;
    })
    .join('');

  const subtotalSummaryParts = groups
    .filter(g => g.categoryId !== null && g.groupName)
    .map(g => {
      const val =
        g.subtotal && g.subtotal.hasGrade
          ? g.subtotal.gradeformatted
          : g.sumGraded !== null && g.gradedCount > 0
          ? formatPtBrNumber(g.sumGraded)
          : null;
      return val ? `${g.groupName}: ${val}` : null;
    })
    .filter(Boolean);

  const isPartial = !fg.hasOfficialFinal && fg.accumulatedSum !== null && fg.gradedCount > 0;
  const finalScoreText = fg.hasOfficialFinal
    ? fg.moodleFormatted
    : isPartial
    ? `${formatPtBrNumber(fg.accumulatedSum)} pts`
    : '—';

  const finalStatusParts = [];
  if (fg.hasOfficialFinal) {
    finalStatusParts.push('Média final oficial do Moodle');
    if (fg.percentageformatted && fg.percentageformatted !== '-') {
      finalStatusParts.push(fg.percentageformatted);
    }
    if (fg.grademax !== null && fg.grademax !== undefined) {
      finalStatusParts.push(`escala ${fg.grademin ?? 0}–${fg.grademax}`);
    }
  } else if (isPartial) {
    finalStatusParts.push('Soma parcial (média final ainda não fechada no Moodle)');
  } else {
    finalStatusParts.push('Aguardando lançamento de notas');
  }

  return `
    <div class="card-panel">
      <div class="panel-header">
        <div>
          <div class="panel-title">Notas separadas por avaliação</div>
          <div class="panel-subtitle">${fg.gradedCount} de ${fg.totalItemsCount} avaliação(ões) com nota lançada</div>
        </div>
      </div>

      <div class="table-scroll">
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Avaliação / Item</th>
              <th class="num">Nota</th>
              <th class="num">Intervalo</th>
              <th class="num">Porcentagem</th>
              <th>Feedback</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>
      </div>

      <div class="grade-final-bar ${isPartial ? 'is-partial' : ''}">
        <div>
          <div class="grade-final-label">${escapeHtml(fg.label || 'Nota Final')}</div>
          <div class="grade-final-breakdown">
            ${fg.gradedCount} de ${fg.totalItemsCount} avaliações lançadas${
              subtotalSummaryParts.length > 0 ? ` — ${escapeHtml(subtotalSummaryParts.join(' · '))}` : ''
            }
          </div>
        </div>
        <div class="grade-final-score-wrap">
          <div class="grade-final-score">${escapeHtml(finalScoreText)}</div>
          <div class="grade-final-status">${escapeHtml(finalStatusParts.join(' · '))}</div>
        </div>
      </div>
    </div>
  `;
}

/* ------------------------- Inline File / Page / Forum Viewer Modals ------------------------- */

function previewOrDownloadFile(fileurl, filename, mimetype) {
  const viewerTitle = document.getElementById('viewer-title');
  const viewerBody = document.getElementById('viewer-body');
  const extBtn = document.getElementById('viewer-external-btn');

  viewerTitle.textContent = filename;

  if (!fileurl || fileurl.startsWith('#demo')) {
    extBtn.style.display = 'none';
    viewerBody.innerHTML = `
      <div style="padding:36px; text-align:center;">
        <h3 style="margin-bottom:8px;">Pré-visualização (${escapeHtml(filename)})</h3>
        <p style="color:var(--text-secondary); max-width:520px; margin-inline:auto;">
          No modo conectado ao Moodle, este visualizador abre o PDF, imagem ou slide diretamente usando seu token da API Mobile.
        </p>
      </div>
    `;
    openModal('modal-viewer');
    return;
  }

  const proxyInlineUrl = `/api/file-proxy?url=${encodeURIComponent(fileurl)}&filename=${encodeURIComponent(filename)}`;
  const proxyDownloadUrl = `/api/file-proxy?url=${encodeURIComponent(fileurl)}&filename=${encodeURIComponent(filename)}&download=1`;

  extBtn.href = proxyDownloadUrl;
  extBtn.innerHTML = `${svgIcon('download', 13)} Baixar arquivo`;
  extBtn.style.display = 'inline-flex';

  const isPdf = /pdf/i.test(mimetype) || /\.pdf$/i.test(filename);
  const isImage = /image/i.test(mimetype) || /\.(png|jpe?g|gif|webp|svg)$/i.test(filename);

  if (isPdf) {
    viewerBody.innerHTML = `<iframe src="${proxyInlineUrl}" title="${escapeHtml(filename)}" style="width:100%; height:100%; border:none; flex:1;"></iframe>`;
  } else if (isImage) {
    viewerBody.innerHTML = `
      <div style="padding:20px; display:flex; align-items:center; justify-content:center; flex:1; overflow:auto;">
        <img src="${proxyInlineUrl}" alt="${escapeHtml(filename)}" style="max-width:100%; max-height:75vh; border-radius:8px;" />
      </div>
    `;
  } else {
    viewerBody.innerHTML = `
      <div style="padding:40px; text-align:center;">
        <h3 style="margin-bottom:8px;">${escapeHtml(filename)}</h3>
        <p style="color:var(--text-secondary); margin-bottom:20px;">Baixe o arquivo autenticado com seu token do Moodle.</p>
        <a href="${proxyDownloadUrl}" class="btn btn-primary">${svgIcon('download', 13)} Baixar ${escapeHtml(filename)}</a>
      </div>
    `;
  }

  openModal('modal-viewer');
}
window.previewOrDownloadFile = previewOrDownloadFile;

function openPageContentModal(title, cmid) {
  const detail = state.courseDetailCache[state.selectedCourseId];
  let pageHtml = '';
  for (const s of detail?.sections || []) {
    const mod = (s.modules || []).find(m => Number(m.id) === Number(cmid));
    if (mod && mod.pageHtml) {
      pageHtml = mod.pageHtml;
      break;
    }
  }
  document.getElementById('viewer-title').textContent = title;
  document.getElementById('viewer-external-btn').style.display = 'none';
  document.getElementById('viewer-body').innerHTML = `
    <div style="padding:24px; line-height:1.7; font-size:0.95rem;">
      ${pageHtml || '<p>Sem conteúdo adicional.</p>'}
    </div>
  `;
  openModal('modal-viewer');
}
window.openPageContentModal = openPageContentModal;

async function openForumDiscussionsModal(title, forumId) {
  document.getElementById('viewer-title').textContent = title;
  document.getElementById('viewer-external-btn').style.display = 'none';
  const body = document.getElementById('viewer-body');
  body.innerHTML = `<div style="padding:30px; text-align:center;">Carregando tópicos do fórum...</div>`;
  openModal('modal-viewer');

  try {
    const res = await apiFetch(`/api/forum/${forumId}`);
    const discussions = res.discussions || [];
    if (discussions.length === 0) {
      body.innerHTML = `<div style="padding:30px; text-align:center;">Nenhum tópico publicado neste fórum.</div>`;
      return;
    }
    body.innerHTML = `
      <div style="padding:20px; display:flex; flex-direction:column; gap:12px;">
        ${discussions
          .map(
            d => `
          <div style="background:var(--bg-elevated); border:1px solid var(--border-subtle); border-radius:8px; padding:16px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
              <strong style="font-size:0.96rem; color:var(--text-primary);">${escapeHtml(d.name)}</strong>
              <span class="tabular" style="font-size:0.75rem; color:var(--text-secondary);">Por ${escapeHtml(d.userfullname)}, ${formatDateTime(d.timemodified)}</span>
            </div>
            <div style="font-size:0.88rem; line-height:1.6;">${d.message}</div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div style="padding:30px; text-align:center; color:var(--accent-danger);">Erro ao carregar fórum: ${escapeHtml(err.message)}</div>`;
  }
}
window.openForumDiscussionsModal = openForumDiscussionsModal;

/* ------------------------- 5. Agenda & Compact Mini-Calendar View ------------------------- */

function toDateKey(unixSec) {
  const d = new Date(Number(unixSec) * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildAgendaEvents(tasks) {
  const nowSec = Math.floor(Date.now() / 1000);
  const events = [];

  for (const t of tasks || []) {
    if (state.calendarHideDone && t.completed) continue;

    if (t.dueDate && Number(t.dueDate) > 0) {
      const ts = Number(t.dueDate);
      const isOverdue = !t.completed && ts < nowSec;
      events.push({
        id: `${t.key}-due`,
        kind: 'due',
        isOverdue,
        isPast: ts < nowSec,
        timestamp: ts,
        dateKey: toDateKey(ts),
        task: t
      });
    }

    if (state.calendarShowOpens && t.openDate && Number(t.openDate) > 0) {
      const ts = Number(t.openDate);
      events.push({
        id: `${t.key}-open`,
        kind: 'open',
        isOverdue: false,
        isPast: ts < nowSec,
        timestamp: ts,
        dateKey: toDateKey(ts),
        task: t
      });
    }
  }

  events.sort((a, b) => a.timestamp - b.timestamp);
  return events;
}

function formatTimeOnly(unixSec) {
  if (!unixSec) return '';
  return new Date(Number(unixSec) * 1000).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatShortDay(unixSec) {
  if (!unixSec) return '';
  const d = new Date(Number(unixSec) * 1000);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatAgendaCountdown(unixSec, kind, isPast) {
  const nowSec = Math.floor(Date.now() / 1000);
  const diff = Number(unixSec) - nowSec;
  const abs = Math.abs(diff);
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const mins = Math.max(1, Math.floor((abs % 3600) / 60));

  const span = days >= 1 ? `${days}d ${hours}h` : hours >= 1 ? `${hours}h ${mins}min` : `${mins} min`;

  if (kind === 'open') return isPast ? `abriu há ${span}` : `abre em ${span}`;
  return isPast ? `venceu há ${span}` : `faltam ${span}`;
}

function renderAgendaRowHtml(ev, todayKey, tomorrowKey) {
  const t = ev.task;
  const dayLabel =
    ev.dateKey === todayKey
      ? 'Hoje'
      : ev.dateKey === tomorrowKey
      ? 'Amanhã'
      : formatShortDay(ev.timestamp);

  const tagLabel = t.completed
    ? 'Concluída'
    : ev.kind === 'open'
    ? 'Abertura'
    : ev.isOverdue
    ? 'Atrasada'
    : 'Prazo';

  const rowClasses = [
    'agenda-row',
    t.completed ? 'is-done' : '',
    ev.kind === 'open' ? 'is-open' : '',
    ev.isOverdue ? 'is-overdue' : ''
  ].filter(Boolean).join(' ');

  return `
    <div class="${rowClasses}">
      <div class="agenda-date-col">
        <span class="agenda-date-day">${escapeHtml(dayLabel)}</span>
        <span class="agenda-date-time">${escapeHtml(formatTimeOnly(ev.timestamp))}</span>
        <span class="agenda-date-tag">${escapeHtml(tagLabel)}</span>
      </div>
      <div class="agenda-body">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <button type="button" class="course-chip" onclick="openCourse(${t.courseId})">
            ${escapeHtml(t.courseShortname || t.courseAlias)}
          </button>
          <span style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(t.typeLabel)}</span>
        </div>
        <div class="agenda-title">${escapeHtml(t.title)}</div>
        <div class="agenda-meta">${escapeHtml(formatAgendaCountdown(ev.timestamp, ev.kind, ev.isPast))}</div>
      </div>
      <div class="agenda-row-action">
        ${
          t.url
            ? `<a href="${escapeHtml(t.url)}" target="_blank" rel="noopener" class="btn btn-sm">Moodle ${svgIcon('external', 12)}</a>`
            : ''
        }
      </div>
    </div>
  `;
}

function renderCalendarView(container) {
  const dash = state.dashboard;
  const calDate = state.calendarDate;
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const q = state.searchQuery.trim().toLowerCase();
  const activeCourses = (dash.courses || []).filter(c => !c.hidden);

  const filteredTasks = (dash.tasks || []).filter(t => {
    if (t.hidden) return false;
    if (state.calendarCourseId !== 'all' && Number(t.courseId) !== Number(state.calendarCourseId)) return false;
    if (q && !`${t.title} ${t.courseAlias}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const allEvents = buildAgendaEvents(filteredTasks);
  const eventsByDateKey = new Map();
  for (const ev of allEvents) {
    if (!eventsByDateKey.has(ev.dateKey)) eventsByDateKey.set(ev.dateKey, []);
    eventsByDateKey.get(ev.dateKey).push(ev);
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrowStart = new Date(todayStart.getTime() + 86400000);
  const weekEnd = new Date(todayStart.getTime() + 7 * 86400000);

  const todayKey = `${todayStart.getFullYear()}-${String(todayStart.getMonth() + 1).padStart(2, '0')}-${String(todayStart.getDate()).padStart(2, '0')}`;
  const tomorrowKey = `${tomorrowStart.getFullYear()}-${String(tomorrowStart.getMonth() + 1).padStart(2, '0')}-${String(tomorrowStart.getDate()).padStart(2, '0')}`;
  const weekEndKey = `${weekEnd.getFullYear()}-${String(weekEnd.getMonth() + 1).padStart(2, '0')}-${String(weekEnd.getDate()).padStart(2, '0')}`;

  const selectedKey = state.selectedCalendarDay;
  let agendaContentHtml = '';
  let agendaTitle = 'Agenda de prazos';

  if (selectedKey) {
    const formattedSel = selectedKey.split('-').reverse().join('/');
    agendaTitle = `Dia ${formattedSel}`;
    const dayEvents = eventsByDateKey.get(selectedKey) || [];
    agendaContentHtml =
      dayEvents.length === 0
        ? `<div class="empty-state"><h3>Nenhum evento em ${escapeHtml(formattedSel)}</h3><p>Clique no dia selecionado novamente ou limpe o filtro para ver toda a agenda.</p></div>`
        : `<div class="agenda-group-list">${dayEvents.map(ev => renderAgendaRowHtml(ev, todayKey, tomorrowKey)).join('')}</div>`;
  } else {
    const groups = {
      overdue: { label: 'Atrasadas', isOverdue: true, items: [] },
      today: { label: 'Hoje', items: [] },
      tomorrow: { label: 'Amanhã', items: [] },
      week: { label: 'Esta semana', items: [] },
      upcoming: { label: 'Próximas', items: [] },
      pastDone: { label: 'Concluídas / Encerradas', items: [] }
    };

    for (const ev of allEvents) {
      if (ev.task.completed) {
        groups.pastDone.items.push(ev);
      } else if (ev.isOverdue) {
        groups.overdue.items.push(ev);
      } else if (ev.kind === 'open' && ev.isPast) {
        continue;
      } else if (ev.dateKey === todayKey) {
        groups.today.items.push(ev);
      } else if (ev.dateKey === tomorrowKey) {
        groups.tomorrow.items.push(ev);
      } else if (ev.dateKey > tomorrowKey && ev.dateKey <= weekEndKey) {
        groups.week.items.push(ev);
      } else if (ev.dateKey > weekEndKey) {
        groups.upcoming.items.push(ev);
      } else {
        groups.pastDone.items.push(ev);
      }
    }

    const activeGroups = Object.values(groups).filter(g => g.items.length > 0);
    if (activeGroups.length === 0) {
      agendaContentHtml = `<div class="empty-state"><h3>Nenhum prazo na agenda</h3><p>Tudo concluído ou nenhuma entrega encontrada para este filtro.</p></div>`;
    } else {
      agendaContentHtml = activeGroups
        .map(
          g => `
        <section class="agenda-group">
          <div class="agenda-group-header ${g.isOverdue ? 'is-overdue' : ''}">
            <span>${escapeHtml(g.label)}</span>
            <span class="subtab-count ${g.isOverdue ? 'danger' : ''}">${g.items.length}</span>
          </div>
          <div class="agenda-group-list">
            ${g.items.map(ev => renderAgendaRowHtml(ev, todayKey, tomorrowKey)).join('')}
          </div>
        </section>
      `
        )
        .join('');
    }
  }

  // Mini-Calendar Grid (clean day numbers + tiny dots only)
  const monthName = calDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dayCells = [];

  for (let i = 0; i < firstDayOfWeek; i++) {
    dayCells.push(`<button type="button" class="mini-cal-day other-month" disabled aria-hidden="true"></button>`);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayEvents = eventsByDateKey.get(key) || [];
    const isToday = key === todayKey;
    const isSelected = key === selectedKey;

    const dotTypes = [];
    if (dayEvents.some(ev => ev.isOverdue)) dotTypes.push('overdue');
    if (dayEvents.some(ev => ev.kind === 'due' && !ev.isOverdue && !ev.task.completed)) dotTypes.push('due');
    if (dayEvents.some(ev => ev.kind === 'open')) dotTypes.push('open');
    if (dayEvents.some(ev => ev.task.completed)) dotTypes.push('done');

    const classes = [
      'mini-cal-day',
      dayEvents.length > 0 ? 'has-events' : '',
      isToday ? 'today' : '',
      isSelected ? 'selected' : ''
    ].filter(Boolean).join(' ');

    dayCells.push(`
      <button type="button" class="${classes}" onclick="selectCalendarDay('${key}')" aria-label="Dia ${day}, ${dayEvents.length} evento(s)" aria-pressed="${isSelected}">
        <span>${day}</span>
        <span class="mini-cal-dots" aria-hidden="true">
          ${dotTypes.slice(0, 3).map(t => `<span class="mini-dot ${t}"></span>`).join('')}
        </span>
      </button>
    `);
  }

  container.innerHTML = `
    <div class="agenda-layout">
      <div class="card-panel" style="margin-bottom:0;">
        <div class="agenda-toolbar">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <h2 class="panel-title">${escapeHtml(agendaTitle)}</h2>
            ${
              selectedKey
                ? `<button type="button" class="btn btn-sm" onclick="clearCalendarDay()">Ver toda a agenda</button>`
                : ''
            }
          </div>

          <div class="agenda-controls">
            <label for="cal-course-filter" class="sr-only">Filtrar calendário por matéria</label>
            <select id="cal-course-filter" class="select-control" onchange="setCalendarCourseFilter(this.value)">
              <option value="all">Todas as matérias</option>
              ${activeCourses
                .map(
                  c =>
                    `<option value="${c.id}" ${String(state.calendarCourseId) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.alias)}</option>`
                )
                .join('')}
            </select>

            <button type="button" class="btn btn-sm ${state.calendarShowOpens ? 'btn-emerald' : ''}" onclick="toggleCalendarOpens()">
              ${state.calendarShowOpens ? 'Ocultar aberturas' : 'Mostrar aberturas'}
            </button>

            <button type="button" class="btn btn-sm ${!state.calendarHideDone ? 'btn-primary' : ''}" onclick="toggleCalendarDone()">
              ${state.calendarHideDone ? 'Mostrar concluídas' : 'Ocultar concluídas'}
            </button>
          </div>
        </div>

        ${agendaContentHtml}
      </div>

      <aside class="mini-cal-panel" aria-label="Mini-calendário mensal">
        <div class="mini-cal-header">
          <button type="button" class="btn btn-sm btn-icon" aria-label="Mês anterior" onclick="changeCalendarMonth(-1)">&lt;</button>
          <span class="mini-cal-title">${escapeHtml(monthName)}</span>
          <button type="button" class="btn btn-sm btn-icon" aria-label="Próximo mês" onclick="changeCalendarMonth(1)">&gt;</button>
        </div>

        <div class="mini-cal-grid">
          <div class="mini-cal-dow">D</div>
          <div class="mini-cal-dow">S</div>
          <div class="mini-cal-dow">T</div>
          <div class="mini-cal-dow">Q</div>
          <div class="mini-cal-dow">Q</div>
          <div class="mini-cal-dow">S</div>
          <div class="mini-cal-dow">S</div>
          ${dayCells.join('')}
        </div>

        <div style="display:flex; justify-content:center; margin-top:10px;">
          <button type="button" class="btn btn-sm" onclick="changeCalendarMonth(0)">Ir para hoje</button>
        </div>

        <div class="mini-cal-legend">
          <span class="mini-legend-item"><span class="mini-dot overdue"></span> Atrasada</span>
          <span class="mini-legend-item"><span class="mini-dot due"></span> Prazo</span>
          ${state.calendarShowOpens ? `<span class="mini-legend-item"><span class="mini-dot open"></span> Abertura</span>` : ''}
          ${!state.calendarHideDone ? `<span class="mini-legend-item"><span class="mini-dot done"></span> Concluída</span>` : ''}
        </div>
      </aside>
    </div>
  `;
}

function changeCalendarMonth(delta) {
  if (delta === 0) {
    state.calendarDate = new Date();
    state.selectedCalendarDay = null;
  } else {
    state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + delta, 1);
  }
  renderCurrentView();
}
window.changeCalendarMonth = changeCalendarMonth;

function selectCalendarDay(key) {
  state.selectedCalendarDay = state.selectedCalendarDay === key ? null : key;
  renderCurrentView();
}
window.selectCalendarDay = selectCalendarDay;

function clearCalendarDay() {
  state.selectedCalendarDay = null;
  renderCurrentView();
}
window.clearCalendarDay = clearCalendarDay;

function setCalendarCourseFilter(val) {
  state.calendarCourseId = val;
  renderCurrentView();
}
window.setCalendarCourseFilter = setCalendarCourseFilter;

function toggleCalendarOpens() {
  state.calendarShowOpens = !state.calendarShowOpens;
  renderCurrentView();
}
window.toggleCalendarOpens = toggleCalendarOpens;

function toggleCalendarDone() {
  state.calendarHideDone = !state.calendarHideDone;
  renderCurrentView();
}
window.toggleCalendarDone = toggleCalendarDone;

/* ------------------------- 6. Notifications View ------------------------- */

function renderNotificationsView(container) {
  const dash = state.dashboard;
  const nf = state.notifFilter;

  const list = (dash.notifications || []).filter(n => {
    if (nf === 'unread' && n.read) return false;
    if (nf === 'smart_alert' && n.source !== 'smart_alert') return false;
    if (nf === 'moodle' && n.source !== 'moodle') return false;
    return true;
  });

  container.innerHTML = `
    <div class="card-panel">
      <div class="panel-header">
        <div class="filter-bar" style="margin-bottom:0;">
          <button type="button" class="filter-pill ${nf === 'all' ? 'active' : ''}" onclick="setNotifFilter('all')">
            Todas (${dash.notifications.length})
          </button>
          <button type="button" class="filter-pill ${nf === 'unread' ? 'active' : ''}" onclick="setNotifFilter('unread')">
            Não lidas (${dash.notifications.filter(n => !n.read).length})
          </button>
          <button type="button" class="filter-pill ${nf === 'smart_alert' ? 'active' : ''}" onclick="setNotifFilter('smart_alert')">
            Alertas de prazo (${dash.notifications.filter(n => n.source === 'smart_alert').length})
          </button>
          <button type="button" class="filter-pill ${nf === 'moodle' ? 'active' : ''}" onclick="setNotifFilter('moodle')">
            Moodle (${dash.notifications.filter(n => n.source === 'moodle').length})
          </button>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" onclick="enableBrowserNotifications()">Ativar no navegador</button>
          <button type="button" class="btn btn-sm btn-primary" onclick="markAllNotificationsRead()">Marcar todas como lidas</button>
        </div>
      </div>

      ${
        list.length === 0
          ? `<div class="empty-state"><h3>Nenhuma notificação neste filtro.</h3></div>`
          : `<div class="task-list">
              ${list
                .map(
                  n => `
                <div class="task-card ${n.read ? 'completed' : ''}" style="border-left-color:${
                    n.severity === 'critical'
                      ? 'var(--accent-danger)'
                      : n.severity === 'warning'
                      ? 'var(--accent-warn)'
                      : n.severity === 'success'
                      ? 'var(--accent-ok)'
                      : 'var(--border-strong)'
                  };">
                  <div class="task-body">
                    <div class="task-meta-top">
                      <span class="course-chip">${escapeHtml(n.courseName || 'Moodle')}</span>
                      <span class="tabular" style="font-size:0.74rem; color:var(--text-secondary);">${formatDateTime(n.timestamp)}</span>
                      ${!n.read ? `<span class="urgency-badge urgency-overdue">Nova</span>` : ''}
                    </div>
                    <div class="task-title">${escapeHtml(n.title)}</div>
                    <div class="task-desc">${escapeHtml(n.message)}</div>
                  </div>
                  <div class="task-actions">
                    ${
                      !n.read
                        ? `<button type="button" class="btn btn-sm" onclick="markNotificationRead('${escapeHtml(n.id)}')">Lida</button>`
                        : ''
                    }
                    ${
                      n.url
                        ? `<a href="${escapeHtml(n.url)}" target="_blank" rel="noopener" class="btn btn-sm">Abrir ${svgIcon('external', 12)}</a>`
                        : ''
                    }
                  </div>
                </div>
              `
                )
                .join('')}
            </div>`
      }
    </div>
  `;
}

function setNotifFilter(val) {
  state.notifFilter = val;
  renderCurrentView();
}
window.setNotifFilter = setNotifFilter;

async function markNotificationRead(id) {
  await apiFetch('/api/notifications/read', {
    method: 'POST',
    body: JSON.stringify({ id })
  });
  await loadInitialData(false);
}
window.markNotificationRead = markNotificationRead;

async function markAllNotificationsRead() {
  const ids = (state.dashboard?.notifications || []).map(n => n.id);
  await apiFetch('/api/notifications/read', {
    method: 'POST',
    body: JSON.stringify({ ids })
  });
  showToast('Todas as notificações foram marcadas como lidas.');
  await loadInitialData(false);
}
window.markAllNotificationsRead = markAllNotificationsRead;

async function enableBrowserNotifications() {
  if (!('Notification' in window)) {
    showToast('Seu navegador não suporta notificações.');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    new Notification('Faculdade Hub', {
      body: `Você tem ${state.dashboard?.stats?.pendingCount || 0} tarefas pendentes.`,
      icon: '/icon.svg'
    });
    showToast('Notificações do navegador ativadas.');
  } else {
    showToast('Permissão de notificação negada.');
  }
}
window.enableBrowserNotifications = enableBrowserNotifications;

/* ------------------------- 7. Tokens & API Menu View ------------------------- */

function renderTokensView(container) {
  const tok = state.tokenData || { config: {}, savedTokens: [] };
  const cfg = tok.config || {};
  const siteInfo = state.dashboard?.siteInfo || {};
  const savedTokens = tok.savedTokens || [];

  const activeToken = cfg.wstoken || '';
  const privateToken = cfg.privatetoken || '';
  const baseUrl = cfg.moodleUrl || 'https://moodle.suauniversidade.edu.br';
  const restEndpoint = `${baseUrl}/webservice/rest/server.php`;
  const uploadEndpoint = `${baseUrl}/webservice/upload.php`;
  const tokenEndpoint = `${baseUrl}/login/token.php`;
  const userId = siteInfo.userid || 'SEU_USER_ID';

  const authFilePreview = {
    name: 'Moodle Mobile API Auth Credentials',
    moodleUrl: baseUrl,
    endpoints: {
      restServer: restEndpoint,
      fileUpload: uploadEndpoint,
      tokenLogin: tokenEndpoint
    },
    authentication: {
      wstoken: activeToken ? (state.revealTokens ? activeToken : maskToken(activeToken)) : '',
      privatetoken: privateToken ? (state.revealTokens ? privateToken : maskToken(privateToken)) : '',
      service: cfg.serviceName || 'moodle_mobile_app',
      moodlewsrestformat: 'json'
    },
    user: {
      userid: siteInfo.userid || null,
      username: siteInfo.username || '',
      fullname: siteInfo.fullname || ''
    }
  };

  const snippets = buildApiSnippets(baseUrl, activeToken || 'SEU_WSTOKEN', userId);

  container.innerHTML = `
    <div class="token-hero-card">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap;">
        <div>
          <h2 style="font-size:1.2rem; font-weight:700;">Exportar autenticação do Moodle</h2>
          <p style="font-size:0.84rem; color:var(--text-secondary); margin-top:4px;">
            Exporte <code>.json</code> ou <code>.env</code> com URL, endpoints REST/Upload, token e User ID.
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" onclick="toggleRevealTokens()">
            ${state.revealTokens ? 'Ocultar tokens' : 'Mostrar tokens'}
          </button>
          <button type="button" class="btn btn-emerald btn-sm" onclick="downloadAuthFile(null, 'json')">
            Salvar .json
          </button>
          <button type="button" class="btn btn-sm" onclick="downloadAuthFile(null, 'env')">
            Salvar .env
          </button>
          <button type="button" class="btn btn-primary btn-sm" onclick="openSetupModal()">
            Alterar token
          </button>
        </div>
      </div>

      <div class="token-field-grid">
        <div class="token-copy-box">
          <div class="token-copy-label">
            <label for="tok-rest-endpoint">Endpoint REST</label>
            <span>server.php</span>
          </div>
          <div class="token-copy-row">
            <input id="tok-rest-endpoint" type="text" readonly class="token-mono-input" value="${escapeHtml(restEndpoint)}" />
          </div>
        </div>

        <div class="token-copy-box">
          <div class="token-copy-label">
            <label for="tok-upload-endpoint">Endpoint de upload</label>
            <span>upload.php</span>
          </div>
          <div class="token-copy-row">
            <input id="tok-upload-endpoint" type="text" readonly class="token-mono-input" value="${escapeHtml(uploadEndpoint)}" />
          </div>
        </div>

        <div class="token-copy-box">
          <div class="token-copy-label">
            <label for="tok-primary-val">WSToken (${escapeHtml(cfg.serviceName || 'moodle_mobile_app')})</label>
            <span style="color:var(--accent-ok);">Ativo</span>
          </div>
          <div class="token-copy-row">
            <input id="tok-primary-val" type="text" readonly class="token-mono-input" value="${escapeHtml(activeToken ? (state.revealTokens ? activeToken : maskToken(activeToken)) : 'Não configurado')}" />
          </div>
        </div>

        <div class="token-copy-box">
          <div class="token-copy-label">
            <label for="tok-user-val">Usuário no Moodle</label>
            <span>Autenticado</span>
          </div>
          <div class="token-copy-row">
            <input id="tok-user-val" type="text" readonly class="token-mono-input" value="userid: ${escapeHtml(String(userId))} | ${escapeHtml(siteInfo.username || 'aluno')}" />
          </div>
        </div>
      </div>

      <div style="margin-top:16px;">
        <div style="font-size:0.78rem; font-weight:500; color:var(--text-secondary); margin-bottom:6px;">
          Prévia do arquivo JSON:
        </div>
        <div class="code-block" style="max-height:220px;">${escapeHtml(JSON.stringify(authFilePreview, null, 2))}</div>
      </div>
    </div>

    <div class="dashboard-grid">
      <div>
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">Cofre de tokens</div>
              <div class="panel-subtitle">Salve credenciais adicionais para outras integrações</div>
            </div>
          </div>

          ${
            savedTokens.length === 0
              ? `<div class="empty-state" style="padding:20px;"><p>Nenhuma credencial salva ainda.</p></div>`
              : `<div class="task-list" style="margin-bottom:20px;">
                  ${savedTokens
                    .map(
                      t => `
                    <div class="task-card" style="border-left-color:${t.isPrimary ? 'var(--accent-ok)' : 'var(--border-strong)'};">
                      <div class="task-body">
                        <div class="task-meta-top">
                          <strong style="font-size:0.9rem;">${escapeHtml(t.label)}</strong>
                          ${t.isPrimary ? `<span class="urgency-badge urgency-completed">Principal</span>` : ''}
                          <span class="course-code">${escapeHtml(t.service || 'moodle_mobile_app')}</span>
                        </div>
                        <div style="font-family:var(--font-mono); font-size:0.78rem; color:var(--matrix-green); background:var(--bg-base); border:1px solid var(--border-subtle); padding:6px 10px; border-radius:6px; margin:6px 0; word-break:break-all;">
                          ${escapeHtml(state.revealTokens ? t.wstoken : maskToken(t.wstoken))}
                        </div>
                        <div class="task-footer-meta">
                          <span>${escapeHtml(t.moodleUrl || baseUrl)}</span>
                          ${t.notes ? `<span>${escapeHtml(t.notes)}</span>` : ''}
                        </div>
                      </div>
                      <div class="task-actions">
                        <button type="button" class="btn btn-primary btn-sm" onclick="downloadAuthFile('${escapeHtml(t.id)}', 'json')">.json</button>
                        <button type="button" class="btn btn-sm" onclick="downloadAuthFile('${escapeHtml(t.id)}', 'env')">.env</button>
                        ${
                          !t.isPrimary
                            ? `<button type="button" class="btn btn-sm btn-danger btn-icon" aria-label="Remover token do cofre" onclick="deleteVaultToken('${escapeHtml(t.id)}')">${svgIcon('trash', 13)}</button>`
                            : ''
                        }
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
          }

          <div style="background:var(--bg-elevated); border:1px solid var(--border-subtle); border-radius:8px; padding:16px;">
            <h4 style="font-size:0.9rem; margin-bottom:12px;">Adicionar novo token ao cofre</h4>
            <div class="form-grid-2">
              <div class="form-group">
                <label for="vault-label">Nome ou finalidade</label>
                <input type="text" id="vault-label" placeholder="Ex: Script Python / Automação" />
              </div>
              <div class="form-group">
                <label for="vault-url">URL do Moodle</label>
                <input type="url" id="vault-url" value="${escapeHtml(cfg.moodleUrl || '')}" placeholder="https://moodle.faculdade.edu.br" />
              </div>
            </div>
            <div class="form-group">
              <label for="vault-token">Token ou link moodlemobile://</label>
              <input type="text" id="vault-token" placeholder="Cole o wstoken ou base64 do app" />
            </div>
            <div class="form-group">
              <label for="vault-notes">Anotação</label>
              <input type="text" id="vault-notes" placeholder="Onde este token é usado" />
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
              <label for="vault-make-primary" style="font-size:0.82rem; display:flex; align-items:center; gap:6px; cursor:pointer;">
                <input type="checkbox" id="vault-make-primary" checked />
                Definir como token principal
              </label>
              <button type="button" class="btn btn-primary btn-sm" onclick="saveTokenToVault()">Salvar no cofre</button>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">Snippets de integração</div>
              <div class="panel-subtitle">Exemplos preenchidos com seu token</div>
            </div>
          </div>

          <div class="filter-bar" style="margin-bottom:12px;">
            <button type="button" class="filter-pill ${state.activeSnippetTab === 'url' ? 'active' : ''}" onclick="setSnippetTab('url')">URL</button>
            <button type="button" class="filter-pill ${state.activeSnippetTab === 'curl' ? 'active' : ''}" onclick="setSnippetTab('curl')">cURL</button>
            <button type="button" class="filter-pill ${state.activeSnippetTab === 'python' ? 'active' : ''}" onclick="setSnippetTab('python')">Python</button>
            <button type="button" class="filter-pill ${state.activeSnippetTab === 'js' ? 'active' : ''}" onclick="setSnippetTab('js')">Node / JS</button>
            <button type="button" class="filter-pill ${state.activeSnippetTab === 'powershell' ? 'active' : ''}" onclick="setSnippetTab('powershell')">PowerShell</button>
          </div>

          <div class="code-block" id="snippet-code-box">${escapeHtml(snippets[state.activeSnippetTab])}</div>

          <div style="margin-top:10px; display:flex; justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" onclick="copyCurrentSnippet()">Copiar código</button>
          </div>
        </div>

        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">Testador da API Moodle</div>
              <div class="panel-subtitle">Execute funções wsfunction e inspecione o JSON</div>
            </div>
          </div>

          <div class="form-group">
            <label for="pg-wsfunction">Função (wsfunction)</label>
            <select id="pg-wsfunction" class="select-control" style="width:100%;" onchange="updatePlaygroundPreset(this.value)">
              <option value="core_webservice_get_site_info">core_webservice_get_site_info</option>
              <option value="core_enrol_get_users_courses">core_enrol_get_users_courses</option>
              <option value="mod_assign_get_assignments">mod_assign_get_assignments</option>
              <option value="mod_quiz_get_quizzes_by_courses">mod_quiz_get_quizzes_by_courses</option>
              <option value="core_calendar_get_action_events_by_timesort">core_calendar_get_action_events_by_timesort</option>
              <option value="message_popup_get_popup_notifications">message_popup_get_popup_notifications</option>
              <option value="core_course_get_contents">core_course_get_contents</option>
              <option value="gradereport_user_get_grade_items">gradereport_user_get_grade_items</option>
            </select>
          </div>

          <div class="form-group">
            <label for="pg-params">Parâmetros JSON</label>
            <textarea id="pg-params" rows="2" style="font-family:var(--font-mono); font-size:0.8rem;">{}</textarea>
          </div>

          <div style="display:flex; gap:8px; margin-bottom:12px;">
            <button type="button" class="btn btn-primary btn-sm" onclick="runApiPlayground()">Executar</button>
            <button type="button" class="btn btn-sm" onclick="copyPlaygroundOutput()">Copiar JSON</button>
          </div>

          <div class="code-block" id="pg-output">Execute uma função acima para ver o JSON de resposta.</div>
        </div>
      </div>
    </div>
  `;
}

function buildApiSnippets(baseUrl, token, userId) {
  const endpoint = `${baseUrl}/webservice/rest/server.php`;
  return {
    url: `${endpoint}?wstoken=${token}&wsfunction=core_enrol_get_users_courses&moodlewsrestformat=json&userid=${userId}`,
    curl: `curl -X POST "${endpoint}" \\\n  -d "wstoken=${token}" \\\n  -d "wsfunction=core_enrol_get_users_courses" \\\n  -d "moodlewsrestformat=json" \\\n  -d "userid=${userId}"`,
    python: `import requests\n\nMOODLE_URL = "${baseUrl}"\nWSTOKEN = "${token}"\nUSER_ID = ${Number(userId) || 0}\n\nresp = requests.post(\n    f"{MOODLE_URL}/webservice/rest/server.php",\n    data={\n        "wstoken": WSTOKEN,\n        "wsfunction": "core_enrol_get_users_courses",\n        "moodlewsrestformat": "json",\n        "userid": USER_ID,\n    }\n)\nprint(resp.json())`,
    js: `const MOODLE_URL = "${baseUrl}";\nconst WSTOKEN = "${token}";\n\nconst params = new URLSearchParams({\n  wstoken: WSTOKEN,\n  wsfunction: "mod_assign_get_assignments",\n  moodlewsrestformat: "json"\n});\n\nconst res = await fetch(\`\${MOODLE_URL}/webservice/rest/server.php\`, {\n  method: "POST",\n  body: params\n});\nconst data = await res.json();\nconsole.log(data);`,
    powershell: `$Body = @{\n  wstoken = "${token}"\n  wsfunction = "core_webservice_get_site_info"\n  moodlewsrestformat = "json"\n}\nInvoke-RestMethod -Uri "${endpoint}" -Method Post -Body $Body`
  };
}

function toggleRevealTokens() {
  state.revealTokens = !state.revealTokens;
  updateShellUI();
  renderCurrentView();
}
window.toggleRevealTokens = toggleRevealTokens;

function setSnippetTab(tab) {
  state.activeSnippetTab = tab;
  renderCurrentView();
}
window.setSnippetTab = setSnippetTab;

function copyCurrentSnippet() {
  const tok = state.tokenData?.config || {};
  const siteInfo = state.dashboard?.siteInfo || {};
  const snippets = buildApiSnippets(
    tok.moodleUrl || 'https://moodle.suauniversidade.edu.br',
    tok.wstoken || 'SEU_WSTOKEN',
    siteInfo.userid || 'SEU_USER_ID'
  );
  copyToClipboard(snippets[state.activeSnippetTab], `Snippet (${state.activeSnippetTab.toUpperCase()})`);
}
window.copyCurrentSnippet = copyCurrentSnippet;

function downloadAuthFile(vaultId = null, format = 'json') {
  const cfg = state.tokenData?.config || {};
  if (!cfg.wstoken && !vaultId) {
    openSetupModal();
    showToast('Configure seu token antes de salvar o arquivo Auth.');
    return;
  }
  const url = `/api/tokens/export?format=${encodeURIComponent(format)}${vaultId ? `&id=${encodeURIComponent(vaultId)}` : ''}`;
  const a = document.createElement('a');
  a.href = url;
  a.download = format === 'env' ? 'moodle-auth.env' : 'moodle-auth.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast(`Arquivo de autenticação (${format.toUpperCase()}) salvo.`);
}
window.downloadAuthFile = downloadAuthFile;

/* ------------------------- Direct Activity Responder ------------------------- */

async function openRespondModal(taskKey) {
  const task = (state.dashboard?.tasks || []).find(t => t.key === taskKey);
  if (!task) {
    showToast('Atividade não encontrada.');
    return;
  }

  const titleEl = document.getElementById('respond-modal-title');
  const bodyEl = document.getElementById('respond-modal-body');
  const footerEl = document.getElementById('respond-modal-footer');

  titleEl.textContent = `Responder: ${task.title}`;
  bodyEl.innerHTML = `<div style="padding:36px; text-align:center;">Carregando formulário do Moodle...</div>`;
  footerEl.innerHTML = `<button type="button" class="btn" onclick="closeModal('modal-respond')">Fechar</button>`;
  openModal('modal-respond');

  try {
    if (task.type === 'assign') {
      const details = await apiFetch(`/api/activities/assign/${task.id}/details`);
      state.respondState = {
        mode: 'assign',
        task,
        details,
        draftItemId: details.draftItemId || null,
        uploadedFiles: [...(details.currentFiles || [])]
      };
      renderAssignRespondBody();
    } else if (task.type === 'quiz') {
      const quizData = await apiFetch(`/api/activities/quiz/${task.id}/attempt`);
      state.respondState = { mode: 'quiz', task, quizData };
      renderQuizRespondBody();
    } else if (task.type === 'forum') {
      state.respondState = { mode: 'forum', task };
      renderForumRespondBody();
    } else {
      bodyEl.innerHTML = `
        <div style="padding:20px;">
          <p>Este tipo de módulo (${escapeHtml(task.typeLabel)}) deve ser concluído diretamente no Moodle.</p>
          ${task.url ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-primary" style="margin-top:12px;">Abrir no Moodle</a>` : ''}
        </div>
      `;
    }
  } catch (err) {
    bodyEl.innerHTML = `
      <div style="padding:24px; text-align:center;">
        <h3 style="color:var(--accent-danger); margin-bottom:6px;">Não foi possível carregar o envio direto</h3>
        <p style="color:var(--text-secondary); margin-bottom:16px;">${escapeHtml(err.message)}</p>
        ${task.url ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-primary">Responder no Moodle</a>` : ''}
      </div>
    `;
  }
}
window.openRespondModal = openRespondModal;

function renderAssignRespondBody() {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'assign') return;
  const { task, details } = rs;
  const bodyEl = document.getElementById('respond-modal-body');
  const footerEl = document.getElementById('respond-modal-footer');

  const statusText =
    details.status === 'submitted'
      ? 'Enviado (pode editar se permitido)'
      : details.status === 'draft'
      ? 'Rascunho salvo (falta enviar)'
      : 'Ainda não respondido';

  bodyEl.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:16px;">
      <div style="background:var(--bg-elevated); border:1px solid var(--border-subtle); border-radius:8px; padding:14px 16px;">
        <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
          <span class="course-chip">${escapeHtml(task.courseAlias)}</span>
          <span class="tabular" style="font-size:0.78rem; color:var(--text-secondary);">Prazo: <strong>${formatDateTime(task.dueDate)}</strong></span>
        </div>
        <div style="font-size:0.86rem; color:var(--text-primary); line-height:1.55;">
          ${escapeHtml(task.description || 'Sem enunciado adicional.')}
        </div>
        <div style="margin-top:8px; font-size:0.78rem; color:var(--accent-ok);">Status atual: <strong>${statusText}</strong></div>
        ${
          details.canEdit === false
            ? `<div style="margin-top:8px; padding:8px 12px; border-radius:6px; background:rgba(248,113,113,0.1); border:1px solid rgba(248,113,113,0.35); color:var(--accent-danger); font-size:0.8rem;">
                O Moodle indica que o envio desta atividade está bloqueado no momento.
               </div>`
            : ''
        }
      </div>

      ${
        details.allowText
          ? `
        <div class="form-group" style="margin-bottom:0;">
          <label for="respond-assign-text">Resposta em texto online</label>
          <textarea id="respond-assign-text" rows="6" placeholder="Digite sua resposta aqui...">${escapeHtml(
            (details.currentText || '').replace(/<[^>]+>/g, '')
          )}</textarea>
        </div>
      `
          : ''
      }

      ${
        details.allowFiles
          ? `
        <div>
          <label for="respond-file-input" style="display:block; font-size:0.78rem; font-weight:500; color:var(--text-secondary); margin-bottom:6px;">
            Arquivos para entrega
          </label>
          <div class="upload-dropzone" id="respond-dropzone" role="button" tabindex="0" onclick="document.getElementById('respond-file-input').click()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();document.getElementById('respond-file-input').click();}">
            <div style="display:inline-flex; color:var(--text-muted); margin-bottom:6px;">${svgIcon('upload', 20)}</div>
            <div style="font-size:0.86rem; font-weight:600;">Clique ou arraste arquivos para enviar</div>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">Envio autenticado direto para o Moodle</div>
            <input type="file" id="respond-file-input" multiple style="display:none;" onchange="handleAssignFilesSelected(this.files)" />
          </div>

          <div id="respond-files-list" class="file-attachment-list" style="margin-top:10px;">
            ${renderRespondFilesHtml()}
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;

  footerEl.innerHTML = `
    <div style="display:flex; justify-content:space-between; width:100%; align-items:center; flex-wrap:wrap; gap:10px;">
      ${
        task.url
          ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-sm">Abrir no Moodle ${svgIcon('external', 12)}</a>`
          : '<span></span>'
      }
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn" onclick="closeModal('modal-respond')">Cancelar</button>
        <button type="button" class="btn" onclick="submitAssignResponse(false)">Salvar rascunho</button>
        <button type="button" class="btn btn-primary" onclick="submitAssignResponse(true)">Enviar atividade</button>
      </div>
    </div>
  `;

  const dz = document.getElementById('respond-dropzone');
  if (dz) {
    dz.addEventListener('dragover', e => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', e => {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (e.dataTransfer?.files?.length) {
        handleAssignFilesSelected(e.dataTransfer.files);
      }
    });
  }
}

function renderRespondFilesHtml() {
  const files = state.respondState?.uploadedFiles || [];
  if (files.length === 0) {
    return `<span style="font-size:0.77rem; color:var(--text-muted);">Nenhum arquivo anexado.</span>`;
  }
  return files
    .map(
      f => `
    <span class="file-chip" style="border-color:rgba(74,222,128,0.4); color:var(--accent-ok);">
      ${svgIcon('check', 12)} ${escapeHtml(f.filename)} ${f.filesize ? `(${formatFileSize(f.filesize)})` : ''}
    </span>
  `
    )
    .join('');
}

async function handleAssignFilesSelected(fileList) {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'assign' || !fileList?.length) return;

  const listEl = document.getElementById('respond-files-list');
  if (listEl) listEl.innerHTML = `<span style="font-size:0.8rem; color:var(--accent-ok);">Enviando ${fileList.length} arquivo(s)...</span>`;

  try {
    for (const file of Array.from(fileList)) {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const uploaded = await apiFetch(`/api/activities/assign/${rs.task.id}/upload`, {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimetype: file.type || 'application/octet-stream',
          dataBase64,
          itemid: rs.draftItemId || 0
        })
      });

      rs.draftItemId = uploaded.itemid;
      rs.uploadedFiles.push({
        filename: uploaded.filename,
        filesize: uploaded.filesize
      });
    }
    if (listEl) listEl.innerHTML = renderRespondFilesHtml();
    showToast('Arquivo(s) anexado(s).');
  } catch (err) {
    if (listEl) listEl.innerHTML = renderRespondFilesHtml();
    showToast(`Erro no upload: ${err.message}`);
  }
}
window.handleAssignFilesSelected = handleAssignFilesSelected;

async function submitAssignResponse(submitFinal) {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'assign') return;

  const textEl = document.getElementById('respond-assign-text');
  const text = textEl ? textEl.value : '';

  if (!text.trim() && (!rs.uploadedFiles || rs.uploadedFiles.length === 0)) {
    showToast('Escreva uma resposta ou anexe um arquivo.');
    return;
  }

  try {
    const res = await apiFetch(`/api/activities/assign/${rs.task.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({
        text: text ? `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>` : '',
        itemid: rs.draftItemId,
        filesMeta: rs.uploadedFiles,
        submitFinal: Boolean(submitFinal),
        cmid: rs.task.cmid,
        allowText: rs.details.allowText,
        allowFiles: rs.details.allowFiles
      })
    });
    closeModal('modal-respond');
    showToast(res.message || 'Resposta enviada.');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro ao enviar: ${err.message}`);
  }
}
window.submitAssignResponse = submitAssignResponse;

function renderQuizRespondBody() {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'quiz') return;
  const { task, quizData } = rs;
  const bodyEl = document.getElementById('respond-modal-body');
  const footerEl = document.getElementById('respond-modal-footer');

  const questions = quizData.questions || [];

  bodyEl.innerHTML = `
    <form id="respond-quiz-form">
      <div style="margin-bottom:14px; font-size:0.84rem; color:var(--text-secondary);">
        <strong>${escapeHtml(task.courseAlias)}</strong>, tentativa #${escapeHtml(quizData.attempt?.id || 1)}, ${questions.length} questão(ões)
      </div>
      ${
        questions.length === 0
          ? `<div class="empty-state"><h3>Nenhuma questão retornada pela API.</h3></div>`
          : questions
              .map(
                (q, idx) => `
              <div class="quiz-question-card" data-slot="${q.slot}">
                <div style="font-size:0.75rem; font-weight:600; color:var(--text-secondary); margin-bottom:8px;">
                  Questão ${q.slot || idx + 1} (${escapeHtml(q.type || 'quiz')})
                </div>
                <input type="hidden" name="slots" value="${q.slot}" />
                ${q.html}
              </div>
            `
              )
              .join('')
      }
    </form>
  `;

  footerEl.innerHTML = `
    <div style="display:flex; justify-content:space-between; width:100%; align-items:center; flex-wrap:wrap; gap:10px;">
      ${
        task.url
          ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-sm">Abrir no Moodle ${svgIcon('external', 12)}</a>`
          : '<span></span>'
      }
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn" onclick="closeModal('modal-respond')">Cancelar</button>
        <button type="button" class="btn" onclick="submitQuizResponse(false)">Salvar progresso</button>
        <button type="button" class="btn btn-primary" onclick="submitQuizResponse(true)">Finalizar questionário</button>
      </div>
    </div>
  `;
}

async function submitQuizResponse(finish) {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'quiz') return;
  const form = document.getElementById('respond-quiz-form');
  if (!form) return;

  const answers = [];
  const formData = new FormData(form);
  for (const [name, value] of formData.entries()) {
    answers.push({ name, value: String(value) });
  }

  try {
    const res = await apiFetch(`/api/activities/quiz/${rs.task.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({
        attemptid: rs.quizData.attempt?.id,
        answers,
        finish: Boolean(finish),
        cmid: rs.task.cmid
      })
    });
    closeModal('modal-respond');
    showToast(res.message || 'Questionário processado.');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro no questionário: ${err.message}`);
  }
}
window.submitQuizResponse = submitQuizResponse;

function renderForumRespondBody() {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'forum') return;
  const { task } = rs;
  const bodyEl = document.getElementById('respond-modal-body');
  const footerEl = document.getElementById('respond-modal-footer');

  bodyEl.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:12px;">
      <div class="form-group">
        <label for="respond-forum-subject">Assunto</label>
        <input type="text" id="respond-forum-subject" value="Re: ${escapeHtml(task.title)}" />
      </div>
      <div class="form-group">
        <label for="respond-forum-message">Mensagem</label>
        <textarea id="respond-forum-message" rows="6" placeholder="Escreva sua participação para o fórum..."></textarea>
      </div>
    </div>
  `;

  footerEl.innerHTML = `
    <button type="button" class="btn" onclick="closeModal('modal-respond')">Cancelar</button>
    <button type="button" class="btn btn-primary" onclick="submitForumResponse()">Publicar</button>
  `;
}

async function submitForumResponse() {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'forum') return;
  const subject = document.getElementById('respond-forum-subject')?.value.trim();
  const message = document.getElementById('respond-forum-message')?.value.trim();

  if (!message) {
    showToast('Escreva uma mensagem antes de publicar.');
    return;
  }

  try {
    const res = await apiFetch(`/api/activities/forum/${rs.task.id}/post`, {
      method: 'POST',
      body: JSON.stringify({ subject, message })
    });
    await apiFetch('/api/tasks/override', {
      method: 'POST',
      body: JSON.stringify({ taskKey: rs.task.key, cmid: rs.task.cmid, completed: true, syncMoodle: true })
    });
    closeModal('modal-respond');
    showToast(res.message || 'Publicado no fórum.');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  }
}
window.submitForumResponse = submitForumResponse;

async function saveTokenToVault() {
  const label = document.getElementById('vault-label').value.trim() || 'Token salvo';
  const moodleUrl = document.getElementById('vault-url').value.trim();
  const wstoken = document.getElementById('vault-token').value.trim();
  const notes = document.getElementById('vault-notes').value.trim();
  const makePrimary = document.getElementById('vault-make-primary').checked;

  if (!wstoken) {
    showToast('Cole o token antes de salvar.');
    return;
  }

  try {
    if (makePrimary) {
      await apiFetch('/api/config', {
        method: 'POST',
        body: JSON.stringify({ moodleUrl, wstoken, label, notes, demoMode: false })
      });
    } else {
      await apiFetch('/api/tokens/vault', {
        method: 'POST',
        body: JSON.stringify({ label, moodleUrl, wstoken, notes, makePrimary: false })
      });
    }
    showToast('Token salvo no cofre.');
    await loadInitialData(makePrimary);
  } catch (err) {
    showToast(err.message);
  }
}
window.saveTokenToVault = saveTokenToVault;

async function deleteVaultToken(id) {
  try {
    await apiFetch(`/api/tokens/vault/${encodeURIComponent(id)}`, { method: 'DELETE' });
    showToast('Token removido do cofre.');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  }
}
window.deleteVaultToken = deleteVaultToken;

function updatePlaygroundPreset(fn) {
  const uid = state.dashboard?.siteInfo?.userid || 0;
  const firstCourseId = state.dashboard?.courses?.[0]?.id || 101;
  const presets = {
    core_webservice_get_site_info: {},
    core_enrol_get_users_courses: { userid: uid },
    mod_assign_get_assignments: {},
    mod_quiz_get_quizzes_by_courses: {},
    core_calendar_get_action_events_by_timesort: { timesortfrom: Math.floor(Date.now() / 1000) - 30 * 86400, limitnum: 20 },
    message_popup_get_popup_notifications: { useridto: uid, newestfirst: 1, limit: 15, offset: 0 },
    core_course_get_contents: { courseid: firstCourseId },
    gradereport_user_get_grade_items: { courseid: firstCourseId, userid: uid }
  };
  const el = document.getElementById('pg-params');
  if (el) el.value = JSON.stringify(presets[fn] || {}, null, 2);
}
window.updatePlaygroundPreset = updatePlaygroundPreset;

async function runApiPlayground() {
  const wsfunction = document.getElementById('pg-wsfunction').value;
  const rawParams = document.getElementById('pg-params').value;
  const outEl = document.getElementById('pg-output');
  outEl.textContent = 'Executando chamada...';

  let params = {};
  try {
    params = rawParams ? JSON.parse(rawParams) : {};
  } catch {
    outEl.textContent = 'Erro: JSON inválido nos parâmetros.';
    return;
  }

  try {
    const res = await apiFetch('/api/playground', {
      method: 'POST',
      body: JSON.stringify({ wsfunction, params })
    });
    outEl.textContent = JSON.stringify(res.result, null, 2);
    showToast(`${wsfunction} executado em ${res.durationMs}ms.`);
  } catch (err) {
    outEl.textContent = `Erro retornado pelo Moodle:\n${err.message}`;
  }
}
window.runApiPlayground = runApiPlayground;

function copyPlaygroundOutput() {
  const outEl = document.getElementById('pg-output');
  if (outEl) copyToClipboard(outEl.textContent, 'JSON de resposta');
}
window.copyPlaygroundOutput = copyPlaygroundOutput;

/* ------------------------- Setup & Custom Task Modals ------------------------- */

function openSetupModal() {
  const cfg = state.tokenData?.config || {};
  document.getElementById('setup-moodle-url').value = cfg.moodleUrl || '';
  document.getElementById('setup-wstoken').value = cfg.wstoken || '';
  document.getElementById('setup-privatetoken').value = cfg.privatetoken || '';
  document.getElementById('setup-token-label').value = 'Token Principal Faculdade (Moodle Mobile)';
  openModal('modal-setup');
}
window.openSetupModal = openSetupModal;

async function saveSetupConfig() {
  const moodleUrl = document.getElementById('setup-moodle-url').value.trim();
  const wstoken = document.getElementById('setup-wstoken').value.trim();
  const privatetoken = document.getElementById('setup-privatetoken').value.trim();
  const label = document.getElementById('setup-token-label').value.trim();

  if (!moodleUrl || !wstoken) {
    showToast('Informe a URL do Moodle e o seu token da API.');
    return;
  }

  const btn = document.getElementById('btn-save-setup');
  const origText = btn.textContent;
  btn.textContent = 'Conectando...';
  btn.disabled = true;

  try {
    const res = await apiFetch('/api/config', {
      method: 'POST',
      body: JSON.stringify({ moodleUrl, wstoken, privatetoken, label, demoMode: false })
    });

    closeModal('modal-setup');
    if (res.syncError) {
      showToast(`Token salvo, mas houve erro ao conectar: ${res.syncError}`);
    } else {
      showToast('Conectado ao Moodle e sincronizado.');
    }
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro: ${err.message}`);
  } finally {
    btn.textContent = origText;
    btn.disabled = false;
  }
}

async function generateTokenViaLogin() {
  const moodleUrl = document.getElementById('setup-moodle-url').value.trim();
  const username = document.getElementById('setup-login-user').value.trim();
  const password = document.getElementById('setup-login-pass').value;

  if (!moodleUrl || !username || !password) {
    showToast('Preencha URL, usuário e senha.');
    return;
  }

  const btn = document.getElementById('btn-generate-token-login');
  const orig = btn.textContent;
  btn.textContent = 'Gerando token...';
  btn.disabled = true;

  try {
    const res = await apiFetch('/api/tokens/login', {
      method: 'POST',
      body: JSON.stringify({ moodleUrl, username, password })
    });
    document.getElementById('setup-wstoken').value = res.token || '';
    document.getElementById('setup-privatetoken').value = res.privatetoken || '';
    closeModal('modal-setup');
    showToast('Token gerado e sincronizado.');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.textContent = orig;
    btn.disabled = false;
  }
}

async function saveCustomTask() {
  const title = document.getElementById('ct-title').value.trim();
  const courseId = Number(document.getElementById('ct-course').value || 0);
  const typeLabel = document.getElementById('ct-type').value;
  const dueDate = document.getElementById('ct-due').value;
  const priority = document.getElementById('ct-priority').value;
  const notes = document.getElementById('ct-notes').value.trim();

  if (!title) {
    showToast('Digite um título para a tarefa.');
    return;
  }

  try {
    await apiFetch('/api/tasks/custom', {
      method: 'POST',
      body: JSON.stringify({ title, courseId, typeLabel, dueDate: dueDate || null, priority, notes })
    });
    document.getElementById('ct-title').value = '';
    document.getElementById('ct-notes').value = '';
    closeModal('modal-custom-task');
    showToast('Tarefa adicionada.');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message);
  }
}

/* ------------------------- Event Listeners & Bootstrap ------------------------- */

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-view');
      if (view) switchView(view);
    });
  });

  document.getElementById('btn-mobile-menu')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  });

  if (localStorage.getItem('faculdade_hub_theme') === 'light') {
    document.body.classList.add('theme-light');
  }
  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    document.body.classList.toggle('theme-light');
    const isLight = document.body.classList.contains('theme-light');
    localStorage.setItem('faculdade_hub_theme', isLight ? 'light' : 'dark');
  });

  document.getElementById('global-search')?.addEventListener('input', e => {
    state.searchQuery = e.target.value || '';
    renderCurrentView();
  });

  document.getElementById('btn-top-notifications')?.addEventListener('click', () => switchView('notifications'));
  document.getElementById('btn-sidebar-reveal-token')?.addEventListener('click', toggleRevealTokens);
  document.getElementById('btn-sidebar-export-auth')?.addEventListener('click', () => downloadAuthFile(null, 'json'));
  document.getElementById('btn-top-export-auth')?.addEventListener('click', () => downloadAuthFile(null, 'json'));
  document.getElementById('btn-sidebar-open-tokens')?.addEventListener('click', () => switchView('tokens'));

  document.getElementById('btn-sync-moodle')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-sync-moodle');
    const orig = btn.innerHTML;
    btn.textContent = 'Sincronizando...';
    btn.disabled = true;
    await loadInitialData(true);
    btn.innerHTML = orig;
    btn.disabled = false;
    showToast('Dados atualizados com o Moodle.');
  });

  document.getElementById('btn-new-custom-task')?.addEventListener('click', () => openModal('modal-custom-task'));
  document.getElementById('btn-save-setup')?.addEventListener('click', saveSetupConfig);
  document.getElementById('btn-generate-token-login')?.addEventListener('click', generateTokenViaLogin);
  document.getElementById('btn-save-custom-task')?.addEventListener('click', saveCustomTask);

  // Close open modal on Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
    }
  });

  loadInitialData(false);
});
