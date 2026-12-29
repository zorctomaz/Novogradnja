-- Povpraševanja trgovini za razrez pohištva (plošča »Pohištvo«, funkcija poslji-povprasevanje).
-- Vrstico pred pošiljanjem zapiše strežniška funkcija; omejitev varuje poštni račun pred zlorabo, ker naslov vpiše uporabnik.

create table public.povprasevanja (
  id          uuid primary key default gen_random_uuid(),
  projekt_id  uuid not null references public.projekti(id) on delete cascade,
  lastnik     uuid not null references auth.users(id) on delete cascade,
  za          text not null check (length(za) <= 254),
  vsebina     jsonb not null check (length(vsebina::text) <= 60000),
  ustvarjeno  timestamptz not null default now(),
  poslano     timestamptz    -- null: pošiljanje ni uspelo
);
create index povprasevanja_projekt on public.povprasevanja (projekt_id, ustvarjeno);
create index povprasevanja_lastnik on public.povprasevanja (lastnik, ustvarjeno);
alter table public.povprasevanja enable row level security;
revoke all on public.povprasevanja from anon, authenticated;
grant select on public.povprasevanja to authenticated;
grant select, insert, update on public.povprasevanja to service_role;
create policy "lastnik bere povprasevanja" on public.povprasevanja
  for select to authenticated using (lastnik = (select auth.uid()));

-- Največ 5 povpraševanj na uporabnika in 100 skupaj v 24 urah. Šteje tudi neuspelo pošiljanje.
create or replace function public.novo_povprasevanje(p_uporabnik uuid, p_projekt uuid, p_za text, p_vsebina jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.projekti where id = p_projekt and lastnik = p_uporabnik) then
    raise exception 'Projekt ne obstaja.' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtext('novo_povprasevanje'));
  if (select count(*) from public.povprasevanja where lastnik = p_uporabnik and ustvarjeno > now() - interval '24 hours') >= 5
     or (select count(*) from public.povprasevanja where ustvarjeno > now() - interval '24 hours') >= 100 then
    raise exception 'OMEJITEV_POVPRASEVANJ';
  end if;
  insert into public.povprasevanja (projekt_id, lastnik, za, vsebina)
    values (p_projekt, p_uporabnik, p_za, p_vsebina) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.novo_povprasevanje(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.novo_povprasevanje(uuid, uuid, text, jsonb) to service_role;
