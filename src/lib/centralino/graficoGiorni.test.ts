import { describe, expect, it } from 'vitest';
import { colonneGrafico, intervalloGrafico, scala, secchi, settimanaIso } from './graficoGiorni';
import { righeDrill, defDrill, type DatiDrill } from './drill';
import { giornoRoma } from './sla';
import type { RecPratica } from './registro';

const iso = (ms: number) => new Date(ms).toISOString();
const T = Date.parse('2026-12-03T10:00:00Z');
const pratiche: RecPratica[] = [...Array(60).keys()].map(k => ({ id: k, numero: `P${k}`, tipo: ['manutenzione', 'informazione', 'offerta_piccola'][k % 3], sottotipo: null, canale: 'telefono',
  esito: k % 2 ? 'chiusa_ok' : 'aperta', esito_offerta: null, stato_corrente: 'ricevuta', cliente_nome: 'X', importo_stimato: null, sla_rispettato: null, sla_scadenza: null,
  created_at: iso(T - k * 17 * 3600e3), closed_at: k % 2 ? iso(T - k * 11 * 3600e3) : null, registrata_dopo: false }));
const d: DatiDrill = { off: [], pratiche, chiuse: pratiche.filter(p => p.closed_at) };

describe('grafico Richieste al giorno', () => {
  it('intervallo proprio: 7 / 30 / pagina / personalizzato max 92', () => {
    expect(intervalloGrafico('7', '2026-12-03', ['2026-12-01', '2026-12-03'], { da: '', a: '' })).toEqual(['2026-11-27', '2026-12-03']);
    expect(intervalloGrafico('30', '2026-12-03', ['2026-12-01', '2026-12-03'], { da: '', a: '' })).toEqual(['2026-11-04', '2026-12-03']);
    expect(intervalloGrafico('pagina', '2026-12-03', ['2026-12-01', '2026-12-03'], { da: '', a: '' })).toEqual(['2026-12-01', '2026-12-03']);
    expect(intervalloGrafico('personalizzato', '2026-12-03', ['x', 'x'], { da: '2026-01-01', a: '2026-12-31' })).toEqual(['2026-09-03', '2026-12-03']);
    expect(intervalloGrafico('personalizzato', '2026-12-03', ['x', 'x'], { da: '2026-11-10', a: '2026-11-01' })).toEqual(['2026-11-01', '2026-11-10']);
  });
  it('tutti i giorni, anche weekend, etichetta «lun 01/12»', () => {
    const s = secchi('2026-11-27', '2026-12-03');
    expect(s.perSettimana).toBe(false); expect(s.v).toHaveLength(7);
    expect(s.v.map(x => x.l)).toEqual(['ven 27/11', 'sab 28/11', 'dom 29/11', 'lun 30/11', 'mar 01/12', 'mer 02/12', 'gio 03/12']);
    expect(s.v.filter(x => x.weekend).map(x => x.da)).toEqual(['2026-11-28', '2026-11-29']);
  });
  it('oltre 31 giorni: settimane ISO tagliate all\'intervallo', () => {
    expect(settimanaIso('2026-11-30')).toBe(49); expect(settimanaIso('2026-01-01')).toBe(1);
    const s = secchi('2026-10-20', '2026-12-03');
    expect(s.perSettimana).toBe(true);
    expect(s.v[0]).toMatchObject({ da: '2026-10-20', a: '2026-10-25', l: 'sett. 43' });
    expect(s.v[s.v.length - 1]).toMatchObject({ da: '2026-11-30', a: '2026-12-03', l: 'sett. 49' });
    expect(s.v.reduce((t, x) => t + x.giorni.length, 0)).toBe(45);
  });
  for (const [da, a] of [['2026-11-27', '2026-12-03'], ['2026-10-20', '2026-12-03']]) it(`numero = elenco (${da}…${a})`, () => {
    const g = colonneGrafico('/b', da, a, d, new Date(T));
    for (const c of g.v) {
      const dentro = (s: string) => giornoRoma(s) >= c.da && giornoRoma(s) <= c.a;
      expect(c.n).toBe(righeDrill(defDrill('pr_richieste')!, d).filter(x => dentro((x as RecPratica).created_at)).length);
      expect(c.nc).toBe(righeDrill(defDrill('pr_chiuse')!, d).filter(x => dentro((x as RecPratica).closed_at!)).length);
      expect(c.to).toContain(`da=${c.da}`); expect(c.to).toContain(`a=${c.a}`);
    }
    expect(g.v.reduce((t, c) => t + c.n, 0)).toBeGreaterThan(0);
  });
  it('scala', () => { expect(scala(0)).toEqual([1]); expect(scala(3)).toEqual([2, 4]); expect(scala(4)).toEqual([2, 4]); expect(scala(14)).toEqual([10, 20]); expect(scala(1)).toEqual([1, 2]); });
});
