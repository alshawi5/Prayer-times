const PRAYERS = [
  { key: 'Fajr',    label: 'Fajr',    icon: '🌙' },
  { key: 'Sunrise', label: 'Sunrise', icon: '🌅' },
  { key: 'Dhuhr',   label: 'Dhuhr',   icon: '☀️'  },
  { key: 'Asr',     label: 'Asr',     icon: '🌤️'  },
  { key: 'Maghrib', label: 'Maghrib', icon: '🌇' },
  { key: 'Isha',    label: 'Isha',    icon: '🌃' },
];

let timings = null;

/* ── Fetch (localStorage cache per day) ── */
async function fetchTimings() {
  const today = new Date().toISOString().split('T')[0];
  const cacheKey = `prayer_${today}`;
  const cached = localStorage.getItem(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  const res = await fetch(
    'https://api.aladhan.com/v1/timingsByCity?city=Manama&country=BH&method=8'
  );
  if (!res.ok) throw new Error('Network error');
  const json = await res.json();
  if (json.code !== 200) throw new Error(json.status);

  // Evict old days
  Object.keys(localStorage)
    .filter(k => k.startsWith('prayer_') && k !== cacheKey)
    .forEach(k => localStorage.removeItem(k));

  localStorage.setItem(cacheKey, JSON.stringify(json.data));
  return json.data;
}

/* ── Time helpers ── */
function parseTime(str) {
  const [h, m] = str.split(' ')[0].split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function fmt(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

/* ── Find next prayer ── */
function nextPrayer(now) {
  for (const p of PRAYERS) {
    const t = parseTime(timings[p.key]);
    if (t > now) return { ...p, time: t, tomorrow: false };
  }
  // All done today — wrap to tomorrow's Fajr
  const t = parseTime(timings['Fajr']);
  t.setDate(t.getDate() + 1);
  return { ...PRAYERS[0], time: t, tomorrow: true };
}

/* ── Render prayer list ── */
function renderList(now, next) {
  const list = document.getElementById('prayer-list');
  list.innerHTML = '';

  for (const p of PRAYERS) {
    const t = parseTime(timings[p.key]);
    const isPast = t < now;
    const isNext = p.key === next.key && !next.tomorrow;

    const row = document.createElement('div');
    row.className = `prayer-row${isPast ? ' past' : ''}${isNext ? ' next' : ''}`;
    row.innerHTML = `
      <span class="p-icon">${p.icon}</span>
      <span class="p-name">${p.label}</span>
      <span class="p-time">${timings[p.key].split(' ')[0]}</span>
      <span class="p-status">${isPast ? '✓' : isNext ? '→' : ''}</span>
    `;
    list.appendChild(row);
  }
}

/* ── Main tick (every second) ── */
function tick() {
  const now = new Date();

  // Live clock
  document.getElementById('clock').textContent = now.toTimeString().slice(0, 8);

  if (!timings) return;

  const next = nextPrayer(now);

  // Next prayer card
  document.getElementById('next-name').textContent = next.label;
  document.getElementById('next-at').textContent =
    `at ${next.time.toTimeString().slice(0, 5)}${next.tomorrow ? ' (tomorrow)' : ''}`;
  document.getElementById('countdown').textContent = fmt(next.time - now);

  renderList(now, next);
}

/* ── Set header dates ── */
function setDates(data) {
  document.getElementById('gregorian-date').textContent = data.date.readable;
  const h = data.date.hijri;
  document.getElementById('hijri-date').textContent =
    `${h.day} ${h.month.en} ${h.year} AH`;
}

/* ── Boot ── */
async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  const banner = document.getElementById('offline-banner');
  function syncBanner() {
    banner.classList.toggle('show', !navigator.onLine);
  }
  window.addEventListener('online', syncBanner);
  window.addEventListener('offline', syncBanner);
  syncBanner();

  try {
    const data = await fetchTimings();
    timings = data.timings;
    setDates(data);
  } catch {
    document.getElementById('prayer-list').innerHTML =
      '<div class="loading">Could not load times. Check your connection.</div>';
  }

  tick();
  setInterval(tick, 1000);
}

init();
