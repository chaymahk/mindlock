/* global $ */

const STORAGE_KEY = "mindlock:v1";
const SPLASH_KEY = "mindlock:splashSeen";
const DEFAULT_LEVEL_STEP = 200;
// Simulation speed: how many ms represent 1 minute of "usage" (demo only)
const SIM_MS_PER_MINUTE = 10000;
// When true, the app will NOT persist anything between page loads.
// Every refresh/visit starts from the demo default state.
const RESET_ON_EVERY_LOAD = true;

function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function todayKey(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function minutesToHhMm(totalMinutes) {
  const m = Math.max(0, Math.floor(totalMinutes));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  if (hh <= 0) return `${mm}min`;
  return `${hh}h ${mm}min`;
}

function minutesToClock(totalMinutes) {
  const m = Math.max(0, Math.floor(totalMinutes));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${hh}:${String(mm).padStart(2, "0")}`;
}

function loadState() {
  if (RESET_ON_EVERY_LOAD) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveState(state) {
  if (RESET_ON_EVERY_LOAD) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function defaultState() {
  const key = todayKey();
  return {
    user: { name: "" },
    onboarding: { goals: ["less_distracting"], completed: false },
    settings: { dailyGoalMinutes: 180 },
    streak: { days: 4 },
    usageByDay: {
      [key]: {
        totalMinutes: 166,
        apps: [
          { id: "instagram", label: "Instagram", minutes: 22, color: "purple", typical: true, category: "social" },
          { id: "spotify", label: "Spotify", minutes: 12, color: "pink", typical: false, category: "music" },
          { id: "youtube", label: "YouTube", minutes: 18, color: "blue", typical: false, category: "social" },
          { id: "netflix", label: "Netflix", minutes: 5, color: "teal", typical: false, category: "entertainment" },
        ],
      },
    },
    friends: [
      { id: "kate", name: "Kate", sub: "Invité il y a 2 heures", status: "invited", emoji: "👩‍🦱" },
      { id: "amina", name: "Amina", sub: "Invité il y a 2 heures", status: "invited", emoji: "👩🏽" },
      { id: "mohammed", name: "Mohammed", sub: "Favoris", status: "favorite", emoji: "👨🏽‍🦰" },
      { id: "kelvin", name: "Kelvin", sub: "Favoris", status: "favorite", emoji: "👨🏻‍🦱" },
      { id: "penny", name: "Penny", sub: "Favoris", status: "favorite", emoji: "👩🏻" },
      { id: "holowitz", name: "Holowitz", sub: "Favoris", status: "favorite", emoji: "👨🏿" },
    ],
    focus: {
      running: false,
      startedAt: null,
      lastSessionMinutes: 0,
    },
    motivation: {
      points: 120,
      badges: ["starter"],
      leaderboardEnabled: false,
    },
    personalGoals: [
      {
        id: "g_social_2h",
        type: "social_limit",
        title: "Moins de 2h de réseaux sociaux",
        target: 120,
        createdAt: Date.now(),
      },
      {
        id: "g_focus_2",
        type: "focus_sessions",
        title: "2 sessions focus",
        target: 2,
        createdAt: Date.now(),
      },
    ],
    challenges: {
      daily: [
        { id: "d1", title: "Pause réseaux", desc: "Reste sous 60min de réseaux sociaux aujourd’hui", type: "social_limit", target: 60, reward: 50 },
        { id: "d2", title: "Focus express", desc: "Fais 1 session focus (25min)", type: "focus_sessions", target: 1, reward: 35 },
      ],
      weekly: [
        { id: "w1", title: "Semaine équilibrée", desc: "5 jours sous l’objectif quotidien", type: "days_under_goal", target: 5, reward: 120 },
      ],
    },
  };
}

const App = {
  state: null,
  view: "welcome",
  history: [],
  ui: {
    summaryDateKey: null,
  },
};

function getTodayUsage() {
  return getUsageForDay(todayKey());
}

function getTodaySocialMinutes() {
  const usage = getTodayUsage();
  return (usage.apps || []).reduce((sum, a) => sum + (a.category === "social" ? (a.minutes || 0) : 0), 0);
}

function parseDayKey(key) {
  // key format: YYYY-MM-DD (local time)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((key || "").toString());
  if (!m) return new Date();
  const y = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10) - 1;
  const d = parseInt(m[3], 10);
  return new Date(y, mm, d);
}

function seeded01(str) {
  // Deterministic 0..1 based on a string (simple hash).
  const s = (str || "").toString();
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Convert to [0,1)
  return ((h >>> 0) % 100000) / 100000;
}

function pickFrom(list, seedStr, offset = 0) {
  const r = seeded01(`${seedStr}:${offset}`);
  const idx = Math.floor(r * list.length) % list.length;
  return list[idx];
}

function buildRealisticUsageForKey(key) {
  // Realistic-ish daily smartphone usage: weekday tends to be lower than weekend.
  const d = parseDayKey(key);
  const dow = d.getDay(); // 0=Sun..6=Sat
  const isWeekend = dow === 0 || dow === 6;
  const base = isWeekend ? 210 : 165; // minutes
  const variation = Math.round((seeded01(`${key}:var`) - 0.5) * (isWeekend ? 90 : 70));
  const total = clamp(base + variation, 75, 360);

  const catalog = [
    { id: "instagram", label: "Instagram", color: "purple", category: "social" },
    { id: "tiktok", label: "TikTok", color: "pink", category: "social" },
    { id: "youtube", label: "YouTube", color: "blue", category: "social" },
    { id: "snapchat", label: "Snapchat", color: "purple", category: "social" },
    { id: "whatsapp", label: "WhatsApp", color: "teal", category: "social" },
    { id: "spotify", label: "Spotify", color: "pink", category: "music" },
    { id: "netflix", label: "Netflix", color: "teal", category: "entertainment" },
    { id: "chrome", label: "Chrome", color: "blue", category: "productivity" },
  ];

  // Pick 4 distinct apps deterministically.
  const chosen = [];
  let guard = 0;
  while (chosen.length < 4 && guard < 50) {
    guard += 1;
    const cand = pickFrom(catalog, key, guard);
    if (!chosen.find((c) => c.id === cand.id)) chosen.push(cand);
  }

  // Split minutes across apps with a skew toward the first app.
  const weights = [0.42, 0.26, 0.20, 0.12];
  const jitter = weights.map((w, i) => clamp(w + (seeded01(`${key}:w:${i}`) - 0.5) * 0.08, 0.08, 0.60));
  const sumW = jitter.reduce((s, w) => s + w, 0);
  const norm = jitter.map((w) => w / sumW);
  let remaining = total;
  const apps = norm.map((w, i) => {
    const raw = i === norm.length - 1 ? remaining : Math.round(total * w);
    const mins = clamp(raw, 5, total);
    remaining -= mins;
    const meta = chosen[i];
    return { ...meta, minutes: mins, typical: i === 0 };
  });

  // Fix rounding drift: ensure sum equals total and no negatives.
  const sum = apps.reduce((s, a) => s + (a.minutes || 0), 0);
  if (sum !== total) {
    const delta = total - sum;
    apps[apps.length - 1].minutes = clamp((apps[apps.length - 1].minutes || 0) + delta, 5, total);
  }

  return { totalMinutes: total, apps };
}

function buildWellbeingForKey(key) {
  // Deterministic "wellbeing" demo data per day for Summary page.
  const moodOptions = [
    { label: "Heureux", emoji: "😄" },
    { label: "Calme", emoji: "😌" },
    { label: "Motivé", emoji: "💪" },
    { label: "Fatigué", emoji: "🥱" },
    { label: "Stressé", emoji: "😟" },
    { label: "Déçu", emoji: "😞" },
  ];
  const mood = pickFrom(moodOptions, `${key}:mood`, 1);
  const pickup = Math.floor(seeded01(`${key}:pickup`) * 4); // 0..3
  const hh = 17 + Math.floor(seeded01(`${key}:moodhh`) * 7); // 17..23
  const mm = Math.floor(seeded01(`${key}:moodmm`) * 60);
  const moodTime = `${String(hh).padStart(2, "0")}h${String(mm).padStart(2, "0")}`;
  const notes = [
    "Bonne journée, j’ai mieux géré mes pauses.",
    "Un peu trop de réseaux, demain je coupe après le dîner.",
    "Focus ok, mais fatigue en fin de journée.",
    "J’ai pris une vraie pause sans écran: ça aide.",
    "Résumé…",
  ];
  const note = pickFrom(notes, `${key}:note`, 2);
  return { pickupCount: pickup, moodLabel: mood.label, moodEmoji: mood.emoji, moodTime, note };
}

function ensureUsageDayData(key) {
  if (!App.state.usageByDay) App.state.usageByDay = {};
  const existing = App.state.usageByDay[key];
  // If missing or missing apps, generate realistic demo data for that day.
  if (!existing || !Array.isArray(existing.apps) || existing.apps.length === 0) {
    App.state.usageByDay[key] = buildRealisticUsageForKey(key);
  } else if (!Number.isFinite(existing.totalMinutes) || existing.totalMinutes <= 0) {
    existing.totalMinutes = (existing.apps || []).reduce((s, a) => s + (a.minutes || 0), 0);
    App.state.usageByDay[key] = existing;
  }
  return App.state.usageByDay[key];
}

function getUsageForDay(key) {
  return ensureUsageDayData(key) || { totalMinutes: 0, apps: [] };
}

function getTodayFocusSessions() {
  // Simple demo: 1 focus session if lastSessionMinutes >= 25 today.
  return App.state.focus?.lastSessionMinutes >= 25 ? 1 : 0;
}

function getLevel(points) {
  const p = Math.max(0, Math.floor(points || 0));
  const level = Math.floor(p / DEFAULT_LEVEL_STEP) + 1;
  const inLevel = p % DEFAULT_LEVEL_STEP;
  const toNext = DEFAULT_LEVEL_STEP - inLevel;
  const pct = (inLevel / DEFAULT_LEVEL_STEP) * 100;
  return { level, inLevel, toNext, pct };
}

function ensureMotivation() {
  if (!App.state.motivation) App.state.motivation = { points: 0, badges: [], leaderboardEnabled: false };
  if (!Array.isArray(App.state.motivation.badges)) App.state.motivation.badges = [];
  if (!Array.isArray(App.state.personalGoals)) App.state.personalGoals = [];
  if (!App.state.challenges) App.state.challenges = { daily: [], weekly: [] };
}

function award(points, badge) {
  ensureMotivation();
  App.state.motivation.points = Math.max(0, (App.state.motivation.points || 0) + (points || 0));
  if (badge && !App.state.motivation.badges.includes(badge)) App.state.motivation.badges.push(badge);
  saveState(App.state);
}

function ensureLimitTimer() {
  if (!App.state.limitTimer) {
    App.state.limitTimer = { running: false, lastTs: null, msPerMinute: SIM_MS_PER_MINUTE };
  }
  if (!Number.isFinite(App.state.limitTimer.msPerMinute) || App.state.limitTimer.msPerMinute <= 0) {
    App.state.limitTimer.msPerMinute = SIM_MS_PER_MINUTE;
  }
}

function tickLimitTimer() {
  ensureLimitTimer();
  const goal = App.state.settings.dailyGoalMinutes || 0;
  const $notice = $("#limitNotice");
  const $txt = $("#limitNoticeText");
  if (!$notice.length || !$txt.length) return;

  if (goal <= 0) {
    $notice.prop("hidden", true);
    return;
  }

  $notice.prop("hidden", false);

  // start automatically when goal exists
  if (!App.state.limitTimer.running) {
    App.state.limitTimer.running = true;
    App.state.limitTimer.lastTs = Date.now();
    saveState(App.state);
  }

  const usage = getTodayUsage();
  const now = Date.now();
  const last = App.state.limitTimer.lastTs || now;
  const deltaMs = Math.max(0, now - last);
  const minsToAdd = Math.floor(deltaMs / App.state.limitTimer.msPerMinute);
  if (minsToAdd > 0) {
    // advance timer
    App.state.limitTimer.lastTs = last + minsToAdd * App.state.limitTimer.msPerMinute;
    // simulate usage increasing (and mostly in social apps for demo)
    usage.totalMinutes = (usage.totalMinutes || 0) + minsToAdd;
    if (usage.apps?.length) {
      const firstSocial = usage.apps.find((a) => a.category === "social") || usage.apps[0];
      firstSocial.minutes = (firstSocial.minutes || 0) + minsToAdd;
    }
    App.state.usageByDay[todayKey()] = usage;
    saveState(App.state);
    renderToday();
    renderSummary();
    renderGoals();
    renderChallenges();
  }

  const remaining = Math.max(0, goal - (usage.totalMinutes || 0));
  if (remaining <= 0) {
    $txt.text("Limite atteinte — téléphone bloqué (simulation).");
    if (!App.state.limitTimer._blockedNotified) {
      App.state.limitTimer._blockedNotified = true;
      saveState(App.state);
      showToast("Limite atteinte — blocage simulé activé.");
    }
    return;
  }

  // small “notification” text
  const h = Math.floor(remaining / 60);
  const m = remaining % 60;
  const remTxt = h > 0 ? `${h}h ${m}min` : `${m} min`;
  $txt.text(`Temps restant avant blocage: ${remTxt} (simulation)`);

  // warn when near 5 minutes
  if (remaining <= 5 && !App.state.limitTimer._warned5) {
    App.state.limitTimer._warned5 = true;
    saveState(App.state);
    showToast(`Attention: plus que ${remTxt} avant blocage (simulation).`);
  }
}

function ensureSeedWeek() {
  // Seed last 7 days completion dots based on streak, if not present.
  const base = new Date();
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - (6 - i));
    const k = todayKey(d);
    ensureUsageDayData(k);
  }
}

function showToast(msg) {
  const $t = $("#toast");
  $t.text(msg).prop("hidden", false);
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => $t.prop("hidden", true), 2200);
}

function setTitle(text) {
  $("#topbarTitle").text(text);
}

function updateNavigationArrows(viewName) {
  // Only update for index.html (SPA mode - when multipage is not "1")
  const isMultiPage = document.body?.dataset?.multipage === "1";
  if (isMultiPage) return; // Multi-page mode: each HTML file has its own arrows
  
  const $left = $("#topbarLeft");
  const $right = $("#topbarRight");
  if (!$left.length || !$right.length) return;
  
  const pageInfo = PAGE_ORDER[viewName] || { next: null, prev: null };
  const isWelcome = viewName === "welcome";
  const isOnboarding = viewName === "onboarding";
  
  // Clear existing navigation buttons (except menu)
  $left.find('[data-action="back"]').remove();
  $right.find('[data-action="next"]').remove();
  
  // Add back button (not on welcome page)
  if (!isWelcome && pageInfo.prev) {
    const $backBtn = $('<button class="icon-btn" type="button" data-action="back" aria-label="Retour" title="Retour"><span aria-hidden="true">←</span></button>');
    $left.prepend($backBtn);
  }
  
  // Add next button (on onboarding and other pages except last)
  if ((isOnboarding || (!isWelcome && pageInfo.next)) && pageInfo.next) {
    const $nextBtn = $('<button class="icon-btn" type="button" data-action="next" aria-label="Suivant" title="Suivant"><span aria-hidden="true">→</span></button>');
    $right.prepend($nextBtn);
  }
}

function setActiveView(name, { pushHistory = true } = {}) {
  const $views = $(".view");
  $views.removeClass("is-active");
  $views.filter(`[data-view="${name}"]`).addClass("is-active");

  App.view = name;
  if (pushHistory) App.history.push(name);

  // Update navigation arrows
  updateNavigationArrows(name);

  // Topbar behavior: welcome hides timer
  const isWelcome = name === "welcome";
  $('[data-action="timer"]').css("visibility", isWelcome ? "hidden" : "visible");

  if (isWelcome) setTitle("MindLock");
  else if (name === "onboarding") setTitle("Démarrage");
  else setTitle("MindLock");

  // Tabbar active state (map non-tab views)
  const tabView = ["today", "summary", "friends", "challenge"].includes(name) ? name : "today";
  $(".tab").removeClass("is-active").removeAttr("aria-current");
  $(`.tab[data-nav="${tabView}"]`).addClass("is-active").attr("aria-current", "page");
}

function openModal(id) {
  $(`#${id}`).prop("hidden", false);
}

function closeModal() {
  $(".modal").prop("hidden", true);
}

function renderUser() {
  // Anonymous by default
  const anon = "Anonyme";
  $("#userName, #userNameInline").text(anon);
  $("#welcomeInviter").text("Un ami");
  $("#welcomeStreak").text(App.state.streak.days);
  $("#todayStreak").text(App.state.streak.days);
}

function renderToday() {
  const usage = getTodayUsage();
  const goal = App.state.settings.dailyGoalMinutes || 0;
  const pct = goal > 0 ? clamp((usage.totalMinutes / goal) * 100, 0, 140) : 0;
  const deg = clamp((pct / 100) * 360, 0, 360);

  // Show usage in the center, and show the chosen target as "Objectif cible"
  $("#todayTime").text(minutesToClock(usage.totalMinutes || 0));
  if (goal > 0) {
    $(".ring__label").text(`Objectif cible: ${minutesToClock(goal)}`);
  } else {
    $(".ring__label").text("Aucun objectif cible");
  }

  const ringBg = `conic-gradient(var(--purple) 0deg, var(--purple) ${deg}deg, rgba(15,18,34,.08) ${deg}deg)`;
  $(".ring").css("background", ringBg);

  // Simulated “blocking” when exceeded
  const exceeded = goal > 0 && usage.totalMinutes > goal;
  $(".play__btn").toggleClass("is-locked", exceeded);
  if (exceeded) {
    $(".play__btn").attr("aria-label", "Limite dépassée (blocage simulé)");
    $(".goal-tip__sub").text("Limite dépassée — accès aux distractions bloqué (simulation)");
  } else {
    $(".play__btn").attr("aria-label", "Démarrer une session focus");
    $(".goal-tip__sub").text("Cliquez pour définir ou modifier l’objectif quotidien");
  }
}

function renderWeekDots() {
  const $root = $("#weekDots").empty();
  const goal = App.state.settings.dailyGoalMinutes || 0;
  const base = new Date();
  // Monday..Sunday order; approximate by last 7 days
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - (6 - i));
    const k = todayKey(d);
    const u = getUsageForDay(k);
    const isToday = k === todayKey();
    const ok = goal > 0 ? u.totalMinutes <= goal : true;
    const $dot = $(
      `<button class="daydot" type="button" data-action="selectSummaryDay" data-date="${k}" aria-label=""></button>`
    );
    const label = d.toLocaleDateString("fr-FR", { weekday: "long", day: "2-digit", month: "long" });
    $dot.attr("aria-label", `Voir l’utilisation du ${label}`);
    $dot.html("&nbsp;");
    if (ok) $dot.addClass("is-ok");
    if (isToday) $dot.addClass("is-today");
    const selectedKey = App.ui.summaryDateKey || todayKey();
    if (k === selectedKey) $dot.addClass("is-selected");
    $root.append($dot);
  }
}

function renderSummary() {
  const selectedKey = App.ui.summaryDateKey || todayKey();
  const usage = getUsageForDay(selectedKey);
  const wellbeing = buildWellbeingForKey(selectedKey);
  const goalMinutes = App.state.settings.dailyGoalMinutes || 0;
  $("#summaryTotal").text(minutesToHhMm(usage.totalMinutes));
  $("#summaryGoal").text(goalMinutes > 0 ? minutesToHhMm(goalMinutes) : "—");
  const d = parseDayKey(selectedKey);
  const isToday = selectedKey === todayKey();
  const dateLabel = d.toLocaleDateString("fr-FR", { weekday: "long", day: "2-digit", month: "long" });
  $("#summaryDate").text(isToday ? `Aujourd’hui ${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long" })}` : dateLabel);

  const $bars = $("#usageBars").empty();
  const max = Math.max(1, ...usage.apps.map((a) => a.minutes));
  usage.apps.forEach((app, idx) => {
    const w = clamp((app.minutes / max) * 100, 6, 100);
    const klass =
      app.color === "pink" ? "bar--pink" : app.color === "blue" ? "bar--blue" : app.color === "teal" ? "bar--teal" : "";
    const $row = $('<div class="bar-row"></div>');
    const $bar = $(`<div class="bar ${klass}" style="width:${w}%"></div>`);
    if (idx === 0) $bar.append('<div class="bar__stripe" aria-hidden="true"></div>');
    $row.append($bar);
    $row.append(`<div class="bar-meta">${app.minutes}min</div>`);
    $bars.append($row);
  });

  const goal = App.state.settings.dailyGoalMinutes || 0;
  const diff = goal > 0 ? Math.round((1 - usage.totalMinutes / goal) * 100) : 20;
  const safeDiff = clamp(diff, -80, 80);
  if (safeDiff >= 0) {
    $("#highlightText").text(
      isToday
        ? `Votre temps d’écran était ${safeDiff}% inférieur à votre objectif aujourd’hui. Continue !`
        : `Ce jour-là, votre temps d’écran était ${safeDiff}% inférieur à votre objectif. Continue !`
    );
  } else {
    $("#highlightText").text(
      isToday
        ? `Votre temps d’écran dépasse l’objectif de ${Math.abs(safeDiff)}% aujourd’hui. Respirez, ajustez, et repartez !`
        : `Ce jour-là, votre temps d’écran dépassait l’objectif de ${Math.abs(safeDiff)}%. Respirez, ajustez, et repartez !`
    );
  }

  // Wellbeing cards (if present on the page)
  if ($("#pickupCount").length) $("#pickupCount").text(String(wellbeing.pickupCount));
  if ($("#moodLabel").length) $("#moodLabel").text(wellbeing.moodLabel);
  if ($("#moodEmoji").length) $("#moodEmoji").text(wellbeing.moodEmoji);
  if ($("#moodTime").length) $("#moodTime").text(wellbeing.moodTime);
  if ($("#dayNote").length) $("#dayNote").val(wellbeing.note);
}

function renderFriends() {
  const q = ($("#friendsSearch").val() || "").toString().trim().toLowerCase();
  const $list = $("#friendsList").empty();
  const items = App.state.friends.filter((f) => (!q ? true : f.name.toLowerCase().includes(q)));

  let currentGroup = null;
  items.forEach((f) => {
    const group = f.status === "invited" ? "Invités" : "Favoris";
    if (group !== currentGroup) {
      $list.append(`<div class="muted" style="margin:12px 12px 6px; font-weight:800;">${group}</div>`);
      currentGroup = group;
    }
    const $row = $(`
      <div class="friend">
        <div class="friend__left">
          <div class="avatar" aria-hidden="true">${f.emoji || "🙂"}</div>
          <div style="min-width:0;">
            <div class="friend__name">${f.name}</div>
            <div class="friend__sub">${f.sub}</div>
          </div>
        </div>
        <div class="friend__meta">
          <button type="button" data-action="pingFriend" data-id="${f.id}" aria-label="Relancer">↻</button>
          <button type="button" data-action="removeFriend" data-id="${f.id}" aria-label="Supprimer">×</button>
        </div>
      </div>
    `);
    $list.append($row);
  });
}

function goalStatus(goal) {
  if (!goal) return "en_cours";
  if (goal.type === "social_limit") {
    const m = getTodaySocialMinutes();
    return m <= goal.target ? "atteint" : "echoue";
  }
  if (goal.type === "focus_sessions") {
    const s = getTodayFocusSessions();
    return s >= goal.target ? "atteint" : "en_cours";
  }
  return "en_cours";
}

function goalProgress(goal) {
  if (!goal) return { current: 0, target: 1, pct: 0, label: "" };
  if (goal.type === "social_limit") {
    const current = getTodaySocialMinutes();
    const target = Math.max(1, goal.target);
    const pct = clamp((current / target) * 100, 0, 180);
    return { current, target, pct, label: `${Math.floor(current)} / ${target} min` };
  }
  if (goal.type === "focus_sessions") {
    const current = getTodayFocusSessions();
    const target = Math.max(1, goal.target);
    const pct = clamp((current / target) * 100, 0, 180);
    return { current, target, pct, label: `${current} / ${target} session(s)` };
  }
  return { current: 0, target: 1, pct: 0, label: "" };
}

function renderGoals() {
  const $list = $("#goalsList");
  if (!$list.length) return;

  ensureMotivation();
  const social = getTodaySocialMinutes();
  $("#socialMinutes").text(Math.floor(social));

  const { level } = getLevel(App.state.motivation.points || 0);
  $("#pointsChip").text(`${App.state.motivation.points || 0} pts`);
  $("#levelChip").text(`Niveau ${level}`);

  $list.empty();
  if (!App.state.personalGoals.length) {
    $list.append('<div class="muted" style="padding:0 6px;">Aucun objectif. Clique sur “Ajouter”.</div>');
    return;
  }

  App.state.personalGoals
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .forEach((g) => {
      const st = goalStatus(g);
      const prog = goalProgress(g);
      const chipClass = st === "atteint" ? "chip--ok" : st === "echoue" ? "chip--bad" : "chip--warn";
      const chipLabel = st === "atteint" ? "Atteint" : st === "echoue" ? "Échoué" : "En cours";
      const desc =
        g.type === "social_limit"
          ? `Objectif: ≤ ${g.target} min réseaux`
          : g.type === "focus_sessions"
            ? `Objectif: ≥ ${g.target} session(s) focus`
            : "Objectif personnalisé";

      const $item = $(`
        <article class="goal-item">
          <div class="goal-item__top">
            <div style="min-width:0;">
              <div class="goal-item__title">${g.title}</div>
              <div class="goal-item__desc">${desc}</div>
            </div>
            <div class="goal-item__actions">
              <button type="button" data-action="deleteGoal" data-id="${g.id}" aria-label="Supprimer">🗑</button>
            </div>
          </div>
          <div class="goal-item__meta">
            <span class="chip ${chipClass}">${chipLabel}</span>
            <span class="muted" style="font-weight:800;">${prog.label}</span>
          </div>
          <div class="progressbar" aria-hidden="true"><div class="progressbar__fill" style="width:${clamp(prog.pct, 0, 100)}%"></div></div>
        </article>
      `);
      $list.append($item);
    });
}

function challengeProgress(c) {
  if (!c) return { done: false, pct: 0, label: "" };
  if (c.type === "social_limit") {
    const m = getTodaySocialMinutes();
    const done = m <= c.target;
    const pct = clamp((m / Math.max(1, c.target)) * 100, 0, 180);
    return { done, pct: clamp(pct, 0, 100), label: `${Math.floor(m)} / ${c.target} min` };
  }
  if (c.type === "focus_sessions") {
    const s = getTodayFocusSessions();
    const done = s >= c.target;
    const pct = clamp((s / Math.max(1, c.target)) * 100, 0, 180);
    return { done, pct: clamp(pct, 0, 100), label: `${s} / ${c.target} session(s)` };
  }
  if (c.type === "days_under_goal") {
    const goal = App.state.settings.dailyGoalMinutes || 0;
    const base = new Date();
    let count = 0;
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const u = App.state.usageByDay[todayKey(d)];
      if (!u) continue;
      if (goal > 0 && u.totalMinutes <= goal) count += 1;
    }
    const done = count >= c.target;
    const pct = clamp((count / Math.max(1, c.target)) * 100, 0, 100);
    return { done, pct, label: `${count} / ${c.target} jours` };
  }
  return { done: false, pct: 0, label: "" };
}

function renderChallenges() {
  const $daily = $("#dailyChallenges");
  const $weekly = $("#weeklyChallenges");
  if (!$daily.length && !$weekly.length) return;

  ensureMotivation();
  const pts = App.state.motivation.points || 0;
  const lvl = getLevel(pts);
  $("#pointsTotal").text(pts);
  $("#userLevel").text(lvl.level);
  $("#nextLevel").text(lvl.toNext);
  $("#levelProgress").css("width", `${clamp(lvl.pct, 0, 100)}%`);

  const badges = [
    { id: "starter", icon: "🌱", label: "Starter", at: 0 },
    { id: "steady", icon: "🧠", label: "Constance", at: 200 },
    { id: "warrior", icon: "🏆", label: "Warrior", at: 500 },
    { id: "zen", icon: "🧘", label: "Zen", at: 800 },
  ];
  const $grid = $("#badgeGrid");
  if ($grid.length) {
    $grid.empty();
    badges.forEach((b) => {
      const unlocked = pts >= b.at || App.state.motivation.badges.includes(b.id);
      const $b = $(`<div class="badge ${unlocked ? "" : "is-locked"}" title="${b.label}">${b.icon}</div>`);
      $grid.append($b);
      if (unlocked && !App.state.motivation.badges.includes(b.id)) App.state.motivation.badges.push(b.id);
    });
    saveState(App.state);
  }

  function renderList($root, items) {
    if (!$root.length) return;
    $root.empty();
    items.forEach((c) => {
      const prog = challengeProgress(c);
      const doneChip = prog.done ? '<span class="chip chip--ok">Atteint</span>' : '<span class="chip chip--warn">En cours</span>';
      const btn = prog.done
        ? `<button class="btn btn--soft" type="button" data-action="claimReward" data-id="${c.id}">Réclamer +${c.reward}</button>`
        : `<button class="btn btn--soft" type="button" data-action="nudgeChallenge">Conseil</button>`;
      $root.append(`
        <article class="challenge">
          <div class="challenge__top">
            <div style="min-width:0;">
              <div class="challenge__title">${c.title}</div>
              <div class="challenge__desc">${c.desc}</div>
            </div>
            <div class="challenge__right">
              <div class="challenge__pts">+${c.reward} pts</div>
              <div style="margin-top:8px;">${doneChip}</div>
            </div>
          </div>
          <div class="goal-item__meta" style="padding:0; margin-top:12px;">
            <span class="muted" style="font-weight:800;">${prog.label}</span>
            <span>${btn}</span>
          </div>
          <div class="progressbar" aria-hidden="true"><div class="progressbar__fill" style="width:${prog.pct}%"></div></div>
        </article>
      `);
    });
  }

  renderList($daily, App.state.challenges.daily || []);
  renderList($weekly, App.state.challenges.weekly || []);

  const $lb = $("#leaderboard");
  const enabled = !!App.state.motivation.leaderboardEnabled;
  $("#leaderboardBtn").text(enabled ? "Masquer le classement" : "Afficher le classement");
  if ($lb.length) $lb.prop("hidden", !enabled);
  if ($lb.length && enabled) {
    const rows = [
      { name: App.state.user.name || "Vous", points: pts, emoji: "🙂" },
      { name: "Kate", points: Math.max(0, pts - 40), emoji: "👩‍🦱" },
      { name: "Amina", points: Math.max(0, pts - 85), emoji: "👩🏽" },
      { name: "Kelvin", points: Math.max(0, pts - 120), emoji: "👨🏻‍🦱" },
    ].sort((a, b) => b.points - a.points);
    $lb.empty();
    rows.forEach((r, i) => {
      $lb.append(`
        <div class="lb-row">
          <div class="lb-left">
            <div class="lb-rank">${i + 1}</div>
            <div class="avatar" aria-hidden="true">${r.emoji}</div>
            <div style="font-weight:900;">${r.name}</div>
          </div>
          <div style="font-weight:900; color: rgba(111,91,255,.95);">${r.points} pts</div>
        </div>
      `);
    });
  }
}

function renderAll() {
  renderUser();
  renderToday();
  renderWeekDots();
  renderSummary();
  renderFriends();
  renderGoals();
  renderChallenges();
}

function bootstrap() {
  if (RESET_ON_EVERY_LOAD) {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  App.state = loadState() || defaultState();
  App.ui.summaryDateKey = todayKey();
  ensureSeedWeek();
  ensureMotivation();
  ensureLimitTimer();
  saveState(App.state);

  // Initial view (multi-page friendly): from body data attribute or fallback.
  const initialViewFromBody = document.body?.dataset?.initialView || "welcome";
  // Support deep-links like index.html#view=today or index.html#today
  const rawHash = (window.location.hash || "").replace(/^#/, "");
  let initialView = initialViewFromBody;
  if (rawHash) {
    const params = new URLSearchParams(rawHash.startsWith("view=") ? rawHash : "");
    const fromParam = params.get("view");
    const fromSimpleHash = !fromParam ? rawHash : null;
    const candidate = (fromParam || fromSimpleHash || "").trim();
    if (candidate) initialView = candidate;
  }
  
  // Check if we're on a page with static content (goals, challenges) that doesn't use the view system
  const hasViews = $(".view").length > 0;
  if (hasViews) {
    setActiveView(initialView, { pushHistory: false });
  } else {
    // For static pages, just set the view name for reference
    App.view = initialView;
  }
  
  renderAll();
  updateActiveSidebarLink();
  updateNavigationArrows(initialView);

  // Splash animation - show on every page refresh (all pages)
  showSplashAnimation();
}

function showSplashAnimation() {
  try {
    // Only show the animated intro on the first visit (persisted separately from app state).
    try {
      if (localStorage.getItem(SPLASH_KEY) === "1") return;
    } catch {
      // If storage is blocked, just show it every time.
    }

    let $splash = $("#splash");
    
    // If splash doesn't exist, create it
    if (!$splash.length) {
      const splashHtml = `
        <div class="splash" id="splash" aria-hidden="true">
          <div class="splash__logo" id="splashLogo" aria-label="MindLock">MindLock</div>
        </div>
      `;
      // Insert at the beginning of body, before app-shell
      const $appShell = $(".app-shell");
      if ($appShell.length) {
        $appShell.before(splashHtml);
      } else {
        $("body").prepend(splashHtml);
      }
      $splash = $("#splash");
    }
    
    if ($splash.length) {
      // Mark as seen (so it only runs once)
      try {
        localStorage.setItem(SPLASH_KEY, "1");
      } catch {
        // ignore
      }

      // Build letter-by-letter spans like the provided example
      const logoEl = document.getElementById("splashLogo");
      if (logoEl) {
        const text = (logoEl.textContent || "MindLock").toString();
        logoEl.textContent = "";
        [...text].forEach((letter, i) => {
          const span = document.createElement("span");
          span.textContent = letter;
          span.style.animationDelay = `${i * 0.12}s`;
          logoEl.appendChild(span);
        });
      }

      // Reset splash state
      $splash.removeClass("is-active is-hide");
      $splash.removeAttr("style");
      
      // Show splash animation on every refresh
      setTimeout(() => {
        $splash.addClass("is-active");
      }, 50);
      
      setTimeout(() => {
        $splash.addClass("is-hide");
      }, 3000);
      
      setTimeout(() => {
        // COMPLETELY disable splash to prevent blocking
        $splash.removeClass("is-active is-hide");
        $splash.css({
          "pointer-events": "none",
          "visibility": "hidden",
          "display": "none",
          "z-index": "-1",
          "opacity": "0"
        });
      }, 3600);
    }
  } catch (err) {
    console.error("Error showing splash animation:", err);
  }
}

function handleNav(target) {
  const isMultiPage = document.body?.dataset?.multipage === "1";
  const pageMap = {
    welcome: "welcome.html",
    onboarding: "onboarding.html",
    today: "today.html",
    summary: "summary.html",
    friends: "friends.html",
    goals: "goals.html",
    challenge: "challenges.html",
  };

  if (isMultiPage && pageMap[target]) {
    window.location.href = `./${pageMap[target]}`;
    return;
  }

  if (target === "profile") {
    showToast("Écran en cours — démo web (prototype).");
    return;
  }
  setActiveView(target);
}

// Page order for navigation
const PAGE_ORDER = {
  welcome: { next: "onboarding", prev: null },
  onboarding: { next: "today", prev: "welcome" },
  today: { next: "summary", prev: "onboarding" },
  summary: { next: "friends", prev: "today" },
  friends: { next: "challenges", prev: "summary" },
  challenges: { next: "goals", prev: "friends" },
  goals: { next: null, prev: "challenges" },
};

function handleBack() {
  const isMultiPage = document.body?.dataset?.multipage === "1";
  const currentPage = App.view || document.body?.dataset?.initialView || "welcome";
  const pageInfo = PAGE_ORDER[currentPage];
  
  if (isMultiPage) {
    // Multi-page mode: use browser history or page order
    if (pageInfo && pageInfo.prev) {
      const pageMap = {
        welcome: "welcome.html",
        onboarding: "onboarding.html",
        today: "today.html",
        summary: "summary.html",
        friends: "friends.html",
        goals: "goals.html",
        challenges: "challenges.html",
      };
      window.location.href = `./${pageMap[pageInfo.prev]}`;
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = "./welcome.html";
    }
    return;
  }
  // Single-page mode: use app history or page order
  if (pageInfo && pageInfo.prev) {
    setActiveView(pageInfo.prev);
  } else if (App.history.length <= 1) {
    setActiveView("welcome", { pushHistory: true });
  } else {
    App.history.pop();
    const prev = App.history.pop() || "welcome";
    setActiveView(prev);
  }
}

function handleNext() {
  const isMultiPage = document.body?.dataset?.multipage === "1";
  const currentPage = App.view || document.body?.dataset?.initialView || "welcome";
  const pageInfo = PAGE_ORDER[currentPage];
  
  if (!pageInfo || !pageInfo.next) {
    showToast("Dernière page atteinte.");
    return;
  }
  
  if (isMultiPage) {
    const pageMap = {
      welcome: "welcome.html",
      onboarding: "onboarding.html",
      today: "today.html",
      summary: "summary.html",
      friends: "friends.html",
      goals: "goals.html",
      challenges: "challenges.html",
    };
    window.location.href = `./${pageMap[pageInfo.next]}`;
    return;
  }
  
  setActiveView(pageInfo.next);
}

function toggleMenu() {
  const sidebar = document.getElementById("sidebar");
  if (!sidebar) return;
  
  const isHidden = sidebar.hasAttribute("hidden");
  if (isHidden) {
    // Open menu
    sidebar.removeAttribute("hidden");
    sidebar.style.visibility = "visible";
    sidebar.style.pointerEvents = "auto";
    sidebar.style.display = "block";
    // Force reflow
    void sidebar.offsetWidth;
    setTimeout(() => {
      sidebar.classList.add("is-open");
    }, 10);
  } else {
    // Close menu
    closeMenu();
  }
}

function closeMenu() {
  const sidebar = document.getElementById("sidebar");
  if (!sidebar) return;
  
  sidebar.classList.remove("is-open");
  setTimeout(() => {
    sidebar.setAttribute("hidden", "true");
    sidebar.style.visibility = "hidden";
    sidebar.style.pointerEvents = "none";
  }, 300);
}

function updateActiveSidebarLink() {
  const currentPath = window.location.pathname;
  const filename = currentPath.split("/").pop() || "welcome.html";
  $(".sidebar__link").removeClass("is-active");
  $(`.sidebar__link[href="./${filename}"]`).addClass("is-active");
}

function toggleChoice($btn) {
  $btn.toggleClass("is-selected");
}

function getSelectedChoices() {
  const selected = [];
  $(".choice.is-selected").each((_, el) => selected.push($(el).data("choice")));
  return selected;
}

$(document).ready(() => {
  bootstrap();
  
  // CRITICAL FIX: Ensure all interactive elements are clickable
  function forceInteractivity() {
    // Force all interactive elements to be clickable
    document.querySelectorAll('.icon-btn, .choice, .btn, .tab, .sidebar__link, [data-action], button, a').forEach(el => {
      if (el && !el.closest('.splash.is-active')) {
        el.style.pointerEvents = 'auto';
        el.style.cursor = 'pointer';
        el.style.zIndex = '100';
      }
    });
    
    // COMPLETELY disable splash if not active
    const splash = document.getElementById('splash');
    if (splash) {
      const isActive = splash.classList.contains('is-active');
      const isHiding = splash.classList.contains('is-hide');
      if (!isActive || isHiding) {
        splash.style.pointerEvents = 'none';
        splash.style.visibility = 'hidden';
        splash.style.zIndex = '-1';
        if (isHiding) {
          setTimeout(() => {
            splash.style.display = 'none';
          }, 600);
        }
      }
    }
    
    // Ensure sidebar doesn't block when hidden, but allow it when open
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      if (sidebar.hasAttribute('hidden')) {
        sidebar.style.pointerEvents = 'none';
        sidebar.style.visibility = 'hidden';
      } else if (sidebar.classList.contains('is-open')) {
        sidebar.style.pointerEvents = 'auto';
        sidebar.style.visibility = 'visible';
      }
    }
    
    // Ensure views are interactive
    document.querySelectorAll('.view.is-active, .screen').forEach(el => {
      if (el) {
        el.style.pointerEvents = 'auto';
        el.style.zIndex = '10';
      }
    });
    
    // Ensure menu button and back button are always clickable
    const menuBtn = document.querySelector('[data-action="toggleMenu"]');
    if (menuBtn) {
      menuBtn.style.pointerEvents = 'auto';
      menuBtn.style.cursor = 'pointer';
      menuBtn.style.zIndex = '1000';
    }
    const backBtn = document.querySelector('[data-action="back"]');
    if (backBtn) {
      backBtn.style.pointerEvents = 'auto';
      backBtn.style.cursor = 'pointer';
      backBtn.style.zIndex = '1000';
    }
    const nextBtn = document.querySelector('[data-action="next"]');
    if (nextBtn) {
      nextBtn.style.pointerEvents = 'auto';
      nextBtn.style.cursor = 'pointer';
      nextBtn.style.zIndex = '1000';
    }
  }
  
  // Run immediately and repeatedly to ensure interactivity
  forceInteractivity();
  setTimeout(forceInteractivity, 50);
  setTimeout(forceInteractivity, 100);
  setTimeout(forceInteractivity, 300);
  setTimeout(forceInteractivity, 500);
  setTimeout(forceInteractivity, 1000);
  setTimeout(forceInteractivity, 1800); // After splash animation completes
  
  // Additional safety: Force interactivity on window load
  window.addEventListener('load', () => {
    setTimeout(forceInteractivity, 100);
    setTimeout(forceInteractivity, 500);
  });
  
  // Force interactivity on any click (fallback)
  document.addEventListener('click', function(e) {
    // If click doesn't work, force enable the element
    const target = e.target;
    if (target && target.style) {
      target.style.pointerEvents = 'auto';
      target.style.cursor = 'pointer';
    }
  }, true);
  
  // Make title clickable to refresh the page (global handler)
  $(document).on("click", "#topbarTitle", function(e) {
    e.preventDefault();
    e.stopPropagation();
    // Full refresh so the splash animation plays again and state is re-hydrated.
    window.location.reload();
    return false;
  });
  
  // Add cursor pointer style to title
  function makeTitleClickable() {
    const $title = $("#topbarTitle");
    if ($title.length) {
      $title.css("cursor", "pointer");
    }
  }
  
  // Initialize title clickability
  makeTitleClickable();
  
  // Re-initialize after DOM updates
  setTimeout(makeTitleClickable, 100);
  setTimeout(makeTitleClickable, 500);
  setTimeout(makeTitleClickable, 1000);
  
  // Direct event listener for menu button and back button as fallback
  document.addEventListener('click', function(e) {
    const target = e.target.closest('[data-action="toggleMenu"]');
    if (target) {
      e.preventDefault();
      e.stopPropagation();
      toggleMenu();
      updateActiveSidebarLink();
      return false;
    }
    
    const backTarget = e.target.closest('[data-action="back"]');
    if (backTarget) {
      e.preventDefault();
      e.stopPropagation();
      handleBack();
      return false;
    }
    
    const nextTarget = e.target.closest('[data-action="next"]');
    if (nextTarget) {
      e.preventDefault();
      e.stopPropagation();
      handleNext();
      return false;
    }
    
    const closeTarget = e.target.closest('[data-action="closeMenu"]');
    if (closeTarget) {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      return false;
    }
  }, true);
  
  // Update the "time remaining before block" notice (simulation)
  setInterval(() => tickLimitTimer(), 1000);

  // Global actions - Force interactivity
  $(document).on("click", "[data-action]", function(e) {
    e.preventDefault();
    e.stopPropagation();
    const action = $(this).data("action");
    if (action === "toggleMenu") {
      toggleMenu();
      updateActiveSidebarLink();
      return false;
    }
    if (action === "closeMenu") {
      closeMenu();
      return false;
    }
    if (action === "back") {
      handleBack();
      return false;
    }
    if (action === "next") {
      handleNext();
      return false;
    }
    if (action === "timer") showToast("Minuteur: démo — configure un objectif et surveille le temps restant.");
    if (action === "appleSignIn") {
      App.state.onboarding.completed = false;
      saveState(App.state);
      // Force navigation to onboarding page
      const isMultiPage = document.body?.dataset?.multipage === "1";
      if (isMultiPage) {
        window.location.href = "./onboarding.html";
      } else {
        handleNav("onboarding");
      }
      showToast("Connexion simulée. Configure ton objectif.");
    }
    if (action === "googleSignIn") {
      App.state.onboarding.completed = false;
      saveState(App.state);
      // Force navigation to onboarding page
      const isMultiPage = document.body?.dataset?.multipage === "1";
      if (isMultiPage) {
        window.location.href = "./onboarding.html";
      } else {
        handleNav("onboarding");
      }
      showToast("Connexion Google simulée.");
    }
    if (action === "continueOnboarding") {
      const goals = getSelectedChoices();
      if (goals.length === 0) {
        showToast("Choisis au moins 1 objectif.");
        return;
      }
      App.state.onboarding.goals = goals;
      App.state.onboarding.completed = true;
      saveState(App.state);
      handleNav("today");
      renderAll();
      showToast("Objectifs enregistrés.");
    }
    if (action === "openGoal") {
      // Ensure modal exists
      let $modal = $("#goalModal");
      if (!$modal.length) {
        console.warn("goalModal not found, waiting...");
        setTimeout(() => {
          if ($("#goalModal").length) {
            openGoalModal();
          } else {
            showToast("Erreur: Le modal n'est pas disponible. Rechargez la page.");
          }
        }, 500);
        return;
      }
      
      openGoalModal();
    }
    if (action === "closeModal") closeModal();
    if (action === "startFocus") {
      const usage = getTodayUsage();
      const goal = App.state.settings.dailyGoalMinutes || 0;
      if (goal > 0 && usage.totalMinutes > goal) {
        showToast("Limite dépassée — blocage simulé.");
        return;
      }
      // Simulate a focus session by reducing usage a bit or incrementing streak
      App.state.focus.lastSessionMinutes = 25;
      App.state.streak.days = clamp((App.state.streak.days || 0) + 1, 0, 999);
      award(15, null);
      showToast("Session focus 25min démarrée (simulée).");
      saveState(App.state);
      renderAll();
    }
    if (action === "pickDate") showToast("Sélection date: démo.");
    if (action === "inviteFriends") showToast("Invitation envoyée (simulé).");
    if (action === "pingFriend") showToast("Relance envoyée (simulé).");
    if (action === "removeFriend") {
      const id = $(e.currentTarget).data("id");
      App.state.friends = App.state.friends.filter((f) => f.id !== id);
      saveState(App.state);
      renderFriends();
      showToast("Supprimé.");
    }
    if (action === "openAddGoal") openModal("addGoalModal");
    if (action === "deleteGoal") {
      const id = $(e.currentTarget).data("id");
      App.state.personalGoals = (App.state.personalGoals || []).filter((g) => g.id !== id);
      saveState(App.state);
      renderGoals();
      showToast("Objectif supprimé.");
    }
    if (action === "claimReward") {
      const id = $(e.currentTarget).data("id");
      const key = `mindlock:claimed:${todayKey()}:${id}`;
      if (sessionStorage.getItem(key)) {
        showToast("Récompense déjà réclamée.");
        return;
      }
      const all = [...(App.state.challenges?.daily || []), ...(App.state.challenges?.weekly || [])];
      const c = all.find((x) => x.id === id);
      if (!c) return;
      const prog = challengeProgress(c);
      if (!prog.done) {
        showToast("Défi pas encore atteint.");
        return;
      }
      sessionStorage.setItem(key, "1");
      award(c.reward || 0, null);
      showToast(`+${c.reward} points !`);
      renderChallenges();
    }
    if (action === "toggleLeaderboard") {
      ensureMotivation();
      App.state.motivation.leaderboardEnabled = !App.state.motivation.leaderboardEnabled;
      saveState(App.state);
      renderChallenges();
    }
    if (action === "nudgeChallenge") showToast("Astuce: active un focus 25min et ferme les apps sociales.");
    if (action === "selectSummaryDay") {
      const $t = $(this);
      const k = ($t.attr("data-date") || $t.data("date") || "").toString();
      if (!k) return false;
      App.ui.summaryDateKey = k;
      // Keep week dots selection + summary in sync
      renderWeekDots();
      renderSummary();
      showToast(`Résumé: ${parseDayKey(k).toLocaleDateString("fr-FR", { day: "2-digit", month: "long" })}`);
      return false;
    }
  });
  
  function openGoalModal() {
    // Use existing goal if set, otherwise show empty
    const currentGoal = App.state?.settings?.dailyGoalMinutes;
    const $input = $("#goalMinutes");
    const $buttons = $("[data-quick-goal]");
    
    if (currentGoal && currentGoal > 0 && $input.length) {
      $input.val(currentGoal);
      // Highlight the matching quick goal button if exists
      $buttons.removeClass("btn--primary").addClass("btn--soft");
      $(`[data-quick-goal="${currentGoal}"]`).removeClass("btn--soft").addClass("btn--primary");
    } else {
      // No goal set yet - leave empty
      if ($input.length) {
        $input.val("");
      }
      $buttons.removeClass("btn--primary").addClass("btn--soft");
    }
    
    openModal("goalModal");
    
    // Ensure buttons are clickable after modal opens
    setTimeout(() => {
      ensureQuickGoalButtonsClickable();
      $("#goalMinutes").focus();
    }, 300);
  }
  
  // Ensure quick goal buttons are always clickable when modal is visible
  function ensureQuickGoalButtonsClickable() {
    const $modal = $("#goalModal");
    if ($modal.length && !$modal.prop("hidden")) {
      $("[data-quick-goal]").css({
        "pointer-events": "auto",
        "cursor": "pointer",
        "z-index": "1000"
      });
    }
  }
  
  // Check when modal opens
  const modalObserver = new MutationObserver(function(mutations) {
    mutations.forEach(function(mutation) {
      if (mutation.type === 'attributes' && mutation.attributeName === 'hidden') {
        const $modal = $("#goalModal");
        if ($modal.length && !$modal.prop("hidden")) {
          setTimeout(ensureQuickGoalButtonsClickable, 100);
        }
      }
    });
  });
  
  // Observe modal for changes
  setTimeout(() => {
    const $modal = $("#goalModal");
    if ($modal.length) {
      modalObserver.observe($modal[0], {
        attributes: true,
        attributeFilter: ['hidden']
      });
    }
  }, 1000);
  
  // Also check periodically
  setInterval(ensureQuickGoalButtonsClickable, 500);
  

  // Keyboard activate for goal tip
  $(document).on("keydown", ".goal-tip", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openModal("goalModal");
    }
  });

  // Choices
  $(document).on("click", ".choice", function(e) {
    e.stopPropagation();
    toggleChoice($(this));
  });

  // Tabbar
  $(document).on("click", ".tab", function(e) {
    e.stopPropagation();
    handleNav($(this).data("nav"));
  });

  // Sidebar links: close menu on click
  $(document).on("click", ".sidebar__link", function(e) {
    e.stopPropagation();
    closeMenu();
  });

  // Friends search
  $("#friendsSearch").on("input", () => renderFriends());

  // Quick goal buttons - auto-save on click (delegated event for dynamically loaded content)
  $(document).on("click", "[data-quick-goal]", function(e) {
    e.preventDefault();
    e.stopPropagation();
    
    const $btn = $(this);
    const minutes = parseInt($btn.attr("data-quick-goal") || $btn.data("quick-goal"), 10);
    
    if (!Number.isFinite(minutes) || minutes < 10) {
      console.error("Invalid minutes:", minutes);
      return false;
    }
    
    // Ensure App.state is initialized
    if (!App.state) {
      App.state = loadState() || defaultState();
    }
    if (!App.state.settings) {
      App.state.settings = {};
    }
    
    // Set the value in the input
    const $input = $("#goalMinutes");
    if ($input.length) {
      $input.val(minutes);
    }
    
    // Automatically save the goal
    App.state.settings.dailyGoalMinutes = clamp(minutes, 10, 24 * 60);
    
    // Update today's usage to keep demo readable
    const key = todayKey();
    if (!App.state.usageByDay) {
      App.state.usageByDay = {};
    }
    const u = App.state.usageByDay[key] || { totalMinutes: 0, apps: [] };
    if (!u.apps || u.apps.length === 0) {
      const defaultStateData = defaultState();
      u.apps = defaultStateData.usageByDay[key]?.apps || [];
    }
    u.totalMinutes = clamp(u.totalMinutes, 0, 8 * 60);
    App.state.usageByDay[key] = u;
    
    saveState(App.state);
    
    // Close modal and update UI
    closeModal();
    renderAll();
    
    // Start (or restart) the simulated limit timer
    ensureLimitTimer();
    App.state.limitTimer.running = true;
    App.state.limitTimer.lastTs = Date.now();
    App.state.limitTimer._blockedNotified = false;
    App.state.limitTimer._warned5 = false;
    saveState(App.state);
    tickLimitTimer();
    
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    const timeStr = hours > 0 ? `${hours}h${mins > 0 ? ' ' + mins + 'min' : ''}`.trim() : `${mins}min`;
    showToast(`Objectif défini : ${timeStr}`);
    
    return false;
  });

  // Quick target buttons (goals modal) - just fill the input
  $(document).on("click", "[data-quick-target]", function(e) {
    e.preventDefault();
    e.stopPropagation();
    const v = parseInt($(this).attr("data-quick-target") || $(this).data("quick-target"), 10);
    if (!Number.isFinite(v) || v <= 0) return false;
    const $input = $("#goalTarget");
    if ($input.length) $input.val(v);
    return false;
  });

  // Auto-save when user types a valid value (with debounce)
  let goalInputTimeout;
  $("#goalMinutes").on("input", function() {
    clearTimeout(goalInputTimeout);
    const $input = $(this);
    const value = $input.val();
    
    // Only auto-save if it's a complete valid number
    goalInputTimeout = setTimeout(() => {
      const m = parseInt(value, 10);
      if (Number.isFinite(m) && m >= 10 && m <= 24 * 60) {
        // Highlight matching quick goal button if exists
        $("[data-quick-goal]").removeClass("btn--primary").addClass("btn--soft");
        $(`[data-quick-goal="${m}"]`).removeClass("btn--soft").addClass("btn--primary");
      }
    }, 500);
  });

  // Goal form - manual submit (still works for explicit save)
  $("#goalForm").on("submit", (e) => {
    e.preventDefault();
    const m = parseInt($("#goalMinutes").val(), 10);
    if (!Number.isFinite(m) || m < 10) {
      showToast("Veuillez entrer une durée valide (minimum 10 minutes).");
      return;
    }
    
    // Save the goal
    App.state.settings.dailyGoalMinutes = clamp(m, 10, 24 * 60);

    // Update today's usage to keep demo readable (simulate close to goal)
    const key = todayKey();
    const u = App.state.usageByDay[key] || { totalMinutes: 0, apps: [] };
    if (!u.apps?.length) u.apps = defaultState().usageByDay[key].apps;
    u.totalMinutes = clamp(u.totalMinutes, 0, 8 * 60);
    App.state.usageByDay[key] = u;

    saveState(App.state);
    closeModal();
    renderAll();
    // Start (or restart) the simulated limit timer
    ensureLimitTimer();
    App.state.limitTimer.running = true;
    App.state.limitTimer.lastTs = Date.now();
    App.state.limitTimer._blockedNotified = false;
    App.state.limitTimer._warned5 = false;
    saveState(App.state);
    tickLimitTimer();
    showToast("Objectif mis à jour. Minuteur démarré (simulation).");
  });

  // Add goal form (on goals page)
  $("#goalType").on("change", () => {
    const t = ($("#goalType").val() || "").toString();
    if (t === "social_limit") {
      $("#goalTarget").val(120);
      $("#goalHint").text("Ex: 120 = moins de 2h de réseaux sociaux");
    } else {
      $("#goalTarget").val(2);
      $("#goalHint").text("Ex: 2 = 2 sessions focus dans la journée");
    }
  });
  $("#addGoalForm").on("submit", (e) => {
    e.preventDefault();
    ensureMotivation();
    const type = ($("#goalType").val() || "social_limit").toString();
    const target = clamp(parseInt($("#goalTarget").val(), 10) || 1, 1, 24 * 60);
    const title =
      type === "social_limit"
        ? `Moins de ${Math.round(target / 60)}h de réseaux sociaux`
        : `${target} session(s) focus`;
    App.state.personalGoals.unshift({ id: uid("goal"), type, target, title, createdAt: Date.now() });
    award(10, null);
    saveState(App.state);
    closeModal();
    renderGoals();
    showToast("Objectif créé (+10 pts).");
  });
});


