-- Hkratna obdelava več lokalnih opravil (/zgradi_web). Delavec kliče prevzemi_lokalno() večkrat, vsak klic
-- vrne eno opravilo. Različne parcele se gradijo hkrati, opravila iste parcele pa eno za drugim, ker popravek
-- izhaja iz prejšnje različice.

-- Ključ parcele iz vhoda opravila, enako kot parcela() v lokalno/popravek.py (»1432 Korita« in »1432« sta ista k. o.).
create or replace function public.parcela_opravila(p_vhod jsonb)
returns text
language sql immutable set search_path = public as $$
  select coalesce(substring(d.ko from '\d{3,4}'), d.ko) || '/' || d.st
    from (select lower(btrim(coalesce(v.value ->> 'ko', ''))) as ko, btrim(coalesce(v.value ->> 'st', '')) as st
            from jsonb_each(p_vhod) v limit 1) d
$$;
revoke all on function public.parcela_opravila(jsonb) from public, anon, authenticated;

-- Novo opravilo nadomesti starejše čakajoče le za ISTO parcelo projekta (prej vsa čakajoča projekta).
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
   where projekt_id = p_projekt and stanje = 'cakajoce'
     and public.parcela_opravila(vhod) = public.parcela_opravila(p_vhod);
  insert into public.lokalna_opravila (projekt_id, lastnik, vhod)
  values (p_projekt, auth.uid(), p_vhod) returning * into o;
  return o;
end $$;

-- Prevzame najstarejše čakajoče opravilo, katerega parcela ni ravno v delu. Opravilo v teku, ki se 10 minut
-- ni oglasilo (zaprt računalnik), se sme prevzeti znova.
create or replace function public.prevzemi_lokalno()
returns setof public.lokalna_opravila
language plpgsql security definer set search_path = public as $$
begin
  -- prevzemi gredo drug za drugim, sicer bi dva delavca hkrati lahko vzela dve opravili iste parcele
  perform pg_advisory_xact_lock(hashtext('prevzemi_lokalno'));

  -- zapuščeno opravilo, ki ga je uporabnik medtem poslal znova z vsemi deli, se ne gradi še enkrat
  update public.lokalna_opravila s set stanje = 'preklicano', konec = now()
   where s.stanje = 'v_teku' and s.osvezeno < now() - interval '10 minutes'
     and exists (select 1 from public.lokalna_opravila n
                  where n.stanje = 'cakajoce' and n.projekt_id = s.projekt_id and n.ustvarjeno > s.ustvarjeno
                    and public.parcela_opravila(n.vhod) = public.parcela_opravila(s.vhod)
                    and not exists (select 1 from jsonb_object_keys(s.vhod) k where not n.vhod ? k)
                    and not exists (select 1 from jsonb_each(n.vhod) d where d.value ? 'popravek'));

  return query
  update public.lokalna_opravila
     set stanje = 'v_teku', zacetek = coalesce(zacetek, now()), osvezeno = now(), napredek = 'Priprava …'
   where id = (select l.id from public.lokalna_opravila l
                where (l.stanje = 'cakajoce'
                       or (l.stanje = 'v_teku' and l.osvezeno < now() - interval '10 minutes'))
                  and not exists (select 1 from public.lokalna_opravila t
                                   where t.id <> l.id and t.stanje = 'v_teku'
                                     and t.osvezeno >= now() - interval '10 minutes'
                                     and public.parcela_opravila(t.vhod) = public.parcela_opravila(l.vhod))
                order by l.ustvarjeno
                limit 1
                for update skip locked)
  returning *;
end $$;
