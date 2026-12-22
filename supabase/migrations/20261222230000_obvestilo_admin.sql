-- E-mail administratorju ob koncu vsake lokalne gradnje. Pošlje ga ista funkcija obvesti-konec kot lastniku, a z
-- ločeno oznako: če eno sporočilo ne uspe, se ob ponovnem klicu pošlje samo to.

alter table public.lokalna_opravila add column obvesceno_admin timestamptz;
-- za gradnje, končane pred to spremembo, administrator ne dobi sporočil za nazaj
update public.lokalna_opravila set obvesceno_admin = now() where stanje in ('koncano','napaka');

-- Podatki za e-mail administratorju; kot prevzemi_obvestilo() vsako opravilo vrne le enkrat in največ en dan po koncu.
create or replace function public.prevzemi_obvestilo_admin(p_id uuid)
returns table (email text, projekt_id uuid, naziv text, parcela text, ko text, vrste text[], stanje text, napaka text,
               rezultati jsonb, poraba jsonb, ustvarjeno timestamptz, zacetek timestamptz, konec timestamptz)
language sql security definer set search_path = public as $$
  with o as (
    update public.lokalna_opravila l set obvesceno_admin = now()
     where l.id = p_id and l.obvesceno_admin is null and l.stanje in ('koncano','napaka')
       and l.konec > now() - interval '1 day'
    returning l.*)
  select u.email::text, o.projekt_id, p.naziv,
         (select v.value ->> 'st' from jsonb_each(o.vhod) v where v.value ->> 'st' is not null limit 1),
         (select v.value ->> 'ko' from jsonb_each(o.vhod) v where v.value ->> 'ko' is not null limit 1),
         array(select jsonb_object_keys(o.vhod)),
         o.stanje, o.napaka, o.rezultati, o.poraba, o.ustvarjeno, o.zacetek, o.konec
    from o join public.projekti p on p.id = o.projekt_id join auth.users u on u.id = o.lastnik;
$$;
revoke all on function public.prevzemi_obvestilo_admin(uuid) from public, anon, authenticated;
grant execute on function public.prevzemi_obvestilo_admin(uuid) to service_role;
