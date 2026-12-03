/**
 * Grafico «Richieste al giorno» della Direzione: intervallo PROPRIO (non quello della pagina), un secchio per giorno
 * (anche quelli a zero) o per settimana oltre 31 giorni. Ogni numero = lunghezza dell'elenco che si apre (drill.ts).
 * Test: graficoGiorni.test.ts
 */
import { giorniTra, piuGiorni } from '../direzione/analisi';
import { contaDrill, linkDrill, type DatiDrill } from './drill';

export type SceltaGrafico = '7' | '30' | 'pagina' | 'personalizzato';
export const MAX_GIORNI_GRAFICO = 92;
export const SOGLIA_SETTIMANE = 31;

/** [da, a] del grafico. Personalizzato: ordinato, mai oltre oggi, al massimo 92 giorni (si accorcia l'inizio). */
export function intervalloGrafico(s: SceltaGrafico, oggi: string, pagina: [string, string], cust: { da: string; a: string }): [string, string] {
  if (s === '7') return [piuGiorni(oggi, -6), oggi];
  if (s === '30') return [piuGiorni(oggi, -29), oggi];
  let [da, a] = s === 'pagina' ? pagina : [cust.da || oggi, cust.a || oggi];
  if (da > a) [da, a] = [a, da];
  if (a > oggi) a = oggi;
  if (da > a) da = a;
  if (giorniTra(da, a) > MAX_GIORNI_GRAFICO) da = piuGiorni(a, -(MAX_GIORNI_GRAFICO - 1));
  return [da, a];
}

const GG = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const dow = (g: string) => { const [y, m, d] = g.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const ddmm = (g: string) => `${g.slice(8, 10)}/${g.slice(5, 7)}`;
/** Numero settimana ISO 8601. */
export function settimanaIso(g: string) {
  const [y, m, d] = g.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

export interface Secchio { da: string; a: string; l: string; titolo: string; weekend: boolean; giorni: string[] }
export function giorniIntervallo(da: string, a: string) { const l: string[] = []; for (let g = da; g <= a && l.length < 400; g = piuGiorni(g, 1)) l.push(g); return l; }

/** Giorni (tutti, anche a zero) oppure settimane lun–dom tagliate all'intervallo quando i giorni sono più di 31. */
export function secchi(da: string, a: string): { perSettimana: boolean; v: Secchio[] } {
  const gg = giorniIntervallo(da, a);
  if (gg.length <= SOGLIA_SETTIMANE) return { perSettimana: false, v: gg.map(g => ({ da: g, a: g, giorni: [g], weekend: dow(g) === 0 || dow(g) === 6, l: `${GG[dow(g)]} ${ddmm(g)}`, titolo: `${GG[dow(g)]} ${ddmm(g)}` })) };
  const v: Secchio[] = [];
  for (const g of gg) {
    if (!v.length || dow(g) === 1) v.push({ da: g, a: g, giorni: [], weekend: false, l: `sett. ${settimanaIso(g)}`, titolo: '' });
    const s = v[v.length - 1]; s.a = g; s.giorni.push(g);
  }
  for (const s of v) s.titolo = `${s.l} (${ddmm(s.da)}–${ddmm(s.a)})`;
  return { perSettimana: true, v };
}

export interface Colonna extends Secchio { n: number; to: string; nc: number; toc: string }
/** Richieste (pr_richieste per giorno di arrivo) e completate (pr_chiuse per giorno di chiusura) per secchio, coi link all'elenco. */
export function colonneGrafico(base: string, da: string, a: string, d: DatiDrill, ora = new Date()): { perSettimana: boolean; v: Colonna[] } {
  const s = secchi(da, a);
  const somma = (id: string, b: Secchio) => b.giorni.reduce((t, g) => t + contaDrill(id, d, { giorno: g }, ora), 0);
  const link = (id: string, b: Secchio) => b.da === b.a ? linkDrill(base, id, b.da, b.a, { giorno: b.da }) : linkDrill(base, id, b.da, b.a);
  return { perSettimana: s.perSettimana, v: s.v.map(b => ({ ...b, n: somma('pr_richieste', b), to: link('pr_richieste', b), nc: somma('pr_chiuse', b), toc: link('pr_chiuse', b) })) };
}

/** Scala per le linee guida: due linee intere (metà e massimo), passo 1, 2 o 5 × 10^k. */
export function scala(max: number): number[] {
  if (max <= 0) return [1];
  const p = 10 ** Math.floor(Math.log10(Math.max(1, max / 2)));
  const passo = [1, 2, 5, 10].map(x => x * p).find(x => x * 2 >= max)!;
  return [passo, passo * 2];
}
