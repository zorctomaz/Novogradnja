-- Administrator vidi tudi projekte drugih uporabnikov, samo za branje: seznam na strani Moj projekt in ogled v
-- konfiguratorju. Dodana so le pravila za select; urejanje, gradnja in nalaganje slik ostanejo samo lastniku.
--
-- Seznam administratorjev ni v repozitoriju (javen). Račun dodaš v SQL urejevalniku, ko se je vsaj enkrat prijavil:
--   insert into public.administratorji (uporabnik) select id from auth.users where email = 'ime@primer.si';
-- in odstraniš z: delete from public.administratorji where uporabnik = (select id from auth.users where email = 'ime@primer.si');

create table public.administratorji (
  uporabnik uuid primary key references auth.users(id) on delete cascade,
  dodano    timestamptz not null default now()
);
-- RLS brez pravil: prek API-ja tabele ne bere in ne spreminja nihče razen service_role
alter table public.administratorji enable row level security;
revoke all on table public.administratorji from anon, authenticated;

create or replace function public.je_administrator()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.administratorji a where a.uporabnik = auth.uid());
$$;
revoke all on function public.je_administrator() from public, anon;
grant execute on function public.je_administrator() to authenticated;

create policy "administrator bere projekte" on public.projekti
  for select to authenticated using ((select public.je_administrator()));
create policy "administrator bere zgodovino" on public.projekt_spremembe
  for select to authenticated using ((select public.je_administrator()));
create policy "administrator bere obdelave" on public.obdelave
  for select to authenticated using ((select public.je_administrator()));
create policy "administrator bere lokalna opravila" on public.lokalna_opravila
  for select to authenticated using ((select public.je_administrator()));
create policy "administrator bere datoteke projektov" on storage.objects
  for select to authenticated using (
    bucket_id in ('rezultati', 'vzori') and (select public.je_administrator()));

-- Projekti drugih uporabnikov z e-mailom lastnika (auth.users stran sicer ne more brati), zadnja dejavnost prva.
-- p_id: samo ta projekt. Kdor ni administrator, dobi null.
create or replace function public.admin_projekti(p_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.je_administrator() then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(v) order by v.dejavnost desc)
      from (select p.id, u.email, p.naziv, p.ustvarjeno,
                   p.nastavitve -> 'parcela' ->> 'ko' as ko, p.nastavitve -> 'parcela' ->> 'st' as st,
                   o.obdelav, o.zadnja, greatest(p.spremenjeno, o.zadnja) as dejavnost
              from public.projekti p
              join auth.users u on u.id = p.lastnik
              cross join lateral (select count(*) as obdelav, max(x.konec) as zadnja from public.obdelave x
                                   where x.projekt_id = p.id and x.stanje = 'koncano') o
             where p.lastnik <> auth.uid() and (p_id is null or p.id = p_id)) v), '[]'::jsonb);
end $$;
revoke all on function public.admin_projekti(uuid) from public, anon;
grant execute on function public.admin_projekti(uuid) to authenticated;
