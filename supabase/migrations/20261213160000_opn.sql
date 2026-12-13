-- Faza 2: predpomnilnik pogojev OPN.
--
-- opn_viri:   seznam dokumentov (NPB, spremembe, tabele EUP), ki skupaj tvorijo veljavni OPN občine.
--             vir = 'znani' | 'claude_iskanje' | 'rocno' (ročno vpisanih strežnik ne zamenja sam).
-- opn_pogoji: pogoji, ki jih je Claude prebral za (občina, viri, EUP, raba, vrsta objekta);
--             ključ je hash teh vrednosti, zato se ob novi spremembi OPN pogoji preberejo znova.
-- vedro opn:  besedila dokumentov (<občina>/<hash url>.txt), da jih ne prenašamo vsakič.
-- Dostop ima le strežnik (service role); uporabnik vidi povzetek v svoji obdelavi.

create table public.opn_viri (
  obcina_sifra    integer primary key,
  obcina          text not null,
  vir             text not null default 'znani' check (vir in ('znani', 'claude_iskanje', 'rocno')),
  dokumenti       jsonb not null check (jsonb_typeof(dokumenti) = 'array'),
  opomba          text not null default '',
  najnovejsi_akt  text not null default '',
  pregledano      timestamptz not null default now()
);

create table public.opn_pogoji (
  kljuc           text primary key,
  obcina_sifra    integer not null,
  eup             text not null,
  rabe            text not null,
  vrsta_objekta   text not null,
  pogoji          jsonb not null,
  izsek           jsonb not null default '{}'::jsonb,
  poraba          jsonb not null default '{}'::jsonb,
  strosek_usd     numeric(10, 4) not null default 0,
  ustvarjeno      timestamptz not null default now()
);
create index opn_pogoji_obcina_eup on public.opn_pogoji (obcina_sifra, eup);

alter table public.opn_viri enable row level security;
alter table public.opn_pogoji enable row level security;
revoke all on public.opn_viri, public.opn_pogoji from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
  values ('opn', 'opn', false, 52428800)
  on conflict (id) do nothing;
