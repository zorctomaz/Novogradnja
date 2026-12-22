-- Lokalni delavec (/zgradi_web) se odslej prijavi s skrivnim ključem Supabase, shranjenim na
-- uporabnikovem računalniku, namesto z e-mail kodo. Zato njegove funkcije sme klicati le service_role,
-- prijavljeni uporabniki pa samo pošiljajo (poslji_lokalno) in berejo svoja opravila.
-- Kdo sme poslati, še vedno določa seznam dovoljeni_generatorji.

drop policy if exists "lokalni racunalnik nalaga rezultate" on storage.objects;

create or replace function public.prevzemi_lokalno()
returns setof public.lokalna_opravila
language plpgsql security definer set search_path = public as $$
begin
  return query
  update public.lokalna_opravila
     set stanje = 'v_teku', zacetek = coalesce(zacetek, now()), osvezeno = now(), napredek = 'Priprava …'
   where id = (select l.id from public.lokalna_opravila l
                where (l.stanje = 'cakajoce'
                       or (l.stanje = 'v_teku' and l.osvezeno < now() - interval '10 minutes'))
                order by l.ustvarjeno desc
                limit 1
                for update skip locked)
  returning *;
end $$;

create or replace function public.napredek_lokalno(p_id uuid, p_besedilo text)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.lokalna_opravila set napredek = left(p_besedilo, 300), osvezeno = now()
   where id = p_id and stanje = 'v_teku';
  return found;
end $$;

create or replace function public.zapisi_lokalno(
  p_id uuid, p_obdelava uuid, p_vrsta text, p_rezultat jsonb, p_datoteke text[], p_zacetek timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.lokalna_opravila;
begin
  select * into o from public.lokalna_opravila
   where id = p_id and stanje = 'v_teku' for update;
  if not found then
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
   where id = p_id and stanje = 'v_teku';
  if not found then
    raise exception 'Opravilo ni v teku.' using errcode = '42501';
  end if;
end $$;

revoke all on function public.prevzemi_lokalno() from public, anon, authenticated;
grant execute on function public.prevzemi_lokalno() to service_role;
revoke all on function public.napredek_lokalno(uuid, text) from public, anon, authenticated;
grant execute on function public.napredek_lokalno(uuid, text) to service_role;
revoke all on function public.zapisi_lokalno(uuid, uuid, text, jsonb, text[], timestamptz) from public, anon, authenticated;
grant execute on function public.zapisi_lokalno(uuid, uuid, text, jsonb, text[], timestamptz) to service_role;
revoke all on function public.zakljuci_lokalno(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.zakljuci_lokalno(uuid, jsonb, text) to service_role;
