# Badge dipendenti · QR di verifica

Ogni dipendente ha un QR da stampare sul badge. Chi lo scansiona (cliente, RSPP, portineria) apre
`/verifica/<codice>` senza accesso e vede:

- nome, ruolo, «Molajoni Antincendi»;
- **IN SERVIZIO** (verde) oppure **NON PIÙ IN SERVIZIO** (rosso, senza corsi) oppure **Badge non riconosciuto**;
- i corsi del dipendente (registrazione attuale per corso) con stato: valido, in scadenza (60 giorni), scaduto, da verificare;
- il pulsante «Vedi attestato» solo per i corsi che lo permettono;
- data e ora che scorrono, per distinguere la pagina vera da uno screenshot.

Non vengono mai mostrati: data di nascita, telefono, email, matricola, note, corsi obbligatori mancanti.

## Dove si gestisce

Pannello **Formazione → Dipendenti → scheda della persona**: riquadro «QR del badge» con
Scarica QR (PNG), Copia link e «Badge perso? Nuovo QR» (il vecchio QR smette subito di funzionare; l'azione va nell'`audit_log`).

Pannello **Formazione → Corsi → Modifica**:
- «Mostrare sulla pagina del QR del badge?» (`corsi.in_badge`, predefinito Sì);
- «Dal QR si può aprire il file dell'attestato?» (`corsi.attestato_in_badge`, predefinito **No**).
  Attivarlo solo se gli attestati caricati per quel corso hanno i dati personali non necessari oscurati
  (data e luogo di nascita, codice fiscale).

## Database (migrazione 0106)

| Oggetto | Chi | Note |
|---|---|---|
| `dipendenti.badge_token` | nessun client | 16 caratteri casuali (96 bit), unico, creato da trigger per i nuovi dipendenti |
| `badge_verifica(p_token)` | anon, authenticated | `{stato: attivo/cessato/sconosciuto, nome, cognome, ruolo, categoria, oggi, corsi[]}`; cessato = `attivo=false` o `data_cessazione` passata |
| `badge_percorso_attestato(p_token, p_id)` | solo service_role | percorso dell'ultimo file della registrazione **attuale**, solo se in servizio e corso con `attestato_in_badge` |
| `badge_link(p_dipendente)` | admin, HR, formazione | token per il QR |
| `badge_rigenera(p_dipendente)` | admin, HR, formazione | nuovo token + `audit_log` |

Edge function `flotta`: `/verifica-attestato` (pubblica, `{token, id}` → link firmato valido 120 s).

## Ordine di rilascio

1. Applicare `supabase/migrations/20261203_0106_badge_verifica.sql`.
2. Distribuire la funzione `flotta` (nuova rotta `/verifica-attestato`).
3. Pubblicare il frontend su Vercel. (Al contrario, il salvataggio dei corsi fallirebbe: le colonne nuove non esisterebbero ancora.)

Prove: `supabase/prove/badge_prove.sql` (blocco annullato alla fine).
