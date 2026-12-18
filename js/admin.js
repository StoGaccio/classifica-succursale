import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=6';
import { sb, configurato, caricaDati, calcolaClassifica, nomeClasse, segno, fmtData, esc } from './db.js?v=6';

const $ = id => document.getElementById(id);

let utente = null;
let dati = { classi: [], punti: [] };
let admin = [];
const scelte = new Set();

const ERRORI = {
  'Invalid login credentials': 'Email o password sbagliate.',
  'Email not confirmed': "Questo account deve ancora confermare l'email.",
  'User already registered': 'Esiste già un account con questa email.',
  'Signups not allowed for this instance': "Su Supabase le registrazioni sono disattivate: crea l'utente da Authentication > Users, poi aggiungilo qui con la sola email.",
  'Password should be at least 6 characters.': 'La password deve avere almeno 6 caratteri.',
  'Nessun account con questa email': 'Nessun account con questa email.',
};
const traduci = e => ERRORI[e?.message] || e?.message || 'Qualcosa è andato storto.';

function msg(id, testo, tipo = '') {
  const el = $(id);
  el.textContent = testo;
  el.className = 'msg' + (tipo ? ' ' + tipo : '');
}

function occupato(form, si) {
  for (const b of form.querySelectorAll('button')) b.disabled = si;
}

/* accesso */

function mostraLogin(avviso) {
  utente = null;
  $('area').hidden = true;
  $('utente').hidden = true;
  $('login').hidden = false;
  msg('msg-login', avviso || '', avviso ? 'errore' : '');
}

async function entra(user) {
  const { data: ok, error } = await sb.rpc('is_admin');
  if (error || !ok) {
    await sb.auth.signOut();
    mostraLogin(error ? traduci(error) : 'Questo account non è abilitato come admin.');
    return;
  }
  utente = user;
  $('email-utente').textContent = user.email;
  $('utente').hidden = false;
  $('login').hidden = true;
  $('area').hidden = false;
  await Promise.all([ricarica(), ricaricaAdmin()]);
}

$('form-login').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget;
  occupato(f, true);
  msg('msg-login', '');
  const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
  occupato(f, false);
  if (error) return msg('msg-login', traduci(error), 'errore');
  f.reset();
  entra(data.user);
});

$('esci').addEventListener('click', async () => {
  await sb.auth.signOut();
  mostraLogin();
});

/* dati */

async function ricarica() {
  try {
    dati = await caricaDati();
  } catch (e) {
    return msg('msg-punti', traduci(e), 'errore');
  }
  renderScelta();
  renderStorico();
  renderMotivi();
}

async function ricaricaAdmin() {
  const { data, error } = await sb.from('admin').select('*').order('aggiunto_il');
  if (error) return msg('msg-admin', traduci(error), 'errore');
  admin = data;
  renderAdmin();
  renderStorico();
}

/* assegnazione */

function renderScelta() {
  const totali = new Map(calcolaClassifica(dati.classi, dati.punti).map(r => [r.id, r.totale]));
  const el = $('scelta-classi');
  const anni = [...new Set(dati.classi.map(c => c.nome[0]))].sort();
  el.innerHTML = anni.map(a => `
    <div class="gruppo-piano">
      <span class="gruppo-nome">${{ 1: 'Prime', 2: 'Seconde', 3: 'Terze', 4: 'Quarte', 5: 'Quinte' }[a] || a + '° anno'}</span>
      <div class="gruppo-classi">
        ${dati.classi.filter(c => c.nome[0] === a).sort((x, y) => nomeClasse(x).localeCompare(nomeClasse(y))).map(c => `
          <button type="button" class="classe-btn" data-id="${esc(c.id)}" aria-pressed="${scelte.has(c.id)}">
            <span>${esc(nomeClasse(c))}</span><small>${totali.get(c.id)} pt</small>
          </button>`).join('')}
      </div>
    </div>`).join('');
}

$('scelta-classi').addEventListener('click', e => {
  const b = e.target.closest('.classe-btn');
  if (!b) return;
  const id = b.dataset.id;
  scelte.has(id) ? scelte.delete(id) : scelte.add(id);
  b.setAttribute('aria-pressed', scelte.has(id));
});

document.querySelector('.sel-rapida').addEventListener('click', e => {
  const tipo = e.target.dataset.sel;
  if (!tipo) return;
  scelte.clear();
  if (tipo === 'tutte') dati.classi.forEach(c => scelte.add(c.id));
  renderScelta();
});

document.querySelector('.rapidi').addEventListener('click', e => {
  if (e.target.dataset.p) $('punti').value = e.target.dataset.p;
});

function renderMotivi() {
  const motivi = [...new Set(dati.punti.map(p => p.motivo))].slice(0, 30);
  $('motivi').innerHTML = motivi.map(m => `<option value="${esc(m)}"></option>`).join('');
}

$('form-punti').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget;
  const n = parseInt(f.punti.value, 10);
  const motivo = f.motivo.value.trim();

  if (!scelte.size) return msg('msg-punti', 'Scegli almeno una classe.', 'errore');
  if (!n) return msg('msg-punti', 'Il punteggio non può essere zero.', 'errore');
  if (!motivo) return msg('msg-punti', 'Scrivi il motivo.', 'errore');

  const classi = dati.classi.filter(c => scelte.has(c.id));
  occupato(f, true);
  const { error } = await sb.from('punti').insert(classi.map(c => ({ classe: c.id, punti: n, motivo })));
  occupato(f, false);
  if (error) return msg('msg-punti', traduci(error), 'errore');

  msg('msg-punti', `${segno(n)} a ${classi.map(nomeClasse).join(', ')}.`, 'ok');
  scelte.clear();
  f.motivo.value = '';
  ricarica();
});

/* storico */

function renderStorico() {
  const perId = new Map(dati.classi.map(c => [c.id, c]));
  const email = new Map(admin.map(a => [a.user_id, a.email]));
  const tb = $('storico');

  if (!dati.punti.length) {
    tb.innerHTML = '<tr><td colspan="6" class="vuoto">Nessun punto assegnato.</td></tr>';
    return;
  }
  tb.innerHTML = dati.punti.map(p => `
    <tr>
      <td class="nowrap">${fmtData(p.creato_il)}</td>
      <td class="nowrap"><b>${esc(perId.has(p.classe) ? nomeClasse(perId.get(p.classe)) : p.classe)}</b></td>
      <td><span class="badge${p.punti < 0 ? ' meno' : ''}">${segno(p.punti)}</span></td>
      <td>${esc(p.motivo)}</td>
      <td class="da">${esc(email.get(p.creato_da) || '')}</td>
      <td><button type="button" class="btn-piccolo" data-annulla="${p.id}">Annulla</button></td>
    </tr>`).join('');
}

$('storico').addEventListener('click', async e => {
  const id = e.target.dataset.annulla;
  if (!id) return;
  const p = dati.punti.find(x => String(x.id) === id);
  const c = dati.classi.find(x => x.id === p.classe);
  if (!confirm(`Annullare ${segno(p.punti)} a ${c ? nomeClasse(c) : p.classe} ("${p.motivo}")?`)) return;
  e.target.disabled = true;
  const { error } = await sb.from('punti').delete().eq('id', p.id);
  if (error) {
    e.target.disabled = false;
    return alert(traduci(error));
  }
  ricarica();
});

/* account */

function renderAdmin() {
  $('lista-admin').innerHTML = admin.map(a => `
    <li>
      <span>${esc(a.email)}</span>
      ${a.user_id === utente?.id
        ? '<span class="tu">tu</span>'
        : `<button type="button" class="btn-piccolo" data-rimuovi="${a.user_id}">Rimuovi</button>`}
    </li>`).join('');
}

$('lista-admin').addEventListener('click', async e => {
  const id = e.target.dataset.rimuovi;
  if (!id) return;
  const a = admin.find(x => x.user_id === id);
  if (!confirm(`Togliere l'accesso admin a ${a.email}?`)) return;
  const { error } = await sb.from('admin').delete().eq('user_id', id);
  if (error) return msg('msg-admin', traduci(error), 'errore');
  msg('msg-admin', `${a.email} non è più admin.`, 'ok');
  ricaricaAdmin();
});

// client separato: signUp non deve sostituire la sessione di chi è collegato
const sbNuovi = configurato
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'nuovo-admin' } })
  : null;

$('form-admin').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget;
  const email = f.email.value.trim().toLowerCase();
  const password = f.password.value;
  let daConfermare = false;

  occupato(f, true);
  msg('msg-admin', '');

  if (password) {
    const { data, error } = await sbNuovi.auth.signUp({ email, password });
    if (error && error.message !== 'User already registered') {
      occupato(f, false);
      return msg('msg-admin', traduci(error), 'errore');
    }
    daConfermare = !error && !data.session && data.user?.identities?.length > 0;
  }

  const { error } = await sb.rpc('aggiungi_admin', { p_email: email });
  occupato(f, false);
  if (error) return msg('msg-admin', traduci(error), 'errore');

  f.reset();
  msg('msg-admin', daConfermare
    ? `${email} aggiunto. Prima di entrare deve confermare l'email che gli è arrivata.`
    : `${email} ora è admin.`, 'ok');
  ricaricaAdmin();
});

/* avvio */

if (!configurato) {
  $('msg-config').hidden = false;
} else {
  const { data: { session } } = await sb.auth.getSession();
  if (session) entra(session.user);
  else mostraLogin();

  sb.auth.onAuthStateChange((evento, s) => {
    if (evento === 'SIGNED_OUT' && utente) setTimeout(() => mostraLogin(), 0);
  });
}
