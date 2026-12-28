-- Trajen izbris projekta (gumb »×« na strani Moj projekt). Sme ga le lastnik; administrator tuje projekte samo gleda.
-- Zgodovina, obdelave in opravila se izbrišejo s projektom (on delete cascade), naročilo in račun ostaneta.
-- Datotek v shrambi ni mogoče brisati iz SQL, zato jih po izbrisu pobriše stran prek Storage API. Zapis v
-- izbrisani_projekti ji to dovoli in pove, kaj je še ostalo, če je bila stran prej zaprta.

create table public.izbrisani_projekti (
  id        uuid primary key,  -- id izbrisanega projekta = mapa njegovih datotek
  lastnik   uuid not null references auth.users(id) on delete cascade,
  cas       timestamptz not null default now(),
  ocisceno  timestamptz,       -- datoteke so pobrisane
  -- današnje obdelave izbrisanega projekta še vedno štejejo v dnevno omejitev
  projekti  int not null default 0,
  popravki  int not null default 0
);
create index izbrisani_projekti_lastnik on public.izbrisani_projekti (lastnik) where ocisceno is null;
alter table public.izbrisani_projekti enable row level security;
revoke all on public.izbrisani_projekti from anon, authenticated;
grant select on public.izbrisani_projekti to authenticated;
create policy "lastnik bere svoje izbrisane" on public.izbrisani_projekti
  for select to authenticated using (lastnik = (select auth.uid()));

create policy "lastnik bere datoteke izbrisanega projekta" on storage.objects
  for select to authenticated using (
    bucket_id in ('rezultati', 'vzori')
    and exists (select 1 from public.izbrisani_projekti i
                where i.id::text = (storage.foldername(name))[1] and i.lastnik = (select auth.uid())));
create policy "lastnik brise datoteke izbrisanega projekta" on storage.objects
  for delete to authenticated using (
    bucket_id in ('rezultati', 'vzori')
    and exists (select 1 from public.izbrisani_projekti i
                where i.id::text = (storage.foldername(name))[1] and i.lastnik = (select auth.uid())));

create or replace function public.izbrisi_projekt(p_projekt uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  polnoc timestamptz := date_trunc('day', now() at time zone 'Europe/Ljubljana') at time zone 'Europe/Ljubljana';
begin
  perform 1 from public.projekti where id = p_projekt and lastnik = auth.uid() for update;
  if not found then
    raise exception 'Projekt ne obstaja.' using errcode = 'P0002';
  end if;
  -- isti zaklep kot poslji_lokalno, da dnevna omejitev ne spregleda opravila; vrstice pa pred prevzemom delavca
  perform pg_advisory_xact_lock(hashtext('poslji_lokalno'));
  perform 1 from public.lokalna_opravila where projekt_id = p_projekt for update;
  -- delavec se javlja vsako minuto; po 10 minutah tišine je opravilo obtičalo in izbrisa ne ovira
  if exists (select 1 from public.lokalna_opravila
              where projekt_id = p_projekt and stanje = 'v_teku' and osvezeno > now() - interval '10 minutes') then
    raise exception 'Projekt je ravno v obdelavi. Izbrišete ga lahko, ko bo obdelava končana.';
  end if;

  insert into public.izbrisani_projekti (id, lastnik, projekti, popravki)
    select p_projekt, auth.uid(),
           count(*) filter (where not public.je_popravek(l.vhod)),
           count(*) filter (where public.je_popravek(l.vhod))
      from public.lokalna_opravila l
     where l.projekt_id = p_projekt and l.ustvarjeno >= polnoc and l.zacetek is not null;
  delete from public.projekti where id = p_projekt;
end $$;
revoke all on function public.izbrisi_projekt(uuid) from public, anon;
grant execute on function public.izbrisi_projekt(uuid) to authenticated;

-- stran javi, da v shrambi ni več datotek izbrisanega projekta
create or replace function public.potrdi_ocisceno(p_projekt uuid)
returns void
language sql security definer set search_path = public as $$
  update public.izbrisani_projekti set ocisceno = now()
   where id = p_projekt and lastnik = auth.uid() and ocisceno is null;
$$;
revoke all on function public.potrdi_ocisceno(uuid) from public, anon;
grant execute on function public.potrdi_ocisceno(uuid) to authenticated;

-- Enako kot v 20261225140000_dnevna_omejitev.sql, prištete so le obdelave danes izbrisanih projektov.
create or replace function public.dnevna_poraba()
returns table (projekti int, popravki int, najvec_projektov int, najvec_popravkov int)
language sql stable security definer set search_path = public as $$
  with dan as (select date_trunc('day', now() at time zone 'Europe/Ljubljana') at time zone 'Europe/Ljubljana' as od),
  opravila as (
    select count(*) filter (where not public.je_popravek(l.vhod)) as projekti,
           count(*) filter (where public.je_popravek(l.vhod)) as popravki
      from public.lokalna_opravila l, dan
     where l.ustvarjeno >= dan.od and (l.stanje <> 'preklicano' or l.zacetek is not null)),
  izbrisani as (
    select coalesce(sum(i.projekti), 0) as projekti, coalesce(sum(i.popravki), 0) as popravki
      from public.izbrisani_projekti i, dan where i.cas >= dan.od)
  select (o.projekti + i.projekti)::int, (o.popravki + i.popravki)::int, 10, 100 from opravila o, izbrisani i
$$;

-- Enako kot v 20261222190000_nov_projekt.sql, le številka v imenu se po izbrisu ne ponovi.
create or replace function public.ustvari_projekt()
returns public.projekti
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  p public.projekti;
begin
  if uid is null then
    raise exception 'Za nov projekt se prijavite.' using errcode = '28000';
  end if;
  if not exists (select 1 from public.dovoljeni_generatorji d
                  where d.email <> '*' and d.email = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))) then
    return null;
  end if;
  insert into public.projekti (lastnik, izdelek, funkcije, naziv)
    select uid, i.id, i.funkcije,
           'Projekt ' || (1 + (select greatest(count(*), max(substring(x.naziv from '^Projekt (\d{1,6})$')::int))
                                 from public.projekti x where x.lastnik = uid))
      from public.izdelki i where i.id = 'paket'
  returning * into p;
  return p;
end $$;
