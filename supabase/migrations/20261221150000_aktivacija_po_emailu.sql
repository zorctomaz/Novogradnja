-- Krajša pot do projekta: po plačilu se kupec prijavi z istim e-mailom in nakup se
-- odklene sam, brez prepisovanja kode iz e-maila. Koda v e-mailu ostane kot rezerva
-- (npr. za prijavo z drugim naslovom).
--
-- Varnost: odklenemo le naročila na e-mail, ki ga je ponudnik prijave POTRDIL
-- (Google ali koda po e-mailu), zato tujega naročila ni mogoče prevzeti.

create or replace function public.aktiviraj_moje_nakupe()
returns setof public.projekti
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  u_email text;
  r record;
  p public.projekti;
begin
  if uid is null then
    raise exception 'Za aktivacijo se prijavite.' using errcode = '28000';
  end if;

  select lower(email) into u_email from auth.users
   where id = uid and email is not null and email_confirmed_at is not null;
  if u_email is null then
    return;
  end if;

  for r in
    select k.id as koda_id, n.id as narocilo_id, n.izdelek
      from public.aktivacijske_kode k
      join public.narocila n on n.id = k.narocilo_id
     where lower(n.email) = u_email
       and n.stanje = 'placano'
       and k.porabljeno is null
       and k.velja_do > now()
     order by n.placano
     for update of k
  loop
    insert into public.projekti (lastnik, narocilo_id, izdelek, funkcije, naziv)
      select uid, r.narocilo_id, i.id, i.funkcije, i.naziv
        from public.izdelki i where i.id = r.izdelek
    returning * into p;

    update public.aktivacijske_kode set porabil = uid, porabljeno = now() where id = r.koda_id;
    return next p;
  end loop;
end $$;

revoke all on function public.aktiviraj_moje_nakupe() from public, anon;
grant execute on function public.aktiviraj_moje_nakupe() to authenticated;
