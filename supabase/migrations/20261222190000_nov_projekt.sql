-- Gumb »Nov projekt« v moj.html: prazen projekt s celotnim paketom, brez naročila.
-- Velja le za račune, ki so POIMENSKO na seznamu dovoljeni_generatorji. Vrstica '*' (generiranje za vse)
-- tu namenoma ne šteje, sicer bi obšla plačilo. Drugim vrne null, stran jih pošlje na naročilo.

-- projekt brez naročila; unique ostane, zato ima vsako naročilo še vedno največ en projekt
alter table public.projekti alter column narocilo_id drop not null;

create or replace function public.ustvari_projekt()
returns public.projekti
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  p public.projekti;
begin
  if uid is null then
    raise exception 'Za nov projekt se prijavite.' using errcode = '28000';
  end if;
  if not exists (select 1 from public.dovoljeni_generatorji d
                  where d.email <> '*' and d.email = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))) then
    return null;
  end if;
  insert into public.projekti (lastnik, izdelek, funkcije, naziv)
    select uid, i.id, i.funkcije,
           'Projekt ' || (1 + (select count(*) from public.projekti x where x.lastnik = uid))
      from public.izdelki i where i.id = 'paket'
  returning * into p;
  return p;
end $$;

revoke all on function public.ustvari_projekt() from public, anon;
grant execute on function public.ustvari_projekt() to authenticated;
