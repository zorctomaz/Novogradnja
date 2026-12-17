-- Koliko izgradenj 3D modela (vrsta »zgradi«, Claude API) ima projekt na voljo.
-- Privzeto 1. Naslednjo odobri skrbnik: v Table Editor -> projekti poveča izgradnje_3d za 1.
-- Lastnik stolpca ne more spreminjati (update mu je dovoljen le za naziv in nastavitve).
alter table public.projekti
  add column if not exists izgradnje_3d integer not null default 1 check (izgradnje_3d >= 0);

comment on column public.projekti.izgradnje_3d is
  'Dovoljeno število izgradenj 3D modela (vrsta zgradi). Za novo izgradnjo povečaj za 1.';
