-- Obdelave (opravila) strežnika za obdelavo parcel (streznik/, Cloud Run).
--
-- Tok: stran pošlje opravilo strežniku z žetonom prijavljenega lastnika
-- -> strežnik preveri lastništvo projekta (RLS) in zapiše vrstico (stanje 'cakajoce')
-- -> delavec jo prevzame s prevzemi_obdelavo (zakup), izvede in zapiše rezultat
-- -> lastnik bere stanje in rezultat neposredno iz tabele ali prek strežnika,
--    večje datoteke pa iz zasebnega vedra 'rezultati' pod <projekt_id>/<obdelava_id>/.
--
-- Pisati sme samo strežnik (service_role). Lastnik samo bere svoje.

create table public.obdelave (
  id          uuid primary key default gen_random_uuid(),
  projekt_id  uuid not null references public.projekti(id) on delete cascade,
  lastnik     uuid not null references auth.users(id) on delete cascade,
  vrsta       text not null check (vrsta ~ '^[a-z][a-z0-9_]{0,39}$'),
  vhod        jsonb not null default '{}'::jsonb
              check (jsonb_typeof(vhod) = 'object' and octet_length(vhod::text) <= 20000),
  stanje      text not null default 'cakajoce'
              check (stanje in ('cakajoce','v_teku','koncano','napaka')),
  poskusi     integer not null default 0,
  delavec     text,
  zakup_do    timestamptz,
  rezultat    jsonb check (rezultat is null or octet_length(rezultat::text) <= 200000),
  datoteke    text[] not null default '{}',
  napaka      text,
  ustvarjeno  timestamptz not null default now(),
  zacetek     timestamptz,
  konec       timestamptz
);
create index obdelave_projekt on public.obdelave (projekt_id, ustvarjeno desc);
create index obdelave_vrsta_cakanja on public.obdelave (ustvarjeno)
  where stanje in ('cakajoce','v_teku');

alter table public.obdelave enable row level security;
revoke all on public.obdelave from anon, authenticated;
grant select on public.obdelave to authenticated;
create policy "lastnik bere obdelave" on public.obdelave
  for select to authenticated using (lastnik = (select auth.uid()));

-- Delavec atomarno prevzame najstarejše čakajoče opravilo ali tisto, katerega zakup
-- je potekel (instanca se je ustavila). Po p_najvec_poskusov se opravilo označi z napako.
create or replace function public.prevzemi_obdelavo(
  p_delavec text, p_zakup_s integer default 900, p_najvec_poskusov integer default 3)
returns public.obdelave
language plpgsql security definer set search_path = public as $$
declare
  o public.obdelave;
begin
  update public.obdelave
     set stanje = 'napaka', napaka = 'Obdelava se je večkrat prekinila.', konec = now(), zakup_do = null
   where stanje = 'v_teku' and zakup_do < now() and poskusi >= p_najvec_poskusov;

  update public.obdelave
     set stanje = 'v_teku', poskusi = poskusi + 1, delavec = p_delavec,
         zakup_do = now() + make_interval(secs => p_zakup_s),
         zacetek = coalesce(zacetek, now())
   where id = (select id from public.obdelave
                where stanje = 'cakajoce'
                   or (stanje = 'v_teku' and zakup_do < now() and poskusi < p_najvec_poskusov)
                order by ustvarjeno
                limit 1
                for update skip locked)
  returning * into o;
  return o;
end $$;

revoke all on function public.prevzemi_obdelavo(text, integer, integer) from public, anon, authenticated;
grant execute on function public.prevzemi_obdelavo(text, integer, integer) to service_role;

-- ---------------------------------------------------------------- datoteke rezultatov
insert into storage.buckets (id, name, public, file_size_limit)
values ('rezultati', 'rezultati', false, 52428800)
on conflict (id) do nothing;

-- lastnik bere datoteke svojega projekta: prva mapa poti je id projekta
create policy "lastnik bere rezultate" on storage.objects
  for select to authenticated using (
    bucket_id = 'rezultati'
    and exists (select 1 from public.projekti p
                where p.id::text = (storage.foldername(name))[1]
                  and p.lastnik = (select auth.uid())));
