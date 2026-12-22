-- E-mail lastniku, ko je lokalna gradnja končana ali ni uspela. Sprožilec ob spremembi stanja pokliče
-- strežniško funkcijo obvesti-konec (pg_net pošlje zahtevek šele po potrditvi transakcije), ta pa pošlje
-- e-mail prek SMTP iz skrivnosti projekta. Lokalni računalnik zato gesla za pošto ne potrebuje.

create extension if not exists pg_net with schema extensions;

alter table public.lokalna_opravila add column obvesceno timestamptz;

create or replace function public.obvesti_konec_lokalno()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://otgoolgshdbpsalqnnzc.supabase.co/functions/v1/obvesti-konec',
    body := jsonb_build_object('id', new.id),
    timeout_milliseconds := 30000);
  return null;
exception when others then
  -- obvestilo ne sme preprečiti zaključka gradnje
  raise warning 'obvesti_konec_lokalno: %', sqlerrm;
  return null;
end $$;
revoke all on function public.obvesti_konec_lokalno() from public, anon, authenticated;

create trigger obvesti_konec after update of stanje on public.lokalna_opravila
  for each row when (old.stanje = 'v_teku' and new.stanje in ('koncano','napaka'))
  execute function public.obvesti_konec_lokalno();

-- Podatki za e-mail; vsako opravilo vrne le enkrat in največ en dan po koncu.
create or replace function public.prevzemi_obvestilo(p_id uuid)
returns table (email text, projekt_id uuid, naziv text, parcela text, stanje text, napaka text, rezultati jsonb)
language sql security definer set search_path = public as $$
  with o as (
    update public.lokalna_opravila l set obvesceno = now()
     where l.id = p_id and l.obvesceno is null and l.stanje in ('koncano','napaka')
       and l.konec > now() - interval '1 day'
    returning l.*)
  select u.email::text, o.projekt_id, p.naziv,
         (select v.value ->> 'st' from jsonb_each(o.vhod) v where v.value ->> 'st' is not null limit 1),
         o.stanje, o.napaka, o.rezultati
    from o join public.projekti p on p.id = o.projekt_id join auth.users u on u.id = o.lastnik;
$$;
revoke all on function public.prevzemi_obvestilo(uuid) from public, anon, authenticated;
grant execute on function public.prevzemi_obvestilo(uuid) to service_role;
