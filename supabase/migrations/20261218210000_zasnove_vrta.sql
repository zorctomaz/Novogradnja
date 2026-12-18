-- Koliko zasnov gozdnega vrta (vrsta »sadovnjak«, Claude API) ima projekt na voljo.
-- Privzeto 1. Naslednjo odobri skrbnik: v Table Editor -> projekti poveča zasnove_vrta za 1.
-- Lastnik stolpca ne more spreminjati (update mu je dovoljen le za naziv in nastavitve).
alter table public.projekti
  add column if not exists zasnove_vrta integer not null default 1 check (zasnove_vrta >= 0);

comment on column public.projekti.zasnove_vrta is
  'Dovoljeno število zasnov gozdnega vrta (vrsta sadovnjak). Za novo zasnovo povečaj za 1.';
