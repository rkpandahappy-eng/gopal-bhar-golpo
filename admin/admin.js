// Gopal Bhar (Bengali) admin panel: add, edit and remove online stories, then
// publish. Saved to GitHub through /api/publish (Cloudflare Pages Function);
// the app downloads stories/bn.json and stories/en.json from GitHub Pages.

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const BN_UI = false; // admin labels in English; set true for Bengali labels
const FIRST_ID = 1001; // ids below this belong to stories inside the app
const GROUPS = [
  ['fun', 'মজার গল্প', 'Funny'],
  ['moral', 'নীতির গল্প', 'Moral'],
  ['court', 'রাজা ও গোপাল', 'King and Gopal'],
  ['village', 'গ্রামের জীবন', 'Village life'],
];

/** Escape text for HTML. */
const h = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let S = null; // { repo, sha, data: { or: {stories}, en: {stories} } }
let lang = { '#en': 'en', '#feedback': 'feedback' }[location.hash] || 'bn';
let dirty = false;
let password = '';
try { password = sessionStorage.getItem('admin_pw') || ''; } catch { /* private mode */ }

window.addEventListener('beforeunload', (e) => {
  if (dirty) { e.preventDefault(); e.returnValue = ''; }
});

function toast(msg, ms = 5000) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, ms);
}

class ApiError extends Error {
  constructor(code, detail, extra = {}) {
    super(detail || code);
    this.code = code;
    Object.assign(this, extra);
  }
}

async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(password ? { 'x-admin-password': password } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('offline', 'No internet, or the sign-in expired.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `http_${res.status}`, data.detail, data);
  return data;
}

const raw = (path) => `${S.rawBase || `https://raw.githubusercontent.com/${S.repo}/`}${S.sha}/${path}`;

async function loadData() {
  const out = {};
  for (const l of ['bn', 'en']) {
    const res = await fetch(raw(`stories/${l}.json`), { cache: 'no-store' });
    out[l] = res.ok ? await res.json() : { stories: [] };
    if (!Array.isArray(out[l].stories)) out[l].stories = [];
  }
  S.data = out;
}

// ---------------------------------------------------------------- start

async function start() {
  try {
    const s = await api('session');
    S = { repo: s.repo, sha: s.sha, rawBase: s.raw_base };
    await loadData();
    $('#live').textContent = s.email === 'admin' ? 'Signed in' : s.email;
    $('#live').hidden = false;
    $('#tabs').hidden = false;
    show();
  } catch (e) {
    if (e.code === 'not_signed_in') return showSignIn(e.auth);
    app.innerHTML = `<div class="errors">Could not open the admin panel: ${h(e.code)} ${h(e.message)}</div>`;
  }
}

function showSignIn(mode) {
  if (mode === 'not_configured' || mode === 'weak_password') {
    app.innerHTML = `<div class="card"><h1>Admin is not set up yet</h1>
      <p>In Cloudflare → this Pages project → Settings → Variables and Secrets, add
      <b>ADMIN_PASSWORD</b> (at least 12 characters) and <b>GITHUB_TOKEN</b>, then redeploy.</p>
      ${mode === 'weak_password' ? '<p class="warn">The password is shorter than 12 characters.</p>' : ''}</div>`;
    return;
  }
  app.innerHTML = `<form class="card" id="signin">
      <h1>Sign in</h1>
      <div class="field"><label for="pw">Admin password</label>
      <input type="password" id="pw" autocomplete="current-password" required></div>
      <button class="primary" type="submit">Sign in</button>
      <p class="muted small" id="msg"></p></form>`;
  $('#signin').addEventListener('submit', async (e) => {
    e.preventDefault();
    password = $('#pw').value;
    $('#msg').textContent = 'Checking…';
    try {
      await api('session');
      try { sessionStorage.setItem('admin_pw', password); } catch { /* ignore */ }
      start();
    } catch {
      $('#msg').textContent = 'Wrong password.';
    }
  });
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-tab]');
  if (!a || !S) return;
  e.preventDefault();
  if (dirty && !confirm('Leave without publishing? Your changes will be lost.')) return;
  dirty = false;
  lang = a.dataset.tab;
  history.replaceState(null, '', `#${lang}`);
  show();
});

/** Shows the open tab: a story list, or the readers' feedback. */
function show() {
  return lang === 'feedback' ? showFeedback() : showList();
}

function markTabs() {
  for (const a of document.querySelectorAll('[data-tab]')) {
    a.classList.toggle('on', a.dataset.tab === lang);
  }
}

// ---------------------------------------------------------------- list

function showList() {
  markTabs();
  const list = [...S.data[lang].stories].sort((a, b) => b.id - a.id);
  const groupName = (g) => (GROUPS.find((x) => x[0] === g) || [, g])[1];
  app.innerHTML = `
    <div class="hint">${BN_UI
      ? 'এখানে যোগ করা গল্প সবার অ্যাপে উপরে ‘নতুন’ চিহ্ন সহ দেখা যাবে। অ্যাপের ভেতরের পুরনো গল্প এখানে দেখা যায় না।'
      : 'Stories added here appear at the top of everyone\'s app with a NEW badge. Stories built into the app are not listed here.'}</div>
    <button class="primary newbtn" id="add">➕ ${BN_UI ? 'নতুন গল্প যোগ করুন' : 'Add a new story'}</button>
    <div class="card">
      <h2>${BN_UI ? 'অনলাইন গল্প' : 'Online stories'} <span class="badge">${list.length}</span></h2>
      ${list.length ? `<ul class="list">${list.map((s) => `
        <li data-id="${s.id}">
          ${s.art ? `<img class="thumb" src="${h(raw(s.art))}" alt="">` : '<div class="thumb"></div>'}
          <div class="names"><div class="or">${h(s.title)}</div>
          <div class="date">#${s.id} · ${h(s.added || '')} · ${(s.tags || []).map(groupName).map(h).join(', ')}</div></div>
          <span class="muted">›</span>
        </li>`).join('')}</ul>`
        : `<p class="muted">${BN_UI ? 'এখনও কোনো অনলাইন গল্প নেই।' : 'No online stories yet.'}</p>`}
    </div>`;
  $('#add').onclick = () => showForm(null);
  for (const li of app.querySelectorAll('li[data-id]')) {
    li.onclick = () => showForm(S.data[lang].stories.find((s) => s.id === Number(li.dataset.id)));
  }
}

// ---------------------------------------------------------------- feedback

async function showFeedback() {
  markTabs();
  app.innerHTML = '<p class="muted center">Loading…</p>';
  let d;
  try {
    d = await api('admin/feedback');
  } catch (e) {
    app.innerHTML = `<div class="errors">${e.code === 'db_missing'
      ? 'The feedback database is not connected yet.'
      : `Could not load feedback: ${h(e.code)}`}</div>`;
    return;
  }
  const when = (iso) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const name = (m) => `${h(m.title || m.story)} <span class="muted small">(${h(m.story)})</span>`;
  app.innerHTML = `
    <div class="hint">Messages readers sent from the app. Only you can see them. The app never sends readers' names or phone numbers.</div>
    <div class="card">
      <h2>Messages <span class="badge">${d.messages.length}</span></h2>
      ${d.messages.length ? `<ul class="list fb">${d.messages.map((m) => `
        <li><div class="names">
          <div class="date">${h(when(m.created))} · ${name(m)}${m.app ? ` · app ${h(m.app)}` : ''}</div>
          <div class="msg">${h(m.message)}</div></div>
          <button class="danger" data-del="${m.id}" title="Delete this message">🗑</button>
        </li>`).join('')}</ul>`
        : '<p class="muted">No messages yet.</p>'}
    </div>
    <div class="card">
      <h2>Most liked stories</h2>
      ${d.liked.length ? `<table class="liked"><tr><th>Story</th><th>😂</th><th>❤️</th></tr>${d.liked.map((r) => `
        <tr><td>${name(r)}</td><td>${r.laugh}</td><td>${r.love}</td></tr>`).join('')}</table>`
        : '<p class="muted">No reactions yet.</p>'}
    </div>`;
  for (const b of app.querySelectorAll('[data-del]')) {
    b.onclick = async () => {
      if (!confirm('Delete this message?')) return;
      try {
        await api('admin/feedback/delete', { method: 'POST', body: { ids: [Number(b.dataset.del)] } });
        toast('Deleted.');
        showFeedback();
      } catch (e) {
        toast(`Could not delete: ${e.code}`);
      }
    };
  }
}

// ---------------------------------------------------------------- form

let newImage = null; // { b64, url } for a picked picture
let removeImage = false;

function showForm(story) {
  newImage = null;
  removeImage = false;
  dirty = false;
  const bangla = lang === 'bn';
  const s = story || { title: '', paras: [], tags: [] };
  app.innerHTML = `
    <form class="card" id="form">
      <h1>${story ? (BN_UI ? 'গল্প বদলান' : 'Edit story') : (BN_UI ? 'নতুন গল্প' : 'New story')}
        <span class="muted small">${story ? `#${story.id}` : ''}</span></h1>
      <div class="field"><label for="title">${BN_UI ? 'গল্পের নাম (Title)' : 'Title'}</label>
        <input type="text" id="title" value="${h(s.title)}" required maxlength="120"></div>
      <div class="field"><label for="text">${BN_UI ? 'গল্প — প্রতিটি অনুচ্ছেদ নতুন লাইনে' : 'Story — one paragraph per line'}</label>
        <textarea id="text" class="story" required>${h(s.paras.join('\n\n'))}</textarea>
        <p class="muted small" id="count"></p><p class="warn" id="latin" hidden></p></div>
      <div class="field"><label>${BN_UI ? 'গল্পের দল (হোম পাতায়)' : 'Groups (on the home screen)'}</label>
        <div class="groups">${GROUPS.map(([id, o, e]) => `
          <label class="check"><input type="checkbox" name="g" value="${id}" ${(s.tags || []).includes(id) ? 'checked' : ''}> ${BN_UI ? o : e}</label>`).join('')}</div></div>
      <div class="field"><label>${BN_UI ? 'ছবি (ইচ্ছে হলে)' : 'Picture (optional)'}</label>
        <div class="photo">
          <img id="pic" class="square" alt="" ${s.art ? `src="${h(raw(s.art))}"` : 'hidden'}>
          <div><input type="file" id="file" accept="image/*">
          <p class="muted small">${BN_UI ? 'চৌকো করে কাটা হবে। ছবি না দিলে গল্প বলা গোপালের ছবি দেখাবে।' : 'Cropped to a square. Without a picture the app shows Gopal telling a story.'}</p>
          ${s.art ? `<label class="check"><input type="checkbox" id="nopic"> ${BN_UI ? 'ছবি সরান' : 'Remove picture'}</label>` : ''}</div>
        </div></div>
    </form>
    ${story ? `<button class="danger" id="del">🗑 ${BN_UI ? 'এই গল্প সরান' : 'Remove this story'}</button>` : ''}
    <div class="actions">
      <button type="button" id="back">← ${BN_UI ? 'পিছনে' : 'Back'}</button>
      <button class="primary" type="button" id="pub">${BN_UI ? 'প্রকাশ করুন' : 'Publish'} ✓</button>
    </div>`;

  const text = $('#text');
  const update = () => {
    const paras = toParas(text.value);
    $('#count').textContent = `${paras.length} ${BN_UI ? 'অনুচ্ছেদ' : 'paragraphs'} · ${paras.join('').length} ${BN_UI ? 'অক্ষর' : 'characters'}`;
    const latin = bangla && /[A-Za-z]{3,}/.test(text.value + $('#title').value);
    $('#latin').hidden = !latin;
    $('#latin').textContent = 'This Bengali story contains English letters.';
  };
  update();
  $('#form').addEventListener('input', () => { dirty = true; update(); });
  $('#file').onchange = async () => {
    const f = $('#file').files[0];
    if (!f) return;
    try {
      newImage = await squareJpeg(f);
      $('#pic').src = newImage.url;
      $('#pic').hidden = false;
      dirty = true;
    } catch {
      toast('This picture could not be read.');
    }
  };
  if ($('#nopic')) $('#nopic').onchange = (e) => { removeImage = e.target.checked; dirty = true; };
  $('#back').onclick = () => {
    if (dirty && !confirm('Leave without publishing? Your changes will be lost.')) return;
    dirty = false;
    showList();
  };
  $('#pub').onclick = () => save(story);
  if ($('#del')) {
    $('#del').onclick = async () => {
      if (!confirm(BN_UI ? `“${story.title}” সরাবেন? এটা সবার অ্যাপ থেকে চলে যাবে।` : `Remove “${story.title}” from everyone's app?`)) return;
      const stories = S.data[lang].stories.filter((x) => x.id !== story.id);
      await publish(stories, {}, `Remove ${lang} story ${story.id}: ${story.title}`);
    };
  }
}

const toParas = (v) => v.split(/\r?\n/).map((p) => p.trim()).filter(Boolean);

async function save(story) {
  const bangla = lang === 'bn';
  const title = $('#title').value.trim();
  const paras = toParas($('#text').value);
  const tags = [...document.querySelectorAll('input[name=g]:checked')].map((c) => c.value);
  const errors = [];
  if (!title) errors.push(BN_UI ? 'গল্পের নাম লিখুন।' : 'Write a title.');
  if (paras.length < 2) errors.push(BN_UI ? 'অন্তত দুটি অনুচ্ছেদ লিখুন।' : 'Write at least two paragraphs.');
  if (S.data[lang].stories.some((x) => x.title === title && x.id !== story?.id)) {
    errors.push(BN_UI ? 'এই নামে গল্প আগে থেকেই আছে।' : 'A story with this title already exists.');
  }
  if (errors.length) return toast(errors.join(' '));
  if (bangla && /[A-Za-z]{3,}/.test(title + paras.join(''))
      && !confirm('This Bengali story contains English letters. Publish anyway?')) return;

  const stories = [...S.data[lang].stories];
  const id = story ? story.id : Math.max(FIRST_ID - 1, ...stories.map((x) => x.id)) + 1;
  const entry = {
    id,
    title,
    added: story?.added || new Date().toISOString().slice(0, 10),
    tags,
    paras,
  };
  const images = {};
  if (newImage) {
    // A new file name each time, so phones never show an old copy.
    const path = `art/${lang}${id}-${Date.now() % 1000000}.jpg`;
    images[path] = newImage.b64;
    entry.art = path;
  } else if (story?.art && !removeImage) {
    entry.art = story.art;
  }
  const i = stories.findIndex((x) => x.id === id);
  if (i >= 0) stories[i] = entry; else stories.push(entry);
  await publish(stories, images, `${story ? 'Edit' : 'Add'} ${lang} story ${id}: ${title}`);
}

async function publish(stories, images, message) {
  const btn = $('#pub');
  if (btn) { btn.disabled = true; btn.textContent = 'Publishing…'; }
  const body = JSON.stringify({ stories }, null, 1) + '\n';
  try {
    const res = await api('publish', {
      method: 'POST',
      body: { base_sha: S.sha, message, files: { [`stories/${lang}.json`]: body }, images },
    });
    S.sha = res.sha;
    S.data[lang] = { stories };
    dirty = false;
    toast(BN_UI
      ? '✓ প্রকাশিত হল। ৫–১০ মিনিটে সবার অ্যাপে দেখা যাবে।'
      : '✓ Published. It reaches everyone\'s app in 5–10 minutes.', 7000);
    showList();
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'Publish ✓'; }
    if (e.code === 'changed_elsewhere') {
      toast('The stories changed in another window. Reloading — please try again.');
      const s = await api('session');
      S.sha = s.sha;
      await loadData();
      showList();
    } else {
      toast(`Could not publish: ${e.code}`);
    }
  }
}

/** Centre-crops a picture to a 640×640 JPEG; returns base64 and a preview URL. */
async function squareJpeg(file) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 640;
  canvas.getContext('2d').drawImage(
    bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 640, 640,
  );
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { url, b64: url.split(',')[1] };
}

start();
