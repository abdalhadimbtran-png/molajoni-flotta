// Pagina pubblica del badge (/verifica/:token): tipi e regole pure (testate in logica.test.ts).

export const TOKEN_RE = /^[A-Za-z0-9_-]{16}$/;

export type StatoBadge = 'attivo' | 'cessato' | 'sconosciuto';
export type StatoCorsoBadge = 'valido' | 'in_scadenza' | 'scaduto' | 'da_completare';

export interface CorsoBadge {
  id: number; corso: string; descrizione: string | null;
  data_conseguimento: string | null; data_scadenza: string | null; ente: string | null;
  stato: StatoCorsoBadge; attestato: boolean;
}
export interface RispostaBadge {
  stato: StatoBadge; nome?: string; cognome?: string; ruolo?: string | null; categoria?: string;
  oggi?: string; corsi?: CorsoBadge[];
}

export const ETICHETTA: Record<StatoCorsoBadge, [string, 'ok' | 'warn' | 'ko']> = {
  valido: ['Valido', 'ok'], in_scadenza: ['In scadenza', 'warn'], scaduto: ['Scaduto', 'ko'], da_completare: ['Da verificare', 'warn'],
};

/** Il token arriva da un QR stampato: tutto ciò che non ha la forma giusta è «sconosciuto» senza chiamare il server. */
export function tokenValido(t: string | undefined): t is string {
  return !!t && TOKEN_RE.test(t);
}

/** Ruolo leggibile: il campo libero se c'è, altrimenti la categoria. */
export function ruoloLeggibile(r: RispostaBadge): string {
  if (r.ruolo && r.ruolo.trim()) return r.ruolo.trim();
  return ({ TEC: 'Tecnico', UFFICIO: 'Ufficio', MAGAZZINO: 'Magazzino' } as Record<string, string>)[r.categoria ?? ''] ?? 'Dipendente';
}

export function iniziali(nome = '', cognome = ''): string {
  return ((nome.trim()[0] ?? '') + (cognome.trim()[0] ?? '')).toUpperCase() || '?';
}

/** Riassunto in alto: quanti corsi validi, e se ce n'è almeno uno scaduto. */
export function riepilogo(corsi: CorsoBadge[]): { validi: number; problemi: number } {
  let validi = 0, problemi = 0;
  for (const c of corsi) {
    if (c.stato === 'valido' || c.stato === 'in_scadenza') validi++;
    if (c.stato === 'scaduto') problemi++;
  }
  return { validi, problemi };
}
