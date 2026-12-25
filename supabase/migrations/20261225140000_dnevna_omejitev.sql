-- Dnevna omejitev lokalnih gradenj: največ 10 novih projektov (»Obdelaj«) in 100 popravkov (»Posodobi«) na dan.
-- Velja za vse uporabnike skupaj, ker vse gradnje tečejo na isti naročnini Claude. Dan se začne ob polnoči v Ljubljani.
-- Omejitvi spremeniš z novo migracijo, ki popravi številki v dnevna_poraba().

create index if not exists lokalna_opravila_ustvarjeno on public.lokalna_opravila (ustvarjeno);

-- Popravek je opravilo, v katerem vsak del popravlja obstoječo verzijo; vse drugo lahko sproži polno gradnjo.
-- Prazen »popravek« ne šteje, ker ga delavec (lokalno/popravek.py) obravnava kot polno gradnjo.
create or replace function public.je_popravek(p_vhod jsonb)
returns boolean
language sql immutable set search_path = public as $$
  select coalesce(bool_and(jsonb_typeof(d.value -> 'popravek') is not distinct from 'object'
                           and d.value -> 'popravek' <> '{}'::jsonb), false)
    from jsonb_each(p_vhod) d
$$;
revoke all on function public.je_popravek(jsonb) from public, anon, authenticated;

-- Današnja poraba in omejitvi. Opravilo, ki ga je novejše nadomestilo, še preden se je začelo, ne šteje.
create or replace function public.dnevna_poraba()
returns table (projekti int, popravki int, najvec_projektov int, najvec_popravkov int)
language sql stable security definer set search_path = public as $$
  select (count(*) filter (where not public.je_popravek(l.vhod)))::int,
         (count(*) filter (where public.je_popravek(l.vhod)))::int,
         10, 100
    from public.lokalna_opravila l
   where l.ustvarjeno >= date_trunc('day', now() at time zone 'Europe/Ljubljana') at time zone 'Europe/Ljubljana'
     and (l.stanje <> 'preklicano' or l.zacetek is not null)
$$;
revoke all on function public.dnevna_poraba() from public, anon, authenticated;
grant execute on function public.dnevna_poraba() to service_role;

-- Enako kot v 20261225130000_gradnja_za_vse.sql, dodana je le omejitev.
create or replace function public.poslji_lokalno(p_projekt uuid, p_vhod jsonb)
returns public.lokalna_opravila
language plpgsql security definer set search_path = public as $$
declare
  o public.lokalna_opravila;
  d record;
begin
  if not exists (select 1 from public.projekti where id = p_projekt and lastnik = auth.uid()) then
    raise exception 'Projekt ne obstaja.' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_vhod) is distinct from 'object' or p_vhod = '{}'::jsonb
     or exists (select 1 from jsonb_object_keys(p_vhod) k where k not in ('opn','zgradi','sadovnjak')) then
    raise exception 'Neveljavni podatki opravila.' using errcode = '22023';
  end if;

  -- oddaje gredo druga za drugo, sicer bi hkratni oddaji lahko presegli omejitev
  perform pg_advisory_xact_lock(hashtext('poslji_lokalno'));

  update public.lokalna_opravila set stanje = 'preklicano', konec = now()
   where projekt_id = p_projekt and stanje = 'cakajoce'
     and public.parcela_opravila(vhod) = public.parcela_opravila(p_vhod);

  -- šele po preklicu nadomeščenega opravila; ob napaki se razveljavi tudi preklic
  select * into d from public.dnevna_poraba();
  if public.je_popravek(p_vhod) then
    if d.popravki >= d.najvec_popravkov then
      raise exception 'Današnje število popravkov (%) je doseženo. Popravek lahko pošljete jutri.', d.najvec_popravkov;
    end if;
  elsif d.projekti >= d.najvec_projektov then
    raise exception 'Današnje število novih obdelav (%) je doseženo. Projekt lahko pošljete v obdelavo jutri, vneseni podatki ostanejo shranjeni.', d.najvec_projektov;
  end if;

  insert into public.lokalna_opravila (projekt_id, lastnik, vhod)
  values (p_projekt, auth.uid(), p_vhod) returning * into o;
  return o;
end $$;
