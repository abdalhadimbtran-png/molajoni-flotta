-- Prove badge (0106). Blocco DO annullato: atteso ERROR «PROVE BADGE OK».
-- Usa un dipendente di prova creato e annullato nello stesso blocco.
do $$
declare
  did bigint; tok text; tok2 text; r jsonb; cid bigint; cdid bigint; p text;
begin
  -- 1. un nuovo dipendente riceve subito un token valido
  insert into public.dipendenti (codice, nome, cognome, categoria, attivo) values ('ZZBADGE', 'Prova', 'Badge', 'TEC', true) returning id, badge_token into did, tok;
  if tok is null or tok !~ '^[A-Za-z0-9_-]{16}$' then raise exception 'token non generato: %', tok; end if;

  -- 2. token sbagliati: sconosciuto, senza dati
  if public.badge_verifica('corto')->>'stato' <> 'sconosciuto' then raise exception 'formato'; end if;
  if public.badge_verifica('AAAAAAAAAAAAAAAA')->>'stato' <> 'sconosciuto' then raise exception 'inesistente'; end if;

  -- 3. corso visibile, file non apribile finché il corso non lo permette
  insert into public.corsi (nome, validita_mesi) values ('ZZ Corso badge', 12) returning id into cid;
  insert into public.corsi_dipendente (dipendente_id, corso_id, data_conseguimento) values (did, cid, public.oggi() - 400) returning id into cdid;
  insert into public.corsi_attestati (corso_dipendente_id, path) values (cdid, 'zz/prova-badge.pdf');
  r := public.badge_verifica(tok);
  if r->>'stato' <> 'attivo' then raise exception 'attivo: %', r; end if;
  if jsonb_array_length(r->'corsi') <> 1 or r->'corsi'->0->>'stato' <> 'scaduto' then raise exception 'corso scaduto: %', r->'corsi'; end if;
  if (r->'corsi'->0->>'attestato')::boolean then raise exception 'file visibile senza permesso'; end if;
  if public.badge_percorso_attestato(tok, cdid) is not null then raise exception 'percorso senza permesso'; end if;
  update public.corsi set attestato_in_badge = true where id = cid;
  if public.badge_percorso_attestato(tok, cdid) <> 'zz/prova-badge.pdf' then raise exception 'percorso con permesso'; end if;

  -- 4. corso nascosto dal badge
  update public.corsi set in_badge = false where id = cid;
  if jsonb_array_length(public.badge_verifica(tok)->'corsi') <> 0 then raise exception 'corso nascosto visibile'; end if;
  if public.badge_percorso_attestato(tok, cdid) is not null then raise exception 'percorso di corso nascosto'; end if;

  -- 5. dipendente cessato: solo nome, nessun corso, nessun file
  update public.corsi set in_badge = true where id = cid;
  update public.dipendenti set attivo = false where id = did;
  r := public.badge_verifica(tok);
  if r->>'stato' <> 'cessato' or r ? 'corsi' then raise exception 'cessato: %', r; end if;
  if public.badge_percorso_attestato(tok, cdid) is not null then raise exception 'file di un cessato'; end if;

  -- 6. nuovo token: il vecchio non vale più (eseguito come postgres, senza controllo ruolo)
  update public.dipendenti set attivo = true, badge_token = privato.nuovo_badge_token() where id = did returning badge_token into tok2;
  if tok2 = tok or public.badge_verifica(tok)->>'stato' <> 'sconosciuto' then raise exception 'rigenera'; end if;
  if public.badge_verifica(tok2)->>'stato' <> 'attivo' then raise exception 'nuovo token'; end if;

  -- 7. permessi
  if has_function_privilege('anon', 'public.badge_percorso_attestato(text,bigint)', 'execute') then raise exception 'anon su percorso'; end if;
  if has_function_privilege('anon', 'public.badge_link(bigint)', 'execute') then raise exception 'anon su link'; end if;
  if not has_function_privilege('anon', 'public.badge_verifica(text)', 'execute') then raise exception 'anon senza verifica'; end if;

  raise exception 'PROVE BADGE OK';
end $$;
