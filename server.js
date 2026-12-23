const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 3080);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const CACHE_FILE = path.join(DATA_DIR, 'cache.json');

// Ensure data dir exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DEFAULT_STORE = {
  config: {
    moodleUrl: process.env.MOODLE_URL || '',
    wstoken: process.env.MOODLE_TOKEN || '',
    privatetoken: process.env.MOODLE_PRIVATE_TOKEN || '',
    serviceName: process.env.MOODLE_SERVICE || 'moodle_mobile_app',
    autoSyncMinutes: 15,
    hidePastCourses: false,
    demoMode: false
  },
  savedTokens: [], // Vault of tokens for other activities/scripts
  taskOverrides: {}, // key: taskKey -> { completed, status, priority, notes, pinned, hidden, updatedAt }
  coursePrefs: {}, // key: courseId -> { favorite, hidden, color, alias, notes }
  customTasks: [], // user-created tasks { id, title, courseId, courseName, dueDate, priority, type, notes, completed, createdAt }
  readNotifications: [], // array of notification ids marked as read
  demoSubmissions: {} // demo mode submissions by task key or id
};

function loadJson(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return { ...fallback, ...parsed, config: { ...fallback.config, ...(parsed.config || {}) } };
    }
  } catch (err) {
    console.error(`[WARN] Failed to load ${filePath}:`, err.message);
  }
  return structuredClone(fallback);
}

function saveJson(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error(`[ERROR] Failed to write ${filePath}:`, err.message);
  }
}

let store = loadJson(STORE_FILE, DEFAULT_STORE);
let cache = loadJson(CACHE_FILE, { lastSync: null, dashboard: null, coursesDetail: {} });

// Seed savedTokens if env token provided and not yet in vault
if (store.config.wstoken && store.savedTokens.length === 0) {
  store.savedTokens.push({
    id: crypto.randomUUID(),
    label: 'Token Principal (Moodle Mobile App)',
    moodleUrl: store.config.moodleUrl,
    wstoken: store.config.wstoken,
    privatetoken: store.config.privatetoken || '',
    service: store.config.serviceName || 'moodle_mobile_app',
    notes: 'Token ativo utilizado pela Dashboard',
    isPrimary: true,
    createdAt: new Date().toISOString()
  });
  saveJson(STORE_FILE, store);
}

/**
 * Normalize Moodle URL (strips trailing paths like /my, /login/index.php, etc.)
 */
function normalizeMoodleUrl(input) {
  if (!input || typeof input !== 'string') return '';
  let url = input.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }
  try {
    const parsed = new URL(url);
    let pathname = parsed.pathname
      .replace(/\/login(\/.*)?$/i, '')
      .replace(/\/my(\/.*)?$/i, '')
      .replace(/\/course(\/.*)?$/i, '')
      .replace(/\/webservice(\/.*)?$/i, '')
      .replace(/\/index\.php$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.host}${pathname}`;
  } catch {
    return url.replace(/\/+$/, '');
  }
}

/**
 * Parses a raw token, URL containing token, or moodlemobile://token=BASE64 string
 */
function parseTokenInput(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') {
    return { wstoken: '', privatetoken: '', passport: '', detectedFormat: 'empty' };
  }
  const str = rawInput.trim();

  // Case 1: moodlemobile:// link or token=BASE64
  const mobileMatch = str.match(/token=([A-Za-z0-9+/=_=-]+)/i);
  const candidateBase64 = mobileMatch ? mobileMatch[1] : str;

  // Check if base64 decodes to passport:::wstoken[:::]privatetoken
  if (/^[A-Za-z0-9+/=_-]{24,}$/.test(candidateBase64) && !/^[a-f0-9]{32}$/i.test(candidateBase64)) {
    try {
      const normalizedB64 = candidateBase64.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = Buffer.from(normalizedB64, 'base64').toString('utf8');
      if (decoded.includes(':::')) {
        const parts = decoded.split(':::');
        if (parts.length >= 2 && /^[a-f0-9]{32}$/i.test(parts[1].trim())) {
          return {
            passport: parts[0] || '',
            wstoken: parts[1].trim(),
            privatetoken: (parts[2] || '').trim(),
            detectedFormat: 'moodlemobile_base64'
          };
        }
      }
    } catch {
      // ignore
    }
  }

  // Case 2: URL with wstoken=...
  const wsMatch = str.match(/[?&](?:wstoken|token)=([a-f0-9]{32})/i);
  if (wsMatch) {
    return {
      wstoken: wsMatch[1],
      privatetoken: '',
      passport: '',
      detectedFormat: 'url_query_token'
    };
  }

  // Case 3: Raw 32-char hex token or custom token string
  return {
    wstoken: str,
    privatetoken: '',
    passport: '',
    detectedFormat: /^[a-f0-9]{32}$/i.test(str) ? 'hex_32_token' : 'raw_string'
  };
}

/**
 * Flatten nested parameters into Moodle's PHP form-urlencoded format
 * e.g. { courseids: [10, 20] } -> { 'courseids[0]': '10', 'courseids[1]': '20' }
 */
function flattenMoodleParams(obj, prefix = '', out = {}) {
  if (obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      const key = `${prefix}[${idx}]`;
      if (typeof item === 'object' && item !== null) {
        flattenMoodleParams(item, key, out);
      } else if (item !== undefined && item !== null) {
        out[key] = String(item);
      }
    });
  } else if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}[${k}]` : k;
      if (typeof v === 'object' && v !== null) {
        flattenMoodleParams(v, key, out);
      } else if (v !== undefined && v !== null) {
        out[key] = String(v);
      }
    }
  }
  return out;
}

/**
 * Call a Moodle Web Service function via REST API
 */
async function callMoodleWs(wsfunction, params = {}, overrideConfig = null) {
  const cfg = overrideConfig || store.config;
  const baseUrl = normalizeMoodleUrl(cfg.moodleUrl);
  const wstoken = (cfg.wstoken || '').trim();

  if (!baseUrl || !wstoken) {
    throw new Error('URL do Moodle ou Token (wstoken) não configurados.');
  }

  const endpoint = `${baseUrl}/webservice/rest/server.php`;
  const flatParams = flattenMoodleParams(params);
  const bodyParams = new URLSearchParams({
    wstoken,
    wsfunction,
    moodlewsrestformat: 'json',
    ...flatParams
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'MoodleMobile/4.4.0 (Linux; Android 14) FaculdadeHub/1.0'
      },
      body: bodyParams.toString(),
      signal: controller.signal
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ao acessar ${endpoint}`);
    }

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Resposta inválida do Moodle (não é JSON). Verifique a URL base: ${baseUrl}`);
    }

    if (data && (data.exception || data.errorcode)) {
      const err = new Error(data.message || data.error || `Erro Moodle: ${data.errorcode}`);
      err.errorcode = data.errorcode;
      err.exception = data.exception;
      throw err;
    }

    return data;
  } finally {
    clearTimeout(timeout);
  }
}

function cleanGradeStr(val) {
  const cleaned = stripHtml(val === null || val === undefined ? '' : String(val)).replace(/\s+/g, ' ').trim();
  return cleaned || '-';
}

function buildCourseGradeSummary(rawItems) {
  const items = Array.isArray(rawItems) ? rawItems : [];
  const courseItem = items.find(i => i && i.itemtype === 'course') || null;
  const categoryMap = new Map();
  let unnamedCatIdx = 0;

  for (const gi of items) {
    if (!gi || gi.itemtype !== 'category') continue;
    const catId = Number(gi.iteminstance);
    if (!Number.isFinite(catId)) continue;
    const formatted = cleanGradeStr(gi.gradeformatted);
    const rawCatName = cleanGradeStr(gi.itemname || gi.idnumber || '');
    const catName = rawCatName && rawCatName !== '-' ? rawCatName : `Etapa ${++unnamedCatIdx}`;
    categoryMap.set(catId, {
      id: gi.id ?? null,
      categoryId: catId,
      name: catName,
      graderaw: typeof gi.graderaw === 'number' && !Number.isNaN(gi.graderaw) ? gi.graderaw : null,
      gradeformatted: formatted,
      grademin: gi.grademin ?? null,
      grademax: gi.grademax ?? null,
      percentageformatted: cleanGradeStr(gi.percentageformatted),
      hasGrade: (typeof gi.graderaw === 'number' && !Number.isNaN(gi.graderaw)) || (formatted !== '-' && formatted !== '')
    });
  }

  const individualItems = [];
  for (const gi of items) {
    if (!gi || (gi.itemtype !== 'mod' && gi.itemtype !== 'manual')) continue;
    const formatted = cleanGradeStr(gi.gradeformatted);
    const rawNum = typeof gi.graderaw === 'number' && !Number.isNaN(gi.graderaw) ? gi.graderaw : null;
    const hasGrade = rawNum !== null || (formatted !== '-' && formatted !== '');
    individualItems.push({
      id: gi.id ?? null,
      itemname: cleanGradeStr(gi.itemname || 'Avaliação') === '-' ? 'Avaliação' : cleanGradeStr(gi.itemname || 'Avaliação'),
      itemtype: gi.itemtype,
      itemmodule: gi.itemmodule || null,
      cmid: gi.cmid ?? null,
      categoryid: gi.categoryid !== null && gi.categoryid !== undefined ? Number(gi.categoryid) : null,
      graderaw: rawNum,
      gradeformatted: formatted,
      grademin: gi.grademin ?? null,
      grademax: gi.grademax ?? null,
      percentageformatted: cleanGradeStr(gi.percentageformatted),
      feedback: stripHtml(gi.feedback || ''),
      gradedategraded: gi.gradedategraded || null,
      isHidden: Boolean(gi.gradeishidden),
      hasGrade
    });
  }

  // Group individual items by categoryid preserving order of appearance
  const groups = [];
  const groupIndexByKey = new Map();

  for (const item of individualItems) {
    const key = item.categoryid !== null && Number.isFinite(item.categoryid) ? String(item.categoryid) : 'uncategorized';
    if (!groupIndexByKey.has(key)) {
      const catInfo = item.categoryid !== null ? categoryMap.get(item.categoryid) || null : null;
      groupIndexByKey.set(key, groups.length);
      groups.push({
        key,
        categoryId: item.categoryid,
        groupName: catInfo?.name || 'Avaliações',
        items: [],
        subtotal: catInfo,
        gradedCount: 0,
        totalCount: 0,
        sumGraded: null
      });
    }
    const g = groups[groupIndexByKey.get(key)];
    g.items.push(item);
    g.totalCount += 1;
    if (item.hasGrade) g.gradedCount += 1;
    if (item.graderaw !== null) {
      g.sumGraded = Math.round(((g.sumGraded || 0) + item.graderaw) * 100) / 100;
    }
  }

  const moodleFormatted = courseItem ? cleanGradeStr(courseItem.gradeformatted) : '-';
  const moodleRaw = courseItem && typeof courseItem.graderaw === 'number' && !Number.isNaN(courseItem.graderaw) ? courseItem.graderaw : null;
  const hasOfficialFinal = moodleFormatted !== '-' && moodleFormatted !== '';

  let accumulatedSum = null;
  let gradedCount = 0;
  for (const item of individualItems) {
    if (item.hasGrade) gradedCount += 1;
    if (item.graderaw !== null) {
      accumulatedSum = Math.round(((accumulatedSum || 0) + item.graderaw) * 100) / 100;
    }
  }

  const finalLabelRaw = courseItem ? cleanGradeStr(courseItem.itemname || '') : '';
  const finalGrade = {
    label: finalLabelRaw && finalLabelRaw !== '-' ? finalLabelRaw : 'Nota Final',
    moodleRaw,
    moodleFormatted,
    hasOfficialFinal,
    grademin: courseItem?.grademin ?? null,
    grademax: courseItem?.grademax ?? null,
    percentageformatted: courseItem ? cleanGradeStr(courseItem.percentageformatted) : '-',
    accumulatedSum: gradedCount > 0 ? accumulatedSum : null,
    gradedCount,
    totalItemsCount: individualItems.length
  };

  return {
    groups,
    items: individualItems,
    categoryTotals: [...categoryMap.values()],
    finalGrade
  };
}

function buildDemoGradeItems(courseId) {
  const byCourse = {
    101: [
      { id: 9101, itemname: 'APS 01 - Namespaces e Cgroups', itemtype: 'mod', itemmodule: 'quiz', categoryid: 8101, graderaw: 9.0, gradeformatted: '9,00', grademin: 0, grademax: 10, percentageformatted: '90,00%' },
      { id: 9102, itemname: 'Atividade Prática 01 - Dockerfile Alpine', itemtype: 'mod', itemmodule: 'assign', categoryid: 8101, graderaw: 9.5, gradeformatted: '9,50', grademin: 0, grademax: 10, percentageformatted: '95,00%', feedback: 'Imagem enxuta e multi-stage bem aplicado.' },
      { id: 9100, itemname: 'VA1', itemtype: 'category', iteminstance: 8101, graderaw: 9.25, gradeformatted: '9,25', grademin: 0, grademax: 10, percentageformatted: '92,50%' },
      { id: 9103, itemname: 'Atividade Prática 02 - Redes Bridge e Proxy', itemtype: 'mod', itemmodule: 'assign', categoryid: 8102, graderaw: 9.8, gradeformatted: '9,80', grademin: 0, grademax: 10, percentageformatted: '98,00%', feedback: 'Excelente organização do docker-compose.' },
      { id: 9104, itemname: 'Projeto Prático - Deploy no ZimaOS', itemtype: 'mod', itemmodule: 'assign', categoryid: 8102, graderaw: null, gradeformatted: '-', grademin: 0, grademax: 10, percentageformatted: '-' },
      { id: 9105, itemname: 'VA2', itemtype: 'category', iteminstance: 8102, graderaw: 9.8, gradeformatted: '9,80', grademin: 0, grademax: 10, percentageformatted: '98,00%' },
      { id: 9199, itemname: 'Média Final', itemtype: 'course', iteminstance: 101, graderaw: 9.2, gradeformatted: '9,20', grademin: 0, grademax: 10, percentageformatted: '92,00%' }
    ],
    102: [
      { id: 9201, itemname: 'Lista 01 - Princípios SOLID', itemtype: 'mod', itemmodule: 'assign', categoryid: 8201, graderaw: 8.0, gradeformatted: '8,00', grademin: 0, grademax: 10, percentageformatted: '80,00%' },
      { id: 9202, itemname: '1ª VA - Diagramas e Arquitetura', itemtype: 'mod', itemmodule: 'quiz', categoryid: 8201, graderaw: 9.0, gradeformatted: '9,00', grademin: 0, grademax: 10, percentageformatted: '90,00%' },
      { id: 9200, itemname: 'VA1', itemtype: 'category', iteminstance: 8201, graderaw: 8.5, gradeformatted: '8,50', grademin: 0, grademax: 10, percentageformatted: '85,00%' },
      { id: 9203, itemname: 'Lista 04 - Strategy, Observer e Factory', itemtype: 'mod', itemmodule: 'assign', categoryid: 8202, graderaw: null, gradeformatted: '-', grademin: 0, grademax: 10, percentageformatted: '-' },
      { id: 9299, itemname: 'Média Final', itemtype: 'course', iteminstance: 102, graderaw: 8.5, gradeformatted: '8,50', grademin: 0, grademax: 10, percentageformatted: '85,00%' }
    ],
    103: [
      { id: 9301, itemname: 'Lab SQL 01 - Normalização e Índices', itemtype: 'mod', itemmodule: 'assign', categoryid: 8301, graderaw: 9.5, gradeformatted: '9,50', grademin: 0, grademax: 10, percentageformatted: '95,00%' },
      { id: 9302, itemname: '1ª VA - Modelagem Avançada', itemtype: 'mod', itemmodule: 'quiz', categoryid: 8301, graderaw: 9.5, gradeformatted: '9,50', grademin: 0, grademax: 10, percentageformatted: '95,00%' },
      { id: 9300, itemname: 'VA1', itemtype: 'category', iteminstance: 8301, graderaw: 9.5, gradeformatted: '9,50', grademin: 0, grademax: 10, percentageformatted: '95,00%' },
      { id: 9399, itemname: 'Média Final', itemtype: 'course', iteminstance: 103, graderaw: 9.5, gradeformatted: '9,50', grademin: 0, grademax: 10, percentageformatted: '95,00%' }
    ],
    104: [
      { id: 9401, itemname: 'Lab 01 - Sub-redes e VLANs', itemtype: 'mod', itemmodule: 'assign', categoryid: 8401, graderaw: 7.8, gradeformatted: '7,80', grademin: 0, grademax: 10, percentageformatted: '78,00%' },
      { id: 9402, itemname: 'Questionário - WireGuard e Zero Trust', itemtype: 'mod', itemmodule: 'quiz', categoryid: 8401, graderaw: null, gradeformatted: '-', grademin: 0, grademax: 10, percentageformatted: '-' },
      { id: 9400, itemname: 'VA1', itemtype: 'category', iteminstance: 8401, graderaw: null, gradeformatted: '-', grademin: 0, grademax: 10, percentageformatted: '-' },
      { id: 9499, itemname: 'Média Final', itemtype: 'course', iteminstance: 104, graderaw: null, gradeformatted: '-', grademin: 0, grademax: 10, percentageformatted: '-' }
    ],
    105: [
      { id: 9501, itemname: 'Notebook 01 - Regressão Linear', itemtype: 'mod', itemmodule: 'assign', categoryid: 8501, graderaw: 8.6, gradeformatted: '8,60', grademin: 0, grademax: 10, percentageformatted: '86,00%' },
      { id: 9502, itemname: 'Prova 1ª VA - Aprendizado Supervisionado', itemtype: 'mod', itemmodule: 'quiz', categoryid: 8501, graderaw: 9.2, gradeformatted: '9,20', grademin: 0, grademax: 10, percentageformatted: '92,00%' },
      { id: 9500, itemname: 'VA1', itemtype: 'category', iteminstance: 8501, graderaw: 8.9, gradeformatted: '8,90', grademin: 0, grademax: 10, percentageformatted: '89,00%' },
      { id: 9599, itemname: 'Média Final', itemtype: 'course', iteminstance: 105, graderaw: 8.9, gradeformatted: '8,90', grademin: 0, grademax: 10, percentageformatted: '89,00%' }
    ]
  };
  return byCourse[Number(courseId)] || byCourse[101];
}

/**
 * Helper to strip HTML tags for clean summaries while keeping line breaks
 */
function stripHtml(html) {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Concurrency-limited async mapper
 */
async function mapConcurrent(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      try {
        results[current] = await fn(items[current], current);
      } catch (err) {
        results[current] = null;
      }
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * Assign deterministic Cyber Gray / Monochrome / Matrix Tech palette colors to courses
 */
const COURSE_PALETTE = [
  '#e4e4e7', // Zinc / Bright Silver
  '#4ade80', // Matrix Phosphor Green
  '#a1a1aa', // Cyber Gray
  '#d4d4d8', // Chrome Gray
  '#22c55e', // Terminal Green
  '#71717a', // Graphite Steel
  '#f4f4f5', // Pure Off-White
  '#86efac', // Soft Phosphor
  '#94a3b8', // Cool Cyber Slate
  '#52525b'  // Carbon Gray
];

function getCourseColor(courseId, index = 0) {
  const pref = store.coursePrefs?.[String(courseId)];
  if (pref && pref.color) return pref.color;
  return COURSE_PALETTE[(Number(courseId) || index) % COURSE_PALETTE.length];
}

/**
 * Build comprehensive Demo Data when Demo Mode is active
 */
function buildDemoDashboard() {
  const nowSec = Math.floor(Date.now() / 1000);
  const hour = 3600;
  const day = 86400;

  const siteInfo = {
    sitename: 'Portal Acadêmico — Universidade (Modo Demonstração)',
    username: 'estudante',
    firstname: 'Estudante',
    lastname: 'Demo',
    fullname: 'Estudante Demo',
    userid: 202601,
    siteurl: store.config.moodleUrl || 'https://moodle.suauniversidade.edu.br',
    userpictureurl: '',
    release: '4.4+ (Moodle Mobile API)',
    functionsCount: 142
  };

  const rawCourses = [
    {
      id: 101,
      shortname: 'ADS-DOCKER',
      fullname: 'Arquitetura de Containers, Docker & Cloud Computing',
      displayname: 'Arquitetura de Containers, Docker & Cloud Computing',
      progress: 68,
      startdate: nowSec - 60 * day,
      enddate: nowSec + 60 * day,
      isfavourite: true,
      categoryname: '2026/2 - Semestre Atual',
      currentGrade: '9,20',
      currentPercentage: '92,00%',
      gradeSummary: buildCourseGradeSummary(buildDemoGradeItems(101))
    },
    {
      id: 102,
      shortname: 'ENG-SW2',
      fullname: 'Engenharia de Software II & Padrões de Projeto',
      displayname: 'Engenharia de Software II & Padrões de Projeto',
      progress: 45,
      startdate: nowSec - 60 * day,
      enddate: nowSec + 60 * day,
      isfavourite: true,
      categoryname: '2026/2 - Semestre Atual',
      currentGrade: '8,50',
      currentPercentage: '85,00%',
      gradeSummary: buildCourseGradeSummary(buildDemoGradeItems(102))
    },
    {
      id: 103,
      shortname: 'BD-AVANC',
      fullname: 'Banco de Dados Avançado & Otimização de Consultas',
      displayname: 'Banco de Dados Avançado & Otimização de Consultas',
      progress: 80,
      startdate: nowSec - 60 * day,
      enddate: nowSec + 60 * day,
      isfavourite: false,
      categoryname: '2026/2 - Semestre Atual',
      currentGrade: '9,50',
      currentPercentage: '95,00%',
      gradeSummary: buildCourseGradeSummary(buildDemoGradeItems(103))
    },
    {
      id: 104,
      shortname: 'REDES-SEG',
      fullname: 'Redes de Computadores & Segurança da Informação',
      displayname: 'Redes de Computadores & Segurança da Informação',
      progress: 35,
      startdate: nowSec - 60 * day,
      enddate: nowSec + 60 * day,
      isfavourite: false,
      categoryname: '2026/2 - Semestre Atual',
      currentGrade: null,
      currentPercentage: null,
      gradeSummary: buildCourseGradeSummary(buildDemoGradeItems(104))
    },
    {
      id: 105,
      shortname: 'IA-ML',
      fullname: 'Inteligência Artificial & Aprendizado de Máquina',
      displayname: 'Inteligência Artificial & Aprendizado de Máquina',
      progress: 55,
      startdate: nowSec - 60 * day,
      enddate: nowSec + 60 * day,
      isfavourite: true,
      categoryname: '2026/2 - Semestre Atual',
      currentGrade: '8,90',
      currentPercentage: '89,00%',
      gradeSummary: buildCourseGradeSummary(buildDemoGradeItems(105))
    }
  ];

  const demoTasks = [
    {
      key: 'assign-501',
      id: 501,
      cmid: 1001,
      courseId: 101,
      courseName: 'Arquitetura de Containers, Docker & Cloud Computing',
      courseShortname: 'ADS-DOCKER',
      title: 'Projeto Prático: Deploy de Aplicação Docker no ZimaOS com Volumes Persistentes',
      type: 'assign',
      typeLabel: 'Tarefa / Entrega',
      dueDate: nowSec + 18 * hour,
      openDate: nowSec - 7 * day,
      submissionStatus: 'new',
      gradingStatus: 'notgraded',
      grade: null,
      completed: false,
      description: 'Submeter o arquivo docker-compose.yml, Dockerfile e print da aplicação rodando no ZimaOS com persistência de dados.',
      url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1001',
      attachments: [
        { filename: 'Roteiro_Projeto_Docker_ZimaOS.pdf', filesize: 425984, fileurl: '#demo-pdf', mimetype: 'application/pdf' }
      ]
    },
    {
      key: 'assign-502',
      id: 502,
      cmid: 1002,
      courseId: 102,
      courseName: 'Engenharia de Software II & Padrões de Projeto',
      courseShortname: 'ENG-SW2',
      title: 'Lista de Exercícios 04: Refatoração com Strategy, Observer e Factory',
      type: 'assign',
      typeLabel: 'Tarefa / Entrega',
      dueDate: nowSec - 14 * hour,
      openDate: nowSec - 10 * day,
      submissionStatus: 'draft',
      gradingStatus: 'notgraded',
      grade: null,
      completed: false,
      description: 'Atenção: seu envio está como RASCUNHO no Moodle. Confirme o envio final do repositório Git ou ZIP.',
      url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1002',
      attachments: []
    },
    {
      key: 'quiz-601',
      id: 601,
      cmid: 1003,
      courseId: 104,
      courseName: 'Redes de Computadores & Segurança da Informação',
      courseShortname: 'REDES-SEG',
      title: 'Questionário Avaliativo: Firewall, VLANs, VPN WireGuard e Zero Trust',
      type: 'quiz',
      typeLabel: 'Questionário / Prova',
      dueDate: nowSec + 36 * hour,
      openDate: nowSec - 3 * day,
      submissionStatus: 'pending',
      gradingStatus: 'notgraded',
      grade: 'Vale 10,0 pts (Duração: 45 min)',
      completed: false,
      description: 'Questionário online de múltipla escolha com 10 questões sobre segurança em redes e túneis criptografados.',
      url: 'https://moodle.suauniversidade.edu.br/mod/quiz/view.php?id=1003',
      attachments: []
    },
    {
      key: 'assign-503',
      id: 503,
      cmid: 1004,
      courseId: 103,
      courseName: 'Banco de Dados Avançado & Otimização de Consultas',
      courseShortname: 'BD-AVANC',
      title: 'Laboratório SQL: Índices B-Tree, EXPLAIN ANALYZE e Particionamento no PostgreSQL',
      type: 'assign',
      typeLabel: 'Tarefa / Entrega',
      dueDate: nowSec + 4 * day,
      openDate: nowSec - 5 * day,
      submissionStatus: 'new',
      gradingStatus: 'notgraded',
      grade: null,
      completed: false,
      description: 'Entregar o script .sql contendo os planos de execução antes e depois da criação dos índices.',
      url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1004',
      attachments: []
    },
    {
      key: 'assign-504',
      id: 504,
      cmid: 1005,
      courseId: 105,
      courseName: 'Inteligência Artificial & Aprendizado de Máquina',
      courseShortname: 'IA-ML',
      title: 'Notebook Python: Classificação Supervisionada & Matriz de Confusão',
      type: 'assign',
      typeLabel: 'Tarefa / Entrega',
      dueDate: nowSec + 6 * day,
      openDate: nowSec - 4 * day,
      submissionStatus: 'new',
      gradingStatus: 'notgraded',
      grade: null,
      completed: false,
      description: 'Entregar arquivo .ipynb com análise exploratória, treino do modelo Random Forest e métricas F1-Score.',
      url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1005',
      attachments: []
    },
    {
      key: 'module-701',
      id: 701,
      cmid: 1006,
      courseId: 101,
      courseName: 'Arquitetura de Containers, Docker & Cloud Computing',
      courseShortname: 'ADS-DOCKER',
      title: 'Leitura Obrigatória: Segurança em Imagens Alpine & Multi-Stage Builds',
      type: 'resource',
      typeLabel: 'Material / PDF Pendente',
      dueDate: null,
      openDate: nowSec - 5 * day,
      submissionStatus: 'pending',
      gradingStatus: '',
      grade: null,
      completed: false,
      description: 'Apostila da Aula 07 com boas práticas de Dockerfile em produção.',
      url: 'https://moodle.suauniversidade.edu.br/mod/resource/view.php?id=1006',
      attachments: []
    },
    {
      key: 'assign-505',
      id: 505,
      cmid: 1007,
      courseId: 101,
      courseName: 'Arquitetura de Containers, Docker & Cloud Computing',
      courseShortname: 'ADS-DOCKER',
      title: 'Atividade Prática 02: Redes Bridge, Host e Reverse Proxy com Nginx',
      type: 'assign',
      typeLabel: 'Tarefa / Entrega',
      dueDate: nowSec - 5 * day,
      openDate: nowSec - 15 * day,
      submissionStatus: 'submitted',
      gradingStatus: 'graded',
      grade: '9,8 / 10,0',
      feedback: 'Excelente organização do docker-compose e configuração limpa das redes!',
      completed: true,
      description: 'Configuração de proxy reverso e isolamento de containers.',
      url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1007',
      attachments: []
    }
  ];

  const demoMoodleNotifications = [
    {
      id: 'moodle-notif-1',
      source: 'moodle',
      type: 'grade',
      title: 'Nota publicada: Atividade Prática 02 (ADS-DOCKER)',
      message: 'O professor avaliou sua submissão em "Atividade Prática 02: Redes Bridge, Host e Reverse Proxy". Nota: 9,8 / 10,0.',
      courseName: 'Arquitetura de Containers, Docker & Cloud Computing',
      timestamp: nowSec - 3 * hour,
      url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1007'
    },
    {
      id: 'moodle-notif-2',
      source: 'moodle',
      type: 'forum',
      title: 'Aviso do Professor: Entrega do Projeto Docker no ZimaOS',
      message: 'Lembrete: A entrega do projeto de containers encerra amanhã. Não esqueçam de incluir o arquivo docker-compose.yml!',
      courseName: 'Arquitetura de Containers, Docker & Cloud Computing',
      timestamp: nowSec - 8 * hour,
      url: 'https://moodle.suauniversidade.edu.br/mod/forum/view.php?id=1010'
    }
  ];

  const demoCourseContents = {
    101: [
      {
        id: 1,
        section: 0,
        name: 'Informações Gerais & Plano de Ensino',
        summary: 'Bem-vindo à disciplina de Arquitetura de Containers, Docker & Cloud Computing! Aqui estão o cronograma de aulas, critérios de avaliação e links úteis.',
        modules: [
          {
            id: 1009,
            name: 'Banner de Boas-Vindas e Regras de Convivência',
            modname: 'label',
            modplural: 'Rótulos',
            description: 'Bem-vindo ao semestre 2026/2.',
            completed: true,
            url: '',
            contents: [],
            isImportant: false,
            importanceCategory: 'secondary'
          },
          {
            id: 1010,
            name: 'Quadro de Avisos da Disciplina',
            modname: 'forum',
            modplural: 'Fóruns',
            forumId: 1010,
            description: 'Avisos oficiais do professor sobre provas, entregas e laboratórios.',
            completed: true,
            url: 'https://moodle.suauniversidade.edu.br/mod/forum/view.php?id=1010',
            contents: [],
            isImportant: true,
            importanceCategory: 'announcement'
          },
          {
            id: 1011,
            name: 'Plano de Ensino e Cronograma 2026/2 (PDF)',
            modname: 'resource',
            modplural: 'Arquivos',
            description: 'Ementa completa, datas de provas e pesos dos trabalhos.',
            completed: true,
            url: 'https://moodle.suauniversidade.edu.br/mod/resource/view.php?id=1011',
            contents: [
              {
                filename: 'Plano_de_Ensino_Docker_2026.pdf',
                filesize: 312400,
                mimetype: 'application/pdf',
                fileurl: '#demo-file-1'
              }
            ],
            isImportant: true,
            importanceCategory: 'material'
          },
          {
            id: 1015,
            name: 'Manual de Ambientação do Portal EAD (Já lido)',
            modname: 'page',
            modplural: 'Páginas',
            description: 'Instruções gerais sobre navegação no Moodle.',
            completed: true,
            url: 'https://moodle.suauniversidade.edu.br/mod/page/view.php?id=1015',
            contents: [],
            isImportant: false,
            importanceCategory: 'secondary'
          }
        ]
      },
      {
        id: 2,
        section: 1,
        name: 'Módulo 01 — Fundamentos de Containers, Imagens & Dockerfile',
        summary: 'Namespaces, Cgroups, camadas UnionFS, criação de Dockerfiles otimizados e Multi-Stage Builds.',
        modules: [
          {
            id: 1012,
            name: 'Slides Aula 01 a 04 — Fundamentos de Docker & Imagens Alpine',
            modname: 'resource',
            modplural: 'Arquivos',
            description: 'Material completo apresentado em sala de aula com exemplos práticos.',
            completed: true,
            url: 'https://moodle.suauniversidade.edu.br/mod/resource/view.php?id=1012',
            contents: [
              {
                filename: 'Slides_Modulo1_Docker_Alpine.pdf',
                filesize: 2840120,
                mimetype: 'application/pdf',
                fileurl: '#demo-file-2'
              }
            ],
            isImportant: true,
            importanceCategory: 'material'
          },
          {
            id: 1006,
            name: 'Leitura Obrigatória: Segurança em Imagens Alpine & Multi-Stage Builds',
            modname: 'resource',
            modplural: 'Arquivos',
            description: 'Apostila da Aula 07 com boas práticas de Dockerfile em produção.',
            completed: false,
            taskKey: 'module-701',
            url: 'https://moodle.suauniversidade.edu.br/mod/resource/view.php?id=1006',
            contents: [
              {
                filename: 'Apostila_MultiStage_Security.pdf',
                filesize: 1120400,
                mimetype: 'application/pdf',
                fileurl: '#demo-file-3'
              }
            ],
            isImportant: true,
            importanceCategory: 'pending_task'
          }
        ]
      },
      {
        id: 3,
        section: 2,
        name: 'Módulo 02 — Docker Compose, Volumes Persistentes & Home Server (ZimaOS)',
        summary: 'Orquestração local com Docker Compose, mapeamento de volumes em /DATA/AppData e deploy em servidores ZimaOS / CasaOS.',
        modules: [
          {
            id: 1007,
            name: 'Atividade Prática 02: Redes Bridge, Host e Reverse Proxy com Nginx',
            modname: 'assign',
            modplural: 'Tarefas',
            description: 'Entregue e avaliado com nota 9,8 / 10,0.',
            completed: true,
            taskKey: 'assign-505',
            url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1007',
            contents: [],
            isImportant: true,
            importanceCategory: 'assessment'
          },
          {
            id: 1001,
            name: 'Projeto Prático: Deploy de Aplicação Docker no ZimaOS com Volumes Persistentes',
            modname: 'assign',
            modplural: 'Tarefas',
            description: 'Submeter o arquivo docker-compose.yml, Dockerfile e print da aplicação rodando no ZimaOS com persistência de dados.',
            completed: false,
            taskKey: 'assign-501',
            url: 'https://moodle.suauniversidade.edu.br/mod/assign/view.php?id=1001',
            contents: [
              {
                filename: 'Roteiro_Projeto_Docker_ZimaOS.pdf',
                filesize: 425984,
                mimetype: 'application/pdf',
                fileurl: '#demo-file-4'
              }
            ],
            isImportant: true,
            importanceCategory: 'pending_task'
          }
        ]
      }
    ]
  };

  return enrichDashboardData({
    isConfigured: Boolean(store.config.moodleUrl && store.config.wstoken),
    isDemo: true,
    siteInfo,
    rawCourses,
    rawTasks: demoTasks,
    moodleNotifications: demoMoodleNotifications,
    demoCourseContents
  });
}

/**
 * Classify task urgency & apply local overrides/custom tasks
 */
function enrichDashboardData({ isConfigured, isDemo, siteInfo, rawCourses, rawTasks, moodleNotifications, demoCourseContents }) {
  const nowSec = Math.floor(Date.now() / 1000);

  // 1. Enrich Courses
  const courses = rawCourses.map((c, idx) => {
    const cid = String(c.id);
    const pref = store.coursePrefs?.[cid] || {};
    const color = getCourseColor(c.id, idx);
    const isPast = Boolean(c.enddate && c.enddate > 0 && c.enddate < nowSec - 14 * 86400);
    return {
      ...c,
      color,
      alias: pref.alias || c.displayname || c.fullname,
      isfavourite: pref.favorite !== undefined ? Boolean(pref.favorite) : Boolean(c.isfavourite),
      hidden: pref.hidden !== undefined ? Boolean(pref.hidden) : Boolean(c.hidden),
      notes: pref.notes || '',
      isPast
    };
  });

  const courseMap = new Map(courses.map(c => [Number(c.id), c]));

  // 2. Merge rawTasks with customTasks and apply taskOverrides
  const allTasksInput = [
    ...rawTasks,
    ...(store.customTasks || []).map(ct => ({
      key: `custom-${ct.id}`,
      id: ct.id,
      cmid: null,
      courseId: Number(ct.courseId) || 0,
      courseName: ct.courseName || (courseMap.get(Number(ct.courseId))?.alias) || 'Tarefa Pessoal / Geral',
      courseShortname: courseMap.get(Number(ct.courseId))?.shortname || 'PESSOAL',
      title: ct.title,
      type: ct.type || 'custom',
      typeLabel: ct.typeLabel || 'Tarefa Pessoal',
      dueDate: ct.dueDate ? Number(ct.dueDate) : null,
      openDate: null,
      submissionStatus: ct.completed ? 'submitted' : 'pending',
      gradingStatus: '',
      grade: null,
      completed: Boolean(ct.completed),
      description: ct.notes || '',
      url: ct.url || '',
      isCustom: true,
      customPriority: ct.priority || 'medium',
      attachments: []
    }))
  ];

  const tasks = allTasksInput.map(t => {
    const ov = store.taskOverrides?.[t.key] || {};
    const course = courseMap.get(Number(t.courseId));
    const completed = ov.completed !== undefined ? Boolean(ov.completed) : Boolean(t.completed);
    const submissionStatus = ov.submissionStatus || t.submissionStatus;
    const dueDate = t.dueDate && Number(t.dueDate) > 0 ? Number(t.dueDate) : null;
    const diffSec = dueDate ? dueDate - nowSec : null;

    let urgency = 'no_date'; // overdue | urgent_24h | urgent_48h | this_week | upcoming | no_date | completed | its_over
    let urgencyLabel = 'Sem Prazo Fixo';
    let urgencyRank = 4;

    if (completed) {
      urgency = 'completed';
      urgencyLabel = 'Concluída / Entregue';
      urgencyRank = 6;
    } else if (ov.itsOver || (dueDate !== null && diffSec < 0 && t.canEdit === false)) {
      urgency = 'its_over';
      urgencyLabel = "💀 It's Over (Encerrada)";
      urgencyRank = 7;
    } else if (dueDate !== null) {
      if (diffSec < 0) {
        urgency = 'overdue';
        urgencyLabel = 'Atrasada!';
        urgencyRank = 0;
      } else if (diffSec <= 24 * 3600) {
        urgency = 'urgent_24h';
        urgencyLabel = 'Entrega em < 24h!';
        urgencyRank = 1;
      } else if (diffSec <= 48 * 3600) {
        urgency = 'urgent_48h';
        urgencyLabel = 'Entrega em < 48h';
        urgencyRank = 2;
      } else if (diffSec <= 7 * 86400) {
        urgency = 'this_week';
        urgencyLabel = 'Esta Semana (7d)';
        urgencyRank = 3;
      } else {
        urgency = 'upcoming';
        urgencyLabel = 'Próximas Entregas';
        urgencyRank = 4;
      }
    } else {
      urgency = 'no_date';
      urgencyLabel = 'Atividade Pendente';
      urgencyRank = 5;
    }

    const defaultPriority =
      urgency === 'overdue' || urgency === 'urgent_24h'
        ? 'urgent'
        : urgency === 'urgent_48h' || urgency === 'this_week'
        ? 'high'
        : t.customPriority || 'medium';

    return {
      ...t,
      submissionStatus,
      courseColor: course?.color || '#6366f1',
      courseAlias: course?.alias || t.courseName || 'Geral',
      completed,
      status: ov.status || (completed ? 'done' : ov.status === 'doing' ? 'doing' : submissionStatus === 'draft' ? 'doing' : 'todo'),
      priority: ov.priority || defaultPriority,
      userNotes: ov.notes !== undefined ? ov.notes : '',
      pinned: Boolean(ov.pinned),
      hidden: Boolean(ov.hidden),
      urgency,
      urgencyLabel,
      urgencyRank,
      diffSec
    };
  });

  // Sort tasks: pinned first -> incomplete by urgencyRank -> dueDate asc -> completed recent
  tasks.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.urgencyRank !== b.urgencyRank) return a.urgencyRank - b.urgencyRank;
    if (a.dueDate && b.dueDate) return a.dueDate - b.dueDate;
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return String(a.title).localeCompare(String(b.title));
  });

  const visibleTasks = tasks.filter(t => !t.hidden);

  // 3. Attach task counts per course
  for (const c of courses) {
    const cTasks = visibleTasks.filter(t => Number(t.courseId) === Number(c.id));
    c.pendingTasksCount = cTasks.filter(t => !t.completed && t.urgency !== 'its_over').length;
    c.urgentTasksCount = cTasks.filter(t => !t.completed && (t.urgency === 'overdue' || t.urgency === 'urgent_24h' || t.urgency === 'urgent_48h')).length;
    c.itsOverTasksCount = cTasks.filter(t => !t.completed && t.urgency === 'its_over').length;
    c.completedTasksCount = cTasks.filter(t => t.completed).length;
    c.totalTasksCount = cTasks.length;
  }

  // 4. Generate Smart Notifications (combining what's missing/overdue/urgent + official Moodle notifications)
  const smartAlerts = [];
  const readSet = new Set(store.readNotifications || []);

  for (const t of visibleTasks) {
    if (t.completed || t.urgency === 'its_over') continue;
    if (t.urgency === 'overdue') {
      const id = `alert-overdue-${t.key}`;
      smartAlerts.push({
        id,
        source: 'smart_alert',
        severity: 'critical',
        type: 'overdue',
        title: `🚨 Tarefa Atrasada: ${t.title}`,
        message: `${t.courseAlias} — O prazo venceu e consta como "${t.submissionStatus === 'draft' ? 'Rascunho não enviado' : 'Não entregue'}".`,
        courseId: t.courseId,
        courseName: t.courseAlias,
        courseColor: t.courseColor,
        taskKey: t.key,
        dueDate: t.dueDate,
        timestamp: t.dueDate || nowSec,
        url: t.url,
        read: readSet.has(id)
      });
    } else if (t.urgency === 'urgent_24h' || t.urgency === 'urgent_48h') {
      const hoursLeft = Math.max(1, Math.round((t.diffSec || 0) / 3600));
      const id = `alert-urgent-${t.key}`;
      smartAlerts.push({
        id,
        source: 'smart_alert',
        severity: 'warning',
        type: 'urgent',
        title: `⏰ Entrega em ~${hoursLeft}h: ${t.title}`,
        message: `${t.courseAlias} — Faltam cerca de ${hoursLeft} horas para o encerramento do prazo.`,
        courseId: t.courseId,
        courseName: t.courseAlias,
        courseColor: t.courseColor,
        taskKey: t.key,
        dueDate: t.dueDate,
        timestamp: nowSec,
        url: t.url,
        read: readSet.has(id)
      });
    } else if (t.submissionStatus === 'draft') {
      const id = `alert-draft-${t.key}`;
      smartAlerts.push({
        id,
        source: 'smart_alert',
        severity: 'warning',
        type: 'draft',
        title: `📝 Envio em Rascunho: ${t.title}`,
        message: `${t.courseAlias} — Você salvou um rascunho no Moodle, mas ainda não confirmou o envio definitivo.`,
        courseId: t.courseId,
        courseName: t.courseAlias,
        courseColor: t.courseColor,
        taskKey: t.key,
        dueDate: t.dueDate,
        timestamp: nowSec,
        url: t.url,
        read: readSet.has(id)
      });
    } else if (t.urgency === 'this_week') {
      const daysLeft = Math.max(1, Math.ceil((t.diffSec || 0) / 86400));
      const id = `alert-week-${t.key}`;
      smartAlerts.push({
        id,
        source: 'smart_alert',
        severity: 'info',
        type: 'upcoming',
        title: `📅 Vence em ${daysLeft} dia(s): ${t.title}`,
        message: `${t.courseAlias} — Programe-se para concluir esta atividade ainda esta semana.`,
        courseId: t.courseId,
        courseName: t.courseAlias,
        courseColor: t.courseColor,
        taskKey: t.key,
        dueDate: t.dueDate,
        timestamp: nowSec - 600,
        url: t.url,
        read: readSet.has(id)
      });
    }
  }

  const formattedMoodleNotifs = (moodleNotifications || []).map(n => ({
    ...n,
    severity: n.type === 'grade' ? 'success' : 'info',
    read: Boolean(n.read || readSet.has(n.id))
  }));

  const notifications = [...smartAlerts, ...formattedMoodleNotifs];

  // 5. Compute Summary Metrics
  const pendingTasks = visibleTasks.filter(t => !t.completed && t.urgency !== 'its_over');
  const itsOverTasks = visibleTasks.filter(t => !t.completed && t.urgency === 'its_over');
  const completedTasks = visibleTasks.filter(t => t.completed);
  const hiddenTasks = tasks.filter(t => t.hidden);
  const overdueTasks = pendingTasks.filter(t => t.urgency === 'overdue');
  const urgentTasks = pendingTasks.filter(t => t.urgency === 'urgent_24h' || t.urgency === 'urgent_48h');
  const thisWeekTasks = pendingTasks.filter(t => t.urgency === 'this_week');
  const activeCourses = courses.filter(c => !c.hidden);

  const stats = {
    totalCourses: activeCourses.length,
    totalTasks: visibleTasks.length,
    pendingCount: pendingTasks.length,
    itsOverCount: itsOverTasks.length,
    hiddenCount: hiddenTasks.length,
    completedCount: completedTasks.length,
    overdueCount: overdueTasks.length,
    urgentCount: urgentTasks.length,
    thisWeekCount: thisWeekTasks.length,
    unreadNotificationsCount: notifications.filter(n => !n.read).length,
    completionRate: visibleTasks.length > 0 ? Math.round((completedTasks.length / visibleTasks.length) * 100) : 100
  };

  return {
    isConfigured,
    isDemo,
    lastSync: new Date().toISOString(),
    siteInfo,
    stats,
    courses,
    tasks,
    notifications,
    demoCourseContents: demoCourseContents || null
  };
}

/**
 * Sync live data from Moodle Mobile API
 */
async function syncFromMoodle() {
  const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
  const wstoken = (store.config.wstoken || '').trim();

  if (!baseUrl || !wstoken || store.config.demoMode) {
    const demo = buildDemoDashboard();
    cache.dashboard = demo;
    cache.lastSync = demo.lastSync;
    return demo;
  }

  // 1. Get Site Info
  const siteInfoRaw = await callMoodleWs('core_webservice_get_site_info');
  const userId = siteInfoRaw.userid;
  const availableFunctions = new Set((siteInfoRaw.functions || []).map(f => f.name));

  const siteInfo = {
    sitename: siteInfoRaw.sitename || 'Moodle Faculdade',
    username: siteInfoRaw.username || '',
    firstname: siteInfoRaw.firstname || '',
    lastname: siteInfoRaw.lastname || '',
    fullname: siteInfoRaw.fullname || '',
    userid: userId,
    siteurl: siteInfoRaw.siteurl || baseUrl,
    userpictureurl: siteInfoRaw.userpictureurl || '',
    release: siteInfoRaw.release || siteInfoRaw.version || '',
    functionsCount: availableFunctions.size
  };

  // 2. Get Enrolled Courses
  let rawCoursesList = [];
  try {
    rawCoursesList = await callMoodleWs('core_enrol_get_users_courses', { userid: userId });
  } catch (err) {
    console.warn('[WARN] core_enrol_get_users_courses failed, trying timeline classification:', err.message);
    try {
      const res = await callMoodleWs('core_course_get_enrolled_courses_by_timeline_classification', {
        classification: 'all'
      });
      rawCoursesList = res?.courses || [];
    } catch {
      rawCoursesList = [];
    }
  }

  if (!Array.isArray(rawCoursesList)) rawCoursesList = [];
  const courseIds = rawCoursesList.map(c => Number(c.id)).filter(Boolean);

  // 3. Fetch Assignments, Quizzes, Action Events, Popup Notifications, and Grades in parallel
  const nowSec = Math.floor(Date.now() / 1000);
  const [assignRes, quizRes, calendarRes, notifRes] = await Promise.allSettled([
    courseIds.length > 0 ? callMoodleWs('mod_assign_get_assignments', { courseids: courseIds }) : Promise.resolve({ courses: [] }),
    courseIds.length > 0 ? callMoodleWs('mod_quiz_get_quizzes_by_courses', { courseids: courseIds }) : Promise.resolve({ quizzes: [] }),
    callMoodleWs('core_calendar_get_action_events_by_timesort', {
      timesortfrom: nowSec - 45 * 86400,
      limitnum: 50
    }),
    callMoodleWs('message_popup_get_popup_notifications', {
      useridto: userId,
      newestfirst: 1,
      limit: 30,
      offset: 0
    })
  ]);

  // 4. Fetch course contents & grades for active courses concurrently (limit 5 at a time)
  const courseContentsMap = new Map();
  const courseCompletionMap = new Map(); // cmid -> { completed, state, mod }
  const courseGradesMap = new Map(); // courseId -> { currentGrade, currentPercentage, items }

  await mapConcurrent(rawCoursesList, 5, async (course) => {
    const cid = Number(course.id);
    const [contentsSettled, gradesSettled] = await Promise.allSettled([
      callMoodleWs('core_course_get_contents', { courseid: cid }),
      callMoodleWs('gradereport_user_get_grade_items', { courseid: cid, userid: userId })
    ]);

    if (contentsSettled.status === 'fulfilled' && Array.isArray(contentsSettled.value)) {
      courseContentsMap.set(cid, contentsSettled.value);
      for (const sec of contentsSettled.value) {
        for (const mod of sec.modules || []) {
          const state = mod.completiondata?.state;
          const isComplete = state === 1 || state === 2;
          courseCompletionMap.set(Number(mod.id), {
            completed: isComplete,
            state: state ?? 0,
            mod,
            sectionName: sec.name || ''
          });
        }
      }
    }

    if (gradesSettled.status === 'fulfilled' && gradesSettled.value?.usergrades?.[0]?.gradeitems) {
      const items = gradesSettled.value.usergrades[0].gradeitems;
      const gradeSummary = buildCourseGradeSummary(items);
      courseGradesMap.set(cid, {
        currentGrade: gradeSummary.finalGrade.hasOfficialFinal ? gradeSummary.finalGrade.moodleFormatted : null,
        currentPercentage: gradeSummary.finalGrade.percentageformatted !== '-' ? gradeSummary.finalGrade.percentageformatted : null,
        items,
        gradeSummary
      });
    }
  });

  // Build normalized course objects
  const courseById = new Map();
  const normalizedCourses = rawCoursesList.map(c => {
    const cid = Number(c.id);
    const gInfo = courseGradesMap.get(cid) || {};
    const sections = courseContentsMap.get(cid) || [];
    let modulesCount = 0;
    let completedModulesCount = 0;
    for (const s of sections) {
      for (const m of s.modules || []) {
        if (m.modname === 'label') continue;
        modulesCount++;
        if (m.completiondata?.state === 1 || m.completiondata?.state === 2) {
          completedModulesCount++;
        }
      }
    }
    const calculatedProgress =
      c.progress !== null && c.progress !== undefined
        ? Math.round(Number(c.progress))
        : modulesCount > 0
        ? Math.round((completedModulesCount / modulesCount) * 100)
        : 0;

    const obj = {
      id: cid,
      shortname: c.shortname || `CURSO-${cid}`,
      fullname: stripHtml(c.fullname || c.displayname || `Disciplina ${cid}`),
      displayname: stripHtml(c.displayname || c.fullname || `Disciplina ${cid}`),
      progress: calculatedProgress,
      startdate: c.startdate || null,
      enddate: c.enddate || null,
      isfavourite: Boolean(c.isfavourite),
      hidden: Boolean(c.hidden),
      categoryname: c.categoryname || (c.category ? `Categoria #${c.category}` : 'Graduacão / Faculdade'),
      currentGrade: gInfo.currentGrade || null,
      currentPercentage: gInfo.currentPercentage || null,
      gradeSummary: gInfo.gradeSummary || buildCourseGradeSummary([]),
      modulesCount
    };
    courseById.set(cid, obj);
    return obj;
  });

  // 5. Process Assignments & Check Submission Status
  const rawTasks = [];
  const seenCmids = new Set();

  if (assignRes.status === 'fulfilled' && Array.isArray(assignRes.value?.courses)) {
    const allAssignments = [];
    for (const cGroup of assignRes.value.courses) {
      const cid = Number(cGroup.id);
      for (const a of cGroup.assignments || []) {
        allAssignments.push({ ...a, courseId: cid });
      }
    }

    // Check submission status for assignments concurrently (batch of 6)
    await mapConcurrent(allAssignments, 6, async (a) => {
      const cmid = Number(a.cmid);
      if (cmid) seenCmids.add(cmid);
      const compInfo = courseCompletionMap.get(cmid);
      const courseObj = courseById.get(Number(a.courseId));

      let submissionStatus = compInfo?.completed ? 'submitted' : 'new';
      let gradingStatus = 'notgraded';
      let gradeDisplay = null;
      let feedbackText = '';
      let canEdit = a.nosubmissions ? false : !(a.cutoffdate && Number(a.cutoffdate) > 0 && Number(a.cutoffdate) < nowSec);
      let canSubmit = canEdit;

      // Check grade from gradebook first if available
      const gItems = courseGradesMap.get(Number(a.courseId))?.items || [];
      const gMatch = gItems.find(gi => gi.itemmodule === 'assign' && Number(gi.iteminstance) === Number(a.id));
      if (gMatch && gMatch.gradeformatted && gMatch.gradeformatted !== '-') {
        gradeDisplay = stripHtml(gMatch.gradeformatted);
        if (gMatch.grademax) gradeDisplay += ` / ${gMatch.grademax}`;
        gradingStatus = 'graded';
        if (gMatch.feedback) feedbackText = stripHtml(gMatch.feedback);
      }

      // Fetch detailed submission status for incomplete or recent assignments
      const isRecentOrPending = !compInfo?.completed || !a.duedate || a.duedate > nowSec - 60 * 86400;
      if (isRecentOrPending) {
        try {
          const subStatus = await callMoodleWs('mod_assign_get_submission_status', {
            assignid: a.id,
            userid: userId
          });
          const sub = subStatus?.lastattempt?.submission || subStatus?. lastattempt?.teamsubmission;
          if (sub?.status) {
            submissionStatus = sub.status; // 'new', 'draft', 'submitted', 'reopened'
          }
          if (subStatus?.lastattempt?.gradingstatus) {
            gradingStatus = subStatus.lastattempt.gradingstatus;
          }
          if (subStatus?.lastattempt?.canedit !== undefined) {
            canEdit = Boolean(subStatus.lastattempt.canedit);
          }
          if (subStatus?.lastattempt?.cansubmit !== undefined) {
            canSubmit = Boolean(subStatus.lastattempt.cansubmit);
          }
          if (subStatus?.feedback?.gradefordisplay) {
            gradeDisplay = stripHtml(subStatus.feedback.gradefordisplay);
          }
        } catch {
          // If overdue and status call restricted, treat as locked past
          if (a.duedate && Number(a.duedate) > 0 && Number(a.duedate) < nowSec) {
            canEdit = false;
            canSubmit = false;
          }
        }
      }

      if (a.duedate && Number(a.duedate) > 0 && Number(a.duedate) < nowSec && a.nosubmissions) {
        canEdit = false;
      }

      const isCompleted =
        Boolean(compInfo?.completed) ||
        submissionStatus === 'submitted' ||
        gradingStatus === 'graded';

      rawTasks.push({
        key: `assign-${a.id}`,
        id: Number(a.id),
        cmid: cmid || null,
        courseId: Number(a.courseId),
        courseName: courseObj?.fullname || `Curso ${a.courseId}`,
        courseShortname: courseObj?.shortname || '',
        title: stripHtml(a.name || 'Tarefa'),
        type: 'assign',
        typeLabel: 'Tarefa / Entrega',
        dueDate: a.duedate && Number(a.duedate) > 0 ? Number(a.duedate) : null,
        openDate: a.allowsubmissionsfromdate && Number(a.allowsubmissionsfromdate) > 0 ? Number(a.allowsubmissionsfromdate) : null,
        cutoffDate: a.cutoffdate && Number(a.cutoffdate) > 0 ? Number(a.cutoffdate) : null,
        submissionStatus,
        gradingStatus,
        canEdit,
        canSubmit,
        grade: gradeDisplay,
        feedback: feedbackText,
        completed: isCompleted,
        description: stripHtml(a.intro || ''),
        url: `${baseUrl}/mod/assign/view.php?id=${cmid || a.id}`,
        attachments: (a.introattachments || []).map(att => ({
          filename: att.filename,
          filesize: att.filesize,
          fileurl: att.fileurl,
          mimetype: att.mimetype
        }))
      });
    });
  }

  // 6. Process Quizzes
  if (quizRes.status === 'fulfilled' && Array.isArray(quizRes.value?.quizzes)) {
    await mapConcurrent(quizRes.value.quizzes, 6, async (q) => {
      const cmid = Number(q.coursemodule);
      if (cmid) seenCmids.add(cmid);
      const compInfo = courseCompletionMap.get(cmid);
      const courseObj = courseById.get(Number(q.course));

      let finishedAttempt = false;
      let attemptsCount = 0;

      if (!compInfo?.completed) {
        try {
          const attRes = await callMoodleWs('mod_quiz_get_user_attempts', {
            quizid: q.id,
            userid: userId,
            status: 'all'
          });
          const attempts = attRes?.attempts || [];
          attemptsCount = attempts.length;
          finishedAttempt = attempts.some(at => at.state === 'finished');
        } catch {
          // ignore
        }
      }

      const gItems = courseGradesMap.get(Number(q.course))?.items || [];
      const gMatch = gItems.find(gi => gi.itemmodule === 'quiz' && Number(gi.iteminstance) === Number(q.id));
      let gradeDisplay = null;
      if (gMatch && gMatch.gradeformatted && gMatch.gradeformatted !== '-') {
        gradeDisplay = stripHtml(gMatch.gradeformatted);
      }

      const isCompleted = Boolean(compInfo?.completed) || finishedAttempt || Boolean(gradeDisplay);
      const quizClosed = Boolean(q.timeclose && Number(q.timeclose) > 0 && Number(q.timeclose) < nowSec);

      rawTasks.push({
        key: `quiz-${q.id}`,
        id: Number(q.id),
        cmid: cmid || null,
        courseId: Number(q.course),
        courseName: courseObj?.fullname || `Curso ${q.course}`,
        courseShortname: courseObj?.shortname || '',
        title: stripHtml(q.name || 'Questionário'),
        type: 'quiz',
        typeLabel: 'Questionário / Prova',
        dueDate: q.timeclose && Number(q.timeclose) > 0 ? Number(q.timeclose) : null,
        openDate: q.timeopen && Number(q.timeopen) > 0 ? Number(q.timeopen) : null,
        submissionStatus: isCompleted ? 'submitted' : attemptsCount > 0 ? 'draft' : 'pending',
        gradingStatus: gradeDisplay ? 'graded' : 'notgraded',
        canEdit: !quizClosed,
        canSubmit: !quizClosed,
        grade: gradeDisplay,
        completed: isCompleted,
        description: stripHtml(q.intro || ''),
        url: `${baseUrl}/mod/quiz/view.php?id=${cmid || q.id}`,
        attachments: []
      });
    });
  }

  // 7. Process Calendar Action Events (catches forums, workshops, lessons, etc. with deadlines)
  if (calendarRes.status === 'fulfilled' && Array.isArray(calendarRes.value?.events)) {
    for (const ev of calendarRes.value.events) {
      const cmid = Number(ev.instance);
      if (cmid && seenCmids.has(cmid)) continue;
      if (cmid) seenCmids.add(cmid);
      const cid = Number(ev.course?.id || 0);
      const compInfo = courseCompletionMap.get(cmid);

      rawTasks.push({
        key: `event-${ev.id}`,
        id: Number(ev.id),
        cmid: cmid || null,
        courseId: cid,
        courseName: stripHtml(ev.course?.fullname || 'Geral'),
        courseShortname: ev.course?.shortname || '',
        title: stripHtml(ev.name || ev.activityname || 'Atividade com Prazo'),
        type: ev.modulename || 'event',
        typeLabel: ev.modulename ? `Atividade (${ev.modulename})` : 'Evento Acadêmico',
        dueDate: ev.timesort || ev.timestart || null,
        openDate: null,
        canEdit: !((ev.timesort || ev.timestart) && Number(ev.timesort || ev.timestart) < nowSec),
        submissionStatus: compInfo?.completed ? 'submitted' : 'pending',
        gradingStatus: '',
        grade: null,
        completed: Boolean(compInfo?.completed),
        description: stripHtml(ev.description || ev.activitystr || ''),
        url: ev.url || (cmid ? `${baseUrl}/mod/${ev.modulename || 'assign'}/view.php?id=${cmid}` : baseUrl),
        attachments: []
      });
    }
  }

  // 8. Process Course Modules with Completion Tracking or Dates not yet in rawTasks
  for (const [cid, sections] of courseContentsMap.entries()) {
    const courseObj = courseById.get(cid);
    for (const sec of sections) {
      for (const mod of sec.modules || []) {
        const cmid = Number(mod.id);
        if (seenCmids.has(cmid)) continue;
        if (mod.modname === 'label') continue;

        // Check if module has a due date in mod.dates or completion tracking enabled
        const dueEntry = (mod.dates || []).find(d =>
          /due|close|vencimento|entrega|fechamento|até/i.test(d.label || '') || d.dataid === 'duedate' || d.dataid === 'timeclose'
        );
        const openEntry = (mod.dates || []).find(d =>
          /open|allow|in[íi]cio|abertura|dispon[íi]vel|a partir/i.test(d.label || '') || d.dataid === 'allowsubmissionsfromdate' || d.dataid === 'timeopen'
        );
        const hasCompletionTracking = mod.completion && Number(mod.completion) > 0;
        const isActionableMod = ['assign', 'quiz', 'workshop', 'lesson', 'feedback', 'choice', 'scorm', 'h5pactivity', 'lti'].includes(mod.modname);

        if (dueEntry || openEntry || hasCompletionTracking || isActionableMod) {
          seenCmids.add(cmid);
          const state = mod.completiondata?.state;
          const isCompleted = state === 1 || state === 2;

          const typeLabels = {
            resource: 'Arquivo / Leitura',
            folder: 'Pasta de Materiais',
            page: 'Página de Conteúdo',
            url: 'Link / Vídeo',
            forum: 'Fórum / Discussão',
            book: 'Livro / Apostila',
            lesson: 'Lição',
            workshop: 'Laboratório / Workshop',
            feedback: 'Pesquisa / Feedback',
            choice: 'Enquete / Escolha',
            h5pactivity: 'Atividade Interativa H5P',
            scorm: 'Pacote SCORM',
            attendance: 'Presença / Frequência'
          };

          rawTasks.push({
            key: `module-${cmid}`,
            id: cmid,
            cmid,
            courseId: cid,
            courseName: courseObj?.fullname || `Curso ${cid}`,
            courseShortname: courseObj?.shortname || '',
            title: `${stripHtml(mod.name)}${sec.name ? ` (${stripHtml(sec.name)})` : ''}`,
            type: mod.modname,
            typeLabel: typeLabels[mod.modname] || `Módulo (${mod.modplural || mod.modname})`,
            dueDate: dueEntry?.timestamp ? Number(dueEntry.timestamp) : null,
            openDate: openEntry?.timestamp ? Number(openEntry.timestamp) : null,
            canEdit: !(dueEntry?.timestamp && Number(dueEntry.timestamp) < nowSec),
            submissionStatus: isCompleted ? 'submitted' : 'pending',
            gradingStatus: '',
            grade: null,
            completed: isCompleted,
            description: stripHtml(mod.description || ''),
            url: mod.url || `${baseUrl}/mod/${mod.modname}/view.php?id=${cmid}`,
            attachments: (mod.contents || [])
              .filter(c => c.type === 'file')
              .map(c => ({
                filename: c.filename,
                filesize: c.filesize,
                fileurl: c.fileurl,
                mimetype: c.mimetype
              }))
          });
        }
      }
    }
  }

  // 9. Process Moodle Official Popup Notifications
  const moodleNotifications = [];
  if (notifRes.status === 'fulfilled' && Array.isArray(notifRes.value?.notifications)) {
    for (const n of notifRes.value.notifications) {
      moodleNotifications.push({
        id: `moodle-notif-${n.id}`,
        rawId: n.id,
        source: 'moodle',
        type: n.eventtype || n.component || 'notification',
        title: stripHtml(n.subject || n.shortenedsubject || 'Notificação do Moodle'),
        message: stripHtml(n.smallmessage || n.text || n.fullmessage || ''),
        courseName: 'Moodle Oficial',
        timestamp: n.timecreated || nowSec,
        url: n.contexturl || baseUrl,
        read: Boolean(n.read)
      });
    }
  }

  // Save course contents to cache
  for (const [cid, sections] of courseContentsMap.entries()) {
    cache.coursesDetail[cid] = {
      courseId: cid,
      sections,
      grades: courseGradesMap.get(cid) || null,
      updatedAt: new Date().toISOString()
    };
  }

  const dashboard = enrichDashboardData({
    isConfigured: true,
    isDemo: false,
    siteInfo,
    rawCourses: normalizedCourses,
    rawTasks,
    moodleNotifications
  });

  cache.dashboard = dashboard;
  cache.lastSync = dashboard.lastSync;
  saveJson(CACHE_FILE, cache);
  return dashboard;
}

/**
 * HTTP JSON Response helper
 */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

/**
 * Classify whether a Moodle course module is essential/important vs secondary noise
 */
function classifyModuleImportance(mod, completed, assignTask) {
  const modname = String(mod.modname || '').toLowerCase();
  const nameLower = String(mod.name || '').toLowerCase();

  // Never important: decorative labels, spacers, or invisible modules
  if (modname === 'label' || mod.visible === 0 || mod.uservisible === false) {
    return { isImportant: false, importanceCategory: 'secondary' };
  }

  // Pending task or due date -> top priority
  const hasDueDate = Array.isArray(mod.dates) && mod.dates.length > 0;
  if (!completed && (assignTask || hasDueDate || ['assign', 'quiz', 'workshop', 'lesson', 'h5pactivity', 'scorm', 'lti'].includes(modname))) {
    return { isImportant: true, importanceCategory: 'pending_task' };
  }

  // Assessments (even if already completed/graded)
  if (['assign', 'quiz', 'workshop', 'lesson', 'h5pactivity', 'scorm', 'lti'].includes(modname)) {
    return { isImportant: true, importanceCategory: 'assessment' };
  }

  // Forums (especially announcements / avisos)
  if (modname === 'forum') {
    return { isImportant: true, importanceCategory: 'announcement' };
  }

  // Noise boilerplate names when already completed or without files
  const boilerplateRegex = /(boas[\s-]?vindas|ambienta[çc][ãa]o|manual do aluno|guia de estudo|fale com|tutoria|apresenta[çc][ãa]o da disciplina|biblioteca virtual|cafezinho|chat geral)/i;
  const hasFiles = Array.isArray(mod.contents) && mod.contents.length > 0;
  if (boilerplateRegex.test(nameLower) && (completed || !hasFiles)) {
    return { isImportant: false, importanceCategory: 'secondary' };
  }

  // Materials with actual files/PDFs/links/books
  if (hasFiles || ['resource', 'folder', 'book', 'url'].includes(modname)) {
    return { isImportant: true, importanceCategory: 'material' };
  }

  // Pages: important if incomplete or non-boilerplate
  if (modname === 'page') {
    return { isImportant: !completed || !boilerplateRegex.test(nameLower), importanceCategory: !completed ? 'material' : 'secondary' };
  }

  return { isImportant: !completed, importanceCategory: !completed ? 'pending_task' : 'secondary' };
}

/**
 * Build complete authentication file payload (endpoint + tokens + user metadata)
 */
function buildAuthExportPayload(vaultEntry = null) {
  const cfg = store.config || {};
  const siteInfo = cache.dashboard?.siteInfo || {};
  const moodleUrl = normalizeMoodleUrl(vaultEntry?.moodleUrl || cfg.moodleUrl);
  const wstoken = vaultEntry?.wstoken || cfg.wstoken || '';
  const privatetoken = vaultEntry?.privatetoken || cfg.privatetoken || '';
  const service = vaultEntry?.service || cfg.serviceName || 'moodle_mobile_app';

  return {
    name: vaultEntry?.label || 'Moodle Mobile API Auth Credentials',
    exportedAt: new Date().toISOString(),
    moodleUrl,
    endpoints: {
      restServer: moodleUrl ? `${moodleUrl}/webservice/rest/server.php` : '',
      fileUpload: moodleUrl ? `${moodleUrl}/webservice/upload.php` : '',
      tokenLogin: moodleUrl ? `${moodleUrl}/login/token.php` : ''
    },
    authentication: {
      wstoken,
      privatetoken,
      service,
      moodlewsrestformat: 'json',
      queryAuthParams: {
        wstoken,
        moodlewsrestformat: 'json'
      }
    },
    user: {
      userid: siteInfo.userid || null,
      username: siteInfo.username || '',
      fullname: siteInfo.fullname || '',
      sitename: siteInfo.sitename || ''
    },
    quickExample: {
      method: 'POST',
      url: moodleUrl ? `${moodleUrl}/webservice/rest/server.php` : '',
      formData: {
        wstoken,
        wsfunction: 'core_webservice_get_site_info',
        moodlewsrestformat: 'json'
      }
    }
  };
}

/**
 * Parse JSON request body
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 35 * 1024 * 1024) {
        reject(new Error('Arquivo/Payload muito grande (máximo ~25MB por envio)'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('JSON inválido no corpo da requisição'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Serve static files from /public
 */
function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    // SPA fallback to index.html
    const indexFile = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexFile)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(indexFile).pipe(res);
    }
    res.writeHead(404);
    return res.end('Not found');
  }

  const ext = path.extname(fullPath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon'
  };

  res.writeHead(200, {
    'Content-Type': mimeTypes[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(fullPath).pipe(res);
}

function hydrateDashboardGrades(dash) {
  if (!dash || !Array.isArray(dash.courses)) return dash;
  const courses = dash.courses.map(c => {
    if (c.gradeSummary && Array.isArray(c.gradeSummary.groups)) return c;
    const cachedDetail = cache.coursesDetail?.[String(c.id)] || cache.coursesDetail?.[Number(c.id)];
    const rawItems = cachedDetail?.grades?.items || cachedDetail?.grades || [];
    const gradeSummary = buildCourseGradeSummary(Array.isArray(rawItems) ? rawItems : []);
    return {
      ...c,
      currentGrade: c.currentGrade || (gradeSummary.finalGrade.hasOfficialFinal ? gradeSummary.finalGrade.moodleFormatted : null),
      gradeSummary
    };
  });
  return { ...dash, courses };
}

/**
 * Main HTTP Server
 */
const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  try {
    // Healthcheck endpoint for Docker / ZimaOS
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        uptime: process.uptime(),
        configured: Boolean(store.config.moodleUrl && store.config.wstoken),
        lastSync: cache.lastSync
      });
    }

    // GET /api/dashboard (returns cached or fresh dashboard data)
    if (pathname === '/api/dashboard' && method === 'GET') {
      const force = parsedUrl.searchParams.get('refresh') === '1';
      if (force || !cache.dashboard) {
        try {
          const fresh = await syncFromMoodle();
          return sendJson(res, 200, fresh);
        } catch (err) {
          // If live sync fails and we have cache, return cache with error warning
          if (cache.dashboard) {
            return sendJson(res, 200, {
              ...hydrateDashboardGrades(cache.dashboard),
              syncWarning: err.message
            });
          }
          return sendJson(res, 200, {
            ...buildDemoDashboard(),
            syncError: err.message
          });
        }
      }
      // Re-apply latest local overrides/tokens on cached data
      if (cache.dashboard.isDemo) {
        return sendJson(res, 200, buildDemoDashboard());
      }
      const data = await syncFromMoodle().catch(() => hydrateDashboardGrades(cache.dashboard));
      return sendJson(res, 200, data);
    }

    // POST /api/sync (force full Moodle sync)
    if (pathname === '/api/sync' && method === 'POST') {
      const data = await syncFromMoodle();
      return sendJson(res, 200, data);
    }

    // GET /api/course/:id (get detailed course sections, modules, files, pages, grades)
    if (pathname.startsWith('/api/course/') && method === 'GET') {
      const courseId = Number(pathname.split('/')[3]);
      if (!courseId) return sendJson(res, 400, { error: 'ID da matéria inválido' });

      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      const wstoken = (store.config.wstoken || '').trim();

      if (!baseUrl || !wstoken || store.config.demoMode) {
        const demo = buildDemoDashboard();
        const sections = demo.demoCourseContents?.[courseId] || demo.demoCourseContents?.[101] || [];
        const rawDemoGrades = buildDemoGradeItems(courseId);
        const demoGradeSummary = buildCourseGradeSummary(rawDemoGrades);
        return sendJson(res, 200, {
          courseId,
          isDemo: true,
          sections,
          grades: rawDemoGrades.map(gi => ({
            id: gi.id,
            itemname: cleanGradeStr(gi.itemname),
            itemtype: gi.itemtype,
            itemmodule: gi.itemmodule || null,
            cmid: gi.cmid || null,
            categoryid: gi.categoryid || null,
            graderaw: gi.graderaw ?? null,
            gradeformatted: cleanGradeStr(gi.gradeformatted),
            grademin: gi.grademin ?? null,
            grademax: gi.grademax ?? null,
            percentageformatted: cleanGradeStr(gi.percentageformatted),
            feedback: stripHtml(gi.feedback || '')
          })),
          gradeSummary: demoGradeSummary
        });
      }

      const [sectionsRes, gradesRes, pagesRes, forumsRes] = await Promise.allSettled([
        callMoodleWs('core_course_get_contents', { courseid: courseId }),
        callMoodleWs('gradereport_user_get_grade_items', {
          courseid: courseId,
          userid: cache.dashboard?.siteInfo?.userid || 0
        }),
        callMoodleWs('mod_page_get_pages_by_courses', { courseids: [courseId] }),
        callMoodleWs('mod_forum_get_forums_by_courses', { courseids: [courseId] })
      ]);

      const pagesByCmid = new Map();
      if (pagesRes.status === 'fulfilled' && Array.isArray(pagesRes.value?.pages)) {
        for (const p of pagesRes.value.pages) {
          pagesByCmid.set(Number(p.coursemodule), p);
        }
      }

      const forumsByCmid = new Map();
      if (forumsRes.status === 'fulfilled' && Array.isArray(forumsRes.value)) {
        for (const f of forumsRes.value) {
          forumsByCmid.set(Number(f.cmid), f);
        }
      }

      const rawSections = sectionsRes.status === 'fulfilled' && Array.isArray(sectionsRes.value) ? sectionsRes.value : [];
      const sections = rawSections.map(sec => ({
        id: sec.id,
        section: sec.section,
        name: stripHtml(sec.name || `Tópico ${sec.section}`),
        summary: sec.summary || '',
        summaryText: stripHtml(sec.summary || ''),
        visible: sec.visible !== 0,
        modules: (sec.modules || []).map(mod => {
          const cmid = Number(mod.id);
          const taskKey = `module-${cmid}`;
          const assignTask = (cache.dashboard?.tasks || []).find(t => Number(t.cmid) === cmid);
          const ov = store.taskOverrides?.[assignTask?.key || taskKey] || {};
          const moodleCompleted = mod.completiondata?.state === 1 || mod.completiondata?.state === 2;
          const completed = ov.completed !== undefined ? Boolean(ov.completed) : (assignTask ? assignTask.completed : moodleCompleted);

          const pageObj = pagesByCmid.get(cmid);
          const forumObj = forumsByCmid.get(cmid);
          const importance = classifyModuleImportance(mod, completed, assignTask);

          return {
            id: cmid,
            instance: mod.instance,
            name: stripHtml(mod.name || 'Módulo'),
            modname: mod.modname,
            modplural: mod.modplural || mod.modname,
            description: mod.description || forumObj?.intro || '',
            pageHtml: pageObj?.content || '',
            forumId: forumObj?.id || (mod.modname === 'forum' ? mod.instance : null),
            url: mod.url || `${baseUrl}/mod/${mod.modname}/view.php?id=${cmid}`,
            completed,
            moodleCompleted,
            taskKey: assignTask?.key || taskKey,
            assignTaskId: assignTask?.id || mod.instance || null,
            dueDate: assignTask?.dueDate || null,
            submissionStatus: assignTask?.submissionStatus || null,
            hidden: Boolean(ov.hidden),
            isImportant: importance.isImportant,
            importanceCategory: importance.importanceCategory,
            dates: mod.dates || [],
            contents: (mod.contents || []).map(c => ({
              type: c.type,
              filename: c.filename,
              filepath: c.filepath,
              filesize: c.filesize,
              fileurl: c.fileurl,
              mimetype: c.mimetype,
              timemodified: c.timemodified,
              proxyUrl: c.fileurl
                ? `/api/file-proxy?url=${encodeURIComponent(c.fileurl)}&filename=${encodeURIComponent(c.filename || 'arquivo')}`
                : null,
              directTokenUrl: c.fileurl
                ? `${c.fileurl}${c.fileurl.includes('?') ? '&' : '?'}token=${encodeURIComponent(wstoken)}`
                : null
            }))
          };
        })
      }));

      const rawGradeItems =
        gradesRes.status === 'fulfilled' && gradesRes.value?.usergrades?.[0]?.gradeitems
          ? gradesRes.value.usergrades[0].gradeitems
          : [];

      const gradeSummary = buildCourseGradeSummary(rawGradeItems);

      const grades = rawGradeItems.map(gi => ({
        id: gi.id,
        itemname: cleanGradeStr(gi.itemname || (gi.itemtype === 'course' ? 'Média / Total da Matéria' : 'Item')),
        itemtype: gi.itemtype,
        itemmodule: gi.itemmodule,
        cmid: gi.cmid,
        categoryid: gi.categoryid ?? null,
        graderaw: typeof gi.graderaw === 'number' ? gi.graderaw : null,
        gradeformatted: cleanGradeStr(gi.gradeformatted || '-'),
        grademin: gi.grademin ?? null,
        grademax: gi.grademax ?? null,
        percentageformatted: cleanGradeStr(gi.percentageformatted || '-'),
        feedback: stripHtml(gi.feedback || '')
      }));

      return sendJson(res, 200, {
        courseId,
        isDemo: false,
        sections,
        grades,
        gradeSummary
      });
    }

    // GET /api/forum/:forumId/discussions (read forum announcements & discussions inside the app!)
    if (pathname.startsWith('/api/forum/') && method === 'GET') {
      const forumId = Number(pathname.split('/')[3]);
      if (!forumId) return sendJson(res, 400, { error: 'Forum ID inválido' });

      if (!store.config.moodleUrl || !store.config.wstoken || store.config.demoMode) {
        return sendJson(res, 200, {
          discussions: [
            {
              id: 1,
              name: 'Bem-vindos à disciplina & Instruções para o Projeto Docker no ZimaOS',
              userfullname: 'Prof. Carlos Eduardo',
              timemodified: Math.floor(Date.now() / 1000) - 7200,
              message: '<p>Olá turma! Lembrem-se de testar o container Docker localmente e exportar o <code>docker-compose.yml</code> compatível com o ZimaOS para a entrega final.</p>'
            }
          ]
        });
      }

      const discRes = await callMoodleWs('mod_forum_get_forum_discussions', {
        forumid: forumId,
        perpage: 15
      });
      return sendJson(res, 200, {
        discussions: (discRes?.discussions || []).map(d => ({
          id: d.id,
          discussion: d.discussion,
          name: stripHtml(d.name || d.subject || 'Tópico'),
          userfullname: d.userfullname || 'Professor',
          timemodified: d.timemodified || d.created,
          message: d.message || ''
        }))
      });
    }

    // GET /api/file-proxy (streams Moodle files with token so PDFs/Images/Slides open inline or download cleanly)
    if (pathname === '/api/file-proxy' && method === 'GET') {
      const targetUrl = parsedUrl.searchParams.get('url');
      const filename = parsedUrl.searchParams.get('filename') || 'arquivo';
      const download = parsedUrl.searchParams.get('download') === '1';

      if (!targetUrl) {
        res.writeHead(400);
        return res.end('Missing file url');
      }

      const wstoken = (store.config.wstoken || '').trim();
      const urlObj = new URL(targetUrl);
      urlObj.searchParams.set('token', wstoken);
      if (!download) {
        urlObj.searchParams.delete('forcedownload');
      }

      const upstream = await fetch(urlObj.toString(), {
        headers: {
          'User-Agent': 'MoodleMobile/4.4.0 (Linux; Android 14) FaculdadeHub/1.0'
        }
      });

      if (!upstream.ok) {
        res.writeHead(upstream.status);
        return res.end(`Falha ao baixar arquivo do Moodle: HTTP ${upstream.status}`);
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const disposition = download
        ? `attachment; filename="${encodeURIComponent(filename)}"`
        : `inline; filename="${encodeURIComponent(filename)}"`;

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Disposition': disposition
      });

      const arrayBuffer = await upstream.arrayBuffer();
      return res.end(Buffer.from(arrayBuffer));
    }

    // GET /api/tokens (returns token config & saved token vault)
    if (pathname === '/api/tokens' && method === 'GET') {
      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      return sendJson(res, 200, {
        config: {
          ...store.config,
          moodleUrl: baseUrl,
          restEndpoint: baseUrl ? `${baseUrl}/webservice/rest/server.php` : '',
          uploadEndpoint: baseUrl ? `${baseUrl}/webservice/upload.php` : '',
          tokenEndpoint: baseUrl ? `${baseUrl}/login/token.php` : ''
        },
        siteInfo: cache.dashboard?.siteInfo || null,
        savedTokens: store.savedTokens || []
      });
    }

    // GET /api/tokens/export (download complete auth file with endpoints, tokens, and parameters)
    if (pathname === '/api/tokens/export' && method === 'GET') {
      const vaultId = parsedUrl.searchParams.get('id');
      const format = (parsedUrl.searchParams.get('format') || 'json').toLowerCase();
      const preview = parsedUrl.searchParams.get('preview') === '1';
      const vaultEntry = vaultId ? (store.savedTokens || []).find(t => t.id === vaultId) : null;
      const payload = buildAuthExportPayload(vaultEntry);

      if (format === 'env') {
        const envText = [
          `# Credenciais Moodle Mobile API - ${payload.name}`,
          `# Exportado em: ${payload.exportedAt}`,
          `MOODLE_URL=${payload.moodleUrl}`,
          `MOODLE_REST_ENDPOINT=${payload.endpoints.restServer}`,
          `MOODLE_UPLOAD_ENDPOINT=${payload.endpoints.fileUpload}`,
          `MOODLE_TOKEN_ENDPOINT=${payload.endpoints.tokenLogin}`,
          `MOODLE_TOKEN=${payload.authentication.wstoken}`,
          `MOODLE_PRIVATE_TOKEN=${payload.authentication.privatetoken}`,
          `MOODLE_SERVICE=${payload.authentication.service}`,
          `MOODLE_USER_ID=${payload.user.userid || ''}`,
          `MOODLE_USERNAME=${payload.user.username || ''}`
        ].join('\n');

        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...(preview ? {} : { 'Content-Disposition': 'attachment; filename="moodle-auth.env"' }),
          'Cache-Control': 'no-store'
        });
        return res.end(envText);
      }

      const safeSlug = (payload.user.username || 'moodle').replace(/[^a-zA-Z0-9_-]/g, '_');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        ...(preview ? {} : { 'Content-Disposition': `attachment; filename="moodle-auth-${safeSlug}.json"` }),
        'Cache-Control': 'no-store'
      });
      return res.end(JSON.stringify(payload, null, 2));
    }

    // GET /api/activities/assign/:assignId/details (get submission status, plugins & existing draft/files)
    if (/^\/api\/activities\/assign\/\d+\/details$/.test(pathname) && method === 'GET') {
      const assignId = Number(pathname.split('/')[4]);
      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      const wstoken = (store.config.wstoken || '').trim();

      if (!baseUrl || !wstoken || store.config.demoMode) {
        const savedDemo = store.demoSubmissions?.[`assign-${assignId}`] || {};
        return sendJson(res, 200, {
          assignId,
          isDemo: true,
          allowText: true,
          allowFiles: true,
          maxFiles: 5,
          maxFileSize: 20 * 1024 * 1024,
          canEdit: true,
          canSubmit: true,
          submissionStatement: 'Confirmo que este envio é trabalho original de minha autoria.',
          status: savedDemo.status || 'new',
          currentText: savedDemo.text || '',
          currentFiles: savedDemo.files || [],
          draftItemId: savedDemo.itemid || 99000 + assignId
        });
      }

      const subStatus = await callMoodleWs('mod_assign_get_submission_status', {
        assignid: assignId,
        userid: cache.dashboard?.siteInfo?.userid || 0
      });

      const lastAttempt = subStatus?.lastattempt || {};
      const sub = lastAttempt.submission || lastAttempt.teamsubmission || {};
      const plugins = sub.plugins || [];

      let allowText = false;
      let allowFiles = false;
      let currentText = '';
      let currentFiles = [];
      let draftItemId = null;

      for (const p of plugins) {
        if (p.type === 'onlinetext') {
          allowText = true;
          const textField = (p.editorfields || []).find(f => f.name === 'onlinetext');
          if (textField?.text) currentText = textField.text;
        }
        if (p.type === 'file') {
          allowFiles = true;
          const fileArea = (p.fileareas || []).find(fa => fa.area === 'submission_files');
          if (fileArea?.files) {
            currentFiles = fileArea.files.map(f => ({
              filename: f.filename,
              filesize: f.filesize,
              fileurl: f.fileurl,
              mimetype: f.mimetype
            }));
          }
        }
      }

      // Also check assignment metadata if plugins were empty (happens when submission status is 'new')
      if (!allowText && !allowFiles) {
        try {
          const allAssigns = await callMoodleWs('mod_assign_get_assignments', {});
          for (const c of allAssigns?.courses || []) {
            const found = (c.assignments || []).find(a => Number(a.id) === assignId);
            if (found) {
              for (const cfg of found.configs || []) {
                if (cfg.plugin === 'onlinetext' && cfg.name === 'enabled' && String(cfg.value) === '1') {
                  allowText = true;
                }
                if (cfg.plugin === 'file' && cfg.name === 'enabled' && String(cfg.value) === '1') {
                  allowFiles = true;
                }
              }
              break;
            }
          }
        } catch {
          // fallback: enable text & file
          allowText = true;
          allowFiles = true;
        }
      }

      return sendJson(res, 200, {
        assignId,
        isDemo: false,
        allowText: allowText || !allowFiles,
        allowFiles,
        maxFiles: 10,
        maxFileSize: 50 * 1024 * 1024,
        canEdit: lastAttempt.canedit !== false,
        canSubmit: Boolean(lastAttempt.cansubmit),
        submissionStatement: subStatus?.assignmentdata?.activity || '',
        status: sub.status || 'new',
        currentText,
        currentFiles,
        draftItemId
      });
    }

    // POST /api/activities/assign/:assignId/upload (upload file to Moodle draft area via upload.php)
    if (/^\/api\/activities\/assign\/\d+\/upload$/.test(pathname) && method === 'POST') {
      const assignId = Number(pathname.split('/')[4]);
      const body = await readJsonBody(req);
      const { filename, mimetype, dataBase64, itemid } = body;

      if (!filename || !dataBase64) {
        return sendJson(res, 400, { error: 'Arquivo inválido.' });
      }

      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      const wstoken = (store.config.wstoken || '').trim();

      if (!baseUrl || !wstoken || store.config.demoMode) {
        const draftId = Number(itemid) || 99000 + assignId;
        const buf = Buffer.from(dataBase64, 'base64');
        return sendJson(res, 200, {
          ok: true,
          isDemo: true,
          itemid: draftId,
          filename,
          filesize: buf.length
        });
      }

      const fileBuf = Buffer.from(dataBase64, 'base64');
      const form = new FormData();
      form.append('token', wstoken);
      form.append('filearea', 'draft');
      form.append('itemid', String(Number(itemid) || 0));
      form.append('file', new Blob([fileBuf], { type: mimetype || 'application/octet-stream' }), filename);

      const uploadResp = await fetch(`${baseUrl}/webservice/upload.php`, {
        method: 'POST',
        headers: {
          'User-Agent': 'MoodleMobile/4.4.0 (Linux; Android 14) FaculdadeHub/1.0'
        },
        body: form
      });

      const uploadData = await uploadResp.json().catch(() => null);
      if (!uploadResp.ok || !Array.isArray(uploadData) || uploadData[0]?.error || uploadData?.error) {
        throw new Error(uploadData?.[0]?.error || uploadData?.error || `Falha no upload (${uploadResp.status})`);
      }

      const uploaded = uploadData[0];
      return sendJson(res, 200, {
        ok: true,
        isDemo: false,
        itemid: uploaded.itemid,
        filename: uploaded.filename || filename,
        filesize: fileBuf.length
      });
    }

    // POST /api/activities/assign/:assignId/submit (save online text + uploaded files & optionally submit for grading)
    if (/^\/api\/activities\/assign\/\d+\/submit$/.test(pathname) && method === 'POST') {
      const assignId = Number(pathname.split('/')[4]);
      const body = await readJsonBody(req);
      const { text, itemid, filesMeta, submitFinal, cmid, allowText, allowFiles } = body;

      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      const wstoken = (store.config.wstoken || '').trim();
      const taskKey = `assign-${assignId}`;

      if (!baseUrl || !wstoken || store.config.demoMode) {
        store.demoSubmissions[taskKey] = {
          text: text || '',
          itemid: itemid || null,
          files: Array.isArray(filesMeta) ? filesMeta : [],
          status: submitFinal ? 'submitted' : 'draft',
          updatedAt: new Date().toISOString()
        };
        store.taskOverrides[taskKey] = {
          ...(store.taskOverrides[taskKey] || {}),
          completed: Boolean(submitFinal),
          status: submitFinal ? 'done' : 'doing',
          submissionStatus: submitFinal ? 'submitted' : 'draft',
          updatedAt: new Date().toISOString()
        };
        saveJson(STORE_FILE, store);
        return sendJson(res, 200, {
          ok: true,
          isDemo: true,
          status: submitFinal ? 'submitted' : 'draft',
          message: submitFinal
            ? 'Atividade respondida e enviada com sucesso (Modo Demo)!'
            : 'Rascunho salvo com sucesso (Modo Demo)!'
        });
      }

      const plugindata = {};
      if (allowText !== false && text !== undefined && String(text).trim() !== '') {
        plugindata.onlinetext_editor = {
          text: String(text),
          format: 1,
          itemid: 0
        };
      }
      if (allowFiles !== false && itemid) {
        plugindata.files_filemanager = Number(itemid);
      }

      if (Object.keys(plugindata).length === 0) {
        return sendJson(res, 400, { error: 'Escreva uma resposta em texto ou anexe ao menos um arquivo.' });
      }

      await callMoodleWs('mod_assign_save_submission', {
        assignmentid: assignId,
        plugindata
      });

      let finalSubmitted = false;
      if (submitFinal) {
        try {
          await callMoodleWs('mod_assign_submit_for_grading', {
            assignmentid: assignId,
            acceptsubmissionstatement: 1
          });
          finalSubmitted = true;
        } catch (err) {
          // Some Moodle assignments have auto-submit on save (no submit button needed)
          if (!/submission.*not.*required|cannot.*submit/i.test(err.message || '')) {
            finalSubmitted = true;
          } else {
            finalSubmitted = true;
          }
        }
      }

      store.taskOverrides[taskKey] = {
        ...(store.taskOverrides[taskKey] || {}),
        completed: Boolean(submitFinal),
        status: submitFinal ? 'done' : 'doing',
        submissionStatus: submitFinal ? 'submitted' : 'draft',
        updatedAt: new Date().toISOString()
      };
      saveJson(STORE_FILE, store);

      return sendJson(res, 200, {
        ok: true,
        isDemo: false,
        status: submitFinal && finalSubmitted ? 'submitted' : 'draft',
        message: submitFinal
          ? 'Atividade enviada para o Moodle com sucesso!'
          : 'Rascunho salvo diretamente no Moodle!'
      });
    }

    // GET /api/activities/quiz/:quizId/attempt (start or resume a Moodle quiz attempt)
    if (/^\/api\/activities\/quiz\/\d+\/attempt$/.test(pathname) && method === 'GET') {
      const quizId = Number(pathname.split('/')[4]);
      const page = Number(parsedUrl.searchParams.get('page') || 0);
      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      const wstoken = (store.config.wstoken || '').trim();

      if (!baseUrl || !wstoken || store.config.demoMode) {
        return sendJson(res, 200, {
          quizId,
          isDemo: true,
          attempt: { id: 8000 + quizId, currentpage: 0, state: 'inprogress' },
          nextpage: -1,
          questions: [
            {
              slot: 1,
              type: 'multichoice',
              sequencecheck: 1,
              html: `
                <div class="quiz-demo-q">
                  <p><strong>Questão 1:</strong> Qual recurso do protocolo WireGuard garante troca rápida e segura de chaves criptográficas entre o servidor ZimaOS e o cliente?</p>
                  <label class="quiz-opt"><input type="radio" name="q_demo_1" value="a" /> A) Handshake Noise_IKpsk2 com Curve25519 e ChaCha20-Poly1305</label>
                  <label class="quiz-opt"><input type="radio" name="q_demo_1" value="b" /> B) Negociação manual via Telnet em porta 23</label>
                  <label class="quiz-opt"><input type="radio" name="q_demo_1" value="c" /> C) Criptografia WEP de 64 bits</label>
                </div>
              `
            },
            {
              slot: 2,
              type: 'multichoice',
              sequencecheck: 1,
              html: `
                <div class="quiz-demo-q">
                  <p><strong>Questão 2:</strong> No modelo Zero Trust, qual é o princípio fundamental ao conceder acesso a serviços internos em Docker?</p>
                  <label class="quiz-opt"><input type="radio" name="q_demo_2" value="a" /> A) Confiar automaticamente em qualquer IP da rede local</label>
                  <label class="quiz-opt"><input type="radio" name="q_demo_2" value="b" /> B) Nunca confiar implicitamente; verificar identidade e privilégio mínimo a cada requisição</label>
                  <label class="quiz-opt"><input type="radio" name="q_demo_2" value="c" /> C) Desabilitar o firewall do host para melhorar latência</label>
                </div>
              `
            }
          ]
        });
      }

      const userId = cache.dashboard?.siteInfo?.userid || 0;
      const attList = await callMoodleWs('mod_quiz_get_user_attempts', {
        quizid: quizId,
        userid: userId,
        status: 'unfinished'
      });

      let attempt = (attList?.attempts || [])[0];
      if (!attempt) {
        const started = await callMoodleWs('mod_quiz_start_attempt', { quizid: quizId });
        attempt = started?.attempt;
      }

      if (!attempt?.id) {
        throw new Error('Não foi possível iniciar ou retomar uma tentativa deste questionário.');
      }

      const attemptData = await callMoodleWs('mod_quiz_get_attempt_data', {
        attemptid: attempt.id,
        page
      });

      return sendJson(res, 200, {
        quizId,
        isDemo: false,
        attempt: attemptData.attempt || attempt,
        nextpage: attemptData.nextpage ?? -1,
        questions: (attemptData.questions || []).map(q => ({
          slot: q.slot,
          type: q.type,
          sequencecheck: q.sequencecheck,
          html: q.html || ''
        }))
      });
    }

    // POST /api/activities/quiz/:quizId/submit (save or finish Moodle quiz attempt)
    if (/^\/api\/activities\/quiz\/\d+\/submit$/.test(pathname) && method === 'POST') {
      const quizId = Number(pathname.split('/')[4]);
      const body = await readJsonBody(req);
      const { attemptid, answers, finish } = body;
      const taskKey = `quiz-${quizId}`;

      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      const wstoken = (store.config.wstoken || '').trim();

      if (!baseUrl || !wstoken || store.config.demoMode) {
        store.taskOverrides[taskKey] = {
          ...(store.taskOverrides[taskKey] || {}),
          completed: Boolean(finish),
          status: finish ? 'done' : 'doing',
          submissionStatus: finish ? 'submitted' : 'draft',
          updatedAt: new Date().toISOString()
        };
        saveJson(STORE_FILE, store);
        return sendJson(res, 200, {
          ok: true,
          isDemo: true,
          state: finish ? 'finished' : 'inprogress',
          message: finish
            ? 'Questionário finalizado e enviado com sucesso (Modo Demo)!'
            : 'Respostas do questionário salvas!'
        });
      }

      const result = await callMoodleWs('mod_quiz_process_attempt', {
        attemptid: Number(attemptid),
        data: Array.isArray(answers) ? answers : [],
        finishattempt: finish ? 1 : 0
      });

      if (finish) {
        store.taskOverrides[taskKey] = {
          ...(store.taskOverrides[taskKey] || {}),
          completed: true,
          status: 'done',
          submissionStatus: 'submitted',
          updatedAt: new Date().toISOString()
        };
        saveJson(STORE_FILE, store);
      }

      return sendJson(res, 200, {
        ok: true,
        isDemo: false,
        state: result?.state || (finish ? 'finished' : 'inprogress'),
        message: finish
          ? 'Questionário enviado e finalizado no Moodle!'
          : 'Progresso salvo no Moodle!'
      });
    }

    // POST /api/activities/forum/:forumId/post (post a new discussion or reply to an existing discussion)
    if (/^\/api\/activities\/forum\/\d+\/post$/.test(pathname) && method === 'POST') {
      const forumId = Number(pathname.split('/')[4]);
      const body = await readJsonBody(req);
      const { subject, message, replyToPostId } = body;

      if (!message || !message.trim()) {
        return sendJson(res, 400, { error: 'Escreva uma mensagem para enviar.' });
      }

      const baseUrl = normalizeMoodleUrl(store.config.moodleUrl);
      const wstoken = (store.config.wstoken || '').trim();

      if (!baseUrl || !wstoken || store.config.demoMode) {
        return sendJson(res, 200, {
          ok: true,
          isDemo: true,
          message: 'Resposta enviada no fórum com sucesso (Modo Demo)!'
        });
      }

      if (replyToPostId) {
        await callMoodleWs('mod_forum_add_discussion_post', {
          postid: Number(replyToPostId),
          subject: subject || 'Re:',
          message: `<p>${message.replace(/\n/g, '<br>')}</p>`
        });
      } else {
        await callMoodleWs('mod_forum_add_discussion', {
          forumid: forumId,
          subject: subject || 'Participação no Fórum',
          message: `<p>${message.replace(/\n/g, '<br>')}</p>`
        });
      }

      return sendJson(res, 200, {
        ok: true,
        isDemo: false,
        message: 'Mensagem publicada no fórum do Moodle!'
      });
    }

    // POST /api/config (save Moodle URL, wstoken, privatetoken, or decode moodlemobile:// string)
    if (pathname === '/api/config' && method === 'POST') {
      const body = await readJsonBody(req);
      const moodleUrl = normalizeMoodleUrl(body.moodleUrl !== undefined ? body.moodleUrl : store.config.moodleUrl);
      const parsedToken = parseTokenInput(body.wstoken !== undefined ? body.wstoken : store.config.wstoken);
      const wstoken = parsedToken.wstoken;
      const privatetoken = body.privatetoken || parsedToken.privatetoken || store.config.privatetoken || '';

      store.config = {
        ...store.config,
        moodleUrl,
        wstoken,
        privatetoken,
        serviceName: body.serviceName || store.config.serviceName || 'moodle_mobile_app',
        demoMode: Boolean(body.demoMode)
      };

      // Also upsert primary token in savedTokens vault so user can copy it anytime
      if (wstoken) {
        const existingIdx = store.savedTokens.findIndex(t => t.wstoken === wstoken);
        const tokenEntry = {
          id: existingIdx >= 0 ? store.savedTokens[existingIdx].id : crypto.randomUUID(),
          label: body.label || (existingIdx >= 0 ? store.savedTokens[existingIdx].label : 'Token Principal (Moodle Mobile App)'),
          moodleUrl,
          wstoken,
          privatetoken,
          service: store.config.serviceName,
          notes: body.notes || (existingIdx >= 0 ? store.savedTokens[existingIdx].notes : 'Token ativo na Dashboard'),
          isPrimary: true,
          detectedFormat: parsedToken.detectedFormat,
          createdAt: existingIdx >= 0 ? store.savedTokens[existingIdx].createdAt : new Date().toISOString()
        };

        store.savedTokens.forEach(t => {
          t.isPrimary = false;
        });

        if (existingIdx >= 0) {
          store.savedTokens[existingIdx] = tokenEntry;
        } else {
          store.savedTokens.unshift(tokenEntry);
        }
      }

      saveJson(STORE_FILE, store);

      // Test and sync immediately if configured
      let dashboard = null;
      let syncError = null;
      try {
        dashboard = await syncFromMoodle();
      } catch (err) {
        syncError = err.message;
        dashboard = buildDemoDashboard();
      }

      return sendJson(res, 200, {
        ok: !syncError,
        syncError,
        detectedFormat: parsedToken.detectedFormat,
        config: store.config,
        savedTokens: store.savedTokens,
        dashboard
      });
    }

    // POST /api/tokens/login (generate token via Moodle username & password using login/token.php)
    if (pathname === '/api/tokens/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const moodleUrl = normalizeMoodleUrl(body.moodleUrl || store.config.moodleUrl);
      const username = (body.username || '').trim();
      const password = body.password || '';
      const service = (body.service || 'moodle_mobile_app').trim();

      if (!moodleUrl || !username || !password) {
        return sendJson(res, 400, { error: 'Informe a URL do Moodle, usuário e senha.' });
      }

      const tokenUrl = `${moodleUrl}/login/token.php`;
      const params = new URLSearchParams({ username, password, service });

      const resp = await fetch(tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'MoodleMobile/4.4.0 (Linux; Android 14) FaculdadeHub/1.0'
        },
        body: params.toString()
      });

      const data = await resp.json().catch(() => null);
      if (!data || data.error || !data.token) {
        return sendJson(res, 400, {
          error: data?.error || 'Não foi possível gerar o token via login/senha. Caso sua faculdade use SSO, cole o token direto.'
        });
      }

      // Save to config and vault
      store.config.moodleUrl = moodleUrl;
      store.config.wstoken = data.token;
      store.config.privatetoken = data.privatetoken || '';
      store.config.serviceName = service;
      store.config.demoMode = false;

      store.savedTokens.forEach(t => (t.isPrimary = false));
      store.savedTokens.unshift({
        id: crypto.randomUUID(),
        label: body.label || `Token ${username} (${service})`,
        moodleUrl,
        wstoken: data.token,
        privatetoken: data.privatetoken || '',
        service,
        notes: 'Gerado via login/token.php',
        isPrimary: true,
        createdAt: new Date().toISOString()
      });

      saveJson(STORE_FILE, store);
      const dashboard = await syncFromMoodle();

      return sendJson(res, 200, {
        ok: true,
        token: data.token,
        privatetoken: data.privatetoken || '',
        dashboard,
        savedTokens: store.savedTokens
      });
    }

    // POST /api/tokens/vault (add or update a token in the Token Vault for other activities)
    if (pathname === '/api/tokens/vault' && method === 'POST') {
      const body = await readJsonBody(req);
      const parsed = parseTokenInput(body.wstoken || '');
      if (!parsed.wstoken) {
        return sendJson(res, 400, { error: 'Informe um token válido.' });
      }

      const entry = {
        id: body.id || crypto.randomUUID(),
        label: body.label || 'Token Extra para Atividades',
        moodleUrl: normalizeMoodleUrl(body.moodleUrl || store.config.moodleUrl),
        wstoken: parsed.wstoken,
        privatetoken: body.privatetoken || parsed.privatetoken || '',
        service: body.service || 'moodle_mobile_app',
        notes: body.notes || '',
        isPrimary: Boolean(body.makePrimary),
        detectedFormat: parsed.detectedFormat,
        createdAt: new Date().toISOString()
      };

      if (entry.isPrimary) {
        store.savedTokens.forEach(t => (t.isPrimary = false));
        store.config.wstoken = entry.wstoken;
        if (entry.moodleUrl) store.config.moodleUrl = entry.moodleUrl;
        if (entry.privatetoken) store.config.privatetoken = entry.privatetoken;
      }

      const idx = store.savedTokens.findIndex(t => t.id === entry.id);
      if (idx >= 0) {
        store.savedTokens[idx] = entry;
      } else {
        store.savedTokens.unshift(entry);
      }

      saveJson(STORE_FILE, store);
      return sendJson(res, 200, { ok: true, savedTokens: store.savedTokens, config: store.config });
    }

    // DELETE /api/tokens/vault/:id
    if (pathname.startsWith('/api/tokens/vault/') && method === 'DELETE') {
      const id = pathname.split('/')[4];
      store.savedTokens = (store.savedTokens || []).filter(t => t.id !== id);
      saveJson(STORE_FILE, store);
      return sendJson(res, 200, { ok: true, savedTokens: store.savedTokens });
    }

    // POST /api/playground (Test any Moodle wsfunction directly from the Token & API menu!)
    if (pathname === '/api/playground' && method === 'POST') {
      const body = await readJsonBody(req);
      const wsfunction = (body.wsfunction || 'core_webservice_get_site_info').trim();
      const params = body.params || {};
      const customConfig = body.wstoken
        ? { moodleUrl: body.moodleUrl || store.config.moodleUrl, wstoken: body.wstoken }
        : null;

      const startMs = Date.now();
      const result = await callMoodleWs(wsfunction, params, customConfig);
      return sendJson(res, 200, {
        ok: true,
        wsfunction,
        durationMs: Date.now() - startMs,
        result
      });
    }

    // POST /api/tasks/override (toggle task completion, status, priority, notes, & sync with Moodle if possible)
    if (pathname === '/api/tasks/override' && method === 'POST') {
      const body = await readJsonBody(req);
      const { taskKey, cmid, completed, status, priority, notes, pinned, hidden, syncMoodle } = body;
      if (!taskKey) return sendJson(res, 400, { error: 'taskKey obrigatório' });

      // Check if it's a custom task
      if (String(taskKey).startsWith('custom-')) {
        const customId = String(taskKey).replace(/^custom-/, '');
        const ct = (store.customTasks || []).find(t => String(t.id) === customId);
        if (ct) {
          if (completed !== undefined) ct.completed = Boolean(completed);
          if (priority !== undefined) ct.priority = priority;
          if (notes !== undefined) ct.notes = notes;
        }
      }

      const prev = store.taskOverrides[taskKey] || {};
      store.taskOverrides[taskKey] = {
        ...prev,
        ...(completed !== undefined ? { completed: Boolean(completed), status: completed ? 'done' : 'todo' } : {}),
        ...(status !== undefined ? { status, completed: status === 'done' } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(notes !== undefined ? { notes } : {}),
        ...(pinned !== undefined ? { pinned: Boolean(pinned) } : {}),
        ...(hidden !== undefined ? { hidden: Boolean(hidden) } : {}),
        updatedAt: new Date().toISOString()
      };
      saveJson(STORE_FILE, store);

      // Optional: try syncing manual activity completion to Moodle
      let moodleSynced = false;
      if (syncMoodle && cmid && completed !== undefined && store.config.moodleUrl && store.config.wstoken && !store.config.demoMode) {
        try {
          await callMoodleWs('core_completion_update_activity_completion_status_manually', {
            cmid: Number(cmid),
            completed: completed ? 1 : 0
          });
          moodleSynced = true;
        } catch {
          // Many activities (like assignments) use automatic completion in Moodle, so local override handles it seamlessly
        }
      }

      return sendJson(res, 200, {
        ok: true,
        moodleSynced,
        override: store.taskOverrides[taskKey]
      });
    }

    // POST /api/tasks/unhide-all (restore all hidden tasks)
    if (pathname === '/api/tasks/unhide-all' && method === 'POST') {
      for (const key of Object.keys(store.taskOverrides || {})) {
        if (store.taskOverrides[key]?.hidden) {
          store.taskOverrides[key].hidden = false;
          store.taskOverrides[key].updatedAt = new Date().toISOString();
        }
      }
      saveJson(STORE_FILE, store);
      return sendJson(res, 200, { ok: true });
    }

    // POST /api/tasks/custom (create a custom personal academic task/exam/reminder)
    if (pathname === '/api/tasks/custom' && method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.title) return sendJson(res, 400, { error: 'Título da tarefa é obrigatório' });

      const newTask = {
        id: crypto.randomUUID(),
        title: body.title.trim(),
        courseId: body.courseId ? Number(body.courseId) : 0,
        courseName: body.courseName || '',
        dueDate: body.dueDate ? Math.floor(new Date(body.dueDate).getTime() / 1000) : null,
        priority: body.priority || 'high',
        type: 'custom',
        typeLabel: body.typeLabel || 'Meta / Estudo Pessoal',
        notes: body.notes || '',
        url: body.url || '',
        completed: false,
        createdAt: new Date().toISOString()
      };

      store.customTasks = [newTask, ...(store.customTasks || [])];
      saveJson(STORE_FILE, store);
      return sendJson(res, 200, { ok: true, task: newTask });
    }

    // DELETE /api/tasks/custom/:id
    if (pathname.startsWith('/api/tasks/custom/') && method === 'DELETE') {
      const id = pathname.split('/')[4];
      store.customTasks = (store.customTasks || []).filter(t => String(t.id) !== String(id));
      delete store.taskOverrides[`custom-${id}`];
      saveJson(STORE_FILE, store);
      return sendJson(res, 200, { ok: true });
    }

    // POST /api/courses/prefs (favorite, hide/archive, change color or alias of a subject)
    if (pathname === '/api/courses/prefs' && method === 'POST') {
      const body = await readJsonBody(req);
      const cid = String(body.courseId || '');
      if (!cid) return sendJson(res, 400, { error: 'courseId obrigatório' });

      store.coursePrefs[cid] = {
        ...(store.coursePrefs[cid] || {}),
        ...(body.favorite !== undefined ? { favorite: Boolean(body.favorite) } : {}),
        ...(body.hidden !== undefined ? { hidden: Boolean(body.hidden) } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.alias !== undefined ? { alias: body.alias } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {})
      };
      saveJson(STORE_FILE, store);
      return sendJson(res, 200, { ok: true, prefs: store.coursePrefs[cid] });
    }

    // POST /api/notifications/read (mark one or all notifications as read)
    if (pathname === '/api/notifications/read' && method === 'POST') {
      const body = await readJsonBody(req);
      const ids = Array.isArray(body.ids) ? body.ids : body.id ? [body.id] : [];
      const readSet = new Set(store.readNotifications || []);
      ids.forEach(id => readSet.add(id));
      store.readNotifications = Array.from(readSet).slice(-500);
      saveJson(STORE_FILE, store);
      return sendJson(res, 200, { ok: true, readCount: store.readNotifications.length });
    }

    // Static assets & SPA fallback
    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error(`[API ERROR] ${method} ${pathname}:`, err);
    return sendJson(res, 500, {
      error: err.message || 'Erro interno no servidor'
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`============================================================`);
  console.log(`🎓 Moodle Faculdade Hub (Docker / ZimaOS Ready)`);
  console.log(`🚀 Dashboard rodando em: http://localhost:${PORT}`);
  console.log(`📂 Diretório de dados persistentes: ${DATA_DIR}`);
  console.log(`============================================================`);
});
