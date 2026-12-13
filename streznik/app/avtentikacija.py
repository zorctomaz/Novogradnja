"""Preverjanje prijave: Supabase JWT iz glave Authorization.

Novi Supabase projekti podpisujejo žetone asimetrično (ES256/RS256), javni ključi so
na <SUPABASE_URL>/auth/v1/.well-known/jwks.json. Starejši projekti uporabljajo skupno
skrivnost (HS256): če je SUPABASE_JWT_SECRET nastavljen, preverimo lokalno, sicer
vprašamo Supabase Auth (/auth/v1/user), kot priporoča Supabase.
"""

from __future__ import annotations

import time
from dataclasses import dataclass

import httpx
import jwt

from .nastavitve import Nastavitve

ASIMETRICNI = {"ES256", "RS256", "EdDSA"}
# Supabase Edge predpomni JWKS 10 minut; dlje ne držimo, da preklic ključa hitro velja
JWKS_TTL_S = 600


class NapakaPrijave(Exception):
    pass


@dataclass(frozen=True)
class Uporabnik:
    id: str
    email: str | None
    zeton: str  # izvirni žeton, za klice v imenu uporabnika (RLS)


class Preverjalnik:
    def __init__(self, n: Nastavitve, odjemalec: httpx.AsyncClient):
        self.n = n
        self.http = odjemalec
        self._kljuci: dict[str, jwt.PyJWK] = {}
        self._nalozeno = 0.0

    async def _jwks(self, osvezi: bool = False) -> dict[str, jwt.PyJWK]:
        if osvezi or not self._kljuci or time.monotonic() - self._nalozeno > JWKS_TTL_S:
            r = await self.http.get(f"{self.n.izdajatelj}/.well-known/jwks.json", timeout=10)
            r.raise_for_status()
            kljuci = {}
            for k in r.json().get("keys", []):
                try:
                    kljuci[k.get("kid", "")] = jwt.PyJWK(k)
                except jwt.PyJWKError:
                    continue
            self._kljuci, self._nalozeno = kljuci, time.monotonic()
        return self._kljuci

    async def preveri(self, glava: str | None) -> Uporabnik:
        if not glava or not glava.lower().startswith("bearer "):
            raise NapakaPrijave("Manjka prijava.")
        zeton = glava[7:].strip()
        try:
            h = jwt.get_unverified_header(zeton)
        except jwt.PyJWTError:
            raise NapakaPrijave("Neveljaven žeton.")
        alg = h.get("alg")

        if alg in ASIMETRICNI:
            kid = h.get("kid", "")
            kljuci = await self._jwks()
            if kid not in kljuci:
                kljuci = await self._jwks(osvezi=True)
            if kid not in kljuci:
                raise NapakaPrijave("Neznan ključ žetona.")
            vsebina = self._dekodiraj(zeton, kljuci[kid].key, [alg])
        elif alg == "HS256":
            if self.n.supabase_jwt_skrivnost:
                vsebina = self._dekodiraj(zeton, self.n.supabase_jwt_skrivnost, ["HS256"])
            else:
                vsebina = await self._prek_auth(zeton)
        else:
            raise NapakaPrijave("Nepodprt podpis žetona.")

        if vsebina.get("role") != "authenticated" or not vsebina.get("sub"):
            raise NapakaPrijave("Žeton ne pripada prijavljenemu uporabniku.")
        return Uporabnik(id=vsebina["sub"], email=vsebina.get("email"), zeton=zeton)

    def _dekodiraj(self, zeton: str, kljuc, algoritmi: list[str]) -> dict:
        try:
            return jwt.decode(
                zeton,
                kljuc,
                algorithms=algoritmi,
                audience="authenticated",
                issuer=self.n.izdajatelj,
                options={"require": ["exp", "sub", "aud", "iss"]},
                leeway=30,
            )
        except jwt.ExpiredSignatureError:
            raise NapakaPrijave("Prijava je potekla. Prijavite se znova.")
        except jwt.PyJWTError:
            raise NapakaPrijave("Neveljaven žeton.")

    async def _prek_auth(self, zeton: str) -> dict:
        r = await self.http.get(
            f"{self.n.izdajatelj}/user",
            headers={"apikey": self.n.supabase_javni_kljuc, "Authorization": f"Bearer {zeton}"},
            timeout=10,
        )
        if r.status_code != 200:
            raise NapakaPrijave("Neveljaven žeton.")
        u = r.json()
        return {"sub": u.get("id"), "email": u.get("email"), "role": u.get("role", "authenticated")}
