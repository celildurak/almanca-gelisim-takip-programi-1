{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const low = s => String(s || '').trim().toLocaleLowerCase('tr');
const { schedule, label, dayStart, daysBetween } = SRS;
const num = (v, d) => Number.isFinite(+v) && v !== null && v !== '' ? +v : d;
const ic = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  desteler: ic('<rect x="3" y="8" width="14" height="13" rx="2"/><path d="M7 8V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/>'),
  ekle: ic('<path d="M12 5v14M5 12h14"/>'), kartlar: ic('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  durum: ic('<path d="M5 20v-8M12 20V4M19 20v-5"/>'), aktar: ic('<path d="M7 4v14m0 0-3-3m3 3 3-3M17 20V6m0 0-3 3m3-3 3 3"/>'),
  x: ic('<path d="M6 6l12 12M18 6 6 18"/>'), undo: ic('<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  edit: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), set: ic('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
  say: ic('<path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>')
};
const LANGS = [['de-DE', 'Almanca'], ['en-US', 'İngilizce'], ['fr-FR', 'Fransızca'], ['es-ES', 'İspanyolca'], ['it-IT', 'İtalyanca'], ['tr-TR', 'Türkçe'], ['', 'Okuma kapalı']];

/* ---------- veri ---------- */
const decks = new Map(), cards = new Map(), log = new Map();
const M = { decks, cards, log };
let db = null;
const openDb = () => new Promise((ok, no) => {
  const r = indexedDB.open('kartlarim', 1);
  r.onupgradeneeded = () => ['decks', 'cards', 'log'].forEach(n => r.result.createObjectStore(n, { keyPath: 'id' }));
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const readAll = n => new Promise((ok, no) => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
// ch: {decks:[...], cards:[...], log:[...], del:{cards:[id]}}; hepsi tek işlemde yazılır.
function commit(ch) {
  for (const n in M) { (ch.del?.[n] || []).forEach(id => M[n].delete(id)); (ch[n] || []).forEach(o => M[n].set(o.id, o)); }
  if (!db) return Promise.resolve(false);
  return new Promise(ok => {
    const bad = () => { toast('Cihaza kaydedilemedi. Depolama alanı dolmuş olabilir; hemen yedek al.'); ok(false); };
    try {
      const t = db.transaction(['decks', 'cards', 'log'], 'readwrite');
      for (const n in M) { const s = t.objectStore(n); (ch.del?.[n] || []).forEach(id => s.delete(id)); (ch[n] || []).forEach(o => s.put(o)); }
      t.oncomplete = () => ok(true); t.onabort = bad;
    } catch (e) { bad(); }
  });
}
const newDeck = (name, o = {}) => ({ id: uid(), name: name.trim().slice(0, 120), lang: 'de-DE', newPer: 20, revPer: 200, auto: false, t: Date.now(), ...o });
let seq = 0;
const newCard = (deck, f, b, x = '', o = {}) => ({ id: uid(), deck, f, b, x, st: 'new', step: 0, ivl: 0, ease: 2.5, due: 0, reps: 0, lapses: 0, t: Date.now() + (seq++) / 1000, ...o });
const deckList = () => [...decks.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

/* ---------- sıra ---------- */
const isL = c => c.st === 'learn' || c.st === 'relearn';
function queues(id) {
  const d = decks.get(id), now = Date.now(), t0 = dayStart(now), end = dayStart(now, 1);
  let n0 = 0, r0 = 0;
  for (const l of log.values()) if (l.t >= t0 && l.d === id) { if (l.k === 'new') n0++; else if (l.k === 'review') r0++; }
  const N = [], L = [], R = [];
  for (const c of cards.values()) if (c.deck === id && !c.susp) { if (c.st === 'new') N.push(c); else if (isL(c)) L.push(c); else if (c.due < end) R.push(c); }
  N.sort((a, b) => a.t - b.t); L.sort((a, b) => a.due - b.due); R.sort((a, b) => a.due - b.due || (a.id < b.id ? -1 : 1));
  return { N: N.slice(0, Math.max(0, d.newPer - n0)), L, R: R.slice(0, Math.max(0, d.revPer - r0)), moreNew: N.length };
}

/* ---------- desteler ---------- */
const cnt = (q, cur) => `<span class="n${cur === 'n' ? ' cur' : ''}">${q.N.length} yeni</span><span class="l${cur === 'l' ? ' cur' : ''}">${q.L.length} öğreniliyor</span><span class="v${cur === 'v' ? ' cur' : ''}">${q.R.length} tekrar</span>`;
function renderDecks() {
  const D = deckList(); let tot = 0;
  const rows = D.map(d => { const q = queues(d.id), n = q.N.length + q.L.length + q.R.length; tot += n;
    return `<div class="deck"><div><h3>${esc(d.name)}</h3><div class="cnt">${n ? cnt(q) : '<span class="mute">Bugünlük bitti</span>'}</div></div><button class="ib" data-set="${esc(d.id)}" aria-label="${esc(d.name)} ayarları">${I.set}</button><button class="b ${n ? 'r' : 'o'}" data-go="${esc(d.id)}">Çalış</button></div>`; });
  $('#sum').textContent = !cards.size ? 'Aralıklı tekrarla ezberle.' : tot ? `Bugün ${tot} kart seni bekliyor.` : 'Bugünkü kartların bitti.';
  $('#decks').innerHTML = rows.join('') || `<div class="empty"><h3>İlk desteni oluştur</h3><p>Boş bir desteyle başla ya da Anki desteni ve kelime listeni getir.</p><div class="row"><button class="b r" id="first">Almanca destesi oluştur</button><a class="b o" href="#aktar" style="text-decoration:none">Kart getir</a></div></div>`;
}
$('#decks').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'first') { commit({ decks: [newDeck('Almanca')] }); location.hash = 'ekle'; }
  if (b.dataset.go) openStudy(b.dataset.go);
  if (b.dataset.set) deckDlg(decks.get(b.dataset.set));
});
$('#nd').onclick = () => deckDlg(null);
function show(html) { const d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => d.close()); }
function deckDlg(d) {
  const v = d || newDeck('');
  show(`<form id="df"><h3>${d ? 'Deste ayarları' : 'Yeni deste'}</h3><label class="f" for="df-n">Ad</label><input id="df-n" required maxlength="120" value="${esc(v.name)}">
  <label class="f" for="df-l">Sesli okuma dili</label><select id="df-l">${LANGS.map(([k, n]) => `<option value="${k}"${k === v.lang ? ' selected' : ''}>${n}</option>`).join('')}</select>
  <div class="two"><div><label class="f" for="df-w">Günlük yeni kart</label><input id="df-w" type="number" inputmode="numeric" min="0" max="9999" required value="${v.newPer}"></div><div><label class="f" for="df-r">Günlük en çok tekrar</label><input id="df-r" type="number" inputmode="numeric" min="0" max="9999" required value="${v.revPer}"></div></div>
  <label class="c"><input type="checkbox" id="df-a"${v.auto ? ' checked' : ''}>Kart açılınca otomatik oku</label>
  <div class="row"><button class="b r">Kaydet</button><button class="b o" type="button" data-x>Vazgeç</button>${d ? '<button class="b d" type="button" id="df-del">Desteyi sil</button>' : ''}</div></form>`);
  $('#df').onsubmit = e => { e.preventDefault(); const name = $('#df-n').value.trim(); if (!name) return;
    commit({ decks: [{ ...v, name, lang: $('#df-l').value, newPer: Math.round(+$('#df-w').value), revPer: Math.round(+$('#df-r').value), auto: $('#df-a').checked }] }); $('#dlg').close(); render(); };
  if (d) $('#df-del').onclick = () => {
    const cs = [...cards.values()].filter(c => c.deck === d.id);
    commit({ del: { decks: [d.id], cards: cs.map(c => c.id) } }); $('#dlg').close(); render();
    toast(`${d.name} ve ${cs.length} kartı silindi.`, () => { commit({ decks: [d], cards: cs }); render(); });
  };
}

/* ---------- çalışma ---------- */
const S = { id: null, cur: null, open: false, n: 0, at: 0, undo: [], timer: 0 };
$('#st-x').innerHTML = I.x; $('#st-u').innerHTML = I.undo; $('#st-e').innerHTML = I.edit;
function openStudy(id) { Object.assign(S, { id, n: 0, undo: [] }); $('#study').hidden = false; document.body.style.overflow = 'hidden'; next(); }
function closeStudy() { clearTimeout(S.timer); S.id = S.cur = null; $('#study').hidden = true; document.body.style.overflow = ''; hush(); render(); }
$('#st-x').onclick = closeStudy;
function next() {
  clearTimeout(S.timer); const q = queues(S.id), now = Date.now();
  let c = q.L.find(x => x.due <= now);
  if (!c && q.N.length && (!q.R.length || S.n % 4 === 3)) c = q.N[0];
  if (!c) c = q.R[0];
  if (!c) c = q.L.find(x => x.due <= now + 20 * 60000);
  S.cur = c || null; S.open = false; S.at = now; draw();
  const d = decks.get(S.id); if (c && d.auto && !c.rev) speak(c.f, d.lang);
}
const paint = t => esc(t).replace(/^(der|die|das)(?=\s)/i, m => `<span class="${m.toLowerCase()}">${m}</span>`).replace(/\n/g, '<br>');
function draw() {
  const q = queues(S.id), c = S.cur, d = decks.get(S.id);
  $('#st-u').disabled = !S.undo.length; $('#st-u').style.opacity = S.undo.length ? 1 : .3; $('#st-e').style.visibility = c ? '' : 'hidden';
  $('#st-c').innerHTML = cnt(q, c ? c.st === 'new' ? 'n' : isL(c) ? 'l' : 'v' : '');
  if (!c) {
    const done = [...log.values()].filter(l => l.d === S.id && l.t >= dayStart(Date.now())).length, w = q.L[0];
    $('#fb').innerHTML = `<div class="side">${w ? 'Kısa bir ara' : cards.size && [...cards.values()].some(x => x.deck === S.id) ? 'Bugünlük bitti' : 'Bu destede kart yok'}</div><p class="ex">${w ? `Sıradaki kart ${Math.max(1, Math.ceil((w.due - Date.now()) / 60000))} dakika sonra.` : done ? `Bugün bu destede ${done} cevap verdin.` : ''}${!w && q.moreNew ? ` ${q.moreNew} yeni kart sonraki günleri bekliyor.` : ''}</p>`;
    $('#ans').innerHTML = `${!w && q.moreNew ? '<button class="b o" data-more style="margin-bottom:8px">Bugün 10 yeni kart daha</button>' : ''}<button class="b" data-close>Destelere dön</button>`;
    if (w) S.timer = setTimeout(next, Math.min(30000, Math.max(1000, w.due - Date.now())));
    return;
  }
  const say = d.lang && 'speechSynthesis' in window ? `<div><button class="ib say" data-say aria-label="Sesli oku">${I.say}</button></div>` : '';
  const side = t => { const [h, ...r] = t.split('\n'); return `<div class="side${h.length > 90 ? ' long' : ''}">${paint(h)}</div>${r.join('').trim() ? `<div class="ex">${paint(r.join('\n').trim())}</div>` : ''}`; };
  $('#fb').innerHTML = side(c.f) + (c.rev ? '' : say) + (S.open ? `<hr>${side(c.b)}${c.rev ? say : ''}${c.x ? `<div class="ex">${paint(c.x)}</div>` : ''}` : '');
  const now = Date.now();
  $('#ans').innerHTML = S.open ? `<div class="g4">${['Tekrar', 'Zor', 'İyi', 'Kolay'].map((t, i) => `<button class="a${i + 1}" data-r="${i + 1}">${t}<small>${label(schedule(c, i + 1, now), now)}</small></button>`).join('')}</div>` : '<button class="b" data-open>Cevabı göster</button>';
  if (!S.open) $('#face').scrollTop = 0;
}
function reveal() { S.open = true; draw(); const d = decks.get(S.id); if (d.auto && S.cur.rev) speak(S.cur.b, d.lang); }
function answer(r) {
  const c = S.cur, now = Date.now(), n = schedule(c, r, now, Math.random());
  const l = { id: uid(), c: c.id, d: c.deck, t: now, r, k: isL(c) ? 'learn' : c.st, ms: Math.min(60000, now - S.at) };
  S.undo.push({ c, l: l.id }); if (S.undo.length > 50) S.undo.shift(); S.n++;
  commit({ cards: [n], log: [l] }); next();
}
$('#ans').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if ('open' in b.dataset) reveal(); else if (b.dataset.r) answer(+b.dataset.r); else if ('close' in b.dataset) closeStudy();
  else if ('more' in b.dataset) { // yalnız bugün için: 10 kartlık ek hak
    const t0 = dayStart(Date.now()), give = [...log.values()].filter(l => l.d === S.id && l.k === 'new' && l.t >= t0).slice(0, 10).map(l => ({ ...l, k: 'extra' }));
    if (give.length) { commit({ log: give }); next(); } else toast('Günlük yeni kart sayısını deste ayarlarından artırabilirsin.'); } });
$('#face').addEventListener('click', e => { if (e.target.closest('[data-say]')) return speak(S.cur.rev ? S.cur.b : S.cur.f, decks.get(S.id).lang); if (S.cur && !S.open) reveal(); });
function undo() { const u = S.undo.pop(); if (!u) return; commit({ cards: [u.c], del: { log: [u.l] } }); clearTimeout(S.timer); S.n--; S.cur = u.c; S.open = false; S.at = Date.now(); draw(); }
$('#st-u').onclick = undo; $('#st-e').onclick = () => S.cur && cardDlg(S.cur);
document.addEventListener('keydown', e => { if ($('#study').hidden || $('#dlg').open || e.metaKey || e.ctrlKey || e.repeat) return;
  if (e.key === 'Escape') return closeStudy(); if (e.key === 'u') return undo(); if (!S.cur) return;
  if (!S.open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
  else if (S.open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); answer(3); }
  else if (S.open && '1234'.includes(e.key)) answer(+e.key); });
function hush() { try { speechSynthesis.cancel(); } catch (e) { } }
function speak(t, lang) { if (!lang) return; try { hush(); const u = new SpeechSynthesisUtterance(t.split('\n')[0]); u.lang = lang; u.rate = .9; const v = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').startsWith(lang.slice(0, 2))); if (v) u.voice = v; speechSynthesis.speak(u); } catch (e) { } }

/* ---------- ekle, düzenle, ara ---------- */
function deckSel(el, all) { const v = el.value; el.innerHTML = (all ? '<option value="">Hepsi</option>' : '') + deckList().map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('') + (!all && !decks.size ? '<option value="">Almanca (yeni)</option>' : ''); if ([...el.options].some(o => o.value === v)) el.value = v; }
function needDeck(el) { if (el.value) return el.value; const d = newDeck('Almanca'); commit({ decks: [d] }); return d.id; }
const pair = (deck, f, b, x, rev) => rev ? [newCard(deck, f, b, x), newCard(deck, b, f, x, { rev: true })] : [newCard(deck, f, b, x)];
$('#cf').onsubmit = e => { e.preventDefault(); const f = $('#cf-f').value.trim(), b = $('#cf-b').value.trim(); if (!f || !b) { toast('Ön ve arka yüzü doldur.'); return; }
  const id = needDeck($('#cf-d'));
  if ([...cards.values()].some(c => c.deck === id && low(c.f) === low(f))) { toast('Bu ön yüz destede zaten var.'); return; }
  commit({ cards: pair(id, f, b, $('#cf-x').value.trim(), $('#cf-r').checked) }); ['f', 'b', 'x'].forEach(k => $('#cf-' + k).value = ''); toast('Kart eklendi.'); deckSel($('#cf-d')); $('#cf-d').value = id; $('#cf-f').focus(); };
function cardDlg(c) {
  show(`<form id="ed"><h3>Kartı düzenle</h3><label class="f" for="ed-d">Deste</label><select id="ed-d"></select><label class="f" for="ed-f">Ön yüz</label><textarea id="ed-f" rows="2" required>${esc(c.f)}</textarea><label class="f" for="ed-b">Arka yüz</label><textarea id="ed-b" rows="2" required>${esc(c.b)}</textarea><label class="f" for="ed-x">Örnek veya not</label><textarea id="ed-x" rows="2">${esc(c.x)}</textarea>
  <label class="c"><input type="checkbox" id="ed-s"${c.susp ? ' checked' : ''}>Askıya al (sorulmasın)</label><p class="small mute">${c.st === 'new' ? 'Henüz çalışılmadı.' : `${c.reps} cevap, ${c.lapses} unutma${c.st === 'review' ? `, sonraki tekrar ${new Date(c.due).toLocaleDateString('tr-TR')}` : ''}`}</p>
  <div class="row"><button class="b r">Kaydet</button><button class="b o" type="button" data-x>Vazgeç</button><button class="b d" type="button" id="ed-del">Sil</button></div></form>`);
  deckSel($('#ed-d')); $('#ed-d').value = c.deck;
  const after = n => { $('#dlg').close(); S.undo = S.undo.filter(u => u.c.id !== c.id); if (S.id) { if (n && !n.susp && n.deck === S.id) { S.cur = n; draw(); } else next(); } else render(); };
  $('#ed').onsubmit = e => { e.preventDefault(); const f = $('#ed-f').value.trim(), b = $('#ed-b').value.trim(); if (!f || !b) return; const n = { ...c, deck: $('#ed-d').value, f, b, x: $('#ed-x').value.trim(), susp: $('#ed-s').checked }; commit({ cards: [n] }); after(n); };
  $('#ed-del').onclick = () => { commit({ del: { cards: [c.id] } }); after(); toast('Kart silindi.', () => { commit({ cards: [c] }); S.id ? next() : render(); }); };
}
let lim = 100;
function renderList() {
  const q = low($('#q').value), d = $('#qd').value;
  const L = [...cards.values()].filter(c => (!d || c.deck === d) && (!q || low(c.f + '\n' + c.b + '\n' + c.x).includes(q))).sort((a, b) => b.t - a.t);
  $('#qn').textContent = cards.size ? `${L.length} kart` : 'Henüz kart yok. Ekle veya Aktar sekmesinden başla.';
  $('#list').innerHTML = L.slice(0, lim).map(c => `<button class="it" data-c="${esc(c.id)}"><span><b>${paint(c.f.replace(/\n/g, ' '))}</b><span class="mute">${esc(c.b)}</span></span><span class="small ${c.susp ? 'mute' : c.st === 'new' ? 'n' : isL(c) ? 'l' : 'v'}">${c.susp ? 'Askıda' : c.st === 'new' ? 'Yeni' : isL(c) ? 'Öğreniliyor' : c.ivl + ' gün'}</span></button>`).join('') + (L.length > lim ? '<div class="row"><button class="b o" data-more>Daha fazla göster</button></div>' : '');
}
$('#q').oninput = $('#qd').onchange = () => { lim = 100; renderList(); };
$('#list').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) cardDlg(cards.get(b.dataset.c)); else { lim += 200; renderList(); } };

/* ---------- durum ---------- */
function renderStats() {
  const now = Date.now(), t0 = dayStart(now), day = {}; let n = 0, ok = 0, ms = 0;
  for (const l of log.values()) { const k = dayStart(l.t); day[k] = (day[k] || 0) + 1; if (k === t0) { n++; ms += l.ms || 0; if (l.r > 1) ok++; } }
  let st = 0, i = day[t0] ? 0 : -1; while (day[dayStart(now, i)]) { st++; i--; }
  $('#figs').innerHTML = [[n, 'cevap'], [n ? '%' + Math.round(ok / n * 100) : '–', 'hatırladın'], [Math.round(ms / 60000) + ' dk', 'çalışma'], [st, 'gün üst üste']].map(([a, b]) => `<div><b>${a}</b><span class="mute">${b}</span></div>`).join('');
  const f = Array(14).fill(0), s = { n: 0, l: 0, y: 0, m: 0 };
  for (const c of cards.values()) { if (c.susp) continue; if (c.st === 'new') s.n++; else if (isL(c)) s.l++; else { c.ivl >= 21 ? s.m++ : s.y++; const k = Math.max(0, daysBetween(now, c.due)); if (k < 14) f[k]++; } }
  const mx = Math.max(1, ...f);
  $('#fc').innerHTML = f.map((v, k) => `<div>${v || ''}<i style="height:${v / mx * 120}px"></i><span class="mute">${new Date(dayStart(now, k)).getDate()}</span></div>`).join('');
  const off = 25 * 7 + (new Date(now).getDay() + 6) % 7; let h = '';
  for (let k = off; k >= 0; k--) { const d = dayStart(now, -k), v = day[d] || 0; h += `<i class="${v ? v < 20 ? 'h1' : v < 60 ? 'h2' : 'h3' : ''}" title="${new Date(d).toLocaleDateString('tr-TR')}: ${v} cevap"></i>`; }
  $('#hm').innerHTML = h;
  const P = [['n', 'yeni', 'var(--new)'], ['l', 'öğreniliyor', 'var(--lrn)'], ['y', 'pekişiyor', 'var(--gold)'], ['m', 'kalıcı (21 günden uzun aralık)', 'var(--rev)']], tot = s.n + s.l + s.y + s.m || 1;
  $('#stk').innerHTML = P.map(([k, , c]) => `<i style="width:${s[k] / tot * 100}%;background:${c}"></i>`).join('');
  $('#stl').innerHTML = P.map(([k, t, c]) => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c};margin-right:5px"></i>${s[k]} ${t}</span>`).join('');
}

/* ---------- getir ---------- */
const clean = h => { h = String(h ?? ''); if (/<\/?[a-z][a-z0-9]*(\s[^>]*)?\/?>|&#?\w+;/i.test(h)) { h = h.replace(/<br\s*\/?>|<\/(div|p|li|tr)>/gi, '\n').replace(/<img[^>]*>/gi, '(resim)'); h = new DOMParser().parseFromString(h, 'text/html').body.textContent; } return h.replace(/\[sound:[^\]]*\]/g, '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };
function parseText(txt) {
  let sep = null; const body = [];
  for (const l of txt.replace(/^\uFEFF/, '').split(/\r?\n/)) { const m = /^#([a-z ]+):(.*)$/i.exec(l); if (m && !body.length) { if (m[1] === 'separator') sep = { tab: '\t', comma: ',', semicolon: ';', pipe: '|', space: ' ', colon: ':' }[m[2].trim().toLowerCase()] || m[2][0]; } else body.push(l); }
  const lines = body.filter(l => l.trim()), most = r => lines.filter(l => r.test(l)).length > lines.length / 2;
  if (!sep) sep = most(/\t/) ? '\t' : most(/\s[-–—=]\s/) ? null : most(/;/) ? ';' : most(/,/) ? ',' : null;
  if (!sep) return lines.map(l => { const m = /^(.+?)\s+[-–—=]\s+(.+)$/.exec(l); return m ? [m[1], m[2]] : [l]; });
  const rows = [], s = body.join('\n'); let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) { const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && !cell) q = true; else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
  row.push(cell); rows.push(row); return rows.filter(r => r.some(c => c.trim()));
}
const msg = t => { $('#im-m').textContent = t; };
async function addRows(rows, deck, rev) {
  const have = new Set([...cards.values()].filter(c => c.deck === deck).map(c => low(c.f))), out = []; let skip = 0;
  for (const r of rows) { const f = clean(r[0]), b = clean(r[1]); if (!f || !b || have.has(low(f))) { skip++; continue; } have.add(low(f)); out.push(...pair(deck, f, b, clean(r[2]), rev)); }
  if (out.length) await commit({ cards: out });
  render(); msg(`${out.length} kart eklendi.` + (skip ? ` ${skip} satır atlandı (eksik ya da zaten var).` : ''));
}
const trackerRows = v => Object.values(v || {}).filter(w => w && typeof w.w === 'string').map(w => [(w.art ? w.art + ' ' : '') + w.w, w.tr, [w.pl, w.ex].filter(Boolean).join('\n')].map(esc));
const deckNamed = name => deckList().find(d => low(d.name) === low(name)) || newDeck(name);
async function restore(o) {
  if (o.app === 'kartlarim') {
    const okId = x => x && typeof x === 'object' && x.id && typeof x.id === 'string';
    const ds = (o.decks || []).filter(okId).map(d => ({ ...newDeck(String(d.name || 'Deste')), id: d.id, lang: LANGS.some(l => l[0] === d.lang) ? d.lang : 'de-DE', newPer: num(d.newPer, 20), revPer: num(d.revPer, 200), auto: !!d.auto, t: num(d.t, 0) }));
    const ids = new Set([...decks.keys(), ...ds.map(d => d.id)]);
    const cs = (o.cards || []).filter(c => okId(c) && ids.has(c.deck)).map(c => ({ id: c.id, deck: c.deck, f: String(c.f || ''), b: String(c.b || ''), x: String(c.x || ''), rev: !!c.rev, susp: !!c.susp, st: ['new', 'learn', 'relearn', 'review'].includes(c.st) ? c.st : 'new', step: num(c.step, 0), ivl: num(c.ivl, 0), ease: num(c.ease, 2.5), due: num(c.due, 0), reps: num(c.reps, 0), lapses: num(c.lapses, 0), t: num(c.t, 0) }));
    const lg = (o.log || []).filter(okId).map(l => ({ id: l.id, c: String(l.c), d: String(l.d), t: num(l.t, 0), r: num(l.r, 3), k: String(l.k), ms: num(l.ms, 0) }));
    await commit({ decks: ds, cards: cs, log: lg }); render(); return msg(`Yedek yüklendi: ${ds.length} deste, ${cs.length} kart.`);
  }
  if (o.vocab) { const d = deckNamed('Kelime defterim'); await commit({ decks: [d] }); return addRows(trackerRows(o.vocab), d.id, $('#im-r').checked); }
  msg('Bu dosya tanınmadı.');
}
// Anki kart şablonu: {{Alan}}, {{#Alan}}…{{/Alan}}, {{^Alan}}…{{/Alan}}, {{filtre:Alan}}
function fillTpl(t, F) {
  t = t.replace(/<!--[\s\S]*?-->|<(style|script)\b[\s\S]*?<\/\1>/gi, '');
  const sec = /\{\{([#^])([^{}]+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/;
  for (let m, i = 0; i < 200 && (m = sec.exec(t)); i++) t = t.slice(0, m.index) + ((m[1] === '#') === !!clean(F[m[2].trim()]) ? m[3] : '') + t.slice(m.index + m[0].length);
  return clean(t.replace(/\{\{([^{}]+)\}\}/g, (_, k) => { const p = k.trim().split(':'); return /^(type|tts)/.test(p[0]) && p.length > 1 ? '' : F[p[p.length - 1].trim()] ?? ''; }));
}
// Yeni Anki biçiminde şablonlar protobuf içinde durur: 1 = soru, 2 = cevap.
function tplBlob(u) {
  const out = {}; let i = 0; const vi = () => { let v = 0, m = 1, b; do { b = u[i++]; v += (b & 127) * m; m *= 128; } while (b > 127); return v; };
  while (i < u.length) { const k = vi(), w = k & 7; if (w === 2) { const n = vi(); if (k >> 3 < 3) out[k >> 3] = new TextDecoder().decode(u.subarray(i, i + n)); i += n; } else if (w === 0) vi(); else i += w === 1 ? 8 : 4; }
  return { q: out[1] || '', a: out[2] || '' };
}
function ankiModels(rows) {
  const M = {}; let j = ''; try { j = rows('SELECT models FROM col')[0][0]; } catch (e) { }
  if (j && j.length > 2) for (const [id, m] of Object.entries(JSON.parse(j))) M[id] = { f: [...m.flds].sort((a, b) => a.ord - b.ord).map(x => x.name), t: Object.fromEntries(m.tmpls.map(x => [x.ord, { q: x.qfmt, a: x.afmt }])) };
  else try {
    for (const [id, n] of rows('SELECT CAST(ntid AS TEXT), name FROM fields ORDER BY ntid, ord')) (M[id] ||= { f: [], t: {} }).f.push(n);
    for (const [id, o, c] of rows('SELECT CAST(ntid AS TEXT), ord, config FROM templates')) if (M[id]) M[id].t[o] = tplBlob(c);
  } catch (e) { }
  return M;
}
const script = s => new Promise((ok, no) => { if (document.querySelector(`script[src="${s}"]`)) return ok(); const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = () => { e.remove(); no(new Error('Yükleyici açılamadı')); }; document.head.append(e); });
async function importAnki(buf) {
  await script('vendor/jszip.min.js'); await script('vendor/sql-wasm.js');
  const zip = await JSZip.loadAsync(buf), modern = zip.file('collection.anki21b'), f = modern || zip.file('collection.anki21') || zip.file('collection.anki2');
  if (!f) throw new Error('Anki koleksiyonu yok');
  let data = await f.async('uint8array'); if (modern) { await script('vendor/fzstd.js'); data = fzstd.decompress(data); }
  const SQL = await initSqlJs({ locateFile: n => 'vendor/' + n }), D = new SQL.Database(data), rows = q => (D.exec(q)[0] || { values: [] }).values;
  try {
    const [[crt, dj]] = rows('SELECT crt, decks FROM col'), names = {};
    if (dj && dj.length > 2) for (const [k, v] of Object.entries(JSON.parse(dj))) names[k] = v.name;
    else for (const [k, n] of rows('SELECT CAST(id AS TEXT), name FROM decks')) names[k] = String(n).replace(/\x1f/g, '::');
    const models = ankiModels(rows), byName = new Map(), out = [], have = new Set([...cards.values()].map(c => c.deck + '\n' + low(c.f))); let skip = 0;
    for (const [flds, ord, type, queue, ivl, factor, due, did, reps, lapses, mid] of rows('SELECT n.flds, c.ord, c.type, c.queue, c.ivl, c.factor, CASE WHEN c.odid THEN c.odue ELSE c.due END, CAST(CASE WHEN c.odid THEN c.odid ELSE c.did END AS TEXT), c.reps, c.lapses, CAST(n.mid AS TEXT) FROM cards c JOIN notes n ON n.id=c.nid ORDER BY c.due, c.id')) {
      const F = String(flds).split('\x1f'); let a, b, x = '', rev = false;
      if (/\{\{c\d+::/.test(F[0])) {
        const cz = (h, on) => h.replace(/\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g, (_, k, t, hint) => +k === ord + 1 && on ? `[${hint || '…'}]` : t);
        a = clean(cz(F[0], true)); b = clean(cz(F[0], false)); x = clean(F[1]);
      } else {
        const T = F.map(clean); rev = ord === 1; [a, b] = rev ? [T[1], T[0]] : T; x = T.slice(2, 5).filter(Boolean).join('\n');
        const m = models[mid], t = m && m.t[ord];
        if (t) {
          const V = Object.fromEntries(m.f.map((n, i) => [n, F[i] || ''])), q = fillTpl(t.q, V); let z = fillTpl(t.a, V);
          if (z.startsWith(q)) z = z.slice(q.length).trim();
          if (q && z) { a = q; b = z; x = ''; const first = clean(F[0]); rev = !!first && !q.includes(first) && z.includes(first); }
        }
      }
      const name = names[did] || 'Anki'; if (!byName.has(name)) byName.set(name, deckNamed(name)); const dk = byName.get(name), key = dk.id + '\n' + low(a);
      if (!a || !b || have.has(key)) { skip++; continue; } have.add(key);
      const o = { rev, susp: queue === -1, reps: reps || 0, lapses: lapses || 0 };
      if (type === 2 || (type === 3 && ivl > 0)) Object.assign(o, { st: 'review', ivl: Math.max(1, ivl), ease: factor ? Math.max(1.3, factor / 1000) : 2.5, due: type === 2 && due < 1e6 ? dayStart((crt + due * 86400) * 1000) : dayStart(Date.now()) });
      out.push(newCard(dk.id, a, b, x, o));
    }
    const used = new Set(out.map(c => c.deck)); await commit({ decks: [...byName.values()].filter(d => used.has(d.id)), cards: out });
    render(); msg(`${used.size} desteden ${out.length} kart geldi.` + (skip ? ` ${skip} kart atlandı (boş ya da zaten var).` : ''));
  } finally { D.close(); }
}
$('#file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; msg('Dosya okunuyor…');
  try {
    const buf = await f.arrayBuffer(), u = new Uint8Array(buf);
    if (u[0] === 0x50 && u[1] === 0x4b) await importAnki(buf);
    else { const t = new TextDecoder().decode(buf); if (/^\s*\{/.test(t)) await restore(JSON.parse(t)); else await addRows(parseText(t), needDeck($('#im-d')), $('#im-r').checked); }
  } catch (err) { console.warn(err); msg('Bu dosya okunamadı. Anki destesi, metin, CSV veya yedek dosyası seç.'); }
  e.target.value = '';
};
$('#im-go').onclick = async () => { const t = $('#paste').value.trim(); if (!t) return msg('Önce listeyi yapıştır.');
  try { if (/^\{/.test(t)) await restore(JSON.parse(t)); else await addRows(parseText(t), needDeck($('#im-d')), $('#im-r').checked); $('#paste').value = ''; } catch (e) { msg('Yapıştırılan metin okunamadı.'); } };
const tracker = () => { try { return JSON.parse(localStorage.getItem('almanca-takip-v1')).vocab; } catch (e) { return null; } };
$('#trk').onclick = () => restore({ vocab: tracker() });
async function save(name, text, type) {
  const file = new File([text], name, { type });
  if (/iP(hone|ad|od)/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
const stamp = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
$('#bk').onclick = async () => { if (await save(`kartlarim-${stamp()}.json`, JSON.stringify({ app: 'kartlarim', v: 1, decks: [...decks.values()], cards: [...cards.values()], log: [...log.values()] }), 'application/json')) { try { localStorage.setItem('kartlarim-yedek', String(Date.now())); } catch (e) { } renderIO(); } };
$('#tsv').onclick = () => { const q = t => '"' + String(t || '').replace(/"/g, '""') + '"'; save(`kartlarim-${stamp()}.txt`, '#separator:tab\n#html:false\n' + [...cards.values()].map(c => [c.f, c.b, c.x].map(q).join('\t')).join('\n'), 'text/plain'); };
function renderIO() { const v = tracker(), n = v ? Object.keys(v).length : 0; $('#trk').hidden = !n; $('#trk').textContent = `Almanca gelişimim'deki ${n} kelimeyi getir`;
  let t = 0; try { t = +localStorage.getItem('kartlarim-yedek'); } catch (e) { } $('#bk-m').textContent = t ? `Son yedek: ${new Date(t).toLocaleDateString('tr-TR')}` : 'Henüz yedek almadın.'; }

/* ---------- gezinme ---------- */
let tm = 0;
function toast(t, un) { $('#tt').textContent = t; $('#tu').hidden = !un; $('#tu').onclick = () => { $('#toast').hidden = true; un(); }; $('#toast').hidden = false; clearTimeout(tm); tm = setTimeout(() => $('#toast').hidden = true, un ? 7000 : 2800); }
const V = { desteler: ['Desteler', renderDecks], ekle: ['Ekle', () => deckSel($('#cf-d'))], kartlar: ['Kartlar', () => { deckSel($('#qd'), true); renderList(); }], durum: ['Durum', renderStats], aktar: ['Aktar', () => { deckSel($('#im-d')); renderIO(); }] };
$('#nav').innerHTML = Object.entries(V).map(([k, [n]]) => `<a href="#${k}">${I[k]}${n}</a>`).join('');
const view = () => { const h = location.hash.slice(1); return Object.hasOwn(V, h) ? h : 'desteler'; };
function render() { const v = view(); for (const k in V) $('#v-' + k).hidden = k !== v; document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + v)); renderDecks(); V[v][1](); }
addEventListener('hashchange', () => { if (S.id) closeStudy(); msg(''); render(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (!S.id) render(); else if (!S.cur) next(); });

(async () => {
  try { db = await openDb(); for (const n in M) for (const o of await readAll(n)) M[n].set(o.id, o); }
  catch (e) { db = null; toast('Bu tarayıcı kayda izin vermiyor; kartların saklanmayacak. Gizli sekmeden çık.'); }
  render();
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let hid = false; try { hid = !!localStorage.getItem('kartlarim-ipucu'); } catch (e) { }
  $('#inst').hidden = !ios || !!navigator.standalone || hid;
  $('#inst-x').onclick = () => { $('#inst').hidden = true; try { localStorage.setItem('kartlarim-ipucu', '1'); } catch (e) { } };
  navigator.storage?.persist?.().catch(() => { });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
}
