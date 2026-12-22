-- Popravek iste parcele (/zgradi_web): del, ki se ne spremeni, se ne gradi znova. V rezultate
-- opravila se vpiše že obstoječa obdelava, zato »Prikaži lokalno« še vedno odpre celoto.

create or replace function public.prenesi_lokalno(p_id uuid, p_obdelava uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.lokalna_opravila;
  b public.obdelave;
begin
  select * into o from public.lokalna_opravila
   where id = p_id and stanje = 'v_teku' for update;
  if not found then
    raise exception 'Opravilo ni v teku.' using errcode = '42501';
  end if;
  select * into b from public.obdelave
   where id = p_obdelava and projekt_id = o.projekt_id and stanje = 'koncano';
  if not found then
    raise exception 'Prejšnja obdelava ne obstaja.' using errcode = 'P0002';
  end if;
  update public.lokalna_opravila
     set osvezeno = now(),
         rezultati = rezultati || jsonb_build_object(b.vrsta,
           jsonb_build_object('id', b.id, 'datoteke', to_jsonb(coalesce(b.datoteke, '{}'::text[]))))
   where id = p_id;
end $$;

revoke all on function public.prenesi_lokalno(uuid, uuid) from public, anon, authenticated;
grant execute on function public.prenesi_lokalno(uuid, uuid) to service_role;
