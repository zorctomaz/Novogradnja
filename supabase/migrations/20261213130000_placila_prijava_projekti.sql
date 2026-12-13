-- Plačila, aktivacijske kode in projekti strank.
--
-- Tok: stran ustvari naročilo (funkcija `naroci`) -> plačilo (simulacija ali Stripe)
-- -> `potrdi_placilo` ustvari aktivacijsko kodo, funkcija jo pošlje po e-mailu
-- -> stranka se prijavi (Google, Facebook, e-mail koda) in pokliče `aktiviraj_kodo`
-- -> nastane projekt, ki ga ureja samo lastnik.
--
-- Naročil in kod odjemalec ne vidi: do njih dostopajo le strežniške funkcije s
-- ključem service_role. Projekte bere in ureja samo lastnik (RLS).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- izdelki
create table public.izdelki (
  id          text primary key,
  naziv       text not null,
  cena_centi  integer not null check (cena_centi > 0),
  funkcije    text[] not null,
  aktiven     boolean not null default true
);

insert into public.izdelki (id, naziv, cena_centi, funkcije) values
  ('paket',     'Paket: projekt na eni parceli', 2999,
     array['parcela','opn','model3d','izkop','sadovnjak','iskalnik','izvoz','vodnik','plosca','glas']),
  ('sadovnjak', 'Zasaditev: gozdni sadovnjak',   2000, array['parcela','sadovnjak']),
  ('iskalnik',  'Iskalnik parcel',               1000, array['iskalnik']);

alter table public.izdelki enable row level security;
create policy "izdelki so javni" on public.izdelki for select using (aktiven);
grant select on public.izdelki to anon, authenticated;

-- ---------------------------------------------------------------- naročila
create table public.narocila (
  id              uuid primary key default gen_random_uuid(),
  email           text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  izdelek         text not null references public.izdelki(id),
  znesek_centi    integer not null check (znesek_centi > 0),
  valuta          text not null default 'eur',
  stanje          text not null default 'odprto' check (stanje in ('odprto','placano','preklicano')),
  nacin           text not null check (nacin in ('simulacija','stripe')),
  stripe_seja     text unique,
  stripe_placilo  text,
  soglasje_pogoji timestamptz not null,
  soglasje_odstop timestamptz not null,
  ustvarjeno      timestamptz not null default now(),
  placano         timestamptz
);
create index narocila_email on public.narocila (lower(email));

-- ---------------------------------------------------------------- kode
create table public.aktivacijske_kode (
  id           uuid primary key default gen_random_uuid(),
  narocilo_id  uuid not null unique references public.narocila(id) on delete cascade,
  koda_hash    text not null unique,
  ustvarjeno   timestamptz not null default now(),
  velja_do     timestamptz not null default now() + interval '1 year',
  poslano      timestamptz,
  napaka_posiljanja text,
  porabil      uuid references auth.users(id) on delete set null,
  porabljeno   timestamptz
);

-- poskusi vnosa kode (omejitev ugibanja)
create table public.poskusi_kode (
  id         bigint generated always as identity primary key,
  uporabnik  uuid not null,
  uspeh      boolean not null,
  cas        timestamptz not null default now()
);
create index poskusi_kode_uporabnik on public.poskusi_kode (uporabnik, cas desc);

-- ---------------------------------------------------------------- projekti
create table public.projekti (
  id           uuid primary key default gen_random_uuid(),
  lastnik      uuid not null references auth.users(id) on delete cascade,
  narocilo_id  uuid not null unique references public.narocila(id),
  izdelek      text not null references public.izdelki(id),
  funkcije     text[] not null,
  naziv        text not null default 'Moj projekt' check (length(naziv) between 1 and 120),
  nastavitve   jsonb not null default '{}'::jsonb
               check (jsonb_typeof(nastavitve) = 'object' and octet_length(nastavitve::text) <= 30000),
  -- stanje priprave podatkov za parcelo, ureja ga izvajalec (ne stranka)
  stanje       text not null default 'prejeto'
               check (stanje in ('prejeto','v_pripravi','pripravljeno')),
  ustvarjeno   timestamptz not null default now(),
  spremenjeno  timestamptz not null default now()
);
create index projekti_lastnik on public.projekti (lastnik);

-- zgodovina sprememb nastavitev (za razveljavitev)
create table public.projekt_spremembe (
  id          bigint generated always as identity primary key,
  projekt_id  uuid not null references public.projekti(id) on delete cascade,
  nastavitve  jsonb not null,
  naziv       text not null,
  cas         timestamptz not null default now()
);
create index projekt_spremembe_projekt on public.projekt_spremembe (projekt_id, id desc);

create or replace function public.projekt_ob_spremembi() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.nastavitve is distinct from old.nastavitve or new.naziv is distinct from old.naziv then
    insert into public.projekt_spremembe (projekt_id, nastavitve, naziv)
      values (old.id, old.nastavitve, old.naziv);
    -- hranimo zadnjih 200 različic
    delete from public.projekt_spremembe
      where projekt_id = old.id
        and id < (select min(id) from (select id from public.projekt_spremembe
                   where projekt_id = old.id order by id desc limit 200) z);
  end if;
  new.spremenjeno := now();
  return new;
end $$;

create trigger projekti_spremembe before update on public.projekti
  for each row execute function public.projekt_ob_spremembi();

-- ---------------------------------------------------------------- dostop (RLS)
alter table public.narocila          enable row level security;
alter table public.aktivacijske_kode enable row level security;
alter table public.poskusi_kode      enable row level security;
alter table public.projekti          enable row level security;
alter table public.projekt_spremembe enable row level security;

revoke all on public.narocila, public.aktivacijske_kode, public.poskusi_kode
  from anon, authenticated;
revoke all on public.projekti, public.projekt_spremembe from anon, authenticated;

-- lastnik bere svoje projekte in ureja le naziv in nastavitve
grant select on public.projekti to authenticated;
grant update (naziv, nastavitve) on public.projekti to authenticated;
create policy "lastnik bere projekt" on public.projekti
  for select to authenticated using (lastnik = (select auth.uid()));
create policy "lastnik ureja projekt" on public.projekti
  for update to authenticated using (lastnik = (select auth.uid()))
  with check (lastnik = (select auth.uid()));

grant select on public.projekt_spremembe to authenticated;
create policy "lastnik bere zgodovino" on public.projekt_spremembe
  for select to authenticated using (
    exists (select 1 from public.projekti p
            where p.id = projekt_id and p.lastnik = (select auth.uid())));

-- ---------------------------------------------------------------- kode: pomožne funkcije

-- Kodo zapišemo v enotni obliki (velike črke, brez presledkov in pomišljajev,
-- s predpono NG), da se ujema ne glede na to, kako jo stranka prepiše.
create or replace function public.normaliziraj_kodo(koda text) returns text
language sql immutable as $$
  select case when n like 'NG%' then n else 'NG' || n end
  from (select upper(regexp_replace(coalesce(koda, ''), '[^A-Za-z0-9]', '', 'g')) as n) x
$$;

create or replace function public.hash_kode(koda text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(public.normaliziraj_kodo(koda), 'sha256'), 'hex')
$$;

-- Potrdi plačilo in ustvari aktivacijsko kodo. Kliče jo samo strežnik
-- (simulacija ali Stripe webhook). Idempotentna: ob ponovnem klicu za že plačano
-- naročilo vrne null, zato se koda ne ustvari in ne pošlje dvakrat.
-- Vrne kodo v berljivi obliki (NG-XXXXX-XXXXX); v bazi ostane le njen hash.
create or replace function public.potrdi_placilo(p_narocilo uuid, p_stripe_placilo text default null)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  abc constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';  -- brez 0/O, 1/I/L
  b bytea;
  koda text := '';
  i int;
begin
  update public.narocila
     set stanje = 'placano', placano = now(),
         stripe_placilo = coalesce(p_stripe_placilo, stripe_placilo)
   where id = p_narocilo and stanje = 'odprto';
  if not found then
    return null;
  end if;

  b := extensions.gen_random_bytes(10);
  for i in 0..9 loop
    koda := koda || substr(abc, (get_byte(b, i) % length(abc)) + 1, 1);
  end loop;
  koda := 'NG-' || substr(koda, 1, 5) || '-' || substr(koda, 6, 5);

  insert into public.aktivacijske_kode (narocilo_id, koda_hash)
    values (p_narocilo, public.hash_kode(koda));
  return koda;
end $$;

-- Nova koda za plačano, še neporabljeno naročilo (npr. če e-mail ni prišel).
create or replace function public.nova_koda(p_narocilo uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  abc constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea; koda text := ''; i int;
begin
  perform 1 from public.aktivacijske_kode
    where narocilo_id = p_narocilo and porabljeno is null for update;
  if not found then return null; end if;
  b := extensions.gen_random_bytes(10);
  for i in 0..9 loop
    koda := koda || substr(abc, (get_byte(b, i) % length(abc)) + 1, 1);
  end loop;
  koda := 'NG-' || substr(koda, 1, 5) || '-' || substr(koda, 6, 5);
  update public.aktivacijske_kode
     set koda_hash = public.hash_kode(koda), ustvarjeno = now(),
         velja_do = now() + interval '1 year', poslano = null, napaka_posiljanja = null
   where narocilo_id = p_narocilo;
  return koda;
end $$;

revoke all on function public.potrdi_placilo(uuid, text) from public, anon, authenticated;
revoke all on function public.nova_koda(uuid) from public, anon, authenticated;
grant execute on function public.potrdi_placilo(uuid, text) to service_role;
grant execute on function public.nova_koda(uuid) to service_role;

-- Prijavljen uporabnik vnese kodo: nastane projekt v njegovi lasti.
-- Omejitev: največ 10 napačnih poskusov na uro na uporabnika.
create or replace function public.aktiviraj_kodo(koda text)
returns public.projekti
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  k public.aktivacijske_kode;
  n public.narocila;
  p public.projekti;
begin
  if uid is null then
    raise exception 'Za aktivacijo kode se prijavite.' using errcode = '28000';
  end if;

  if (select count(*) from public.poskusi_kode
       where uporabnik = uid and not uspeh and cas > now() - interval '1 hour') >= 10 then
    raise exception 'Preveč napačnih poskusov. Poskusite znova čez eno uro.' using errcode = 'P0001';
  end if;

  select * into k from public.aktivacijske_kode
   where koda_hash = public.hash_kode(koda) for update;

  if not found or k.velja_do < now() then
    insert into public.poskusi_kode (uporabnik, uspeh) values (uid, false);
    -- napaka ne sme prekiniti transakcije, sicer se poskus ne zapiše
    return null;
  end if;

  if k.porabljeno is not null then
    if k.porabil = uid then
      select * into p from public.projekti where narocilo_id = k.narocilo_id;
      return p;  -- isti uporabnik kodo vnese še enkrat: vrnemo obstoječi projekt
    end if;
    insert into public.poskusi_kode (uporabnik, uspeh) values (uid, false);
    return null;
  end if;

  select * into n from public.narocila where id = k.narocilo_id;

  insert into public.projekti (lastnik, narocilo_id, izdelek, funkcije, naziv)
    select uid, n.id, n.izdelek, i.funkcije, i.naziv
      from public.izdelki i where i.id = n.izdelek
  returning * into p;

  update public.aktivacijske_kode set porabil = uid, porabljeno = now() where id = k.id;
  insert into public.poskusi_kode (uporabnik, uspeh) values (uid, true);
  return p;
end $$;

revoke all on function public.aktiviraj_kodo(text) from public, anon;
grant execute on function public.aktiviraj_kodo(text) to authenticated;

revoke all on function public.normaliziraj_kodo(text) from public, anon, authenticated;
revoke all on function public.hash_kode(text) from public, anon, authenticated;
revoke all on function public.projekt_ob_spremembi() from public, anon, authenticated;
