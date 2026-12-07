// oU1TS Question Bank — Application Logic
// Combines OurDIU discovery UI, UIUQB file explorer/reader/ZIP, Central Supabase Auth, and Google Sheets/Forms Bridge.

const DEMO_QUESTIONS = [
  {
    id: 'DEMO-1',
    timestamp: '2026-11-28T10:00:00Z',
    uploaderName: 'oU1TS Archive',
    uploaderStudentId: '04324100001',
    questionType: 'Final',
    department: 'CSE',
    semester: 'Summer 26',
    batch: '55',
    courseCode: 'CSE 2213',
    courseTitle: 'Discrete Mathematics',
    section: 'N/A',
    customDetails: 'Complete 4-page final exam paper',
    driveFileId: '',
    driveViewUrl: '',
    fileSize: '1.8 MB',
    status: 'Verified',
    source: 'LegacyDrive',
    views: 142
  },
  {
    id: 'DEMO-2',
    timestamp: '2026-11-25T14:20:00Z',
    uploaderName: 'oU1TS Archive',
    uploaderStudentId: '04324100002',
    questionType: 'Mid',
    department: 'CSE',
    semester: 'Summer 26',
    batch: '55',
    courseCode: 'CSE 2213',
    courseTitle: 'Discrete Mathematics',
    section: 'N/A',
    customDetails: 'Midterm set A',
    driveFileId: '',
    driveViewUrl: '',
    fileSize: '1.2 MB',
    status: 'Verified',
    source: 'LegacyDrive',
    views: 98
  },
  {
    id: 'DEMO-3',
    timestamp: '2026-12-01T09:15:00Z',
    uploaderName: 'Rahim Uddin',
    uploaderStudentId: '04324100051',
    questionType: 'Quiz',
    department: 'CSE',
    semester: 'Fall 26',
    batch: '56',
    courseCode: 'CSE 2115',
    courseTitle: 'Data Structures and Algorithms',
    section: 'Section A',
    customDetails: 'Quiz 2 on Trees & Graphs',
    driveFileId: '',
    driveViewUrl: '',
    fileSize: '850 KB',
    status: 'Unverified',
    source: 'FormUpload',
    views: 34
  },
  {
    id: 'DEMO-4',
    timestamp: '2026-10-18T11:30:00Z',
    uploaderName: 'oU1TS Archive',
    uploaderStudentId: '04324100003',
    questionType: 'Final',
    department: 'EEE',
    semester: 'Spring 26',
    batch: '54',
    courseCode: 'EEE 2101',
    courseTitle: 'Signals and Systems',
    section: 'N/A',
    customDetails: '',
    driveFileId: '',
    driveViewUrl: '',
    fileSize: '2.4 MB',
    status: 'Verified',
    source: 'LegacyDrive',
    views: 115
  },
  {
    id: 'DEMO-5',
    timestamp: '2026-11-10T16:00:00Z',
    uploaderName: 'Nadia Islam',
    uploaderStudentId: '04324100088',
    questionType: 'Lab',
    department: 'EEE',
    semester: 'Summer 26',
    batch: '56',
    courseCode: 'EEE 2102',
    courseTitle: 'Digital Logic Design Lab',
    section: '2B',
    customDetails: 'Lab final task sheet',
    driveFileId: '',
    driveViewUrl: '',
    fileSize: '960 KB',
    status: 'Verified',
    source: 'FormUpload',
    views: 67
  },
  {
    id: 'DEMO-6',
    timestamp: '2026-12-03T12:00:00Z',
    uploaderName: 'Tanvir Hasan',
    uploaderStudentId: '04324100099',
    questionType: 'Mid',
    department: 'BBA',
    semester: 'Fall 26',
    batch: '57',
    courseCode: 'BBA 1104',
    courseTitle: 'Principles of Microeconomics',
    section: 'N/A',
    customDetails: 'Morning slot paper',
    driveFileId: '',
    driveViewUrl: '',
    fileSize: '1.1 MB',
    status: 'Unverified',
    source: 'FormUpload',
    views: 21
  }
];

let questionsDB = [];
let supabaseClient = null;
let currentUser = null;
let currentSession = null;
let currentTheme = localStorage.getItem('theme') || 'dark';
let myCourses = JSON.parse(localStorage.getItem('ou1ts_my_courses') || '[]');
let explorerPath = { dept: null, courseKey: null, type: null };
let openedDocs = [];
let activeDocId = null;

// ==========================================
// 1. Bootstrap & Environment Initialization
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  applyTheme(currentTheme);
  setupEventListeners();
  window.addEventListener('hashchange', handleRouting);

  await loadEnvConfig();
  await initSupabaseAuth();
  await loadQuestionsCatalog();

  handleRouting();
  renderAllViews();
  initWipModal();
});

function loadEnvConfig() {
  return new Promise((resolve) => {
    if (window.__ENV) return resolve();
    const script = document.createElement('script');
    script.src = 'env-config.js';
    script.onload = () => resolve();
    script.onerror = () => {
      window.__ENV = window.__ENV || {};
      resolve();
    };
    document.head.appendChild(script);
  });
}

function loadSupabaseScript() {
  return new Promise((resolve) => {
    if (window.supabase && window.supabase.createClient) return resolve();
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
}

function isSupabaseConfigured() {
  return Boolean(
    window.__ENV &&
    window.__ENV.SUPABASE_URL &&
    window.__ENV.SUPABASE_ANON_KEY &&
    !window.__ENV.SUPABASE_URL.includes('your-')
  );
}

// ==========================================
// 2. Central Supabase Auth (ou1ts.github.io Pattern)
// ==========================================
async function initSupabaseAuth() {
  if (!isSupabaseConfigured()) {
    updateAuthUI(null);
    return;
  }

  await loadSupabaseScript();
  if (!window.supabase) return;

  supabaseClient = window.supabase.createClient(
    window.__ENV.SUPABASE_URL,
    window.__ENV.SUPABASE_ANON_KEY
  );

  // PKCE OAuth Code Exchange
  const params = new URLSearchParams(window.location.search);
  const authCode = params.get('code');
  if (authCode) {
    try {
      await supabaseClient.auth.exchangeCodeForSession(authCode);
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
    } catch (err) {
      console.error('OAuth PKCE exchange failed:', err);
    }
  }

  // Synchronous listener + deferred async sync to avoid Supabase v2 deadlocks
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    currentSession = session || null;
    setTimeout(() => syncUserProfile(session), 0);
  });

  const { data } = await supabaseClient.auth.getSession();
  currentSession = data?.session || null;
  await syncUserProfile(currentSession);
}

async function syncUserProfile(session) {
  if (!session || !session.user) {
    currentUser = null;
    updateAuthUI(null);
    return;
  }

  const user = session.user;
  const meta = user.user_metadata || {};
  let profile = null;

  try {
    const { data } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();
    if (data) profile = data;

    // Register 'qbank' project tag if missing
    if (profile && (!profile.project_tags || !profile.project_tags.includes('qbank'))) {
      await supabaseClient.rpc('add_project_tag', { tag: 'qbank' });
    }
  } catch (err) {
    console.warn('Profile sync warning:', err);
  }

  currentUser = {
    id: user.id,
    email: user.email,
    full_name: (profile && profile.full_name) || meta.full_name || meta.name || user.email,
    student_id: (profile && profile.student_id) || meta.student_id || '—',
    department: (profile && profile.department) || meta.department || '—',
    batch: (profile && profile.batch) || '—',
    project_tags: (profile && profile.project_tags) || ['root']
  };

  updateAuthUI(currentUser);
}

function isModeratorUser() {
  if (!currentUser) return false;
  const tags = currentUser.project_tags || [];
  return tags.includes('qbank_mod') || tags.includes('admin');
}

function updateAuthUI(user) {
  const navAuthLink = document.getElementById('navAuthLink');
  const mobileAuthLink = document.getElementById('mobileAuthLink');
  const modNav = document.getElementById('nav-moderate-link');
  const modMobile = document.getElementById('mobile-moderate-link');
  const authCard = document.getElementById('auth-card');
  const profileCard = document.getElementById('profile-card');

  const isMod = isModeratorUser();
  if (modNav) modNav.style.display = isMod ? 'inline-flex' : 'none';
  if (modMobile) modMobile.style.display = isMod ? 'flex' : 'none';

  if (user) {
    if (navAuthLink) navAuthLink.textContent = 'Profile';
    if (mobileAuthLink) mobileAuthLink.innerHTML = '<i class="fa-solid fa-user"></i> Profile';
    if (authCard) authCard.style.display = 'none';
    if (profileCard) {
      profileCard.style.display = 'block';
      document.getElementById('profile-name').textContent = user.full_name;
      document.getElementById('profile-email').textContent = user.email;
      document.getElementById('profile-student-id').textContent = user.student_id;
      document.getElementById('profile-dept').textContent = user.department;
      document.getElementById('profile-batch').textContent = user.batch;
      document.getElementById('profile-role').textContent = isMod ? 'Moderator' : 'Contributor';
    }
  } else {
    if (navAuthLink) navAuthLink.textContent = 'Log in';
    if (mobileAuthLink) mobileAuthLink.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Log in';
    if (authCard) authCard.style.display = 'block';
    if (profileCard) profileCard.style.display = 'none';
  }
}

// ==========================================
// 3. Google Sheets Catalog Loader (+ Demo Fallback)
// ==========================================
async function loadQuestionsCatalog() {
  const env = window.__ENV || {};

  // Path A: Google Sheets API v4 (fastest read)
  if (env.GSHEET_ID && env.GSHEET_API_KEY) {
    try {
      const range = encodeURIComponent(env.GSHEET_RANGE || 'Form Responses 1!A2:T');
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${env.GSHEET_ID}/values/${range}?key=${env.GSHEET_API_KEY}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        questionsDB = parseSheetRows(json.values || []);
        return;
      }
    } catch (err) {
      console.warn('Sheets API fetch failed, trying bridge fallback:', err);
    }
  }

  // Path B: Apps Script Bridge ?action=catalog
  if (env.UPLOAD_API_URL) {
    try {
      const res = await fetch(`${env.UPLOAD_API_URL}?action=catalog`);
      if (res.ok) {
        const json = await res.json();
        if (json.ok && Array.isArray(json.values)) {
          questionsDB = parseSheetRows(json.values.slice(1));
          return;
        }
      }
    } catch (err) {
      console.warn('Apps Script catalog fallback failed:', err);
    }
  }

  // Path C: Offline / Local Demo Dataset
  questionsDB = [...DEMO_QUESTIONS];
}

function parseSheetRows(rows) {
  return rows
    .filter(r => r && r.length >= 11 && String(r[16] || '').toLowerCase() !== 'rejected')
    .map((r, idx) => ({
      id: r[1] || `ROW-${idx + 2}`,
      timestamp: r[0] || '',
      uploaderName: r[2] || 'Student',
      uploaderStudentId: r[3] || '',
      questionType: r[5] || 'Other',
      department: r[6] || 'CSE',
      semester: r[7] || 'Unknown',
      batch: String(r[8] || '').trim(),
      courseCode: r[9] || '',
      courseTitle: r[10] || 'Untitled Course',
      section: r[11] || 'N/A',
      customDetails: r[12] || '',
      driveFileId: r[13] || '',
      driveViewUrl: r[14] || '',
      fileSize: r[15] || 'PDF',
      status: r[16] || 'Unverified',
      verifiedBy: r[17] || '',
      verifiedAt: r[18] || '',
      source: r[19] || 'FormUpload',
      views: 0
    }));
}

function getCourseKey(q) {
  return q.courseCode ? `${q.courseCode} — ${q.courseTitle}` : q.courseTitle;
}

function getTypeClass(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('final')) return 'type-final';
  if (t.includes('mid')) return 'type-mid';
  if (t.includes('quiz')) return 'type-quiz';
  return 'type-lab';
}

function getTypeLetter(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('final')) return 'F';
  if (t.includes('mid')) return 'M';
  if (t.includes('quiz')) return 'Q';
  if (t.includes('lab')) return 'L';
  return 'A';
}

// ==========================================
// 4. Rendering Views
// ==========================================
function renderAllViews() {
  renderHome();
  populateFilterDropdowns();
  renderExplorer();
  renderAllPapers();
  renderMyCourses();
  renderContributors();
  renderModeratorQueue();
  populateUploadCourses();
}

function renderHome() {
  const verified = questionsDB.filter(q => q.status === 'Verified');

  // Department pills
  const deptCounts = {};
  verified.forEach(q => { deptCounts[q.department] = (deptCounts[q.department] || 0) + 1; });
  const deptContainer = document.getElementById('home-dept-pills');
  if (deptContainer) {
    deptContainer.innerHTML = Object.entries(deptCounts).map(([dept, count]) => `
      <button type="button" class="dept-pill" data-dept="${escapeHtml(dept)}">
        <span class="dept-pill-code">${escapeHtml(dept)}</span>
        <span class="dept-pill-count">${count}</span>
      </button>
    `).join('');
    deptContainer.querySelectorAll('.dept-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        explorerPath = { dept: btn.dataset.dept, courseKey: null, type: null };
        window.location.hash = '#explorer';
        renderExplorer();
      });
    });
  }

  // Popular cards (top 4 verified)
  const popularGrid = document.getElementById('home-popular-grid');
  if (popularGrid) {
    const top = [...verified].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 4);
    popularGrid.innerHTML = top.map(q => `
      <div class="popular-card ${getTypeClass(q.questionType)}" data-id="${escapeHtml(q.id)}">
        <span class="popular-card-eyebrow">${escapeHtml(q.questionType)} · ${escapeHtml(q.semester)}</span>
        <div>
          <div class="popular-card-title">${escapeHtml(q.courseTitle)}</div>
          <div class="popular-card-sub">${escapeHtml(q.department)}${q.batch ? ` · Batch ${escapeHtml(q.batch)}` : ''}</div>
        </div>
      </div>
    `).join('');
    popularGrid.querySelectorAll('.popular-card').forEach(card => {
      card.addEventListener('click', () => openQuestionInReader(card.dataset.id));
    });
  }

  // Recently added (mix of latest verified + clearly marked unverified)
  const recentGrid = document.getElementById('home-recent-grid');
  if (recentGrid) {
    const latest = [...questionsDB].slice(0, 6);
    recentGrid.innerHTML = latest.map(q => renderPaperCardHTML(q)).join('');
    attachPaperCardHandlers(recentGrid);
  }
}

function renderPaperCardHTML(q) {
  const isUnverified = q.status !== 'Verified';
  const secLabel = q.section && q.section !== 'N/A' ? ` · ${escapeHtml(q.section)}` : '';
  return `
    <div class="paper-card ${isUnverified ? 'unverified' : ''}" data-id="${escapeHtml(q.id)}">
      <div class="paper-badge-icon ${getTypeClass(q.questionType)}">${getTypeLetter(q.questionType)}</div>
      <div class="paper-card-body">
        <div class="paper-card-title">${escapeHtml(getCourseKey(q))}</div>
        <div class="paper-card-meta">
          ${escapeHtml(q.department)} · ${escapeHtml(q.questionType)} · ${escapeHtml(q.semester)}${q.batch ? ` · B${escapeHtml(q.batch)}` : ''}${secLabel}
        </div>
      </div>
      <div class="paper-card-actions">
        ${isUnverified ? '<span class="unverified-pill" title="Pending moderator review">Unverified</span>' : ''}
        <i class="fa-solid fa-chevron-right" style="color: var(--muted-foreground); font-size: 0.8rem;"></i>
      </div>
    </div>
  `;
}

function attachPaperCardHandlers(container) {
  container.querySelectorAll('.paper-card').forEach(card => {
    card.addEventListener('click', () => openQuestionInReader(card.dataset.id));
  });
}

// ==========================================
// 5. UIUQB Hierarchical File Explorer
// ==========================================
function renderExplorer() {
  const breadcrumbsEl = document.getElementById('explorer-breadcrumbs');
  const gridEl = document.getElementById('explorer-grid');
  const unvSection = document.getElementById('explorer-unverified-section');
  const unvGrid = document.getElementById('explorer-unverified-grid');
  if (!breadcrumbsEl || !gridEl) return;

  const searchVal = (document.getElementById('explorer-search')?.value || '').toLowerCase();
  const sortVal = document.getElementById('explorer-sort')?.value || 'newest';
  const showUnverified = document.getElementById('explorer-show-unverified')?.checked ?? true;

  // Render Breadcrumbs
  const crumbs = [{ label: 'Departments', level: 'root' }];
  if (explorerPath.dept) crumbs.push({ label: explorerPath.dept, level: 'dept' });
  if (explorerPath.courseKey) crumbs.push({ label: explorerPath.courseKey, level: 'course' });
  if (explorerPath.type) crumbs.push({ label: explorerPath.type, level: 'type' });

  breadcrumbsEl.innerHTML = crumbs.map((c, idx) => `
    ${idx > 0 ? '<span style="color:var(--muted-foreground)">/</span>' : ''}
    <button type="button" class="crumb-btn ${idx === crumbs.length - 1 ? 'current' : ''}" data-level="${c.level}">
      ${escapeHtml(c.label)}
    </button>
  `).join('');

  breadcrumbsEl.querySelectorAll('.crumb-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const lvl = btn.dataset.level;
      if (lvl === 'root') explorerPath = { dept: null, courseKey: null, type: null };
      if (lvl === 'dept') explorerPath.courseKey = null, explorerPath.type = null;
      if (lvl === 'course') explorerPath.type = null;
      renderExplorer();
    });
  });

  // Scope items to current path
  const scoped = questionsDB.filter(q => {
    if (explorerPath.dept && q.department !== explorerPath.dept) return false;
    if (explorerPath.courseKey && getCourseKey(q) !== explorerPath.courseKey) return false;
    if (explorerPath.type && q.questionType !== explorerPath.type) return false;
    return true;
  });

  const verifiedScoped = scoped.filter(q => q.status === 'Verified');
  const unverifiedScoped = scoped.filter(q => q.status !== 'Verified');

  // Level 0: Departments
  if (!explorerPath.dept) {
    const depts = [...new Set(questionsDB.map(q => q.department))]
      .filter(d => d.toLowerCase().includes(searchVal))
      .sort();
    gridEl.innerHTML = depts.map(d => {
      const count = verifiedScoped.filter(q => q.department === d).length;
      const unvCount = unverifiedScoped.filter(q => q.department === d).length;
      return `
        <div class="explorer-card" data-dept="${escapeHtml(d)}">
          <div class="explorer-card-top">
            <span class="explorer-code"><i class="fa-solid fa-folder"></i> DEPARTMENT</span>
            <span class="dept-pill-count">${count} verified</span>
          </div>
          <div class="explorer-title">${escapeHtml(d)}</div>
          <div class="explorer-meta">
            <span>Browse courses</span>
            ${unvCount > 0 ? `<span class="unverified-pill">${unvCount} unverified</span>` : ''}
          </div>
        </div>
      `;
    }).join('');
    gridEl.querySelectorAll('.explorer-card').forEach(c => {
      c.addEventListener('click', () => {
        explorerPath.dept = c.dataset.dept;
        renderExplorer();
      });
    });
    if (unvSection) unvSection.style.display = 'none';
    return;
  }

  // Level 1: Courses inside Department
  if (!explorerPath.courseKey) {
    const courseKeys = [...new Set(scoped.map(getCourseKey))]
      .filter(k => k.toLowerCase().includes(searchVal))
      .sort();
    gridEl.innerHTML = courseKeys.map(k => {
      const items = verifiedScoped.filter(q => getCourseKey(q) === k);
      const isSaved = myCourses.includes(k);
      return `
        <div class="explorer-card" data-course="${escapeHtml(k)}">
          <div class="explorer-card-top">
            <span class="explorer-code"><i class="fa-solid fa-book"></i> ${escapeHtml(explorerPath.dept)}</span>
            <button type="button" class="btn btn-ghost btn-sm toggle-my-course-btn" data-course="${escapeHtml(k)}" title="Toggle My Courses">
              <i class="fa-${isSaved ? 'solid' : 'regular'} fa-bookmark"></i>
            </button>
          </div>
          <div class="explorer-title">${escapeHtml(k)}</div>
          <div class="explorer-meta">
            <span>${items.length} verified papers</span>
            <span>Open folders <i class="fa-solid fa-arrow-right"></i></span>
          </div>
        </div>
      `;
    }).join('');
    gridEl.querySelectorAll('.explorer-card').forEach(c => {
      c.addEventListener('click', (e) => {
        if (e.target.closest('.toggle-my-course-btn')) return;
        explorerPath.courseKey = c.dataset.course;
        renderExplorer();
      });
    });
    gridEl.querySelectorAll('.toggle-my-course-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMyCourse(btn.dataset.course);
        renderExplorer();
      });
    });
    if (unvSection) unvSection.style.display = 'none';
    return;
  }

  // Level 2: Question Types inside Course
  if (!explorerPath.type) {
    const types = [...new Set(scoped.map(q => q.questionType))]
      .filter(t => t.toLowerCase().includes(searchVal));
    gridEl.innerHTML = types.map(t => {
      const vCount = verifiedScoped.filter(q => q.questionType === t).length;
      const uCount = unverifiedScoped.filter(q => q.questionType === t).length;
      return `
        <div class="explorer-card" data-type="${escapeHtml(t)}">
          <div class="explorer-card-top">
            <div class="paper-badge-icon ${getTypeClass(t)}" style="width:2.2rem;height:2.2rem;font-size:0.85rem;">${getTypeLetter(t)}</div>
            <span class="dept-pill-count">${vCount} verified</span>
          </div>
          <div class="explorer-title">${escapeHtml(t)} Papers</div>
          <div class="explorer-meta">
            <span>${escapeHtml(explorerPath.courseKey)}</span>
            ${uCount > 0 ? `<span class="unverified-pill">${uCount} unverified</span>` : ''}
          </div>
        </div>
      `;
    }).join('');
    gridEl.querySelectorAll('.explorer-card').forEach(c => {
      c.addEventListener('click', () => {
        explorerPath.type = c.dataset.type;
        renderExplorer();
      });
    });
    if (unvSection) unvSection.style.display = 'none';
    return;
  }

  // Level 3: Papers inside Question Type (Verified + Separated Grayed-Out Unverified)
  const sortFn = (a, b) => {
    if (sortVal === 'oldest') return Number(a.batch || 0) - Number(b.batch || 0);
    if (sortVal === 'name') return (a.semester || '').localeCompare(b.semester || '');
    return Number(b.batch || 0) - Number(a.batch || 0);
  };

  const filteredVerified = verifiedScoped
    .filter(q => `${q.semester} ${q.batch} ${q.section} ${q.customDetails}`.toLowerCase().includes(searchVal))
    .sort(sortFn);

  gridEl.innerHTML = filteredVerified.length
    ? filteredVerified.map(q => renderPaperCardHTML(q)).join('')
    : `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-folder-open"></i><h3>No verified papers here yet</h3><p>Check unverified submissions below or share a paper.</p></div>`;
  attachPaperCardHandlers(gridEl);

  const filteredUnverified = unverifiedScoped
    .filter(q => `${q.semester} ${q.batch} ${q.section} ${q.customDetails}`.toLowerCase().includes(searchVal))
    .sort(sortFn);

  if (unvSection && unvGrid) {
    if (showUnverified && filteredUnverified.length > 0) {
      unvSection.style.display = 'block';
      unvGrid.innerHTML = filteredUnverified.map(q => renderPaperCardHTML(q)).join('');
      attachPaperCardHandlers(unvGrid);
    } else {
      unvSection.style.display = 'none';
    }
  }
}

// ==========================================
// 6. All Papers Search & Filters
// ==========================================
function populateFilterDropdowns() {
  const fill = (id, values, label) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = `<option value="">${label}</option>` +
      values.sort().map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
  };

  fill('filter-dept', [...new Set(questionsDB.map(q => q.department))], 'All Departments');
  fill('filter-course', [...new Set(questionsDB.map(getCourseKey))], 'All Courses');
  fill('filter-semester', [...new Set(questionsDB.map(q => q.semester))], 'All Semesters');
  fill('filter-type', [...new Set(questionsDB.map(q => q.questionType))], 'All Types');
}

function renderAllPapers() {
  const listEl = document.getElementById('questions-list');
  const unvSection = document.getElementById('questions-unverified-section');
  const unvList = document.getElementById('questions-unverified-list');
  if (!listEl) return;

  const query = (document.getElementById('search-input')?.value || '').toLowerCase();
  const dept = document.getElementById('filter-dept')?.value || '';
  const course = document.getElementById('filter-course')?.value || '';
  const semester = document.getElementById('filter-semester')?.value || '';
  const type = document.getElementById('filter-type')?.value || '';
  const batchFrom = Number(document.getElementById('filter-batch-from')?.value || 0);
  const batchTo = Number(document.getElementById('filter-batch-to')?.value || 0);
  const statusMode = document.getElementById('filter-status')?.value || 'all';

  const matched = questionsDB.filter(q => {
    const haystack = `${q.courseCode} ${q.courseTitle} ${q.department} ${q.semester} ${q.batch} ${q.section} ${q.customDetails}`.toLowerCase();
    if (query && !haystack.includes(query)) return false;
    if (dept && q.department !== dept) return false;
    if (course && getCourseKey(q) !== course) return false;
    if (semester && q.semester !== semester) return false;
    if (type && q.questionType !== type) return false;
    const bNum = Number(q.batch);
    if (batchFrom && (!bNum || bNum < batchFrom)) return false;
    if (batchTo && (!bNum || bNum > batchTo)) return false;
    return true;
  });

  const verified = statusMode === 'unverified' ? [] : matched.filter(q => q.status === 'Verified');
  const unverified = statusMode === 'verified' ? [] : matched.filter(q => q.status !== 'Verified');

  listEl.innerHTML = verified.length
    ? verified.map(renderPaperCardHTML).join('')
    : `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-magnifying-glass"></i><h3>No verified papers matched</h3><p>Try broadening your filters or check unverified submissions.</p></div>`;
  attachPaperCardHandlers(listEl);

  if (unvSection && unvList) {
    if (unverified.length > 0) {
      unvSection.style.display = 'block';
      unvList.innerHTML = unverified.map(renderPaperCardHTML).join('');
      attachPaperCardHandlers(unvList);
    } else {
      unvSection.style.display = 'none';
    }
  }
}

// ==========================================
// 7. My Courses & In-App Reader (UIUQB Features)
// ==========================================
function toggleMyCourse(courseKey) {
  if (myCourses.includes(courseKey)) {
    myCourses = myCourses.filter(c => c !== courseKey);
    showToast(`Removed "${courseKey}" from My Courses.`);
  } else {
    myCourses.push(courseKey);
    showToast(`Added "${courseKey}" to My Courses.`);
  }
  localStorage.setItem('ou1ts_my_courses', JSON.stringify(myCourses));
  renderMyCourses();
}

function renderMyCourses() {
  const grid = document.getElementById('my-courses-grid');
  if (!grid) return;
  if (myCourses.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-bookmark"></i><h3>No courses pinned yet</h3><p>Click "Add Course" or bookmark any course in the Explorer.</p></div>`;
    return;
  }

  grid.innerHTML = myCourses.map(k => {
    const items = questionsDB.filter(q => getCourseKey(q) === k);
    const dept = items[0]?.department || 'UITS';
    return `
      <div class="explorer-card" data-course="${escapeHtml(k)}" data-dept="${escapeHtml(dept)}">
        <div class="explorer-card-top">
          <span class="explorer-code">${escapeHtml(dept)}</span>
          <button type="button" class="btn btn-ghost btn-sm remove-my-course-btn" data-course="${escapeHtml(k)}" title="Remove">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
        <div class="explorer-title">${escapeHtml(k)}</div>
        <div class="explorer-meta"><span>${items.length} total papers</span><span>Open <i class="fa-solid fa-arrow-right"></i></span></div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.explorer-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.remove-my-course-btn')) return;
      explorerPath = { dept: card.dataset.dept, courseKey: card.dataset.course, type: null };
      window.location.hash = '#explorer';
      renderExplorer();
    });
  });

  grid.querySelectorAll('.remove-my-course-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMyCourse(btn.dataset.course);
    });
  });
}

function openQuestionInReader(id) {
  const q = questionsDB.find(item => item.id === id);
  if (!q) return;
  q.views = (q.views || 0) + 1;

  if (!openedDocs.some(d => d.id === q.id)) {
    openedDocs.push(q);
  }
  activeDocId = q.id;
  window.location.hash = '#reader';
  renderReader();
}

function renderReader() {
  const tabsEl = document.getElementById('reader-tabs');
  const viewEl = document.getElementById('reader-viewport');
  if (!tabsEl || !viewEl) return;

  tabsEl.innerHTML = openedDocs.map(d => `
    <button type="button" class="reader-tab ${d.id === activeDocId ? 'active' : ''}" data-id="${escapeHtml(d.id)}">
      <span>${escapeHtml(d.courseCode || d.courseTitle)} · ${escapeHtml(d.questionType)}</span>
    </button>
  `).join('');

  tabsEl.querySelectorAll('.reader-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeDocId = btn.dataset.id;
      renderReader();
    });
  });

  const doc = openedDocs.find(d => d.id === activeDocId);
  if (!doc) return;

  if (doc.driveFileId) {
    const previewUrl = `https://drive.google.com/file/d/${encodeURIComponent(doc.driveFileId)}/preview`;
    viewEl.innerHTML = `<iframe src="${previewUrl}" title="${escapeHtml(doc.courseTitle)}"></iframe>`;
  } else {
    viewEl.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-file-pdf"></i>
        <h3>${escapeHtml(getCourseKey(doc))} (${escapeHtml(doc.questionType)} · ${escapeHtml(doc.semester)})</h3>
        <p>Demo record — connect your Google Sheet &amp; Drive IDs in <code>env-config.js</code> to preview live PDFs here.</p>
      </div>
    `;
  }
}

// ==========================================
// 8. ZIP Download Engine (Current Folder + Custom Course/Batch Range)
// ==========================================
async function buildAndDownloadZip(items, zipName) {
  if (!window.JSZip) {
    showToast('JSZip is still loading. Please try again.');
    return;
  }
  if (!items || items.length === 0) {
    showToast('No matching files to zip.');
    return;
  }

  const modal = document.getElementById('zip-progress-modal');
  const textEl = document.getElementById('zip-progress-text');
  const fillEl = document.getElementById('zip-progress-fill');
  const pctEl = document.getElementById('zip-progress-pct');

  const setProgress = (pct, msg) => {
    if (fillEl) fillEl.style.width = `${pct}%`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (textEl && msg) textEl.textContent = msg;
  };

  modal.style.display = 'flex';
  setTimeout(() => modal.classList.add('open'), 10);
  setProgress(0, `Bundling ${items.length} file(s)...`);

  try {
    const zip = new JSZip();
    const bridgeUrl = (window.__ENV && window.__ENV.UPLOAD_API_URL) || '';

    for (let i = 0; i < items.length; i++) {
      const q = items[i];
      const folderPath = `${q.department}/${getCourseKey(q).replace(/[\\/:*?"<>|]/g, '-')}/${q.questionType}`;
      const baseName = `${q.courseCode || q.courseTitle}_${q.questionType}_${q.semester}_B${q.batch || 'NA'}`.replace(/\s+/g, '_');

      if (q.driveFileId && bridgeUrl) {
        const res = await fetch(`${bridgeUrl}?action=download&fileId=${encodeURIComponent(q.driveFileId)}`);
        const payload = await res.json();
        if (payload.ok && payload.base64) {
          zip.file(`${folderPath}/${payload.name || baseName + '.pdf'}`, payload.base64, { base64: true });
        }
      } else {
        // Fallback info stub for demo records without Drive IDs
        zip.file(
          `${folderPath}/${baseName}_info.txt`,
          `Course: ${getCourseKey(q)}\nType: ${q.questionType}\nSemester: ${q.semester}\nBatch: ${q.batch}\nStatus: ${q.status}\nURL: ${q.driveViewUrl || 'Demo Entry'}\n`
        );
      }
      setProgress(Math.round(((i + 1) / items.length) * 80), `Fetched ${i + 1} of ${items.length} files...`);
    }

    const blob = await zip.generateAsync({ type: 'blob' }, (meta) => {
      setProgress(80 + Math.round(meta.percent * 0.2), 'Compressing ZIP archive...');
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setProgress(100, 'Download started!');
  } catch (err) {
    console.error('ZIP generation failed:', err);
    showToast('Failed to generate ZIP archive.');
  } finally {
    setTimeout(() => {
      modal.classList.remove('open');
      setTimeout(() => (modal.style.display = 'none'), 250);
    }, 650);
  }
}

function getCurrentExplorerFiles() {
  const showUnverified = document.getElementById('explorer-show-unverified')?.checked ?? true;
  return questionsDB.filter(q => {
    if (!showUnverified && q.status !== 'Verified') return false;
    if (explorerPath.dept && q.department !== explorerPath.dept) return false;
    if (explorerPath.courseKey && getCourseKey(q) !== explorerPath.courseKey) return false;
    if (explorerPath.type && q.questionType !== explorerPath.type) return false;
    return true;
  });
}

function openCustomZipModal() {
  const modal = document.getElementById('custom-zip-modal');
  const listEl = document.getElementById('zip-courses-checklist');
  if (!modal || !listEl) return;

  const courses = [...new Set(questionsDB.map(getCourseKey))].sort();
  listEl.innerHTML = courses.map(c => `
    <label class="checklist-row">
      <span><input type="checkbox" class="zip-course-cb" value="${escapeHtml(c)}" checked> ${escapeHtml(c)}</span>
      <span class="dept-pill-count">${questionsDB.filter(q => getCourseKey(q) === c).length}</span>
    </label>
  `).join('');

  listEl.querySelectorAll('.zip-course-cb').forEach(cb => cb.addEventListener('change', updateCustomZipSummary));
  updateCustomZipSummary();

  modal.style.display = 'flex';
  setTimeout(() => modal.classList.add('open'), 10);
}

function getCustomZipMatches() {
  const selectedCourses = [...document.querySelectorAll('.zip-course-cb:checked')].map(el => el.value);
  const selectedTypes = [...document.querySelectorAll('#zip-types-row input:checked')].map(el => el.value);
  const bFrom = Number(document.getElementById('zip-batch-from')?.value || 0);
  const bTo = Number(document.getElementById('zip-batch-to')?.value || 0);
  const incUnverified = document.getElementById('zip-include-unverified')?.checked || false;

  return questionsDB.filter(q => {
    if (!incUnverified && q.status !== 'Verified') return false;
    if (!selectedCourses.includes(getCourseKey(q))) return false;
    if (!selectedTypes.includes(q.questionType)) return false;
    const bNum = Number(q.batch);
    if (bFrom && (!bNum || bNum < bFrom)) return false;
    if (bTo && (!bNum || bNum > bTo)) return false;
    return true;
  });
}

function updateCustomZipSummary() {
  const el = document.getElementById('zip-match-summary');
  if (el) el.textContent = `${getCustomZipMatches().length} papers matched`;
}

// ==========================================
// 9. Custom Upload Form & Moderator Approval
// ==========================================
function populateUploadCourses() {
  const select = document.getElementById('up-course-select');
  if (!select) return;
  const courses = [...new Set(questionsDB.map(getCourseKey))].sort();
  select.innerHTML = '<option value="">Select Course</option>' +
    courses.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('') +
    '<option value="__custom__">+ Unlisted / Request New Course</option>';
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.split(',')[1] || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderModeratorQueue() {
  const list = document.getElementById('moderate-list');
  if (!list) return;
  const pending = questionsDB.filter(q => q.status !== 'Verified');
  if (pending.length === 0) {
    list.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-circle-check"></i><h3>All caught up!</h3><p>No unverified submissions waiting for review.</p></div>`;
    return;
  }

  list.innerHTML = pending.map(q => `
    <div class="card" style="display:flex;flex-direction:column;gap:0.75rem;">
      <div class="explorer-card-top">
        <span class="unverified-pill">${escapeHtml(q.questionType)}</span>
        <span class="dept-pill-count">${escapeHtml(q.department)} · B${escapeHtml(q.batch || '—')}</span>
      </div>
      <strong>${escapeHtml(getCourseKey(q))}</strong>
      <p class="card-desc">Semester: ${escapeHtml(q.semester)} · Section: ${escapeHtml(q.section)}<br>By: ${escapeHtml(q.uploaderName)}</p>
      <div style="display:flex;gap:0.5rem;margin-top:auto;">
        <button type="button" class="btn btn-outline btn-sm mod-preview-btn" data-id="${escapeHtml(q.id)}">Preview</button>
        <button type="button" class="btn btn-primary btn-sm mod-approve-btn" data-id="${escapeHtml(q.id)}">Approve</button>
        <button type="button" class="btn btn-ghost btn-sm mod-reject-btn" data-id="${escapeHtml(q.id)}" style="color:var(--destructive);">Reject</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.mod-preview-btn').forEach(b => b.addEventListener('click', () => openQuestionInReader(b.dataset.id)));
  list.querySelectorAll('.mod-approve-btn').forEach(b => b.addEventListener('click', () => moderateSubmission(b.dataset.id, 'Verified')));
  list.querySelectorAll('.mod-reject-btn').forEach(b => b.addEventListener('click', () => moderateSubmission(b.dataset.id, 'Rejected')));
}

async function moderateSubmission(submissionId, newStatus) {
  const bridgeUrl = (window.__ENV && window.__ENV.UPLOAD_API_URL) || '';
  if (bridgeUrl && currentSession?.access_token) {
    try {
      const res = await fetch(bridgeUrl, {
        method: 'POST',
        body: JSON.stringify({
          action: 'moderate',
          accessToken: currentSession.access_token,
          submissionId,
          status: newStatus
        })
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Moderation failed');
    } catch (err) {
      showToast(err.message);
      return;
    }
  }

  if (newStatus === 'Rejected') {
    questionsDB = questionsDB.filter(q => q.id !== submissionId);
  } else {
    const item = questionsDB.find(q => q.id === submissionId);
    if (item) item.status = 'Verified';
  }
  renderAllViews();
  showToast(`Submission marked as ${newStatus}.`);
}

function renderContributors() {
  const grid = document.getElementById('contributors-grid');
  if (!grid) return;
  const counts = {};
  questionsDB.forEach(q => {
    const name = q.uploaderName || 'Student Contributor';
    counts[name] = (counts[name] || 0) + 1;
  });

  grid.innerHTML = Object.entries(counts).slice(0, 8).map(([name, cnt]) => `
    <div class="card contributor-card">
      <div class="contributor-avatar">${escapeHtml(name.charAt(0).toUpperCase())}</div>
      <h3>${escapeHtml(name)}</h3>
      <p class="card-desc">${cnt} paper${cnt > 1 ? 's' : ''} shared</p>
    </div>
  `).join('');
}

// ==========================================
// 10. Routing & Event Wiring
// ==========================================
function handleRouting() {
  const hash = window.location.hash.substring(1) || 'home';
  const target = document.getElementById(hash) || document.getElementById('home');

  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-link, .mobile-nav-link').forEach(l => l.classList.remove('active'));

  if (target) target.classList.add('active');
  document.querySelectorAll(`[href="#${hash}"]`).forEach(l => {
    if (l.classList.contains('nav-link') || l.classList.contains('mobile-nav-link')) {
      l.classList.add('active');
    }
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function toggleModal(id, show) {
  const el = document.getElementById(id);
  if (!el) return;
  if (show) {
    el.style.display = 'flex';
    setTimeout(() => el.classList.add('open'), 10);
  } else {
    el.classList.remove('open');
    setTimeout(() => (el.style.display = 'none'), 200);
  }
}

function setupEventListeners() {
  // Theme
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(currentTheme);
  });

  // Keyboard "/" search shortcut
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      window.location.hash = '#questions';
      setTimeout(() => document.getElementById('search-input')?.focus(), 50);
    }
  });

  document.getElementById('header-search-pill')?.addEventListener('click', () => {
    window.location.hash = '#questions';
    setTimeout(() => document.getElementById('search-input')?.focus(), 50);
  });

  const runHomeSearch = () => {
    const val = document.getElementById('home-quick-search')?.value || '';
    window.location.hash = '#questions';
    const si = document.getElementById('search-input');
    if (si) {
      si.value = val;
      renderAllPapers();
    }
  };
  document.getElementById('home-search-go')?.addEventListener('click', runHomeSearch);
  document.getElementById('home-quick-search')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runHomeSearch();
  });

  // Explorer controls
  document.getElementById('explorer-search')?.addEventListener('input', renderExplorer);
  document.getElementById('explorer-sort')?.addEventListener('change', renderExplorer);
  document.getElementById('explorer-show-unverified')?.addEventListener('change', renderExplorer);
  document.getElementById('explorer-zip-btn')?.addEventListener('click', () => {
    const label = [explorerPath.dept, explorerPath.courseKey, explorerPath.type].filter(Boolean).join('_') || 'All_Departments';
    buildAndDownloadZip(getCurrentExplorerFiles(), `oU1TS_QBank_${label.replace(/\s+/g, '_')}.zip`);
  });

  // All Papers filters
  ['search-input', 'filter-dept', 'filter-course', 'filter-semester', 'filter-type', 'filter-batch-from', 'filter-batch-to', 'filter-status']
    .forEach(id => document.getElementById(id)?.addEventListener('input', renderAllPapers));

  document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
    ['search-input', 'filter-dept', 'filter-course', 'filter-semester', 'filter-type', 'filter-batch-from', 'filter-batch-to']
      .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const st = document.getElementById('filter-status');
    if (st) st.value = 'all';
    renderAllPapers();
  });

  // Custom ZIP Builder
  ['open-custom-zip-btn-1', 'open-custom-zip-btn-2'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', openCustomZipModal);
  });
  document.getElementById('custom-zip-close')?.addEventListener('click', () => toggleModal('custom-zip-modal', false));
  ['zip-batch-from', 'zip-batch-to', 'zip-include-unverified'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateCustomZipSummary);
  });
  document.querySelectorAll('#zip-types-row input').forEach(el => el.addEventListener('change', updateCustomZipSummary));
  document.getElementById('zip-build-download-btn')?.addEventListener('click', () => {
    const matches = getCustomZipMatches();
    toggleModal('custom-zip-modal', false);
    buildAndDownloadZip(matches, 'oU1TS_QBank_Custom_Set.zip');
  });

  // My Courses Modal
  document.getElementById('add-my-course-btn')?.addEventListener('click', () => {
    const picker = document.getElementById('my-course-picker-list');
    const renderPicker = (q = '') => {
      const courses = [...new Set(questionsDB.map(getCourseKey))].filter(c => c.toLowerCase().includes(q.toLowerCase())).sort();
      picker.innerHTML = courses.map(c => `
        <div class="checklist-row">
          <span>${escapeHtml(c)}</span>
          <button type="button" class="btn btn-sm ${myCourses.includes(c) ? 'btn-outline' : 'btn-primary'} btn-pill pick-course-btn" data-course="${escapeHtml(c)}">
            ${myCourses.includes(c) ? 'Pinned' : 'Add'}
          </button>
        </div>
      `).join('');
      picker.querySelectorAll('.pick-course-btn').forEach(b => b.addEventListener('click', () => {
        toggleMyCourse(b.dataset.course);
        renderPicker(document.getElementById('my-course-search')?.value || '');
      }));
    };
    renderPicker();
    document.getElementById('my-course-search')?.addEventListener('input', (e) => renderPicker(e.target.value));
    toggleModal('my-course-modal', true);
  });
  document.getElementById('my-course-close')?.addEventListener('click', () => toggleModal('my-course-modal', false));

  // Upload Modal & Conditional Section Logic
  const openUpload = () => {
    if (isSupabaseConfigured() && !currentUser) {
      showToast('Please log in with your oU1TS account before uploading.');
      window.location.hash = '#login';
      return;
    }
    toggleModal('upload-modal', true);
  };
  ['upload-trigger-btn', 'upload-trigger-hero-btn', 'mobile-upload-btn', 'profile-upload-btn'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', () => {
      toggleMobileDrawer(false);
      openUpload();
    });
  });
  document.getElementById('modal-close-btn')?.addEventListener('click', () => toggleModal('upload-modal', false));
  document.getElementById('upload-cancel-btn')?.addEventListener('click', () => toggleModal('upload-modal', false));

  // Show Section only when Question Type != Mid and != Final
  document.getElementById('up-type')?.addEventListener('change', (e) => {
    const val = e.target.value;
    const secGroup = document.getElementById('up-section-group');
    const secInput = document.getElementById('up-section');
    const needsSection = val && val !== 'Mid' && val !== 'Final';
    if (secGroup && secInput) {
      secGroup.style.display = needsSection ? 'flex' : 'none';
      secInput.required = needsSection;
      if (!needsSection) secInput.value = '';
    }
  });

  // Unlisted course fields toggle
  document.getElementById('up-course-select')?.addEventListener('change', (e) => {
    const isCustom = e.target.value === '__custom__';
    const grp = document.getElementById('up-custom-course-group');
    if (grp) grp.style.display = isCustom ? 'grid' : 'none';
    document.getElementById('up-course-code').required = isCustom;
    document.getElementById('up-course-title').required = isCustom;
  });

  document.getElementById('upload-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const qType = document.getElementById('up-type').value;
    const dept = document.getElementById('up-dept').value;
    const semester = document.getElementById('up-semester').value.trim();
    const batch = document.getElementById('up-batch').value.trim();
    const courseSel = document.getElementById('up-course-select').value;
    const section = document.getElementById('up-section').value.trim();
    const details = document.getElementById('up-details').value.trim();
    const file = document.getElementById('up-file').files[0];

    let courseCode = '';
    let courseTitle = '';
    if (courseSel === '__custom__') {
      courseCode = document.getElementById('up-course-code').value.trim();
      courseTitle = document.getElementById('up-course-title').value.trim();
    } else if (courseSel.includes(' — ')) {
      [courseCode, courseTitle] = courseSel.split(' — ');
    } else {
      courseTitle = courseSel;
    }

    if (!file) {
      showToast('Please select a file.');
      return;
    }

    const submitBtn = document.getElementById('upload-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Uploading...';

    try {
      const bridgeUrl = (window.__ENV && window.__ENV.UPLOAD_API_URL) || '';
      const metadata = {
        questionType: qType,
        department: dept,
        semester,
        batch,
        courseCode,
        courseTitle,
        section: (qType === 'Mid' || qType === 'Final') ? 'N/A' : section,
        customDetails: details
      };

      if (bridgeUrl) {
        const base64 = await fileToBase64(file);
        const res = await fetch(bridgeUrl, {
          method: 'POST',
          body: JSON.stringify({
            action: 'submit',
            accessToken: currentSession?.access_token || '',
            metadata,
            fileBase64: base64,
            mimeType: file.type || 'application/pdf',
            fileName: file.name
          })
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || 'Upload failed');

        questionsDB.unshift({
          id: json.submissionId,
          timestamp: new Date().toISOString(),
          uploaderName: currentUser?.full_name || 'Student',
          uploaderStudentId: currentUser?.student_id || '',
          ...metadata,
          driveFileId: json.fileId,
          driveViewUrl: json.viewUrl,
          fileSize: json.fileSize,
          status: 'Unverified',
          source: 'FormUpload',
          views: 0
        });
      } else {
        // Local demo mode
        questionsDB.unshift({
          id: `LOCAL-${Date.now()}`,
          timestamp: new Date().toISOString(),
          uploaderName: currentUser?.full_name || 'Local Demo User',
          uploaderStudentId: currentUser?.student_id || 'DEMO',
          ...metadata,
          driveFileId: '',
          driveViewUrl: '',
          fileSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
          status: 'Unverified',
          source: 'FormUpload',
          views: 0
        });
      }

      renderAllViews();
      toggleModal('upload-modal', false);
      e.target.reset();
      document.getElementById('up-section-group').style.display = 'none';
      document.getElementById('up-custom-course-group').style.display = 'none';
      showToast('Submitted! Your paper is visible under Unverified pending review.');
    } catch (err) {
      showToast(err.message || 'Upload failed.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Submit Paper';
    }
  });

  // Auth Handlers
  let isRegisterMode = false;
  document.getElementById('auth-toggle-link')?.addEventListener('click', () => {
    isRegisterMode = !isRegisterMode;
    document.getElementById('auth-register-fields').style.display = isRegisterMode ? 'flex' : 'none';
    document.getElementById('auth-title').textContent = isRegisterMode ? 'Join oU1TS' : 'Welcome Back';
    document.getElementById('auth-submit-btn').textContent = isRegisterMode ? 'Create Account' : 'Sign In';
    document.getElementById('auth-toggle-link').innerHTML = isRegisterMode
      ? 'Already have an account? <span>Sign In</span>'
      : "Don't have an account? <span>Register</span>";
  });

  document.getElementById('google-oauth-btn')?.addEventListener('click', async () => {
    if (!supabaseClient) return showToast('Configure Supabase in env-config.js to enable Google Sign-In.');
    await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
  });

  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabaseClient) return showToast('Supabase not configured yet (running in local demo mode).');
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;

    try {
      if (isRegisterMode) {
        const fullName = document.getElementById('auth-name').value.trim();
        const studentId = document.getElementById('auth-student-id').value.trim();
        const dept = document.getElementById('auth-dept').value;
        if (!/^[0-9]+$/.test(studentId)) throw new Error('Student ID must contain digits only.');
        const { error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, student_id: studentId, department: dept } }
        });
        if (error) throw error;
        showToast('Registration successful! Check your email to confirm.');
      } else {
        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        showToast('Signed in successfully!');
      }
    } catch (err) {
      showToast(err.message || 'Authentication error.');
    }
  });

  document.getElementById('sign-out-btn')?.addEventListener('click', async () => {
    if (supabaseClient) await supabaseClient.auth.signOut();
    showToast('Signed out.');
  });

  // Contact form
  document.getElementById('contact-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    e.target.reset();
    showToast('Message received! Thank you for reaching out.');
  });

  // Mobile Drawer
  const drawer = document.getElementById('mobile-drawer');
  const toggleMobileDrawer = (show) => {
    if (!drawer) return;
    if (show) {
      drawer.style.display = 'block';
      setTimeout(() => drawer.classList.add('open'), 10);
    } else {
      drawer.classList.remove('open');
      setTimeout(() => (drawer.style.display = 'none'), 220);
    }
  };
  document.getElementById('mobile-menu-toggle')?.addEventListener('click', () => toggleMobileDrawer(true));
  document.getElementById('mobile-drawer-close')?.addEventListener('click', () => toggleMobileDrawer(false));
  drawer?.addEventListener('click', (e) => { if (e.target === drawer) toggleMobileDrawer(false); });
  document.querySelectorAll('.mobile-nav-link').forEach(l => l.addEventListener('click', () => toggleMobileDrawer(false)));
}

function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.style.colorScheme = theme;
  localStorage.setItem('theme', theme);
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<i class="fa-solid fa-circle-info" style="color:var(--primary)"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 10);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 250);
  }, 3200);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Work in Progress Modal Initialization (shown on every visit)
function initWipModal() {
  const wipModal = document.getElementById('wip-modal');
  if (!wipModal) return;

  const showWipModal = () => {
    wipModal.style.display = 'flex';
    setTimeout(() => wipModal.classList.add('open'), 10);
  };

  const closeWipModal = () => {
    wipModal.classList.remove('open');
    setTimeout(() => (wipModal.style.display = 'none'), 200);
  };

  showWipModal();

  document.getElementById('wip-close-btn')?.addEventListener('click', closeWipModal);
  document.getElementById('wip-dismiss-btn')?.addEventListener('click', closeWipModal);
  wipModal.addEventListener('click', (e) => {
    if (e.target === wipModal) closeWipModal();
  });
}
