-- Slike primera objekta (zgled zunanjega izgleda): naloži jih lastnik projekta v konfiguratorju,
-- prebere pa delavec /zgradi_web s skrivnim ključem. Pot: <projekt>/<ime>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vzori', 'vzori', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "lastnik bere slike primera" on storage.objects
  for select to authenticated using (
    bucket_id = 'vzori'
    and exists (select 1 from public.projekti p
                where p.id::text = (storage.foldername(name))[1] and p.lastnik = (select auth.uid())));

-- nalaga lahko le račun, ki sme sprožiti gradnjo; brez pravila za update, zato slike ni mogoče prepisati
create policy "lastnik nalaga slike primera" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'vzori'
    and (select public.smem_generirati())
    and exists (select 1 from public.projekti p
                where p.id::text = (storage.foldername(name))[1] and p.lastnik = (select auth.uid())));
