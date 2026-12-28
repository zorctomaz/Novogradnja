-- Opis (želja, popravek) nima več omejitve dolžine. Ostane le visoka varovalka za cel zapis, da ena
-- zahteva ne more napolniti baze. Opravilo ima iste želje v več delih, zato je njegova meja višja.
alter table public.projekti
  drop constraint projekti_nastavitve_check,
  add constraint projekti_nastavitve_check
    check (jsonb_typeof(nastavitve) = 'object' and octet_length(nastavitve::text) <= 500000);

alter table public.obdelave
  drop constraint obdelave_vhod_check,
  add constraint obdelave_vhod_check
    check (jsonb_typeof(vhod) = 'object' and octet_length(vhod::text) <= 1500000);

alter table public.lokalna_opravila
  drop constraint lokalna_opravila_vhod_check,
  add constraint lokalna_opravila_vhod_check
    check (jsonb_typeof(vhod) = 'object' and octet_length(vhod::text) <= 4000000);
