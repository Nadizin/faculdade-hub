/* =========================================================================
   Faculdade Hub — Moodle Mobile API Dashboard & Token Manager
   ========================================================================= */

const state = {
  currentView: 'dashboard', // dashboard | tasks | courses | course-detail | calendar | notifications | tokens
  dashboard: null,
  tokenData: null,
  selectedCourseId: null,
  courseDetailCache: {},
  courseActiveTab: 'contents', // contents | tasks | grades
  courseFocusOnly: true, // show only important items inside each course by default
  revealTokens: false,
  respondState: null, // active assignment/quiz response state
  searchQuery: '',
  taskFilters: {
    bucket: 'todo', // todo | aps | assignments | overdue | urgent | week | nodate | completed | its_over | pending
    courseId: 'all',
    type: 'all',
    layout: 'list' // list | kanban
  },
  courseFilter: 'active', // active | favorites | hidden | all
  notifFilter: 'all', // all | unread | smart_alert | moodle
  calendarDate: new Date(),
  selectedCalendarDay: null,
  activeSnippetTab: 'url' // url | curl | python | js | powershell
};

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

function showToast(message, icon = '✅') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

async function copyToClipboard(text, label = 'Texto') {
  if (!text) {
    showToast(`Nenhum ${label} configurado para copiar.`, '⚠️');
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} copiado para a área de transferência!`, '📋');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(`${label} copiado para a área de transferência!`, '📋');
  }
}

function maskToken(token) {
  if (!token) return 'Não configurado';
  if (state.revealTokens) return token;
  if (token.length <= 10) return '••••••••';
  return `${token.slice(0, 6)}••••••••••••••••${token.slice(-4)}`;
}

function formatDateTime(unixSec) {
  if (!unixSec || Number(unixSec) <= 0) return 'Sem prazo definido';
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
  if (!unixSec || Number(unixSec) <= 0) return 'Sem prazo fixo';
  const nowSec = Math.floor(Date.now() / 1000);
  const diff = Number(unixSec) - nowSec;
  const abs = Math.abs(diff);

  const hours = Math.floor(abs / 3600);
  const days = Math.floor(abs / 86400);
  const mins = Math.max(1, Math.floor((abs % 3600) / 60));

  if (diff < 0) {
    if (days >= 1) return `Atrasada há ${days}d ${hours % 24}h`;
    if (hours >= 1) return `Atrasada há ${hours}h ${mins}min`;
    return `Atrasada há ${mins} min`;
  } else {
    if (days >= 1) return `Faltam ${days}d ${hours % 24}h`;
    if (hours >= 1) return `Faltam ${hours}h ${mins}min`;
    return `Faltam ${mins} min!`;
  }
}

function formatFileSize(bytes) {
  if (!bytes || Number(bytes) <= 0) return '';
  const b = Number(bytes);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function getModIcon(modname) {
  const icons = {
    assign: '📤',
    quiz: '📝',
    resource: '📄',
    folder: '📁',
    page: '📃',
    forum: '💬',
    url: '🔗',
    book: '📘',
    lesson: '🎓',
    workshop: '🛠️',
    feedback: '📊',
    choice: '🗳️',
    h5pactivity: '🎮',
    scorm: '📦',
    attendance: '🙋',
    custom: '🎯'
  };
  return icons[modname] || '📌';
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
      showToast(`Aviso na sincronização: ${dash.syncWarning}`, '⚠️');
    } else if (dash.syncError) {
      showToast(`Erro ao conectar no Moodle: ${dash.syncError}`, '🚨');
    }
  } catch (err) {
    showToast(`Falha ao carregar dados: ${err.message}`, '🚨');
  }
}

/* ------------------------- Shell & Sidebar UI ------------------------- */

function updateShellUI() {
  const dash = state.dashboard;
  const tok = state.tokenData;
  if (!dash) return;

  // Badges
  document.getElementById('nav-badge-dashboard').textContent = dash.stats.pendingCount;
  document.getElementById('nav-badge-tasks').textContent = dash.stats.pendingCount;
  const apsPending = (dash.tasks || []).filter(t => !t.hidden && !t.completed && t.urgency !== 'its_over' && t.type === 'quiz').length;
  const assignPending = (dash.tasks || []).filter(t => !t.hidden && !t.completed && t.urgency !== 'its_over' && ['assign', 'workshop', 'custom'].includes(t.type)).length;
  const apsBadge = document.getElementById('nav-badge-aps');
  if (apsBadge) apsBadge.textContent = apsPending;
  const assignBadge = document.getElementById('nav-badge-assignments');
  if (assignBadge) assignBadge.textContent = assignPending;
  const hiddenCoursesCount = (dash.courses || []).filter(c => c.hidden).length;
  const hiddenBadge = document.getElementById('nav-badge-hidden');
  if (hiddenBadge) hiddenBadge.textContent = (dash.stats.hiddenCount || 0) + hiddenCoursesCount;
  document.getElementById('nav-badge-courses').textContent = dash.stats.totalCourses;
  document.getElementById('nav-badge-notifications').textContent = dash.stats.unreadNotificationsCount;

  // Sidebar User info
  const siteInfo = dash.siteInfo || {};
  const initials = (siteInfo.fullname || 'Estudante')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0].toUpperCase())
    .join('');

  document.getElementById('sidebar-user-avatar').textContent = initials || '🎓';
  document.getElementById('sidebar-user-name').textContent = siteInfo.fullname || 'Estudante';

  const dot = document.getElementById('sidebar-status-dot');
  const statusText = document.getElementById('sidebar-status-text');
  if (dash.isDemo) {
    dot.className = 'status-dot demo';
    statusText.textContent = 'Modo Demonstração';
  } else {
    dot.className = 'status-dot';
    statusText.textContent = 'Moodle Conectado';
  }

  // Sidebar Quick Token Widget
  const activeToken = tok?.config?.wstoken || '';
  const tokenPreviewEl = document.getElementById('sidebar-token-preview');
  tokenPreviewEl.textContent = activeToken ? maskToken(activeToken) : 'Clique em ⚙️ para colar seu token';

  // Populate custom task modal course dropdown
  const ctCourse = document.getElementById('ct-course');
  if (ctCourse) {
    const activeCourses = (dash.courses || []).filter(c => !c.hidden);
    ctCourse.innerHTML =
      `<option value="0">📌 Geral / Pessoal</option>` +
      activeCourses.map(c => `<option value="${c.id}">${escapeHtml(c.alias || c.fullname)}</option>`).join('');
  }
}

function switchView(viewName, courseId = null) {
  state.currentView = viewName;
  if (courseId !== null) state.selectedCourseId = Number(courseId);

  document.querySelectorAll('.nav-item').forEach(btn => {
    const v = btn.getAttribute('data-view');
    btn.classList.toggle('active', v === viewName || (viewName === 'course-detail' && v === 'courses'));
  });

  // Close mobile sidebar if open
  document.getElementById('sidebar')?.classList.remove('open');

  const headings = {
    dashboard: ['Visão Geral Acadêmica', 'Tudo o que você precisa saber sobre suas matérias, entregas e alertas'],
    tasks: ['Todas as Atividades (Geral)', 'Visão unificada de todas as tarefas, APs, trabalhos e metas da faculdade'],
    aps: ['APs / Questionários', 'Resolva e acompanhe todas as suas APs, provas e questionários por status e prazo'],
    assignments: ['Atividades & Trabalhos', 'Gerencie todas as entregas, arquivos, trabalhos e projetos das matérias'],
    'its-over': ["💀 It's Over — Prazos Encerrados", 'Atividades com prazo passado onde o Moodle não aceita mais envio ou tentativa'],
    courses: ['Minhas Matérias & Conteúdos', 'Acesse apostilas, PDFs, slides, páginas, fóruns e notas de cada disciplina'],
    'course-detail': ['Conteúdo Essencial da Matéria', 'Exibindo somente o que realmente importa: pendências, provas, PDFs e avisos'],
    calendar: ['Calendário Acadêmico & Prazos', 'Visualize todas as entregas e provas organizadas por dia do mês'],
    notifications: ['Central de Notificações & Alertas', 'Avisos do que falta entregar + notificações oficiais do Moodle'],
    hidden: ['Itens Ocultos', 'Atividades que você ocultou — clique em Desocultar quando quiser trazê-las de volta'],
    tokens: ['Credenciais & Arquivo Auth do Moodle', 'Salve um arquivo completo com endpoints e tokens para autenticar outras atividades']
  };

  const [title, sub] = headings[viewName] || headings.dashboard;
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
    renderTasksView(container, 'all');
  } else if (state.currentView === 'aps') {
    renderTasksView(container, 'aps');
  } else if (state.currentView === 'assignments') {
    renderTasksView(container, 'assignments');
  } else if (state.currentView === 'its-over') {
    renderItsOverView(container);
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
            <div class="setup-banner-icon">🔑</div>
            <div>
              <h3>Conecte seu Moodle para começar</h3>
              <p>Cole a URL do Moodle da sua faculdade e o seu Token da API Mobile abaixo — o aplicativo salva automaticamente suas credenciais e carrega suas matérias.</p>
            </div>
          </div>
          <button class="btn btn-sm" onclick="openSetupModal()">⚙️ Opções Avançadas / Login</button>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1.3fr auto; gap:10px; align-items:center;">
          <input type="text" id="home-quick-url" class="input-control" placeholder="URL do Moodle (ex: https://moodle.faculdade.edu.br)" value="${escapeHtml(tok.moodleUrl || '')}" />
          <input type="text" id="home-quick-token" class="input-control" style="font-family:var(--font-mono);" placeholder="Cole seu WSToken (32 chars) ou link moodlemobile://token=..." />
          <button class="btn btn-primary" id="btn-home-quick-connect" onclick="quickConnectFromHome()">⚡ Conectar & Salvar</button>
        </div>
      </div>
    `
        : ''
    }

    <!-- KPI Cards -->
    <div class="kpi-grid">
      <div class="kpi-card kpi-indigo" onclick="switchView('tasks')">
        <div>
          <div class="kpi-label">Faltando Fazer</div>
          <div class="kpi-value">${stats.pendingCount}</div>
          <div class="kpi-sub">
            <span>📅 ${stats.thisWeekCount} vencem nesta semana</span>
          </div>
        </div>
        <div class="kpi-icon-box">📋</div>
      </div>

      <div class="kpi-card kpi-rose" onclick="setTaskBucketAndGo('overdue')">
        <div>
          <div class="kpi-label">Atrasadas / Urgentes</div>
          <div class="kpi-value" style="color:${stats.overdueCount + stats.urgentCount > 0 ? '#fb7185' : 'inherit'}">
            ${stats.overdueCount + stats.urgentCount}
          </div>
          <div class="kpi-sub">
            <span>🚨 ${stats.overdueCount} atrasada(s) • ⏰ ${stats.urgentCount} em &lt;48h</span>
          </div>
        </div>
        <div class="kpi-icon-box">🔥</div>
      </div>

      <div class="kpi-card kpi-emerald" onclick="setTaskBucketAndGo('completed')">
        <div>
          <div class="kpi-label">Concluídas / Entregues</div>
          <div class="kpi-value">${stats.completedCount}</div>
          <div class="kpi-sub">
            <span>🎯 ${stats.completionRate}% de taxa de conclusão</span>
          </div>
        </div>
        <div class="kpi-icon-box">✅</div>
      </div>

      <div class="kpi-card kpi-cyan" onclick="switchView('courses')">
        <div>
          <div class="kpi-label">Matérias Ativas</div>
          <div class="kpi-value">${stats.totalCourses}</div>
          <div class="kpi-sub">
            <span>🔔 ${stats.unreadNotificationsCount} alertas não lidos</span>
          </div>
        </div>
        <div class="kpi-icon-box">🎓</div>
      </div>
    </div>

    <div class="dashboard-grid">
      <!-- Left Column: Radar do Que Falta Fazer -->
      <div>
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">🎯 Radar de Prioridades — O Que Falta Fazer</div>
              <div class="panel-subtitle">Ordenado automaticamente por urgência, atraso e prazo de entrega</div>
            </div>
            <div style="display:flex; gap:8px;">
              <button class="btn btn-sm" onclick="openModal('modal-custom-task')">➕ Adicionar</button>
              <button class="btn btn-sm btn-primary" onclick="switchView('tasks')">Ver Todas (${stats.pendingCount}) →</button>
            </div>
          </div>

          ${
            pendingTasks.length === 0
              ? `
            <div class="empty-state">
              <div class="empty-state-icon">🎉</div>
              <h3>Tudo em dia! Nenhuma tarefa pendente encontrada.</h3>
              <p style="font-size:0.84rem; margin-top:4px;">Você concluiu todas as entregas ou nenhuma tarefa corresponde à sua busca.</p>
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

      <!-- Right Column: Quick Token Bar + Notifications + Courses -->
      <div>
        <!-- Quick Auth File Card on Dashboard -->
        <div class="card-panel" style="border-left:3px solid var(--matrix-green);">
          <div class="panel-header" style="margin-bottom:10px;">
            <div class="panel-title">🔑 Credenciais & Endpoint API</div>
            <button class="btn btn-sm" onclick="switchView('tokens')">Menu Completo →</button>
          </div>
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:10px;">
            <input type="text" readonly class="token-mono-input" value="${escapeHtml(tok.restEndpoint || tok.moodleUrl || 'Configure seu Moodle')}" />
            <button class="btn btn-primary btn-sm" onclick="downloadAuthFile(null, 'json')">💾 Salvar Auth</button>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; color:var(--text-secondary);">
            <span>Token: <code>${escapeHtml(tok.wstoken ? maskToken(tok.wstoken) : 'Não configurado')}</code></span>
            <span>User ID: <strong>${escapeHtml(dash.siteInfo?.userid || '-')}</strong></span>
          </div>
        </div>

        <!-- Notifications & Alerts Box -->
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">🔔 Alertas & Notificações</div>
              <div class="panel-subtitle">Avisos de prazos críticos e mensagens do Moodle</div>
            </div>
            <button class="btn btn-sm" onclick="switchView('notifications')">Ver Todos →</button>
          </div>

          ${
            unreadNotifs.length === 0
              ? `<div class="empty-state" style="padding:18px;"><p>Nenhuma notificação pendente.</p></div>`
              : `<div style="display:flex; flex-direction:column; gap:10px;">
                  ${unreadNotifs
                    .map(
                      n => `
                    <div style="padding:11px 13px; border-radius:10px; background:var(--bg-elevated); border:1px solid var(--border-subtle); border-left:3px solid ${
                      n.severity === 'critical'
                        ? '#f87171'
                        : n.severity === 'warning'
                        ? '#fbbf24'
                        : n.severity === 'success'
                        ? '#4ade80'
                        : '#a1a1aa'
                    };">
                      <div style="font-size:0.84rem; font-weight:700; margin-bottom:2px;">${escapeHtml(n.title)}</div>
                      <div style="font-size:0.77rem; color:var(--text-secondary);">${escapeHtml(n.message)}</div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
          }
        </div>

        <!-- Active Courses Progress -->
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">📚 Suas Matérias</div>
              <div class="panel-subtitle">Clique em uma matéria para acessar apostilas, slides e tarefas</div>
            </div>
            <button class="btn btn-sm" onclick="switchView('courses')">Ver Todas →</button>
          </div>

          <div style="display:flex; flex-direction:column; gap:12px;">
            ${activeCourses
              .slice(0, 6)
              .map(
                c => `
              <div style="padding:12px 14px; border-radius:12px; background:var(--bg-elevated); border:1px solid var(--border-subtle); cursor:pointer;" onclick="openCourse(${c.id})">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
                  <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                    <span style="width:10px; height:10px; border-radius:50%; background:${c.color}; flex-shrink:0;"></span>
                    <span style="font-size:0.88rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                      ${escapeHtml(c.alias)}
                    </span>
                  </div>
                  <div style="display:flex; gap:6px; flex-shrink:0;">
                    ${
                      c.currentGrade
                        ? `<span class="nav-badge" style="background:rgba(16,185,129,0.18); color:#6ee7b7;">Nota: ${escapeHtml(c.currentGrade)}</span>`
                        : ''
                    }
                    ${
                      c.pendingTasksCount > 0
                        ? `<span class="nav-badge danger">${c.pendingTasksCount} pend.</span>`
                        : `<span class="nav-badge">Em dia</span>`
                    }
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${c.progress || 0}%; background:${c.color};"></div>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function setTaskBucketAndGo(bucket) {
  state.taskFilters.bucket = bucket;
  switchView('tasks');
}
window.setTaskBucketAndGo = setTaskBucketAndGo;

async function quickConnectFromHome() {
  const moodleUrl = document.getElementById('home-quick-url')?.value.trim() || '';
  const wstoken = document.getElementById('home-quick-token')?.value.trim() || '';
  if (!moodleUrl || !wstoken) {
    showToast('Informe a URL do Moodle e o seu Token da API.', '⚠️');
    return;
  }

  const btn = document.getElementById('btn-home-quick-connect');
  const orig = btn ? btn.textContent : '';
  if (btn) {
    btn.textContent = '⏳ Salvando & Conectando...';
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
      showToast(`Token salvo, mas houve erro ao conectar: ${res.syncError}`, '⚠️');
    } else {
      showToast('Token salvo e Moodle sincronizado com sucesso!', '🎓');
    }
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro: ${err.message}`, '🚨');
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
    draft: '⚠️ Rascunho salvo (Falta enviar!)',
    submitted: '✅ Enviado no Moodle',
    reopened: 'Reaberto'
  };
  const subLabel = submissionLabels[t.submissionStatus] || t.submissionStatus;

  return `
    <div class="task-card ${t.completed ? 'completed' : ''}" style="border-left-color:${t.courseColor};">
      <div class="task-left">
        <div class="task-body">
          <div class="task-meta-top">
            <span class="course-chip" style="background:${t.courseColor}22; color:${t.courseColor}; border:1px solid ${t.courseColor}44;" onclick="openCourse(${t.courseId})">
              ${getModIcon(t.type)} ${escapeHtml(t.courseShortname || t.courseAlias)}
            </span>
            <span class="urgency-badge urgency-${t.urgency}">
              ${escapeHtml(t.urgencyLabel)} ${t.dueDate && !t.completed ? `• ${formatRelativeTime(t.dueDate)}` : ''}
            </span>
            <span style="font-size:0.72rem; color:var(--text-secondary); font-weight:600;">
              ${escapeHtml(t.typeLabel)}
            </span>
            ${
              t.grade
                ? `<span class="urgency-badge urgency-completed">🏆 Nota: ${escapeHtml(t.grade)}</span>`
                : ''
            }
          </div>

          <div class="task-title">${escapeHtml(t.title)}</div>

          ${t.description ? `<div class="task-desc">${escapeHtml(t.description)}</div>` : ''}

          ${
            t.feedback
              ? `<div style="font-size:0.77rem; color:#6ee7b7; background:rgba(16,185,129,0.1); padding:6px 10px; border-radius:6px; margin-bottom:6px;">
                  💬 <strong>Feedback do Professor:</strong> ${escapeHtml(t.feedback)}
                 </div>`
              : ''
          }

          ${
            t.attachments && t.attachments.length > 0
              ? `<div class="file-attachment-list" style="margin-bottom:8px;">
                  ${t.attachments
                    .map(
                      att => `
                    <button class="file-chip" onclick="previewOrDownloadFile('${escapeHtml(att.fileurl)}', '${escapeHtml(att.filename)}', '${escapeHtml(att.mimetype || '')}')">
                      📎 ${escapeHtml(att.filename)} <span style="color:var(--text-muted);">(${formatFileSize(att.filesize)})</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>`
              : ''
          }

          <div class="task-footer-meta">
            ${t.openDate ? `<span>🟢 Início: <strong>${formatDateTime(t.openDate)}</strong></span>` : ''}
            <span>📅 Prazo: <strong>${formatDateTime(t.dueDate)}</strong></span>
            <span>📌 Status: <strong>${escapeHtml(subLabel)}</strong></span>
          </div>
        </div>
      </div>

      <div class="task-actions" style="flex-wrap:wrap;">
        <button class="btn btn-sm ${t.hidden ? 'btn-primary' : ''}" onclick="toggleTaskHidden('${escapeHtml(t.key)}', ${!t.hidden})" title="${t.hidden ? 'Restaurar item para a lista principal' : 'Ocultar este item das listas'}">
          ${t.hidden ? '👁️ Desocultar' : '🙈 Ocultar'}
        </button>

        ${
          t.url
            ? `<a href="${escapeHtml(t.url)}" target="_blank" rel="noopener" class="btn btn-sm" title="Abrir atividade diretamente no Moodle">↗ Moodle</a>`
            : ''
        }

        ${
          t.isCustom
            ? `<button class="btn btn-sm btn-danger" onclick="deleteCustomTask('${escapeHtml(String(t.id))}')" title="Excluir tarefa pessoal">🗑️</button>`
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
    showToast(hidden ? 'Item ocultado! Você pode restaurá-lo em 🙈 Itens Ocultos.' : 'Item restaurado com sucesso!', hidden ? '🙈' : '👁️');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro ao atualizar item: ${err.message}`, '🚨');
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
    showToast('Todos os itens e matérias ocultos foram restaurados!', '👁️');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message, '🚨');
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
    <div class="setup-banner" style="border-left-color:#a1a1aa;">
      <div class="setup-banner-info">
        <div class="setup-banner-icon">🙈</div>
        <div>
          <h3>Menu de Itens Ocultos (${totalHidden})</h3>
          <p>Matérias e atividades que você ocultou aparecem aqui. Clique em <strong>👁️ Desocultar</strong> para devolvê-las à lista normal.</p>
        </div>
      </div>
      ${
        totalHidden > 0
          ? `<button class="btn btn-primary btn-sm" onclick="unhideAllTasks()">👁️ Desocultar Tudo</button>`
          : ''
      }
    </div>

    ${
      totalHidden === 0
        ? `
      <div class="card-panel">
        <div class="empty-state">
          <div class="empty-state-icon">✨</div>
          <h3>Nenhuma matéria ou atividade oculta no momento</h3>
          <p style="font-size:0.84rem; margin-top:4px;">Use o botão <strong>🙈 Ocultar</strong> em qualquer matéria ou atividade para removê-la da sua lista principal.</p>
        </div>
      </div>
    `
        : `
      ${
        hiddenCourses.length > 0
          ? `
        <div class="card-panel">
          <div class="panel-header">
            <div class="panel-title">📚 Matérias Ocultas (${hiddenCourses.length})</div>
          </div>
          <div class="task-list">
            ${hiddenCourses
              .map(
                c => `
              <div class="task-card" style="border-left-color:${c.color};">
                <div class="task-body">
                  <div class="task-meta-top">
                    <span class="course-code">${escapeHtml(c.shortname)}</span>
                    <span style="font-size:0.74rem; color:var(--text-secondary);">📂 ${escapeHtml(c.categoryname || 'Disciplina')}</span>
                  </div>
                  <div class="task-title">${escapeHtml(c.alias)}</div>
                  <div class="task-footer-meta">
                    <span>Progresso: <strong>${c.progress || 0}%</strong></span>
                    ${c.currentGrade ? `<span>🏆 Nota: <strong>${escapeHtml(c.currentGrade)}</strong></span>` : ''}
                  </div>
                </div>
                <div class="task-actions">
                  <button class="btn btn-primary btn-sm" onclick="toggleCoursePref(${c.id}, 'hidden', false)">
                    👁️ Desocultar Matéria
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
            <div class="panel-title">📋 Atividades & Módulos Ocultos (${hiddenTasks.length})</div>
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
    showToast(completed ? 'Atividade marcada como concluída!' : 'Atividade marcada como pendente.', completed ? '✅' : '↩️');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro ao atualizar tarefa: ${err.message}`, '🚨');
  }
}
window.toggleTaskCompleted = toggleTaskCompleted;

async function changeTaskStatus(taskKey, status) {
  try {
    await apiFetch('/api/tasks/override', {
      method: 'POST',
      body: JSON.stringify({ taskKey, status, completed: status === 'done' })
    });
    showToast('Status da tarefa atualizado!', '📌');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message, '🚨');
  }
}
window.changeTaskStatus = changeTaskStatus;

async function deleteCustomTask(id) {
  try {
    await apiFetch(`/api/tasks/custom/${encodeURIComponent(id)}`, { method: 'DELETE' });
    showToast('Tarefa pessoal removida.', '🗑️');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message, '🚨');
  }
}
window.deleteCustomTask = deleteCustomTask;

/* ------------------------- 2. Tasks Manager View ------------------------- */

function renderTasksView(container, scope = 'all') {
  const dash = state.dashboard;
  const f = state.taskFilters;
  const q = state.searchQuery.trim().toLowerCase();
  const activeCourses = (dash.courses || []).filter(c => !c.hidden);

  // If entering aps/assignments while bucket is 'aps' or 'assignments', reset to 'todo'
  const activeBucket =
    scope !== 'all' && (f.bucket === 'aps' || f.bucket === 'assignments') ? 'todo' : f.bucket;

  const scopedTasks = (dash.tasks || []).filter(t => {
    if (t.hidden) return false;
    if (scope === 'aps') return t.type === 'quiz';
    if (scope === 'assignments') return ['assign', 'workshop', 'custom'].includes(t.type);
    return true;
  });

  const filtered = scopedTasks.filter(t => {
    if (activeBucket === 'todo' && (t.completed || t.urgency === 'its_over')) return false;
    if (activeBucket === 'aps' && (t.completed || t.urgency === 'its_over' || t.type !== 'quiz')) return false;
    if (activeBucket === 'assignments' && (t.completed || t.urgency === 'its_over' || !['assign', 'workshop', 'custom'].includes(t.type))) return false;
    if (activeBucket === 'pending' && (t.completed || t.urgency === 'its_over')) return false;
    if (activeBucket === 'overdue' && (t.completed || t.urgency !== 'overdue')) return false;
    if (activeBucket === 'urgent' && (t.completed || !['overdue', 'urgent_24h', 'urgent_48h'].includes(t.urgency))) return false;
    if (activeBucket === 'week' && (t.completed || !['urgent_24h', 'urgent_48h', 'this_week'].includes(t.urgency))) return false;
    if (activeBucket === 'nodate' && (t.completed || t.urgency !== 'no_date')) return false;
    if (activeBucket === 'its_over' && (t.completed || t.urgency !== 'its_over')) return false;
    if (activeBucket === 'completed' && !t.completed) return false;

    if (f.courseId !== 'all' && Number(t.courseId) !== Number(f.courseId)) return false;
    if (scope === 'all' && f.type !== 'all' && t.type !== f.type) return false;

    if (q) {
      const hay = `${t.title} ${t.courseAlias} ${t.description || ''} ${t.typeLabel}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const counts = {
    todo: scopedTasks.filter(t => !t.completed && t.urgency !== 'its_over').length,
    aps: scopedTasks.filter(t => !t.completed && t.urgency !== 'its_over' && t.type === 'quiz').length,
    assignments: scopedTasks.filter(t => !t.completed && t.urgency !== 'its_over' && ['assign', 'workshop', 'custom'].includes(t.type)).length,
    overdue: scopedTasks.filter(t => !t.completed && t.urgency === 'overdue').length,
    urgent: scopedTasks.filter(t => !t.completed && ['overdue', 'urgent_24h', 'urgent_48h'].includes(t.urgency)).length,
    week: scopedTasks.filter(t => !t.completed && ['urgent_24h', 'urgent_48h', 'this_week'].includes(t.urgency)).length,
    nodate: scopedTasks.filter(t => !t.completed && t.urgency === 'no_date').length,
    its_over: scopedTasks.filter(t => !t.completed && t.urgency === 'its_over').length,
    completed: scopedTasks.filter(t => t.completed).length,
    pending: scopedTasks.filter(t => !t.completed && t.urgency !== 'its_over').length
  };

  container.innerHTML = `
    <div class="card-panel">
      <div class="panel-header">
        <div class="filter-bar" style="margin-bottom:0;">
          <button class="filter-pill ${activeBucket === 'todo' ? 'active' : ''}" onclick="updateTaskFilter('bucket','todo')">
            📋 A Fazer (${counts.todo})
          </button>
          ${
            scope === 'all'
              ? `
            <button class="filter-pill ${activeBucket === 'aps' ? 'active' : ''}" onclick="updateTaskFilter('bucket','aps')">
              📝 APs / Questionários (${counts.aps})
            </button>
            <button class="filter-pill ${activeBucket === 'assignments' ? 'active' : ''}" onclick="updateTaskFilter('bucket','assignments')">
              📤 Atividades & Trabalhos (${counts.assignments})
            </button>
          `
              : ''
          }
          <button class="filter-pill ${activeBucket === 'overdue' ? 'active' : ''}" onclick="updateTaskFilter('bucket','overdue')">
            🚨 Atrasadas (${counts.overdue})
          </button>
          <button class="filter-pill ${activeBucket === 'urgent' ? 'active' : ''}" onclick="updateTaskFilter('bucket','urgent')">
            ⏰ Urgentes &lt;48h (${counts.urgent})
          </button>
          <button class="filter-pill ${activeBucket === 'week' ? 'active' : ''}" onclick="updateTaskFilter('bucket','week')">
            📅 Esta Semana (${counts.week})
          </button>
          <button class="filter-pill ${activeBucket === 'nodate' ? 'active' : ''}" onclick="updateTaskFilter('bucket','nodate')">
            📌 Sem Prazo Fixo (${counts.nodate})
          </button>
          <button class="filter-pill ${activeBucket === 'completed' ? 'active' : ''}" onclick="updateTaskFilter('bucket','completed')">
            ✅ Concluídas (${counts.completed})
          </button>
          <button class="filter-pill ${activeBucket === 'its_over' ? 'active' : ''}" onclick="updateTaskFilter('bucket','its_over')">
            💀 It's Over (${counts.its_over})
          </button>
          <button class="filter-pill ${activeBucket === 'pending' ? 'active' : ''}" onclick="updateTaskFilter('bucket','pending')">
            📊 Todas Faltando (${counts.pending})
          </button>
        </div>

        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <select class="select-control" onchange="updateTaskFilter('courseId', this.value)">
            <option value="all">📚 Todas as Matérias</option>
            ${activeCourses
              .map(
                c =>
                  `<option value="${c.id}" ${String(f.courseId) === String(c.id) ? 'selected' : ''}>${escapeHtml(
                    c.alias
                  )}</option>`
              )
              .join('')}
          </select>

          ${
            scope === 'all'
              ? `
            <select class="select-control" onchange="updateTaskFilter('type', this.value)">
              <option value="all">🏷️ Todos os Tipos</option>
              <option value="assign" ${f.type === 'assign' ? 'selected' : ''}>📤 Tarefas / Entregas</option>
              <option value="quiz" ${f.type === 'quiz' ? 'selected' : ''}>📝 Questionários / Provas</option>
              <option value="resource" ${f.type === 'resource' ? 'selected' : ''}>📄 Leituras / PDFs</option>
              <option value="forum" ${f.type === 'forum' ? 'selected' : ''}>💬 Fóruns</option>
              <option value="custom" ${f.type === 'custom' ? 'selected' : ''}>🎯 Metas Pessoais</option>
            </select>
          `
              : ''
          }

          <button class="btn btn-sm ${f.layout === 'list' ? 'btn-primary' : ''}" onclick="updateTaskFilter('layout', 'list')">
            📋 Lista
          </button>
          <button class="btn btn-sm ${f.layout === 'kanban' ? 'btn-primary' : ''}" onclick="updateTaskFilter('layout', 'kanban')">
            🗂️ Kanban
          </button>
        </div>
      </div>

      ${
        filtered.length === 0
          ? `
        <div class="empty-state">
          <div class="empty-state-icon">✨</div>
          <h3>Nenhuma atividade encontrada neste filtro</h3>
          <p style="font-size:0.84rem; margin-top:4px;">Experimente trocar o filtro acima ou adicione uma tarefa/prova manual.</p>
        </div>
      `
          : f.layout === 'kanban'
          ? renderKanbanHtml(scopedTasks, f, q)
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
          <span>📋 A Fazer / Pendentes</span>
          <span class="nav-badge danger">${todo.length}</span>
        </div>
        ${todo.map(t => renderTaskCardHtml(t)).join('')}
      </div>
      <div class="kanban-col">
        <div class="kanban-col-header">
          <span>⚡ Em Andamento / Rascunho</span>
          <span class="nav-badge warning">${doing.length}</span>
        </div>
        ${doing.map(t => renderTaskCardHtml(t)).join('')}
      </div>
      <div class="kanban-col">
        <div class="kanban-col-header">
          <span>✅ Concluídas / Entregues</span>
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
    <div class="setup-banner" style="border-left-color:#52525b;">
      <div class="setup-banner-info">
        <div class="setup-banner-icon">💀</div>
        <div>
          <h3>It's Over — Atividades com Prazo Encerrado & Sem Envio Aberto (${itsOverTasks.length})</h3>
          <p>Estas atividades já passaram do prazo e o Moodle bloqueou o envio/tentativa. Elas foram removidas da sua lista de <strong>Urgentes</strong> para não atrapalhar o foco no que ainda dá para fazer.</p>
        </div>
      </div>
      <select class="select-control" onchange="updateTaskFilter('courseId', this.value)">
        <option value="all">📚 Todas as Matérias</option>
        ${activeCourses
          .map(
            c =>
              `<option value="${c.id}" ${String(fCourse) === String(c.id) ? 'selected' : ''}>${escapeHtml(
                c.alias
              )}</option>`
          )
          .join('')}
      </select>
    </div>

    <div class="card-panel">
      ${
        itsOverTasks.length === 0
          ? `
        <div class="empty-state">
          <div class="empty-state-icon">🎉</div>
          <h3>Nenhuma atividade no It's Over!</h3>
          <p style="font-size:0.84rem; margin-top:4px;">Todas as suas atividades vencidas ainda aceitam envio ou já foram concluídas.</p>
        </div>
      `
          : `<div class="task-list">${itsOverTasks.map(t => renderTaskCardHtml(t)).join('')}</div>`
      }
    </div>
  `;
}

/* ------------------------- 3. Courses & Content Explorer View ------------------------- */

function renderCoursesView(container) {
  const dash = state.dashboard;
  const cf = state.courseFilter;
  const q = state.searchQuery.trim().toLowerCase();

  const courses = (dash.courses || []).filter(c => {
    if (cf === 'active' && c.hidden) return false;
    if (cf === 'favorites' && !c.isfavourite) return false;
    if (cf === 'hidden' && !c.hidden) return false;
    if (q && !`${c.alias} ${c.shortname} ${c.categoryname}`.toLowerCase().includes(q)) return false;
    return true;
  });

  container.innerHTML = `
    <div class="filter-bar">
      <button class="filter-pill ${cf === 'active' ? 'active' : ''}" onclick="setCourseFilter('active')">
        📚 Matérias Ativas (${dash.courses.filter(c => !c.hidden).length})
      </button>
      <button class="filter-pill ${cf === 'favorites' ? 'active' : ''}" onclick="setCourseFilter('favorites')">
        ⭐ Favoritas (${dash.courses.filter(c => c.isfavourite).length})
      </button>
      <button class="filter-pill ${cf === 'hidden' ? 'active' : ''}" onclick="setCourseFilter('hidden')">
        📦 Arquivadas / Ocultas (${dash.courses.filter(c => c.hidden).length})
      </button>
      <button class="filter-pill ${cf === 'all' ? 'active' : ''}" onclick="setCourseFilter('all')">
        Todas (${dash.courses.length})
      </button>
    </div>

    ${
      courses.length === 0
        ? `
      <div class="card-panel empty-state">
        <div class="empty-state-icon">📚</div>
        <h3>Nenhuma matéria encontrada neste filtro</h3>
      </div>
    `
        : `
      <div class="courses-grid">
        ${courses
          .map(
            c => `
          <div class="course-card">
            <div class="course-banner" style="background:${c.color};"></div>
            <div class="course-card-body">
              <div class="course-top-row">
                <span class="course-code">${escapeHtml(c.shortname)}</span>
                <div style="display:flex; gap:6px;">
                  <button class="btn btn-sm" onclick="toggleCoursePref(${c.id}, 'favorite', ${!c.isfavourite})" title="Favoritar matéria">
                    ${c.isfavourite ? '⭐' : '☆'}
                  </button>
                  <button class="btn btn-sm" onclick="toggleCoursePref(${c.id}, 'hidden', ${!c.hidden})" title="Ocultar/Desocultar matéria">
                    ${c.hidden ? '👁️ Desocultar' : '🙈 Ocultar'}
                  </button>
                </div>
              </div>

              <div class="course-title" onclick="openCourse(${c.id})">
                ${escapeHtml(c.alias)}
              </div>

              <div style="font-size:0.76rem; color:var(--text-secondary);">
                📂 ${escapeHtml(c.categoryname || 'Disciplina')}
              </div>

              <div class="progress-row">
                <div class="progress-labels">
                  <span>Progresso da Matéria</span>
                  <strong>${c.progress || 0}%</strong>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${c.progress || 0}%; background:${c.color};"></div>
                </div>
              </div>

              <div class="course-stats-row">
                ${
                  c.pendingTasksCount > 0
                    ? `<span class="urgency-badge ${c.urgentTasksCount > 0 ? 'urgency-overdue' : 'urgency-this_week'}">
                        📋 ${c.pendingTasksCount} atividade(s) faltando
                       </span>`
                    : `<span class="urgency-badge urgency-completed">✅ Tudo em dia</span>`
                }
                ${
                  c.currentGrade
                    ? `<span class="urgency-badge urgency-completed">🏆 Nota: ${escapeHtml(c.currentGrade)}</span>`
                    : ''
                }
              </div>
            </div>

            <div class="course-card-footer">
              <span style="font-size:0.75rem; color:var(--text-secondary);">
                ${c.completedTasksCount}/${c.totalTasksCount} tarefas concluídas
              </span>
              <button class="btn btn-primary btn-sm" onclick="openCourse(${c.id})">
                📂 Acessar Conteúdo →
              </button>
            </div>
          </div>
        `
          )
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
    showToast(err.message, '🚨');
  }
}
window.toggleCoursePref = toggleCoursePref;

async function openCourse(courseId) {
  if (!courseId) return;
  state.selectedCourseId = Number(courseId);
  state.courseActiveTab = 'contents';
  switchView('course-detail', courseId);

  try {
    const detail = await apiFetch(`/api/course/${courseId}`);
    state.courseDetailCache[courseId] = detail;
    if (state.currentView === 'course-detail') {
      renderCurrentView();
    }
  } catch (err) {
    showToast(`Erro ao carregar conteúdo da matéria: ${err.message}`, '🚨');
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
    container.innerHTML = `<div class="card-panel"><button class="btn" onclick="switchView('courses')">← Voltar às Matérias</button></div>`;
    return;
  }

  container.innerHTML = `
    <div class="card-panel" style="border-top: 4px solid ${course.color};">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap;">
        <div>
          <button class="btn btn-sm" onclick="switchView('courses')" style="margin-bottom:10px;">← Voltar para Minhas Matérias</button>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span class="course-code">${escapeHtml(course.shortname)}</span>
            <h2 style="font-size:1.3rem; font-weight:800;">${escapeHtml(course.alias)}</h2>
          </div>
        </div>
        <div style="display:flex; gap:10px; align-items:center;">
          ${
            course.currentGrade
              ? `<div class="urgency-badge urgency-completed" style="font-size:0.85rem; padding:6px 12px;">🏆 Nota Atual: ${escapeHtml(course.currentGrade)}</div>`
              : ''
          }
          <a href="${escapeHtml(state.dashboard.siteInfo?.siteurl || '#')}/course/view.php?id=${course.id}" target="_blank" rel="noopener" class="btn btn-sm">
            ↗ Abrir Curso no Moodle
          </a>
        </div>
      </div>

      <div class="filter-bar" style="margin-top:18px; margin-bottom:0; justify-content:space-between;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="filter-pill ${state.courseActiveTab === 'contents' ? 'active' : ''}" onclick="setCourseTab('contents')">
            🎯 Conteúdos Importantes
          </button>
          <button class="filter-pill ${state.courseActiveTab === 'tasks' ? 'active' : ''}" onclick="setCourseTab('tasks')">
            ✅ Tarefas da Matéria (${courseTasks.filter(t => !t.completed).length} pendentes / ${courseTasks.length} total)
          </button>
          <button class="filter-pill ${state.courseActiveTab === 'grades' ? 'active' : ''}" onclick="setCourseTab('grades')">
            🏆 Quadro de Notas (${detail?.grades?.length || 0})
          </button>
        </div>

        ${
          state.courseActiveTab === 'contents'
            ? `<button class="btn btn-sm ${state.courseFocusOnly ? 'btn-emerald' : ''}" onclick="toggleCourseFocusOnly()">
                ${state.courseFocusOnly ? '🎯 Modo Foco: Somente Importante' : '👁️ Mostrando Tudo'}
               </button>`
            : ''
        }
      </div>
    </div>

    ${
      !detail
        ? `<div class="card-panel empty-state"><div class="empty-state-icon">⏳</div><h3>Carregando conteúdos, PDFs e módulos do Moodle...</h3></div>`
        : state.courseActiveTab === 'tasks'
        ? `<div class="card-panel">
            ${
              courseTasks.length === 0
                ? `<div class="empty-state"><h3>Nenhuma tarefa vinculada a esta matéria.</h3></div>`
                : `<div class="task-list">${courseTasks.map(t => renderTaskCardHtml(t)).join('')}</div>`
            }
           </div>`
        : state.courseActiveTab === 'grades'
        ? renderCourseGradesHtml(detail.grades || [])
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
      <div style="font-size:0.84rem;">
        ${
          focusOnly
            ? `🎯 <strong>Modo Foco Ativo:</strong> Mostrando apenas pendências, avaliações, materiais/PDFs essenciais e avisos.${
                hiddenCount > 0 ? ` <span style="color:var(--text-secondary);">(${hiddenCount} item(ns) secundário(s)/rótulo(s) ocultado(s))</span>` : ''
              }`
            : `👁️ <strong>Visão Completa:</strong> Exibindo todos os ${totalModules} módulos cadastrados no Moodle desta matéria.`
        }
      </div>
      <button class="btn btn-sm" onclick="toggleCourseFocusOnly()">
        ${focusOnly ? '👁️ Mostrar Todos os Itens' : '🎯 Voltar para Somente Importante'}
      </button>
    </div>
  `;

  const pendingHighlightHtml =
    pendingCourseTasks.length > 0
      ? `
      <div class="card-panel" style="border-left:4px solid #f43f5e; margin-bottom:18px;">
        <div class="panel-header" style="margin-bottom:12px;">
          <div>
            <div class="panel-title">🚨 Prioridade Máxima — O Que Falta Entregar Nesta Matéria (${pendingCourseTasks.length})</div>
            <div class="panel-subtitle">Responda diretamente por aqui ou baixe os roteiros</div>
          </div>
        </div>
        <div class="task-list">
          ${pendingCourseTasks.map(t => renderTaskCardHtml(t)).join('')}
        </div>
      </div>
    `
      : '';

  if (filteredSections.length === 0) {
    return `${focusBannerHtml}${pendingHighlightHtml}<div class="card-panel empty-state"><h3>Nenhum módulo importante pendente encontrado neste filtro.</h3></div>`;
  }

  return `${focusBannerHtml}${pendingHighlightHtml}` + filteredSections
    .map(
      sec => `
    <div class="section-card">
      <div class="section-header">
        <h3>📂 ${escapeHtml(sec.name || `Seção ${sec.section}`)}</h3>
        <span class="nav-badge">${(sec.modules || []).length} item(ns)</span>
      </div>
      <div class="section-body">
        ${!focusOnly && sec.summaryText ? `<div class="section-summary">${escapeHtml(sec.summaryText)}</div>` : ''}

        ${(sec.modules || [])
          .map(
            mod => `
          <div class="module-item">
            <div style="display:flex; align-items:flex-start; gap:12px; flex:1; min-width:0;">
              <div style="flex:1; min-width:0;">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:3px;">
                  <span style="font-size:1.05rem;">${getModIcon(mod.modname)}</span>
                  <strong style="font-size:0.93rem; ${mod.completed ? 'text-decoration:line-through; color:var(--text-secondary);' : ''}">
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
                    ? `<div style="font-size:0.81rem; color:var(--text-secondary); margin-top:4px;">${mod.description}</div>`
                    : ''
                }

                ${
                  mod.contents && mod.contents.length > 0
                    ? `<div class="file-attachment-list">
                        ${mod.contents
                          .filter(c => c.filename)
                          .map(
                            c => `
                          <button class="file-chip" onclick="previewOrDownloadFile('${escapeHtml(c.fileurl || '')}', '${escapeHtml(c.filename)}', '${escapeHtml(c.mimetype || '')}')">
                            📄 ${escapeHtml(c.filename)}
                            ${c.filesize ? `<span style="color:var(--text-muted);">(${formatFileSize(c.filesize)})</span>` : ''}
                          </button>
                        `
                          )
                          .join('')}
                       </div>`
                    : ''
                }
              </div>
            </div>

            <div style="display:flex; gap:6px; flex-shrink:0; flex-wrap:wrap;">
              <button class="btn btn-sm" onclick="toggleTaskHidden('${escapeHtml(mod.taskKey || `module-${mod.id}`)}', true)" title="Ocultar este módulo">
                🙈 Ocultar
              </button>
              ${
                mod.pageHtml
                  ? `<button class="btn btn-sm btn-cyan" onclick="openPageContentModal('${escapeHtml(mod.name)}', ${mod.id})">📖 Ler Página</button>`
                  : ''
              }
              ${
                mod.modname === 'forum' && mod.forumId
                  ? `<button class="btn btn-sm btn-cyan" onclick="openForumDiscussionsModal('${escapeHtml(mod.name)}', ${mod.forumId})">💬 Ver Avisos</button>`
                  : ''
              }
              ${
                mod.url
                  ? `<a href="${escapeHtml(mod.url)}" target="_blank" rel="noopener" class="btn btn-sm">↗ Abrir</a>`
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

function renderCourseGradesHtml(grades) {
  if (!grades || grades.length === 0) {
    return `
      <div class="card-panel empty-state">
        <div class="empty-state-icon">🏆</div>
        <h3>Nenhuma nota lançada no boletim desta matéria ainda</h3>
      </div>
    `;
  }

  return `
    <div class="card-panel">
      <div class="panel-header">
        <div class="panel-title">🏆 Boletim de Notas da Matéria (Moodle Gradebook)</div>
      </div>
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:0.86rem;">
          <thead>
            <tr style="border-bottom:1px solid var(--border-subtle); text-align:left; color:var(--text-secondary);">
              <th style="padding:10px;">Avaliação / Item</th>
              <th style="padding:10px;">Nota Obtida</th>
              <th style="padding:10px;">Intervalo</th>
              <th style="padding:10px;">Porcentagem</th>
              <th style="padding:10px;">Feedback do Professor</th>
            </tr>
          </thead>
          <tbody>
            ${grades
              .map(
                g => `
              <tr style="border-bottom:1px solid var(--border-subtle);">
                <td style="padding:12px 10px; font-weight:600;">${escapeHtml(g.itemname)}</td>
                <td style="padding:12px 10px; font-weight:700; color:#34d399;">${escapeHtml(g.gradeformatted)}</td>
                <td style="padding:12px 10px; color:var(--text-secondary);">${g.grademin ?? 0} – ${g.grademax ?? 10}</td>
                <td style="padding:12px 10px;">${escapeHtml(g.percentageformatted)}</td>
                <td style="padding:12px 10px; color:var(--text-secondary);">${escapeHtml(g.feedback || '-')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/* ------------------------- Inline File / Page / Forum Viewer Modals ------------------------- */

function previewOrDownloadFile(fileurl, filename, mimetype) {
  const viewerTitle = document.getElementById('viewer-title');
  const viewerBody = document.getElementById('viewer-body');
  const extBtn = document.getElementById('viewer-external-btn');

  viewerTitle.textContent = `📄 ${filename}`;

  if (!fileurl || fileurl.startsWith('#demo')) {
    extBtn.style.display = 'none';
    viewerBody.innerHTML = `
      <div style="padding:32px; text-align:center;">
        <div style="font-size:3rem; margin-bottom:12px;">📑</div>
        <h3>Pré-visualização de Arquivo (${escapeHtml(filename)})</h3>
        <p style="color:var(--text-secondary); margin-top:8px; max-width:520px; margin-inline:auto;">
          No modo conectado ao Moodle da sua faculdade, este visualizador abre o PDF, imagem ou slide diretamente dentro da Dashboard usando seu Token da API Mobile (ou faz o download direto).
        </p>
      </div>
    `;
    openModal('modal-viewer');
    return;
  }

  const proxyInlineUrl = `/api/file-proxy?url=${encodeURIComponent(fileurl)}&filename=${encodeURIComponent(filename)}`;
  const proxyDownloadUrl = `/api/file-proxy?url=${encodeURIComponent(fileurl)}&filename=${encodeURIComponent(filename)}&download=1`;

  extBtn.href = proxyDownloadUrl;
  extBtn.textContent = '⬇ Baixar Arquivo';
  extBtn.style.display = 'inline-flex';

  const isPdf = /pdf/i.test(mimetype) || /\.pdf$/i.test(filename);
  const isImage = /image/i.test(mimetype) || /\.(png|jpe?g|gif|webp|svg)$/i.test(filename);

  if (isPdf) {
    viewerBody.innerHTML = `<iframe src="${proxyInlineUrl}" style="width:100%; height:100%; border:none; flex:1;"></iframe>`;
  } else if (isImage) {
    viewerBody.innerHTML = `
      <div style="padding:20px; display:flex; align-items:center; justify-content:center; flex:1; overflow:auto;">
        <img src="${proxyInlineUrl}" alt="${escapeHtml(filename)}" style="max-width:100%; max-height:75vh; border-radius:12px;" />
      </div>
    `;
  } else {
    viewerBody.innerHTML = `
      <div style="padding:40px; text-align:center;">
        <div style="font-size:3rem; margin-bottom:12px;">📦</div>
        <h3>${escapeHtml(filename)}</h3>
        <p style="color:var(--text-secondary); margin:10px 0 20px;">Clique no botão abaixo para baixar o arquivo autenticado com seu token do Moodle.</p>
        <a href="${proxyDownloadUrl}" class="btn btn-primary">⬇ Baixar ${escapeHtml(filename)}</a>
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
  document.getElementById('viewer-title').textContent = `📖 ${title}`;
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
  document.getElementById('viewer-title').textContent = `💬 ${title}`;
  document.getElementById('viewer-external-btn').style.display = 'none';
  const body = document.getElementById('viewer-body');
  body.innerHTML = `<div style="padding:30px; text-align:center;">⏳ Carregando tópicos e avisos do fórum...</div>`;
  openModal('modal-viewer');

  try {
    const res = await apiFetch(`/api/forum/${forumId}`);
    const discussions = res.discussions || [];
    if (discussions.length === 0) {
      body.innerHTML = `<div style="padding:30px; text-align:center;">Nenhum tópico publicado neste fórum ainda.</div>`;
      return;
    }
    body.innerHTML = `
      <div style="padding:20px; display:flex; flex-direction:column; gap:14px;">
        ${discussions
          .map(
            d => `
          <div style="background:var(--bg-elevated); border:1px solid var(--border-subtle); border-radius:12px; padding:16px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
              <strong style="font-size:1rem; color:var(--text-primary);">${escapeHtml(d.name)}</strong>
              <span style="font-size:0.76rem; color:var(--text-secondary);">Por ${escapeHtml(d.userfullname)} • ${formatDateTime(d.timemodified)}</span>
            </div>
            <div style="font-size:0.88rem; line-height:1.6;">${d.message}</div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div style="padding:30px; text-align:center; color:#fb7185;">Erro ao carregar fórum: ${escapeHtml(err.message)}</div>`;
  }
}
window.openForumDiscussionsModal = openForumDiscussionsModal;

/* ------------------------- 4. Calendar View ------------------------- */

function buildCalendarEvents(tasks) {
  const nowSec = Math.floor(Date.now() / 1000);
  const events = [];

  for (const t of tasks || []) {
    if (t.openDate && Number(t.openDate) > 0) {
      const ts = Number(t.openDate);
      const isPast = ts < nowSec;
      events.push({
        id: `${t.key}-start`,
        kind: 'start',
        isPast,
        timestamp: ts,
        colorClass: isPast ? 'cal-dot-past' : 'cal-dot-start',
        badgeText: isPast
          ? `⚫ INICIOU EM ${formatDateTime(ts)}`
          : `🟢 VAI INICIAR EM ${formatDateTime(ts)}`,
        cellPrefix: isPast ? '⚫ Iniciou' : '🟢 Abre',
        shortPrefix: isPast ? '⚫' : '🟢',
        task: t
      });
    }

    if (t.dueDate && Number(t.dueDate) > 0) {
      const ts = Number(t.dueDate);
      const isPast = ts < nowSec;
      events.push({
        id: `${t.key}-due`,
        kind: 'due',
        isPast,
        timestamp: ts,
        colorClass: isPast ? 'cal-dot-past' : 'cal-dot-due',
        badgeText: isPast
          ? `⚫ ACABOU EM ${formatDateTime(ts)}`
          : `🔴 VAI ACABAR EM ${formatDateTime(ts)}`,
        cellPrefix: isPast ? '⚫ Acabou' : '🔴 Acaba',
        shortPrefix: isPast ? '⚫' : '🔴',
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

function formatCalendarCountdown(unixSec, kind, isPast) {
  const nowSec = Math.floor(Date.now() / 1000);
  const diff = Number(unixSec) - nowSec;
  const abs = Math.abs(diff);
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const mins = Math.max(1, Math.floor((abs % 3600) / 60));

  const span = days >= 1 ? `${days}d ${hours}h` : hours >= 1 ? `${hours}h ${mins}min` : `${mins} min`;

  if (isPast) {
    return kind === 'start' ? `Iniciou há ${span}` : `Acabou há ${span}`;
  }
  return kind === 'start' ? `Inicia em ${span}` : `Restam ${span}`;
}

function renderCalendarEventCardHtml(ev) {
  const t = ev.task;
  const badgeStyle = ev.isPast
    ? 'background:#000000; color:#71717a; border:1px solid #27272a;'
    : ev.kind === 'start'
    ? 'background:#16a34a; color:#ffffff; border:1px solid #22c55e;'
    : 'background:#dc2626; color:#ffffff; border:1px solid #ef4444;';

  const borderLeftColor = ev.isPast ? '#27272a' : ev.kind === 'start' ? '#22c55e' : '#ef4444';
  const countdownText = formatCalendarCountdown(ev.timestamp, ev.kind, ev.isPast);
  const startFormatted = t.openDate ? formatDateTime(t.openDate) : 'Não informado pelo Moodle';
  const dueFormatted = t.dueDate ? formatDateTime(t.dueDate) : 'Sem prazo definido';

  return `
    <div class="task-card ${ev.isPast ? 'completed' : ''}" style="border-left: 4px solid ${borderLeftColor};">
      <div class="task-body">
        <div class="task-meta-top">
          <span class="urgency-badge" style="${badgeStyle}">${ev.badgeText}</span>
          <span class="course-chip" onclick="openCourse(${t.courseId})">${escapeHtml(t.courseShortname || t.courseAlias)}</span>
        </div>
        <div class="task-title">${getModIcon(t.type)} ${escapeHtml(t.title)}</div>
        <div class="task-footer-meta" style="margin-top:6px;">
          <span>⏱️ <strong>${escapeHtml(countdownText)}</strong></span>
          <span>🟢 Início original: <strong>${escapeHtml(startFormatted)}</strong></span>
          <span>${ev.isPast ? '⚫' : '🔴'} Término / Prazo: <strong>${escapeHtml(dueFormatted)}</strong></span>
          ${t.completed ? `<span style="color:var(--matrix-green);">✅ Concluída</span>` : ''}
        </div>
      </div>
      <div class="task-actions">
        ${
          t.url
            ? `<a href="${escapeHtml(t.url)}" target="_blank" rel="noopener" class="btn btn-sm">↗ Moodle</a>`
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

  const monthName = calDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const filteredTasks = (dash.tasks || []).filter(t => {
    if (t.hidden) return false;
    if (!q) return true;
    return `${t.title} ${t.courseAlias}`.toLowerCase().includes(q);
  });

  const allEvents = buildCalendarEvents(filteredTasks);
  const eventsByDateKey = new Map();

  for (const ev of allEvents) {
    const d = new Date(ev.timestamp * 1000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!eventsByDateKey.has(key)) eventsByDateKey.set(key, []);
    eventsByDateKey.get(key).push(ev);
  }

  const todayNow = new Date();
  const todayKey = `${todayNow.getFullYear()}-${String(todayNow.getMonth() + 1).padStart(2, '0')}-${String(todayNow.getDate()).padStart(2, '0')}`;
  const selectedKey = state.selectedCalendarDay || todayKey;
  const selectedDayEvents = eventsByDateKey.get(selectedKey) || [];
  const upcomingEvents = allEvents.filter(ev => !ev.isPast).slice(0, 6);

  const dayCells = [];
  for (let i = 0; i < firstDayOfWeek; i++) {
    dayCells.push(`<div class="cal-day other-month"></div>`);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayEvents = eventsByDateKey.get(key) || [];
    const isToday = key === todayKey;
    const isSelected = key === selectedKey;

    dayCells.push(`
      <div class="cal-day ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}" onclick="selectCalendarDay('${key}')">
        <div class="cal-day-top">
          <span class="cal-day-num">${day}</span>
          ${dayEvents.length > 0 ? `<span class="cal-day-count">${dayEvents.length}</span>` : ''}
        </div>
        ${dayEvents
          .slice(0, 3)
          .map(
            ev => `
          <div class="cal-dot-item ${ev.colorClass}" title="${escapeHtml(ev.badgeText)} — ${escapeHtml(ev.task.title)} (${formatCalendarCountdown(ev.timestamp, ev.kind, ev.isPast)})">
            ${ev.cellPrefix} ${formatTimeOnly(ev.timestamp)} • ${escapeHtml(ev.task.title)}
          </div>
        `
          )
          .join('')}
        ${dayEvents.length > 3 ? `<div style="font-family:var(--font-mono); font-size:0.62rem; color:var(--text-secondary);">+${dayEvents.length - 3} evento(s)</div>` : ''}
      </div>
    `);
  }

  container.innerHTML = `
    <div class="calendar-layout">
      <div class="card-panel">
        <div class="panel-header">
          <div class="panel-title" style="text-transform:capitalize;">📅 ${escapeHtml(monthName)}</div>
          <div style="display:flex; gap:8px;">
            <button class="btn btn-sm" onclick="changeCalendarMonth(-1)">◀ Anterior</button>
            <button class="btn btn-sm btn-primary" onclick="changeCalendarMonth(0)">Hoje</button>
            <button class="btn btn-sm" onclick="changeCalendarMonth(1)">Próximo ▶</button>
          </div>
        </div>

        <div class="cal-legend">
          <span class="cal-legend-item"><span class="cal-swatch cal-swatch-start"></span> 🟢 Início / Abertura (Verde)</span>
          <span class="cal-legend-item"><span class="cal-swatch cal-swatch-due"></span> 🔴 Vai Acabar / Prazo (Vermelho)</span>
          <span class="cal-legend-item"><span class="cal-swatch cal-swatch-past"></span> ⚫ Já Passou (Preto)</span>
        </div>

        <div class="calendar-grid">
          <div class="cal-day-header">Dom</div>
          <div class="cal-day-header">Seg</div>
          <div class="cal-day-header">Ter</div>
          <div class="cal-day-header">Qua</div>
          <div class="cal-day-header">Qui</div>
          <div class="cal-day-header">Sex</div>
          <div class="cal-day-header">Sáb</div>
          ${dayCells.join('')}
        </div>
      </div>

      <div>
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">📌 Datas de ${escapeHtml(selectedKey.split('-').reverse().join('/'))}</div>
              <div class="panel-subtitle">Inícios (verde), prazos que vão acabar (vermelho) e passados (preto)</div>
            </div>
          </div>

          ${
            selectedDayEvents.length === 0
              ? `<div class="empty-state" style="padding:20px;"><p>Nenhum início ou prazo marcado para este dia.</p></div>`
              : `<div class="task-list">${selectedDayEvents.map(ev => renderCalendarEventCardHtml(ev)).join('')}</div>`
          }
        </div>

        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">⏳ Próximas Datas (Inícios & Términos)</div>
              <div class="panel-subtitle">Visão rápida do que abre ou encerra nos próximos dias</div>
            </div>
          </div>
          ${
            upcomingEvents.length === 0
              ? `<div class="empty-state" style="padding:16px;"><p>Nenhuma data futura cadastrada.</p></div>`
              : `<div class="task-list">${upcomingEvents.map(ev => renderCalendarEventCardHtml(ev)).join('')}</div>`
          }
        </div>
      </div>
    </div>
  `;
}

function changeCalendarMonth(delta) {
  if (delta === 0) {
    state.calendarDate = new Date();
  } else {
    state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + delta, 1);
  }
  renderCurrentView();
}
window.changeCalendarMonth = changeCalendarMonth;

function selectCalendarDay(key) {
  state.selectedCalendarDay = key;
  renderCurrentView();
}
window.selectCalendarDay = selectCalendarDay;

/* ------------------------- 5. Notifications View ------------------------- */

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
          <button class="filter-pill ${nf === 'all' ? 'active' : ''}" onclick="setNotifFilter('all')">
            🔔 Todas (${dash.notifications.length})
          </button>
          <button class="filter-pill ${nf === 'unread' ? 'active' : ''}" onclick="setNotifFilter('unread')">
            🔴 Não Lidas (${dash.notifications.filter(n => !n.read).length})
          </button>
          <button class="filter-pill ${nf === 'smart_alert' ? 'active' : ''}" onclick="setNotifFilter('smart_alert')">
            ⚡ Alertas do Que Falta Fazer (${dash.notifications.filter(n => n.source === 'smart_alert').length})
          </button>
          <button class="filter-pill ${nf === 'moodle' ? 'active' : ''}" onclick="setNotifFilter('moodle')">
            🎓 Avisos Oficiais do Moodle (${dash.notifications.filter(n => n.source === 'moodle').length})
          </button>
        </div>

        <div style="display:flex; gap:8px;">
          <button class="btn btn-sm" onclick="enableBrowserNotifications()">🖥️ Ativar Notificações do Navegador</button>
          <button class="btn btn-sm btn-primary" onclick="markAllNotificationsRead()">✓ Marcar Todas Como Lidas</button>
        </div>
      </div>

      ${
        list.length === 0
          ? `<div class="empty-state"><div class="empty-state-icon">🔔</div><h3>Nenhuma notificação neste filtro.</h3></div>`
          : `<div class="task-list">
              ${list
                .map(
                  n => `
                <div class="task-card ${n.read ? 'completed' : ''}" style="border-left-color:${
                    n.severity === 'critical'
                      ? '#f87171'
                      : n.severity === 'warning'
                      ? '#fbbf24'
                      : n.severity === 'success'
                      ? '#4ade80'
                      : '#a1a1aa'
                  };">
                  <div class="task-body">
                    <div class="task-meta-top">
                      <span class="course-chip">${escapeHtml(n.courseName || 'Moodle')}</span>
                      <span style="font-size:0.74rem; color:var(--text-secondary);">🕒 ${formatDateTime(n.timestamp)}</span>
                      ${!n.read ? `<span class="urgency-badge urgency-overdue">NOVO</span>` : ''}
                    </div>
                    <div class="task-title">${escapeHtml(n.title)}</div>
                    <div class="task-desc">${escapeHtml(n.message)}</div>
                  </div>
                  <div class="task-actions">
                    ${
                      !n.read
                        ? `<button class="btn btn-sm" onclick="markNotificationRead('${escapeHtml(n.id)}')">✓ Lida</button>`
                        : ''
                    }
                    ${
                      n.url
                        ? `<a href="${escapeHtml(n.url)}" target="_blank" rel="noopener" class="btn btn-sm">↗ Abrir</a>`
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
  showToast('Todas as notificações foram marcadas como lidas!', '✓');
  await loadInitialData(false);
}
window.markAllNotificationsRead = markAllNotificationsRead;

async function enableBrowserNotifications() {
  if (!('Notification' in window)) {
    showToast('Seu navegador não suporta Web Notifications.', '⚠️');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    new Notification('Faculdade Hub — Alertas Ativados!', {
      body: `Você tem ${state.dashboard?.stats?.pendingCount || 0} tarefas pendentes na faculdade.`,
      icon: '/icon.svg'
    });
    showToast('Notificações da área de trabalho ativadas!', '🔔');
  } else {
    showToast('Permissão de notificação negada no navegador.', '⚠️');
  }
}
window.enableBrowserNotifications = enableBrowserNotifications;

/* ------------------------- 6. Tokens & API Menu View ------------------------- */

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
    <!-- Active Auth Export Hero Card -->
    <div class="token-hero-card">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap;">
        <div>
          <span class="urgency-badge urgency-completed" style="margin-bottom:8px; display:inline-block;">
            🔑 CREDENCIAIS, ENDPOINTS & EXPORTAÇÃO DE ARQUIVO AUTH
          </span>
          <h2 style="font-size:1.35rem; font-weight:800;">Salvar Arquivo de Autenticação do Moodle</h2>
          <p style="font-size:0.86rem; color:var(--text-secondary); margin-top:4px;">
            Exporte um arquivo pronto (<code>.json</code> ou <code>.env</code>) contendo a URL do Moodle, endpoints REST/Upload, tokens e User ID para autenticar outras atividades ou scripts.
          </p>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn" onclick="toggleRevealTokens()">
            ${state.revealTokens ? '🙈 Ocultar Tokens' : '👁️ Mostrar Tokens'}
          </button>
          <button class="btn btn-emerald" onclick="downloadAuthFile(null, 'json')">
            💾 Salvar Arquivo .JSON
          </button>
          <button class="btn btn-cyan" onclick="downloadAuthFile(null, 'env')">
            📄 Salvar Arquivo .ENV
          </button>
          <button class="btn btn-primary" onclick="openSetupModal()">
            ⚙️ Alterar / Conectar Token
          </button>
        </div>
      </div>

      <div class="token-field-grid">
        <!-- Endpoint REST Server -->
        <div class="token-copy-box">
          <div class="token-copy-label">
            <span>🌐 Endpoint REST da API Moodle</span>
            <span>server.php</span>
          </div>
          <div class="token-copy-row">
            <input type="text" readonly class="token-mono-input" value="${escapeHtml(restEndpoint)}" />
          </div>
        </div>

        <!-- Endpoint Upload -->
        <div class="token-copy-box">
          <div class="token-copy-label">
            <span>📤 Endpoint de Upload de Arquivos</span>
            <span>upload.php</span>
          </div>
          <div class="token-copy-row">
            <input type="text" readonly class="token-mono-input" value="${escapeHtml(uploadEndpoint)}" />
          </div>
        </div>

        <!-- WSToken Principal -->
        <div class="token-copy-box">
          <div class="token-copy-label">
            <span>🔑 WSToken Principal (${escapeHtml(cfg.serviceName || 'moodle_mobile_app')})</span>
            <span style="color:#34d399;">Ativo</span>
          </div>
          <div class="token-copy-row">
            <input type="text" readonly class="token-mono-input" value="${escapeHtml(activeToken ? (state.revealTokens ? activeToken : maskToken(activeToken)) : 'Não configurado')}" />
          </div>
        </div>

        <!-- User ID & Username -->
        <div class="token-copy-box">
          <div class="token-copy-label">
            <span>👤 Usuário & ID no Moodle</span>
            <span>Autenticado</span>
          </div>
          <div class="token-copy-row">
            <input type="text" readonly class="token-mono-input" value="userid: ${escapeHtml(String(userId))} | ${escapeHtml(siteInfo.username || 'aluno')}" />
          </div>
        </div>
      </div>

      <div style="margin-top:16px;">
        <div style="font-size:0.78rem; font-weight:700; color:var(--text-secondary); margin-bottom:6px;">
          📄 Prévia do Arquivo JSON de Autenticação que será salvo:
        </div>
        <div class="code-block" style="max-height:220px;">${escapeHtml(JSON.stringify(authFilePreview, null, 2))}</div>
      </div>
    </div>

    <div class="dashboard-grid">
      <!-- Left: Token Vault (Multiple Tokens for Other Activities) -->
      <div>
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">🗄️ Cofre de Credenciais Salvas (Para Outras Atividades)</div>
              <div class="panel-subtitle">Salve outras contas/serviços e exporte o arquivo de autenticação de cada uma quando precisar</div>
            </div>
          </div>

          ${
            savedTokens.length === 0
              ? `<div class="empty-state" style="padding:20px;"><p>Nenhuma credencial salva no cofre ainda.</p></div>`
              : `<div class="task-list" style="margin-bottom:20px;">
                  ${savedTokens
                    .map(
                      t => `
                    <div class="task-card" style="border-left-color:${t.isPrimary ? 'var(--matrix-green)' : '#71717a'};">
                      <div class="task-body">
                        <div class="task-meta-top">
                          <strong style="font-size:0.92rem;">${escapeHtml(t.label)}</strong>
                          ${t.isPrimary ? `<span class="urgency-badge urgency-completed">★ Principal</span>` : ''}
                          <span class="course-code">${escapeHtml(t.service || 'moodle_mobile_app')}</span>
                        </div>
                        <div style="font-family:'JetBrains Mono',monospace; font-size:0.8rem; color:var(--matrix-green); background:#000000; border:1px solid var(--border-subtle); padding:6px 10px; border-radius:6px; margin:6px 0;">
                          ${escapeHtml(state.revealTokens ? t.wstoken : maskToken(t.wstoken))}
                        </div>
                        <div class="task-footer-meta">
                          <span>🌐 ${escapeHtml(t.moodleUrl || baseUrl)}</span>
                          ${t.notes ? `<span>📝 ${escapeHtml(t.notes)}</span>` : ''}
                        </div>
                      </div>
                      <div class="task-actions" style="flex-wrap:wrap;">
                        <button class="btn btn-primary btn-sm" onclick="downloadAuthFile('${escapeHtml(t.id)}', 'json')">
                          💾 Salvar .JSON
                        </button>
                        <button class="btn btn-sm" onclick="downloadAuthFile('${escapeHtml(t.id)}', 'env')">
                          📄 Salvar .ENV
                        </button>
                        ${
                          !t.isPrimary
                            ? `<button class="btn btn-sm btn-danger" onclick="deleteVaultToken('${escapeHtml(t.id)}')">🗑️</button>`
                            : ''
                        }
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
          }

          <!-- Add New Token to Vault Form -->
          <div style="background:var(--bg-elevated); border:1px solid var(--border-subtle); border-radius:12px; padding:16px;">
            <h4 style="font-size:0.9rem; margin-bottom:12px;">➕ Salvar Novo Token no Cofre (ou Decodificar Link moodlemobile://)</h4>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div class="form-group">
                <label>Nome / Finalidade do Token</label>
                <input type="text" id="vault-label" placeholder="Ex: Token para Script Python / Automação" />
              </div>
              <div class="form-group">
                <label>URL do Moodle</label>
                <input type="text" id="vault-url" value="${escapeHtml(cfg.moodleUrl || '')}" placeholder="https://moodle.faculdade.edu.br" />
              </div>
            </div>
            <div class="form-group">
              <label>Token (WSToken 32 chars OU link moodlemobile://token=BASE64)</label>
              <input type="text" id="vault-token" placeholder="Cole o token ou string base64 do app mobile..." />
            </div>
            <div class="form-group">
              <label>Anotação / Onde este token é usado</label>
              <input type="text" id="vault-notes" placeholder="Ex: Usado na atividade de integração / Bot Telegram / n8n" />
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
              <label style="font-size:0.82rem; display:flex; align-items:center; gap:6px; cursor:pointer;">
                <input type="checkbox" id="vault-make-primary" checked />
                Definir também como Token Principal da Dashboard
              </label>
              <button class="btn btn-primary btn-sm" onclick="saveTokenToVault()">💾 Salvar Token no Cofre</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Right: Ready-to-Copy Snippets & Live API Playground -->
      <div>
        <!-- Snippets for Other Activities -->
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">⚡ Snippets Prontos com Seu Token (Para Outras Atividades)</div>
              <div class="panel-subtitle">Copie o código já preenchido com seu token para usar em scripts ou testes</div>
            </div>
          </div>

          <div class="filter-bar" style="margin-bottom:12px;">
            <button class="filter-pill ${state.activeSnippetTab === 'url' ? 'active' : ''}" onclick="setSnippetTab('url')">🔗 URL Direta JSON</button>
            <button class="filter-pill ${state.activeSnippetTab === 'curl' ? 'active' : ''}" onclick="setSnippetTab('curl')">💻 cURL</button>
            <button class="filter-pill ${state.activeSnippetTab === 'python' ? 'active' : ''}" onclick="setSnippetTab('python')">🐍 Python</button>
            <button class="filter-pill ${state.activeSnippetTab === 'js' ? 'active' : ''}" onclick="setSnippetTab('js')">🟨 Node / JS</button>
            <button class="filter-pill ${state.activeSnippetTab === 'powershell' ? 'active' : ''}" onclick="setSnippetTab('powershell')">🟦 PowerShell</button>
          </div>

          <div class="code-block" id="snippet-code-box">${escapeHtml(snippets[state.activeSnippetTab])}</div>

          <div style="margin-top:10px; display:flex; justify-content:flex-end;">
            <button class="btn btn-primary btn-sm" onclick="copyCurrentSnippet()">
              📋 Copiar Código com Meu Token
            </button>
          </div>
        </div>

        <!-- Live Moodle API Playground -->
        <div class="card-panel">
          <div class="panel-header">
            <div>
              <div class="panel-title">🧪 Testador Interativo da API Moodle (Playground)</div>
              <div class="panel-subtitle">Execute qualquer função (wsfunction) com seu token e copie o JSON retornado</div>
            </div>
          </div>

          <div class="form-group">
            <label>Função da API do Moodle (wsfunction)</label>
            <select id="pg-wsfunction" class="select-control" style="width:100%;" onchange="updatePlaygroundPreset(this.value)">
              <option value="core_webservice_get_site_info">core_webservice_get_site_info (Dados do Aluno & Site)</option>
              <option value="core_enrol_get_users_courses">core_enrol_get_users_courses (Listar Minhas Matérias)</option>
              <option value="mod_assign_get_assignments">mod_assign_get_assignments (Listar Todas as Tarefas)</option>
              <option value="mod_quiz_get_quizzes_by_courses">mod_quiz_get_quizzes_by_courses (Listar Questionários)</option>
              <option value="core_calendar_get_action_events_by_timesort">core_calendar_get_action_events_by_timesort (Prazos / Timeline)</option>
              <option value="message_popup_get_popup_notifications">message_popup_get_popup_notifications (Notificações)</option>
              <option value="core_course_get_contents">core_course_get_contents (Conteúdos & PDFs de uma Matéria)</option>
              <option value="gradereport_user_get_grade_items">gradereport_user_get_grade_items (Boletim de Notas)</option>
            </select>
          </div>

          <div class="form-group">
            <label>Parâmetros JSON (Enviados junto com seu wstoken)</label>
            <textarea id="pg-params" rows="2" style="font-family:'JetBrains Mono',monospace; font-size:0.8rem;">{}</textarea>
          </div>

          <div style="display:flex; gap:8px; margin-bottom:12px;">
            <button class="btn btn-primary btn-sm" onclick="runApiPlayground()">▶ Executar na API do Moodle</button>
            <button class="btn btn-sm" onclick="copyPlaygroundOutput()">📋 Copiar JSON de Resposta</button>
          </div>

          <div class="code-block" id="pg-output">Clique em "Executar na API do Moodle" para testar a resposta JSON em tempo real.</div>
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
    showToast('Configure seu token do Moodle antes de salvar o arquivo Auth.', '🔑');
    return;
  }
  const url = `/api/tokens/export?format=${encodeURIComponent(format)}${vaultId ? `&id=${encodeURIComponent(vaultId)}` : ''}`;
  const a = document.createElement('a');
  a.href = url;
  a.download = format === 'env' ? 'moodle-auth.env' : 'moodle-auth.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast(`Arquivo de autenticação (${format.toUpperCase()}) salvo com endpoint e token!`, '💾');
}
window.downloadAuthFile = downloadAuthFile;

/* ------------------------- Direct Activity Responder (Assign / Quiz / Forum) ------------------------- */

async function openRespondModal(taskKey) {
  const task = (state.dashboard?.tasks || []).find(t => t.key === taskKey);
  if (!task) {
    showToast('Atividade não encontrada.', '⚠️');
    return;
  }

  const titleEl = document.getElementById('respond-modal-title');
  const bodyEl = document.getElementById('respond-modal-body');
  const footerEl = document.getElementById('respond-modal-footer');

  titleEl.textContent = `${getModIcon(task.type)} Responder: ${task.title}`;
  bodyEl.innerHTML = `<div style="padding:36px; text-align:center;">⏳ Carregando formulário oficial do Moodle...</div>`;
  footerEl.innerHTML = `<button class="btn" onclick="closeModal('modal-respond')">Fechar</button>`;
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
      state.respondState = {
        mode: 'quiz',
        task,
        quizData
      };
      renderQuizRespondBody();
    } else if (task.type === 'forum') {
      state.respondState = { mode: 'forum', task };
      renderForumRespondBody();
    } else {
      bodyEl.innerHTML = `
        <div style="padding:20px;">
          <p>Este tipo de módulo (${escapeHtml(task.typeLabel)}) deve ser concluído abrindo o link no Moodle ou marcando o checkbox.</p>
          ${task.url ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-primary" style="margin-top:12px;">↗ Abrir no Moodle</a>` : ''}
        </div>
      `;
    }
  } catch (err) {
    bodyEl.innerHTML = `
      <div style="padding:24px; text-align:center;">
        <div style="font-size:2rem; margin-bottom:8px;">⚠️</div>
        <h3 style="color:#fda4af;">Não foi possível carregar o envio direto via API</h3>
        <p style="color:var(--text-secondary); margin:8px 0 16px;">${escapeHtml(err.message)}</p>
        ${task.url ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-primary">↗ Responder no Moodle Web</a>` : ''}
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
      ? '✅ Já enviado (você pode editar/reenviar se permitido)'
      : details.status === 'draft'
      ? '📝 Rascunho salvo no Moodle (falta enviar definitivamente)'
      : '📋 Ainda não respondido';

  bodyEl.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:16px;">
      <div style="background:var(--bg-elevated); border:1px solid var(--border-subtle); border-radius:12px; padding:14px 16px;">
        <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
          <span class="course-chip" style="background:${task.courseColor}22; color:${task.courseColor};">${escapeHtml(task.courseAlias)}</span>
          <span style="font-size:0.78rem; color:var(--text-secondary);">📅 Prazo: <strong>${formatDateTime(task.dueDate)}</strong></span>
        </div>
        <div style="font-size:0.86rem; color:var(--text-primary); line-height:1.55;">
          ${escapeHtml(task.description || 'Sem enunciado adicional.')}
        </div>
        <div style="margin-top:8px; font-size:0.78rem; color:var(--matrix-green);">Status atual: <strong>${statusText}</strong></div>
        ${
          details.canEdit === false
            ? `<div style="margin-top:8px; padding:8px 12px; border-radius:8px; background:rgba(244,63,94,0.14); border:1px solid rgba(244,63,94,0.35); color:#fda4af; font-size:0.8rem;">
                🔒 <strong>Atenção:</strong> O Moodle indica que o envio/edição desta atividade está bloqueado no momento (prazo de corte encerrado ou tarefa somente leitura).
               </div>`
            : ''
        }
      </div>

      ${
        details.allowText
          ? `
        <div class="form-group" style="margin-bottom:0;">
          <label>✍️ Sua Resposta em Texto Online</label>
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
          <label style="display:block; font-size:0.8rem; font-weight:600; color:var(--text-secondary); margin-bottom:6px;">
            📎 Anexar Arquivos para Entrega (PDF, ZIP, DOCX, Imagens, Código...)
          </label>
          <div class="upload-dropzone" id="respond-dropzone" onclick="document.getElementById('respond-file-input').click()">
            <div style="font-size:1.7rem; margin-bottom:4px;">☁️</div>
            <div style="font-size:0.86rem; font-weight:600;">Clique aqui ou arraste arquivos para enviar para o Moodle</div>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">Os arquivos são enviados autenticados direto para sua área de entrega</div>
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
          ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-sm">↗ Abrir no Moodle</a>`
          : '<span></span>'
      }
      <div style="display:flex; gap:10px;">
        <button class="btn" onclick="closeModal('modal-respond')">Cancelar</button>
        <button class="btn btn-cyan" onclick="submitAssignResponse(false)">💾 Salvar Rascunho</button>
        <button class="btn btn-primary" onclick="submitAssignResponse(true)">🚀 Enviar Atividade</button>
      </div>
    </div>
  `;

  // Setup drag & drop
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
    return `<span style="font-size:0.77rem; color:var(--text-muted);">Nenhum arquivo anexado ainda.</span>`;
  }
  return files
    .map(
      f => `
    <span class="file-chip" style="border-color:rgba(16,185,129,0.45); background:rgba(16,185,129,0.1);">
      ✅ ${escapeHtml(f.filename)} ${f.filesize ? `(${formatFileSize(f.filesize)})` : ''}
    </span>
  `
    )
    .join('');
}

async function handleAssignFilesSelected(fileList) {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'assign' || !fileList?.length) return;

  const listEl = document.getElementById('respond-files-list');
  if (listEl) listEl.innerHTML = `<span style="font-size:0.8rem; color:var(--matrix-green);">⏳ Enviando ${fileList.length} arquivo(s) para o Moodle...</span>`;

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
    showToast('Arquivo(s) anexado(s) com sucesso!', '📎');
  } catch (err) {
    if (listEl) listEl.innerHTML = renderRespondFilesHtml();
    showToast(`Erro no upload: ${err.message}`, '🚨');
  }
}
window.handleAssignFilesSelected = handleAssignFilesSelected;

async function submitAssignResponse(submitFinal) {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'assign') return;

  const textEl = document.getElementById('respond-assign-text');
  const text = textEl ? textEl.value : '';

  if (!text.trim() && (!rs.uploadedFiles || rs.uploadedFiles.length === 0)) {
    showToast('Escreva uma resposta ou anexe um arquivo antes de enviar.', '⚠️');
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
    showToast(res.message || 'Resposta enviada!', submitFinal ? '🚀' : '💾');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro ao enviar: ${err.message}`, '🚨');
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
        📚 <strong>${escapeHtml(task.courseAlias)}</strong> • Tentativa #${escapeHtml(quizData.attempt?.id || 1)} • ${questions.length} questão(ões) nesta página
      </div>
      ${
        questions.length === 0
          ? `<div class="empty-state"><h3>Nenhuma questão retornada pela API.</h3></div>`
          : questions
              .map(
                (q, idx) => `
              <div class="quiz-question-card" data-slot="${q.slot}">
                <div style="font-size:0.75rem; font-weight:700; color:#818cf8; margin-bottom:8px;">
                  QUESTÃO ${q.slot || idx + 1} (${escapeHtml(q.type || 'quiz')})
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
          ? `<a href="${escapeHtml(task.url)}" target="_blank" rel="noopener" class="btn btn-sm">↗ Abrir no Moodle</a>`
          : '<span></span>'
      }
      <div style="display:flex; gap:10px;">
        <button class="btn" onclick="closeModal('modal-respond')">Cancelar</button>
        <button class="btn btn-cyan" onclick="submitQuizResponse(false)">💾 Salvar Progresso</button>
        <button class="btn btn-primary" onclick="submitQuizResponse(true)">🚀 Finalizar e Enviar Questionário</button>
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
    showToast(res.message || 'Questionário processado!', finish ? '🚀' : '💾');
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro no questionário: ${err.message}`, '🚨');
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
        <label>Assunto da Postagem no Fórum</label>
        <input type="text" id="respond-forum-subject" value="Re: ${escapeHtml(task.title)}" />
      </div>
      <div class="form-group">
        <label>Sua Mensagem / Resposta</label>
        <textarea id="respond-forum-message" rows="6" placeholder="Escreva sua participação para o fórum da disciplina..."></textarea>
      </div>
    </div>
  `;

  footerEl.innerHTML = `
    <button class="btn" onclick="closeModal('modal-respond')">Cancelar</button>
    <button class="btn btn-primary" onclick="submitForumResponse()">💬 Publicar no Fórum</button>
  `;
}

async function submitForumResponse() {
  const rs = state.respondState;
  if (!rs || rs.mode !== 'forum') return;
  const subject = document.getElementById('respond-forum-subject')?.value.trim();
  const message = document.getElementById('respond-forum-message')?.value.trim();

  if (!message) {
    showToast('Escreva uma mensagem antes de publicar.', '⚠️');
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
    showToast(res.message || 'Publicado no fórum!', '💬');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message, '🚨');
  }
}
window.submitForumResponse = submitForumResponse;

async function saveTokenToVault() {
  const label = document.getElementById('vault-label').value.trim() || 'Token Salvo';
  const moodleUrl = document.getElementById('vault-url').value.trim();
  const wstoken = document.getElementById('vault-token').value.trim();
  const notes = document.getElementById('vault-notes').value.trim();
  const makePrimary = document.getElementById('vault-make-primary').checked;

  if (!wstoken) {
    showToast('Cole o token antes de salvar no cofre.', '⚠️');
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
    showToast('Token salvo no cofre com sucesso!', '🔑');
    await loadInitialData(makePrimary);
  } catch (err) {
    showToast(err.message, '🚨');
  }
}
window.saveTokenToVault = saveTokenToVault;

async function deleteVaultToken(id) {
  try {
    await apiFetch(`/api/tokens/vault/${encodeURIComponent(id)}`, { method: 'DELETE' });
    showToast('Token removido do cofre.', '🗑️');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message, '🚨');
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
  outEl.textContent = '⏳ Executando chamada na API do Moodle...';

  let params = {};
  try {
    params = rawParams ? JSON.parse(rawParams) : {};
  } catch {
    outEl.textContent = '❌ Erro: O campo de parâmetros não contém um JSON válido.';
    return;
  }

  try {
    const res = await apiFetch('/api/playground', {
      method: 'POST',
      body: JSON.stringify({ wsfunction, params })
    });
    outEl.textContent = JSON.stringify(res.result, null, 2);
    showToast(`${wsfunction} executado em ${res.durationMs}ms!`, '⚡');
  } catch (err) {
    outEl.textContent = `❌ Erro retornado pelo Moodle:\n${err.message}`;
  }
}
window.runApiPlayground = runApiPlayground;

function copyPlaygroundOutput() {
  const outEl = document.getElementById('pg-output');
  if (outEl) copyToClipboard(outEl.textContent, 'JSON de resposta da API');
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
    showToast('Informe a URL do Moodle e o seu Token da API.', '⚠️');
    return;
  }

  const btn = document.getElementById('btn-save-setup');
  const origText = btn.textContent;
  btn.textContent = '⏳ Conectando e Sincronizando...';
  btn.disabled = true;

  try {
    const res = await apiFetch('/api/config', {
      method: 'POST',
      body: JSON.stringify({ moodleUrl, wstoken, privatetoken, label, demoMode: false })
    });

    closeModal('modal-setup');
    if (res.syncError) {
      showToast(`Token salvo, mas houve erro ao conectar: ${res.syncError}`, '⚠️');
    } else {
      showToast('Conectado ao Moodle com sucesso! Dados sincronizados.', '🎓');
    }
    await loadInitialData(false);
  } catch (err) {
    showToast(`Erro: ${err.message}`, '🚨');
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
    showToast('Preencha a URL do Moodle, seu usuário e senha.', '⚠️');
    return;
  }

  const btn = document.getElementById('btn-generate-token-login');
  const orig = btn.textContent;
  btn.textContent = '⏳ Gerando token no Moodle...';
  btn.disabled = true;

  try {
    const res = await apiFetch('/api/tokens/login', {
      method: 'POST',
      body: JSON.stringify({ moodleUrl, username, password })
    });
    document.getElementById('setup-wstoken').value = res.token || '';
    document.getElementById('setup-privatetoken').value = res.privatetoken || '';
    closeModal('modal-setup');
    showToast('Token gerado e sincronizado com sucesso!', '🎉');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message, '🚨');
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
    showToast('Digite um título para a tarefa ou prova.', '⚠️');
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
    showToast('Tarefa adicionada ao seu painel!', '✅');
    await loadInitialData(false);
  } catch (err) {
    showToast(err.message, '🚨');
  }
}

/* ------------------------- Event Listeners & Bootstrap ------------------------- */

document.addEventListener('DOMContentLoaded', () => {
  // Navigation items
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-view');
      if (view) switchView(view);
    });
  });

  // Mobile menu button
  document.getElementById('btn-mobile-menu')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  });

  // Theme toggle
  if (localStorage.getItem('faculdade_hub_theme') === 'light') {
    document.body.classList.add('theme-light');
  }
  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    document.body.classList.toggle('theme-light');
    const isLight = document.body.classList.contains('theme-light');
    localStorage.setItem('faculdade_hub_theme', isLight ? 'light' : 'dark');
  });

  // Global search
  document.getElementById('global-search')?.addEventListener('input', e => {
    state.searchQuery = e.target.value || '';
    renderCurrentView();
  });

  // Quick Auth File Export actions in Sidebar & Topbar
  document.getElementById('btn-sidebar-reveal-token')?.addEventListener('click', toggleRevealTokens);
  document.getElementById('btn-sidebar-export-auth')?.addEventListener('click', () => downloadAuthFile(null, 'json'));
  document.getElementById('btn-top-export-auth')?.addEventListener('click', () => downloadAuthFile(null, 'json'));
  document.getElementById('btn-sidebar-open-tokens')?.addEventListener('click', () => switchView('tokens'));

  // Sync button
  document.getElementById('btn-sync-moodle')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-sync-moodle');
    const orig = btn.innerHTML;
    btn.innerHTML = '⏳ Sincronizando...';
    btn.disabled = true;
    await loadInitialData(true);
    btn.innerHTML = orig;
    btn.disabled = false;
    showToast('Dados atualizados com o Moodle!', '🔄');
  });

  // Modal triggers
  document.getElementById('btn-new-custom-task')?.addEventListener('click', () => openModal('modal-custom-task'));
  document.getElementById('btn-save-setup')?.addEventListener('click', saveSetupConfig);
  document.getElementById('btn-generate-token-login')?.addEventListener('click', generateTokenViaLogin);
  document.getElementById('btn-save-custom-task')?.addEventListener('click', saveCustomTask);

  // Initial load
  loadInitialData(false);
});
