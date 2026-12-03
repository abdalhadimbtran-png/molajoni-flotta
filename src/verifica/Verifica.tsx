import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { rpc } from '../lib/supabase';
import { URL_FUNZIONI } from '../lib/push';
import { fmtData } from '../lib/format';
import { ETICHETTA, iniziali, riepilogo, ruoloLeggibile, tokenValido, type CorsoBadge, type RispostaBadge } from './logica';
import './verifica.css';

/** Pagina pubblica aperta dal QR del badge: nessun accesso richiesto, solo lettura. */
export default function Verifica() {
  const { token } = useParams();
  const [r, setR] = useState<RispostaBadge | null>(null);
  const [errore, setErrore] = useState(false);

  useEffect(() => {
    document.title = 'Verifica badge · Molajoni Antincendi';
    if (!tokenValido(token)) { setR({ stato: 'sconosciuto' }); return; }
    let vivo = true;
    rpc<RispostaBadge>('badge_verifica', { p_token: token })
      .then(x => { if (vivo) setR(x); })
      .catch(() => { if (vivo) setErrore(true); });
    return () => { vivo = false; };
  }, [token]);

  return (
    <div className="vf">
      <div className="vf-wrap">
        <header className="vf-top"><img src="/logo-molajoni.png" alt="Molajoni Antincendi" /></header>
        <main>
          {errore ? <Messaggio tipo="ko" titolo="Verifica non disponibile" testo="Connessione assente o servizio non raggiungibile. Riprova tra poco o chiama la sede." />
            : !r ? <div className="vf-card vf-carico" aria-busy="true">Verifica in corso…</div>
            : r.stato === 'sconosciuto' ? <Messaggio tipo="ko" titolo="Badge non riconosciuto" testo="Questo codice non corrisponde a nessun dipendente Molajoni. Non far iniziare l'intervento e chiama la sede." />
            : <Scheda r={r} token={token!} />}
        </main>
        <footer className="vf-foot">
          Pagina di verifica ufficiale di <b>Molajoni Antincendi</b><br />
          Tel. 06 69414281 · info@molajoni.it<br />
          In caso di dubbi sull'identità, chiama la sede prima dell'intervento.
        </footer>
      </div>
    </div>
  );
}

function Messaggio({ tipo, titolo, testo }: { tipo: 'ko'; titolo: string; testo: string }) {
  return (
    <div className="vf-card">
      <div className={`vf-stato vf-${tipo}`}><Icona tipo="x" /><div><div className="vf-grande">{titolo}</div></div></div>
      <p className="vf-msg">{testo}</p>
      <Orologio spento />
    </div>
  );
}

function Scheda({ r, token }: { r: RispostaBadge; token: string }) {
  const attivo = r.stato === 'attivo';
  const corsi = r.corsi ?? [];
  const { validi, problemi } = riepilogo(corsi);
  return (
    <>
      <div className="vf-card">
        <div className="vf-hero">
          <div className="vf-foto" role="img" aria-label={`${r.nome} ${r.cognome}`}>{iniziali(r.nome, r.cognome)}</div>
          <div>
            <h1 className="vf-nome">{r.nome} {r.cognome}</h1>
            {attivo && <div className="vf-ruolo">{ruoloLeggibile(r)}</div>}
            <div className="vf-ditta">Molajoni Antincendi</div>
          </div>
        </div>
        {attivo
          ? <div className="vf-stato vf-ok"><Icona tipo="ok" /><div><div className="vf-grande">IN SERVIZIO</div><div className="vf-sub">Dipendente verificato</div></div></div>
          : <div className="vf-stato vf-ko"><Icona tipo="x" /><div><div className="vf-grande">NON PIÙ IN SERVIZIO</div><div className="vf-sub">Questo badge non è più valido</div></div></div>}
        <Orologio spento={!attivo} />
      </div>
      {!attivo && <div className="vf-card"><p className="vf-msg">Se questa persona si presenta come dipendente Molajoni, non far iniziare l'intervento e chiama la sede.</p></div>}
      {attivo && (
        <>
          <h2 className="vf-h2">Corsi e qualifiche</h2>
          <p className="vf-nota">
            {corsi.length === 0 ? 'Nessun corso registrato.' : `${validi} ${validi === 1 ? 'valido' : 'validi'}${problemi ? ` · ${problemi} ${problemi === 1 ? 'scaduto' : 'scaduti'}` : ''}. Dati aggiornati dall'archivio formazione dell'azienda.`}
          </p>
          {corsi.length > 0 && <div className="vf-card">{corsi.map(c => <RigaCorso key={c.id} c={c} token={token} />)}</div>}
        </>
      )}
    </>
  );
}

function RigaCorso({ c, token }: { c: CorsoBadge; token: string }) {
  const [et, tono] = ETICHETTA[c.stato];
  const [stato, setStato] = useState<'pronto' | 'apre' | 'errore'>('pronto');
  const dettagli = [
    c.data_conseguimento ? `Svolto il ${fmtData(c.data_conseguimento)}` : 'Data da verificare',
    c.data_scadenza ? `valido fino al ${fmtData(c.data_scadenza)}` : c.data_conseguimento ? 'senza scadenza' : null,
    c.ente,
  ].filter(Boolean).join(' · ');
  async function apri() {
    // la finestra si apre subito (al tocco), poi riceve l'indirizzo: i browser bloccano le aperture ritardate
    const w = window.open('', '_blank');
    setStato('apre');
    try {
      const res = await fetch(`${URL_FUNZIONI}/verifica-attestato`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, id: c.id }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.url) throw new Error();
      if (w) w.location.href = j.url; else window.location.href = j.url;
      setStato('pronto');
    } catch {
      w?.close(); setStato('errore');
    }
  }
  return (
    <div className="vf-riga">
      <div className="vf-ri">
        <div className="vf-rt">{c.corso}</div>
        <div className="vf-rm">{dettagli}</div>
        {c.attestato && <button className="vf-btn" onClick={apri} disabled={stato === 'apre'}>{stato === 'apre' ? 'Apertura…' : 'Vedi attestato'}</button>}
        {stato === 'errore' && <div className="vf-rm vf-err" role="alert">Attestato non disponibile al momento.</div>}
      </div>
      <span className={`vf-tag vf-t-${tono}`}>{et}</span>
    </div>
  );
}

/** Ora che scorre: mostra che la pagina è viva e non uno screenshot. */
function Orologio({ spento }: { spento?: boolean }) {
  const [ora, setOra] = useState(() => new Date());
  useEffect(() => { const k = setInterval(() => setOra(new Date()), 1000); return () => clearInterval(k); }, []);
  return (
    <div className="vf-live">
      <span className={spento ? 'vf-dot vf-dot-off' : 'vf-dot'} aria-hidden="true" />
      <span>Verifica in tempo reale · {ora.toLocaleDateString('it-IT')} {ora.toLocaleTimeString('it-IT')}</span>
    </div>
  );
}

function Icona({ tipo }: { tipo: 'ok' | 'x' }) {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      {tipo === 'ok' ? <path d="m7.5 12.5 3 3 6-6.5" /> : <path d="m8 8 8 8M16 8l-8 8" />}
    </svg>
  );
}
