import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const configurato = !SUPABASE_URL.includes('XXXX') && !SUPABASE_KEY.includes('XXXX');
export const sb = configurato ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

export const INDIRIZZI = { SA: 'Scienze applicate', S: 'Scientifico', SU: 'Scienze umane' };

export const nomeClasse = c => `${c.nome} ${c.indirizzo}`;
export const pianoEsteso = p => (p === 1 ? 'primo piano' : 'secondo piano');
export const segno = n => (n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`);

export function calcolaClassifica(classi, punti) {
  const totali = new Map(classi.map(c => [c.id, 0]));
  for (const p of punti) {
    if (totali.has(p.classe)) totali.set(p.classe, totali.get(p.classe) + p.punti);
  }
  const righe = classi
    .map(c => ({ ...c, totale: totali.get(c.id) }))
    .sort((a, b) => b.totale - a.totale || nomeClasse(a).localeCompare(nomeClasse(b)));

  righe.forEach((r, i) => {
    r.pos = i > 0 && r.totale === righe[i - 1].totale ? righe[i - 1].pos : i + 1;
  });
  return righe;
}

export async function caricaDati() {
  const [classi, punti] = await Promise.all([
    sb.from('classi').select('*').order('piano').order('aula'),
    sb.from('punti').select('*').order('creato_il', { ascending: false }).order('id', { ascending: false }),
  ]);
  if (classi.error) throw classi.error;
  if (punti.error) throw punti.error;
  return { classi: classi.data, punti: punti.data };
}

const fmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fmtData = iso => fmt.format(new Date(iso)).replace(',', '');

export function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
