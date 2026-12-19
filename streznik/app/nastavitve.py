"""Nastavitve strežnika. Vse pridejo iz okolja (Cloud Run: spremenljivke in Secret Manager)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field

VERZIJA = os.environ.get("VERZIJA", "razvoj")


def _seznam(v: str) -> list[str]:
    return [s.strip().rstrip("/") for s in v.split(",") if s.strip()]


@dataclass(frozen=True)
class Nastavitve:
    # https://<ref>.supabase.co
    supabase_url: str
    # javni (publishable/anon) ključ: za klice v imenu prijavljenega uporabnika (RLS)
    supabase_javni_kljuc: str
    # skrivni (secret/service_role) ključ: zapis opravil in rezultatov; SAMO na strežniku
    supabase_skrivni_kljuc: str
    # le za starejše projekte s skupno skrivnostjo HS256; sicer se preverja prek JWKS
    supabase_jwt_skrivnost: str = ""
    dovoljeni_izvori: list[str] = field(default_factory=list)
    vedro_rezultatov: str = "rezultati"
    # omejitve na projekt
    najvec_aktivnih: int = 2
    najvec_na_uro: int = 30
    # koliko časa ima delavec opravilo zase; po tem ga lahko prevzame druga instanca
    zakup_s: int = 1900
    najvec_poskusov: int = 3
    # najdaljše trajanje enega opravila
    casovna_omejitev_s: int = 840
    # Claude API za branje odlokov OPN (faza 2); brez ključa deluje le predpomnilnik
    anthropic_kljuc: str = ""
    opn_model: str = "claude-opus-5-5"
    opn_napor: str = "medium"
    # vrsta »zgradi«: Claude napiše 3D stran po postopku /zgradi1
    # (preklop na Sonnet: GitHub spremenljivka ZGRADI_MODEL=claude-sonnet-5-5 in ponovna objava)
    zgradi_model: str = "claude-opus-5-5"
    zgradi_napor: str = "low"
    # vrsta »sadovnjak«: Claude izbere vrste za gozdni vrt (kratek odgovor); Sonnet zadošča in je pol cenejši
    sadovnjak_model: str = "claude-sonnet-5-5"
    sadovnjak_napor: str = "low"

    @property
    def izdajatelj(self) -> str:
        return f"{self.supabase_url}/auth/v1"

    @classmethod
    def iz_okolja(cls) -> "Nastavitve":
        e = os.environ.get
        return cls(
            supabase_url=e("SUPABASE_URL", "").rstrip("/"),
            supabase_javni_kljuc=e("SUPABASE_PUBLISHABLE_KEY", ""),
            supabase_skrivni_kljuc=e("SUPABASE_SERVICE_ROLE_KEY", ""),
            supabase_jwt_skrivnost=e("SUPABASE_JWT_SECRET", ""),
            dovoljeni_izvori=_seznam(
                e("DOVOLJENI_IZVORI", "https://novogradnja.fotra.net,http://localhost:8080,http://127.0.0.1:8080")
            ),
            vedro_rezultatov=e("VEDRO_REZULTATOV", "rezultati"),
            najvec_aktivnih=int(e("NAJVEC_AKTIVNIH", "2")),
            najvec_na_uro=int(e("NAJVEC_NA_URO", "30")),
            zakup_s=int(e("ZAKUP_S", "1900")),
            najvec_poskusov=int(e("NAJVEC_POSKUSOV", "3")),
            casovna_omejitev_s=int(e("CASOVNA_OMEJITEV_S", "840")),
            anthropic_kljuc=e("ANTHROPIC_API_KEY", ""),
            opn_model=e("OPN_MODEL", "claude-opus-5-5"),
            opn_napor=e("OPN_NAPOR", "medium"),
            zgradi_model=e("ZGRADI_MODEL", "claude-opus-5-5"),
            zgradi_napor=e("ZGRADI_NAPOR", "low"),
            sadovnjak_model=e("SADOVNJAK_MODEL", "claude-sonnet-5-5"),
            sadovnjak_napor=e("SADOVNJAK_NAPOR", "low"),
        )

    def manjkajoce(self) -> list[str]:
        """Imena nastavitev, brez katerih strežnik ne more sprejemati opravil."""
        m = []
        if not self.supabase_url:
            m.append("SUPABASE_URL")
        if not self.supabase_javni_kljuc:
            m.append("SUPABASE_PUBLISHABLE_KEY")
        if not self.supabase_skrivni_kljuc:
            m.append("SUPABASE_SERVICE_ROLE_KEY")
        return m
