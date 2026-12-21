-- Generiranje (obdelave na strežniku, ki porabljajo Claude API) je začasno omogočeno
-- le računom s tega seznama. Seznam ni v repozitoriju (javen): račun dodaš v SQL urejevalniku:
--   insert into public.dovoljeni_generatorji (email, opomba) values ('ime@primer.si', 'testni račun');
-- in odstraniš z: delete from public.dovoljeni_generatorji where email = 'ime@primer.si';
-- Če želiš generiranje odpreti vsem, dodaj vrstico z email = '*'.

create table if not exists public.dovoljeni_generatorji (
  email text primary key check (email = lower(btrim(email))),
  opomba text,
  dodano timestamptz not null default now()
);

-- RLS brez pravil: prek API-ja tabele ne bere nihče razen service_role
alter table public.dovoljeni_generatorji enable row level security;
revoke all on table public.dovoljeni_generatorji from anon, authenticated;

-- Ali sme prijavljeni uporabnik sprožiti generiranje? E-mail vzame iz žetona (auth.jwt),
-- ki ga nastavi Supabase Auth (Google prijava ali potrjen e-mail), ne od odjemalca.
create or replace function public.smem_generirati()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.dovoljeni_generatorji d
    where d.email = '*'
       or d.email = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
  ) and coalesce(auth.jwt() ->> 'email', '') <> '';
$$;

revoke all on function public.smem_generirati() from public, anon;
grant execute on function public.smem_generirati() to authenticated, service_role;
