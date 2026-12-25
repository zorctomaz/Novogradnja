-- Napis gumba »Nov projekt« v moj.html: brez cene le za račune, ki jim ustvari_projekt() projekt res ustvari.
-- Pogoj je namenoma isti kot v ustvari_projekt(): poimenski vpis, vrstica '*' ne šteje.
-- Samo za prikaz; pravico še vedno preveri ustvari_projekt().
create or replace function public.smem_nov_projekt()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.dovoljeni_generatorji d
                  where d.email <> '*' and d.email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));
$$;

revoke all on function public.smem_nov_projekt() from public, anon;
grant execute on function public.smem_nov_projekt() to authenticated;
