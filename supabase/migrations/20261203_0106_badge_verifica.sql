-- 0106 Badge dei dipendenti con QR: pagina pubblica di verifica (/verifica/<token>).
-- Chi scansiona il badge vede se la persona è in servizio e i suoi corsi/qualifiche.
-- Solo aggiunte (nessun DROP, nessuna modifica di dati esistenti oltre al token nuovo).
--
-- dipendenti.badge_token   codice casuale di 16 caratteri (96 bit), non indovinabile, unico.
--                          Non leggibile dai client: si ottiene solo con badge_link() (admin/HR/formazione).
-- corsi.in_badge           il corso compare sulla pagina pubblica (predefinito: sì).
-- corsi.attestato_in_badge il file dell'attestato è apribile dalla pagina pubblica (predefinito: no,
--                          perché gli attestati contengono dati personali come data e luogo di nascita).

-- 1. Token ---------------------------------------------------------------------
alter table public.dipendenti add column if not exists badge_token text;
comment on column public.dipendenti.badge_token is 'Codice del QR sul badge (pagina pubblica /verifica/<token>). Rigenerabile: il vecchio badge smette di funzionare.';
create unique index if not exists dipendenti_badge_token_uq on public.dipendenti (badge_token) where badge_token is not null;

create or replace function privato.nuovo_badge_token()
 returns text language sql volatile set search_path to ''
as $function$
  select translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_');
$function$;

update public.dipendenti set badge_token = privato.nuovo_badge_token() where badge_token is null;

create or replace function privato.tg_badge_token()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  if new.badge_token is null then new.badge_token := privato.nuovo_badge_token(); end if;
  return new;
end $function$;
drop trigger if exists dipendenti_badge_token on public.dipendenti;
create trigger dipendenti_badge_token before insert on public.dipendenti
  for each row execute function privato.tg_badge_token();

-- 2. Cosa mostrare -------------------------------------------------------------
alter table public.corsi add column if not exists in_badge boolean not null default true;
alter table public.corsi add column if not exists attestato_in_badge boolean not null default false;
comment on column public.corsi.in_badge is 'Vero = il corso compare sulla pagina pubblica del badge.';
comment on column public.corsi.attestato_in_badge is 'Vero = dalla pagina pubblica si può aprire il file dell''attestato (usare file con i dati personali oscurati).';

-- 3. Pagina pubblica (anon) ----------------------------------------------------
-- stato: 'attivo' | 'cessato' | 'sconosciuto'. Per 'cessato' solo il nome, nessun corso.
create or replace function public.badge_verifica(p_token text)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare d public.dipendenti;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16}$' then
    return jsonb_build_object('stato', 'sconosciuto');
  end if;
  select * into d from public.dipendenti where badge_token = p_token;
  if not found then return jsonb_build_object('stato', 'sconosciuto'); end if;
  if not d.attivo or (d.data_cessazione is not null and d.data_cessazione < public.oggi()) then
    return jsonb_build_object('stato', 'cessato', 'nome', d.nome, 'cognome', d.cognome);
  end if;
  return jsonb_build_object(
    'stato', 'attivo', 'nome', d.nome, 'cognome', d.cognome, 'ruolo', d.ruolo, 'categoria', d.categoria,
    'oggi', public.oggi(),
    'corsi', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'corso', c.nome, 'descrizione', c.descrizione,
               'data_conseguimento', a.data_conseguimento, 'data_scadenza', a.data_scadenza, 'ente', a.ente,
               'stato', case when a.data_conseguimento is null then 'da_completare' else privato.stato_corso(a.data_scadenza) end,
               'attestato', c.attestato_in_badge and exists (select 1 from public.corsi_attestati x where x.corso_dipendente_id = a.id))
             order by c.ordine, c.nome)
        from (select distinct on (cd.corso_id) cd.*
                from public.corsi_dipendente cd
               where cd.dipendente_id = d.id
               order by cd.corso_id, cd.data_conseguimento desc nulls last, cd.id desc) a
        join public.corsi c on c.id = a.corso_id
       where c.in_badge), '[]'::jsonb));
end $function$;

-- Percorso del file per la funzione server (solo service_role): ultimo file della registrazione
-- ATTUALE del corso, solo se il dipendente è in servizio e il corso lo permette.
create or replace function public.badge_percorso_attestato(p_token text, p_id bigint)
 returns text language plpgsql stable security definer set search_path to ''
as $function$
declare v_dip bigint; v_corso bigint; v_attuale bigint; v_path text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16}$' then return null; end if;
  select d.id into v_dip from public.dipendenti d
   where d.badge_token = p_token and d.attivo and (d.data_cessazione is null or d.data_cessazione >= public.oggi());
  if v_dip is null then return null; end if;
  select cd.corso_id into v_corso from public.corsi_dipendente cd join public.corsi c on c.id = cd.corso_id
   where cd.id = p_id and cd.dipendente_id = v_dip and c.in_badge and c.attestato_in_badge;
  if v_corso is null then return null; end if;
  select cd.id into v_attuale from public.corsi_dipendente cd
   where cd.dipendente_id = v_dip and cd.corso_id = v_corso
   order by cd.data_conseguimento desc nulls last, cd.id desc limit 1;
  if v_attuale is distinct from p_id then return null; end if;
  select x.path into v_path from public.corsi_attestati x where x.corso_dipendente_id = p_id order by x.id desc limit 1;
  return v_path;
end $function$;

-- 4. Gestione (admin, HR, formazione) -------------------------------------------
create or replace function privato.richiedi_badge()
 returns void language plpgsql stable set search_path to ''
as $function$
begin
  if not (public.is_admin() or public.is_hr() or public.is_formazione()) then
    raise exception 'Accesso riservato ad amministratore, HR o formazione' using errcode = '42501';
  end if;
end $function$;

create or replace function public.badge_link(p_dipendente bigint)
 returns text language plpgsql stable security definer set search_path to ''
as $function$
declare t text;
begin
  perform privato.richiedi_badge();
  select badge_token into t from public.dipendenti where id = p_dipendente;
  if not found then raise exception 'Dipendente non trovato'; end if;
  return t;
end $function$;

-- Nuovo codice: il QR stampato prima non funziona più (badge perso o rubato).
create or replace function public.badge_rigenera(p_dipendente bigint)
 returns text language plpgsql security definer set search_path to ''
as $function$
declare t text;
begin
  perform privato.richiedi_badge();
  update public.dipendenti set badge_token = privato.nuovo_badge_token() where id = p_dipendente returning badge_token into t;
  if t is null then raise exception 'Dipendente non trovato'; end if;
  insert into public.audit_log (tabella, record_id, azione, utente)
  values ('dipendenti', p_dipendente::text, 'badge_rigenerato', auth.uid());
  return t;
end $function$;

-- 5. Permessi (stesse classi della 0078) -----------------------------------------
grant execute on function public.badge_verifica(text) to anon, authenticated, service_role;
revoke execute on function public.badge_percorso_attestato(text, bigint) from public, anon, authenticated;
grant execute on function public.badge_percorso_attestato(text, bigint) to service_role;
revoke execute on function public.badge_link(bigint) from public, anon;
grant execute on function public.badge_link(bigint) to authenticated, service_role;
revoke execute on function public.badge_rigenera(bigint) from public, anon;
grant execute on function public.badge_rigenera(bigint) to authenticated, service_role;
