import { describe, expect, it } from 'vitest';
import { iniziali, riepilogo, ruoloLeggibile, tokenValido, type CorsoBadge } from './logica';

const c = (stato: CorsoBadge['stato']): CorsoBadge => ({ id: 1, corso: 'X', descrizione: null, data_conseguimento: '2026-01-01', data_scadenza: null, ente: null, stato, attestato: false });

describe('badge', () => {
  it('accetta solo token di 16 caratteri url-safe', () => {
    expect(tokenValido('Ab3_-xYz09Qw12Er')).toBe(true);
    expect(tokenValido('corto')).toBe(false);
    expect(tokenValido('Ab3_-xYz09Qw12Er1')).toBe(false);
    expect(tokenValido("Ab3_-xYz09Qw12E'")).toBe(false);
    expect(tokenValido(undefined)).toBe(false);
  });
  it('ruolo: campo libero, poi categoria', () => {
    expect(ruoloLeggibile({ stato: 'attivo', ruolo: ' Manutentore ', categoria: 'TEC' })).toBe('Manutentore');
    expect(ruoloLeggibile({ stato: 'attivo', ruolo: null, categoria: 'TEC' })).toBe('Tecnico');
    expect(ruoloLeggibile({ stato: 'attivo', categoria: 'ALTRO' })).toBe('Dipendente');
  });
  it('iniziali', () => {
    expect(iniziali('mario', 'rossi')).toBe('MR');
    expect(iniziali('', '')).toBe('?');
  });
  it('riepilogo conta validi e scaduti', () => {
    expect(riepilogo([c('valido'), c('in_scadenza'), c('scaduto'), c('da_completare')])).toEqual({ validi: 2, problemi: 1 });
  });
});
