-- Gradnja na uporabnikovem računalniku (ukaz /zgradi_web, mapa lokalno/).
--
-- Tok: gumb »Pošlji lokalno« v moj.html -> poslji_lokalno() zapiše opravilo ('cakajoce')
-- -> lokalni računalnik, prijavljen z ISTIM računom, ga prevzame s prevzemi_lokalno()
-- -> vsak končan del (opn, zgradi, sadovnjak) naloži v vedro 'rezultati' in z zapisi_lokalno()
--    vpiše kot običajno končano vrstico v obdelave, zato verzije, ogled in izvoz delujejo enako
-- -> zakljuci_lokalno(). Gumb »Prikaži lokalno« odpre rezultate zadnjega končanega opravila.
--
-- Tabela je ločena od obdelave, da čakajočega opravila ne prevzame strežnik (Cloud Run).
-- Lokalni računalnik nima skrivnega ključa: vse funkcije delujejo le za prijavljeni račun s
-- seznama dovoljeni_generatorji in le za njegove projekte.

create table public.lokalna_opravila (
  id          uuid primary key default gen_random_uuid(),
  projekt_id  uuid not null references public.projekti(id) on delete cascade,
  lastnik     uuid not null references auth.users(id) on delete cascade,
  -- { "opn": {...}, "zgradi": {...}, "sadovnjak": {...} }: enaki vhodi kot za strežnik
  vhod        jsonb not null check (jsonb_typeof(vhod) = 'object' and octet_length(vhod::text) <= 60000),
  stanje      text not null default 'cakajoce'
              check (stanje in ('cakajoce','v_teku','koncano','napaka','preklicano')),
  napredek    text,
  -- { "zgradi": { "id": "<obdelava>", "datoteke": ["<pot>", …] }, … }
  rezultati   jsonb not null default '{}'::jsonb,
  poraba      jsonb,
  napaka      text,
  ustvarjeno  timestamptz not null default now(),
  zacetek     timestamptz,
  osvezeno    timestamptz,
  konec       timestamptz
);
create index lokalna_opravila_lastnik on public.lokalna_opravila (lastnik, ustvarjeno desc);

alter table public.lokalna_opravila enable row level security;
revoke all on public.lokalna_opravila from anon, authenticated;
grant select on public.lokalna_opravila to authenticated;
create policy "lastnik bere lokalna opravila" on public.lokalna_opravila
  for select to authenticated using (lastnik = (select auth.uid()));

-- Novo opravilo; starejša čakajoča opravila istega projekta nadomesti.
create or replace function public.poslji_lokalno(p_projekt uuid, p_vhod jsonb)
returns public.lokalna_opravila
language plpgsql security definer set search_path = public as $$
declare
  o public.lokalna_opravila;
begin
  if not public.smem_generirati() then
    raise exception 'Generiranje je trenutno omogočeno le testnemu računu.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.projekti where id = p_projekt and lastnik = auth.uid()) then
    raise exception 'Projekt ne obstaja.' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_vhod) is distinct from 'object' or p_vhod = '{}'::jsonb
     or exists (select 1 from jsonb_object_keys(p_vhod) k where k not in ('opn','zgradi','sadovnjak')) then
    raise exception 'Neveljavni podatki opravila.' using errcode = '22023';
  end if;
  update public.lokalna_opravila set stanje = 'preklicano', konec = now()
   where projekt_id = p_projekt and stanje = 'cakajoce';
  insert into public.lokalna_opravila (projekt_id, lastnik, vhod)
  values (p_projekt, auth.uid(), p_vhod) returning * into o;
  return o;
end $$;

-- Prevzame zadnje poslano opravilo. Opravilo v teku, ki se 10 minut ni oglasilo (zaprt
-- računalnik), se sme prevzeti znova, če ni novejšega čakajočega.
create or replace function public.prevzemi_lokalno()
returns setof public.lokalna_opravila
language plpgsql security definer set search_path = public as $$
begin
  if not public.smem_generirati() then
    raise exception 'Generiranje je trenutno omogočeno le testnemu računu.' using errcode = '42501';
  end if;
  return query
  update public.lokalna_opravila
     set stanje = 'v_teku', zacetek = coalesce(zacetek, now()), osvezeno = now(), napredek = 'Priprava …'
   where id = (select l.id from public.lokalna_opravila l
                where l.lastnik = auth.uid()
                  and (l.stanje = 'cakajoce'
                       or (l.stanje = 'v_teku' and l.osvezeno < now() - interval '10 minutes'))
                order by l.ustvarjeno desc
                limit 1
                for update skip locked)
  returning *;
end $$;

-- Znak, da računalnik še dela, in kratko besedilo za stran. false = opravilo ni več v teku.
create or replace function public.napredek_lokalno(p_id uuid, p_besedilo text)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.lokalna_opravila set napredek = left(p_besedilo, 300), osvezeno = now()
   where id = p_id and lastnik = auth.uid() and stanje = 'v_teku';
  return found;
end $$;

-- En končan del opravila: nova vrstica v obdelave (nova verzija), datoteke so že naložene.
create or replace function public.zapisi_lokalno(
  p_id uuid, p_obdelava uuid, p_vrsta text, p_rezultat jsonb, p_datoteke text[], p_zacetek timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.lokalna_opravila;
begin
  select * into o from public.lokalna_opravila
   where id = p_id and lastnik = auth.uid() and stanje = 'v_teku' for update;
  if not found or not public.smem_generirati() then
    raise exception 'Opravilo ni v teku.' using errcode = '42501';
  end if;
  if p_vrsta is null or not (o.vhod ? p_vrsta) then
    raise exception 'Vrsta ni del opravila.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_datoteke, '{}')) d
              where d is null or not starts_with(d, o.projekt_id || '/' || p_obdelava || '/')) then
    raise exception 'Neveljavna pot datoteke.' using errcode = '22023';
  end if;
  insert into public.obdelave (id, projekt_id, lastnik, vrsta, vhod, stanje, poskusi, delavec, rezultat, datoteke, zacetek, konec)
  values (p_obdelava, o.projekt_id, o.lastnik, p_vrsta, o.vhod -> p_vrsta, 'koncano', 1, 'lokalno',
          p_rezultat, coalesce(p_datoteke, '{}'), p_zacetek, now());
  update public.lokalna_opravila
     set osvezeno = now(),
         rezultati = rezultati || jsonb_build_object(p_vrsta,
           jsonb_build_object('id', p_obdelava, 'datoteke', to_jsonb(coalesce(p_datoteke, '{}'::text[]))))
   where id = p_id;
end $$;

create or replace function public.zakljuci_lokalno(p_id uuid, p_poraba jsonb, p_napaka text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.lokalna_opravila
     set stanje = case when p_napaka is null then 'koncano' else 'napaka' end,
         napaka = left(p_napaka, 2000), poraba = p_poraba, napredek = null, konec = now(), osvezeno = now()
   where id = p_id and lastnik = auth.uid() and stanje = 'v_teku';
  if not found then
    raise exception 'Opravilo ni v teku.' using errcode = '42501';
  end if;
end $$;

revoke all on function public.poslji_lokalno(uuid, jsonb) from public, anon;
revoke all on function public.prevzemi_lokalno() from public, anon;
revoke all on function public.napredek_lokalno(uuid, text) from public, anon;
revoke all on function public.zapisi_lokalno(uuid, uuid, text, jsonb, text[], timestamptz) from public, anon;
revoke all on function public.zakljuci_lokalno(uuid, jsonb, text) from public, anon;
grant execute on function public.poslji_lokalno(uuid, jsonb) to authenticated;
grant execute on function public.prevzemi_lokalno() to authenticated;
grant execute on function public.napredek_lokalno(uuid, text) to authenticated;
grant execute on function public.zapisi_lokalno(uuid, uuid, text, jsonb, text[], timestamptz) to authenticated;
grant execute on function public.zakljuci_lokalno(uuid, jsonb, text) to authenticated;

-- Nalaganje datotek: le v mapo projekta, za katerega ima račun lokalno opravilo v teku.
-- Brez pravila za update/delete, zato obstoječih rezultatov ni mogoče prepisati.
create policy "lokalni racunalnik nalaga rezultate" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'rezultati'
    and (select public.smem_generirati())
    and exists (select 1 from public.lokalna_opravila l
                where l.projekt_id::text = (storage.foldername(name))[1]
                  and l.lastnik = (select auth.uid()) and l.stanje = 'v_teku'));
