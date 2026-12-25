-- Lokalno gradnjo (»Obdelaj« in »Posodobi«) sme odslej sprožiti vsak prijavljen lastnik projekta, ne le računi s
-- seznama dovoljeni_generatorji. Seznam še velja za strežnik (POST /opravila, plačljiv Claude API) in za
-- »Nov projekt« brez naročila. Funkcija je sicer enaka kot v 20261222220000_hkratna_opravila.sql.
create or replace function public.poslji_lokalno(p_projekt uuid, p_vhod jsonb)
returns public.lokalna_opravila
language plpgsql security definer set search_path = public as $$
declare
  o public.lokalna_opravila;
begin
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

-- slike primera nalaga vsak lastnik v svoj projekt (prej le računi s seznama)
drop policy if exists "lastnik nalaga slike primera" on storage.objects;
create policy "lastnik nalaga slike primera" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'vzori'
    and exists (select 1 from public.projekti p
                where p.id::text = (storage.foldername(name))[1] and p.lastnik = (select auth.uid())));
