import { sb, configurato, caricaDati, calcolaClassifica, nomeClasse, INDIRIZZI, pianoEsteso, segno, fmtData, esc } from './db.js';

const $ = id => document.getElementById(id);
const elClassifica = $('classifica');
const righeDom = new Map();
const STORICO_BREVE = 12;

let dati = null;
let storicoCompleto = false;
let primoRender = true;

function stato(tipo) {
  const el = $('stato');
  el.className = 'stato ' + tipo;
  el.textContent = { on: 'In diretta', off: 'Riconnessione\u2026', errore: 'Errore di caricamento' }[tipo] || '';
}

async function aggiorna() {
  try {
    dati = await caricaDati();
    render();
  } catch (e) {
    console.error(e);
    stato('errore');
  }
}

function render() {
  const { classi, punti } = dati;
  const ora = calcolaClassifica(classi, punti);

  // posizioni di 24 ore fa, per le frecce
  const limite = Date.now() - 24 * 3600 * 1000;
  const vecchi = punti.filter(p => new Date(p.creato_il).getTime() < limite);
  const posPrima = vecchi.length ? new Map(calcolaClassifica(classi, vecchi).map(r => [r.id, r.pos])) : null;

  renderCapolista(ora);
  renderClassifica(ora, posPrima);
  renderPiani(ora);
  renderStorico(punti, classi);
  primoRender = false;
}

function renderCapolista(righe) {
  const el = $('capolista');
  const testa = righe.filter(r => r.pos === 1);

  if (righe.every(r => r.totale === 0)) {
    el.innerHTML = `
      <p class="cl-etichetta">In testa</p>
      <p class="cl-nome">0</p>
      <p class="cl-testo">Ancora nessun punto assegnato. Le ${righe.length} classi partono tutte alla pari.</p>`;
    return;
  }

  if (testa.length > 1) {
    const nomi = testa.map(nomeClasse);
    const grande = testa.length <= 3 ? nomi.join(' / ') : `${testa.length} classi`;
    const chi = { 2: 'Tutte e due', 3: 'Tutte e tre' }[testa.length] || esc(nomi.join(', ')) + ', tutte';
    el.innerHTML = `
      <p class="cl-etichetta">In testa a pari merito</p>
      <p class="cl-nome cl-nome-pari">${esc(grande)}</p>
      <p class="cl-testo">${chi} a <b>${testa[0].totale} punti</b>.</p>`;
    return;
  }

  const primo = righe[0];
  const secondo = righe[1];
  const distacco = primo.totale - secondo.totale;
  el.innerHTML = `
    <p class="cl-etichetta">In testa</p>
    <p class="cl-nome">${esc(nomeClasse(primo))}</p>
    <p class="cl-testo">
      ${INDIRIZZI[primo.indirizzo]}, aula ${primo.aula} al ${pianoEsteso(primo.piano)}.
      <b>${primo.totale} punti</b>, ${distacco === 1 ? 'uno' : distacco} in più della ${esc(nomeClasse(secondo))}.
    </p>`;
}

function nuovaRiga(c) {
  const li = document.createElement('li');
  li.className = 'riga';
  li.innerHTML = `
    <span class="pos"></span>
    <span class="chi">
      <span class="nome">${esc(nomeClasse(c))}</span>
      <span class="meta">${INDIRIZZI[c.indirizzo]} · aula ${c.aula}, ${c.piano}° piano</span>
    </span>
    <span class="trend"></span>
    <span class="tot"><span class="num"></span><span class="pt">pt</span></span>`;
  return li;
}

function renderClassifica(righe, posPrima) {
  const max = Math.max(1, ...righe.map(r => r.totale));
  const altezze = new Map();
  for (const [id, li] of righeDom) altezze.set(id, li.getBoundingClientRect().top);

  for (const r of righe) {
    let li = righeDom.get(r.id);
    if (!li) {
      li = nuovaRiga(r);
      righeDom.set(r.id, li);
    }

    li.classList.toggle('prima', r.pos === 1 && r.totale > 0);
    li.querySelector('.pos').textContent = r.pos;
    li.querySelector('.num').textContent = r.totale;

    const trend = li.querySelector('.trend');
    const diff = posPrima ? posPrima.get(r.id) - r.pos : 0;
    trend.className = 'trend' + (diff > 0 ? ' su' : diff < 0 ? ' giu' : '');
    trend.textContent = diff ? Math.abs(diff) : '';
    trend.title = diff ? `${diff > 0 ? 'Su' : 'Giù'} di ${Math.abs(diff)} nelle ultime 24 ore` : '';

    const prima = li.dataset.totale;
    if (prima !== undefined && Number(prima) !== r.totale) {
      li.classList.remove('lampo');
      void li.offsetWidth;
      li.classList.add('lampo');
    }
    li.dataset.totale = r.totale;

    const quota = Math.max(0, r.totale) / max;
    if (primoRender) requestAnimationFrame(() => requestAnimationFrame(() => li.style.setProperty('--quota', quota)));
    else li.style.setProperty('--quota', quota);

    elClassifica.appendChild(li);
  }

  if (primoRender || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const [id, li] of righeDom) {
    const da = altezze.get(id);
    const dy = da - li.getBoundingClientRect().top;
    if (dy) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
}

function renderPiani(righe) {
  const el = $('piani');
  const piani = [1, 2].map(p => {
    const cl = righe.filter(r => r.piano === p);
    const tot = cl.reduce((s, r) => s + r.totale, 0);
    return { p, n: cl.length, tot, media: cl.length ? tot / cl.length : 0 };
  });
  const [a, b] = piani;
  const pa = Math.max(0, a.tot), pb = Math.max(0, b.tot);
  const media = m => m.toLocaleString('it-IT', { maximumFractionDigits: 1 });

  el.hidden = false;
  el.innerHTML = `
    <div class="blocco-testa"><h2>Piano contro piano</h2></div>
    <div class="pp">
      ${piani.map(x => `
        <div class="pp-lato${x.tot > (x === a ? b : a).tot ? ' avanti' : ''}">
          <span class="pp-nome">${x.p === 1 ? 'Primo' : 'Secondo'} piano</span>
          <span class="pp-num">${x.tot}</span>
          <span class="pp-meta">${x.n} classi · media ${media(x.media)}</span>
        </div>`).join('')}
    </div>
    <div class="pp-barra" aria-hidden="true">
      <span style="flex-grow:${pa + pb ? pa : 1}"></span><span style="flex-grow:${pa + pb ? pb : 1}"></span>
    </div>`;
}

// assegnazioni fatte insieme (stesso motivo e punteggio, a pochi secondi l'una dall'altra) diventano una riga sola
function raggruppa(punti) {
  const gruppi = [];
  for (const p of punti) {
    const g = gruppi[gruppi.length - 1];
    const t = new Date(p.creato_il).getTime();
    if (g && g.motivo === p.motivo && g.punti === p.punti && Math.abs(g.t - t) < 90_000) {
      g.classi.push(p.classe);
    } else {
      gruppi.push({ motivo: p.motivo, punti: p.punti, t, quando: p.creato_il, classi: [p.classe] });
    }
  }
  return gruppi;
}

function renderStorico(punti, classi) {
  const el = $('storico');
  const perId = new Map(classi.map(c => [c.id, c]));
  const gruppi = raggruppa(punti);
  const visibili = storicoCompleto ? gruppi : gruppi.slice(0, STORICO_BREVE);

  if (!gruppi.length) {
    el.innerHTML = '<li class="vuoto">I punti compariranno qui man mano che vengono assegnati.</li>';
  } else {
    el.innerHTML = visibili.map(g => `
      <li>
        <span class="badge${g.punti < 0 ? ' meno' : ''}">${segno(g.punti)}</span>
        <span class="ev">
          <span class="ev-chi">${g.classi.map(id => esc(perId.has(id) ? nomeClasse(perId.get(id)) : id)).join(', ')}</span>
          <span class="ev-motivo">${esc(g.motivo)}</span>
        </span>
        <time datetime="${g.quando}">${fmtData(g.quando)}</time>
      </li>`).join('');
  }

  const altro = $('altro');
  altro.hidden = storicoCompleto || gruppi.length <= STORICO_BREVE;
}

$('altro').addEventListener('click', () => {
  storicoCompleto = true;
  render();
});

let timer = null;
const pianifica = () => {
  clearTimeout(timer);
  timer = setTimeout(aggiorna, 350);
};

if (!configurato) {
  $('capolista').querySelector('.cl-testo').textContent = 'Sito non ancora collegato al database: compila js/config.js.';
} else {
  aggiorna();
  sb.channel('punti')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'punti' }, pianifica)
    .subscribe(s => {
      if (s === 'SUBSCRIBED') { stato('on'); pianifica(); }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') stato('off');
    });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pianifica(); });
  setInterval(() => { if (!document.hidden) aggiorna(); }, 120_000);
}
