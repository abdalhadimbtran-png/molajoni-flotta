import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { rpc, testoErrore } from '../lib/supabase';
import { toast } from '../ui';

export const urlBadge = (token: string) => `${window.location.origin}/verifica/${token}`;

/** QR del badge di un dipendente (pannello formazione): da stampare sul badge. */
export default function BadgeQr({ dipendente, nome }: { dipendente: number; nome: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [conferma, setConferma] = useState(false);
  const [invio, setInvio] = useState(false);

  useEffect(() => {
    let vivo = true;
    rpc<string>('badge_link', { p_dipendente: dipendente }).then(t => { if (vivo) setToken(t); }).catch(e => { if (vivo) setErr(testoErrore(e)); });
    return () => { vivo = false; };
  }, [dipendente]);
  useEffect(() => {
    if (!token) return;
    QRCode.toDataURL(urlBadge(token), { width: 600, margin: 1, errorCorrectionLevel: 'M' }).then(setImg);
  }, [token]);

  async function rigenera() {
    setInvio(true);
    try { setToken(await rpc<string>('badge_rigenera', { p_dipendente: dipendente })); setConferma(false); toast('Nuovo QR creato: il badge vecchio non funziona più. Ristampa il badge.'); }
    catch (e) { toast(testoErrore(e)); }
    finally { setInvio(false); }
  }
  async function copia() {
    if (!token) return;
    try { await navigator.clipboard.writeText(urlBadge(token)); toast('Link copiato'); } catch { toast('Copia non riuscita: seleziona il link a mano.'); }
  }

  if (err) return <p className="sub">QR badge non disponibile: {err}</p>;
  if (!token) return <p className="sub">Caricamento QR…</p>;
  const file = `QR badge ${nome}.png`.replace(/[^\p{L}\p{N} ._-]/gu, '');
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 14, padding: 14, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
      {img && <img src={img} alt={`QR del badge di ${nome}`} style={{ width: 132, height: 132, flex: 'none' }} />}
      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
        <b style={{ fontSize: 16 }}>QR del badge</b>
        <p className="sub" style={{ margin: '4px 0 8px' }}>Chi lo scansiona vede se la persona è in servizio e i corsi validi. Si stampa sul badge.</p>
        <a href={urlBadge(token)} target="_blank" rel="noreferrer" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{urlBadge(token)}</a>
        <div className="row-flex" style={{ marginTop: 10 }}>
          {img && <a className="btn btn-sm" href={img} download={file}>Scarica QR</a>}
          <button className="btn-ghost btn-sm" onClick={copia}>Copia link</button>
          {!conferma
            ? <button className="btn-ghost btn-sm" onClick={() => setConferma(true)}>Badge perso? Nuovo QR</button>
            : <>
                <button className="btn btn-sm" disabled={invio} onClick={rigenera}>{invio ? 'Attendere…' : 'Conferma: disattiva il vecchio QR'}</button>
                <button className="btn-ghost btn-sm" onClick={() => setConferma(false)}>Annulla</button>
              </>}
        </div>
      </div>
    </div>
  );
}
