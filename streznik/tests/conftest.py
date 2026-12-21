"""Skupno za teste: lažni Supabase (Auth JWKS, PostgREST, Storage) prek respx."""

from __future__ import annotations

import json
import re
import time
import uuid
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlparse

import httpx
import jwt
import pytest
import respx
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.main import ustvari_aplikacijo
from app.nastavitve import Nastavitve

URL = "https://test.supabase.co"
KID = "kljuc-1"


@pytest.fixture(scope="session")
def zasebni_kljuc():
    return ec.generate_private_key(ec.SECP256R1())


@pytest.fixture
def nastavitve():
    return Nastavitve(supabase_url=URL, supabase_javni_kljuc="sb_publishable_x",
                      supabase_skrivni_kljuc="sb_secret_x", dovoljeni_izvori=["https://novogradnja.fotra.net"])


@pytest.fixture
def zeton(zasebni_kljuc):
    def izdaj(sub="u-1", **dodatno):
        v = {"sub": sub, "aud": "authenticated", "role": "authenticated", "iss": f"{URL}/auth/v1",
             "exp": int(time.time()) + 3600, "email": f"{sub}@primer.si"} | dodatno
        return jwt.encode(v, zasebni_kljuc, algorithm="ES256", headers={"kid": KID})
    return izdaj


def _ujema(vrstica: dict, q: dict[str, list[str]]) -> bool:
    for k, (v,) in q.items():
        if k in ("select", "limit", "order"):
            continue
        op, _, vr = v.partition(".")
        x = vrstica.get(k)
        if op == "eq" and str(x) != vr:
            return False
        if op == "in" and str(x) not in vr.strip("()").split(","):
            return False
        if op == "neq" and str(x) == vr:
            return False
        if op == "gte" and str(x) < vr:
            return False
    return True


class LazniSupabase:
    """Minimalni PostgREST: tabeli projekti in obdelave, RPC prevzemi_obdelavo, storage."""

    def __init__(self, zasebni_kljuc):
        self.projekti: list[dict] = []
        self.obdelave: list[dict] = []
        self.datoteke: dict[str, bytes] = {}
        # public.dovoljeni_generatorji; »*« = vsi (privzeto za ostale teste)
        self.dovoljeni: set[str] | None = {"*"}
        javni = jwt.algorithms.ECAlgorithm.to_jwk(zasebni_kljuc.public_key(), as_dict=True)
        self.jwks = {"keys": [javni | {"kid": KID, "alg": "ES256", "use": "sig"}]}

    def _uporabnik(self, req: httpx.Request) -> str | None:
        a = req.headers.get("authorization", "")[7:]
        if not a:
            assert req.headers.get("apikey", "").startswith("sb_secret"), "brez žetona le s skrivnim ključem"
            return "service"
        assert not a.startswith("sb_"), "sb_ ključ ne sme v Authorization"
        return jwt.decode(a, options={"verify_signature": False})["sub"]

    def rest(self, req: httpx.Request) -> httpx.Response:
        u = urlparse(str(req.url))
        tabela = u.path.rsplit("/", 1)[-1]
        q = parse_qs(u.query)
        kdo = self._uporabnik(req)
        if u.path.endswith("rpc/smem_generirati"):
            assert kdo != "service", "preverja se z žetonom uporabnika"
            if self.dovoljeni is None:
                return httpx.Response(404, json={"message": "function not found"})
            email = jwt.decode(req.headers["authorization"][7:], options={"verify_signature": False}).get("email", "")
            return httpx.Response(200, json="*" in self.dovoljeni or email.lower() in self.dovoljeni)
        if u.path.endswith("rpc/prevzemi_obdelavo"):
            assert kdo == "service"
            for o in self.obdelave:
                if o["stanje"] == "cakajoce":
                    o |= {"stanje": "v_teku", "poskusi": o["poskusi"] + 1, "delavec": json.loads(req.content)["p_delavec"]}
                    return httpx.Response(200, json=o)
            return httpx.Response(200, json={k: None for k in ("id", "vrsta")})
        rows = {"projekti": self.projekti, "obdelave": self.obdelave}[tabela]
        if req.method == "GET":
            vidne = [r for r in rows if _ujema(r, q) and (kdo == "service" or r.get("lastnik") == kdo)]
            return httpx.Response(200, json=vidne)
        assert kdo == "service", "pisati sme le strežnik"
        if req.method == "POST":
            r = json.loads(req.content) | {"id": str(uuid.uuid4()), "stanje": "cakajoce", "poskusi": 0,
                                            "ustvarjeno": datetime.now(timezone.utc).isoformat()}
            rows.append(r)
            return httpx.Response(201, json=[r])
        if req.method == "PATCH":
            for r in rows:
                if _ujema(r, q):
                    r |= json.loads(req.content)
            return httpx.Response(204)
        return httpx.Response(405)

    def storage(self, req: httpx.Request) -> httpx.Response:
        assert self._uporabnik(req) == "service"
        self.datoteke[req.url.path.split("/object/rezultati/", 1)[1]] = req.content
        return httpx.Response(200, json={"Key": "ok"})


@pytest.fixture
def supabase(zasebni_kljuc):
    s = LazniSupabase(zasebni_kljuc)
    with respx.mock(assert_all_called=False) as m:
        m.get(f"{URL}/auth/v1/.well-known/jwks.json").mock(return_value=httpx.Response(200, json=s.jwks))
        m.route(url__regex=re.escape(URL) + r"/rest/v1/.*").mock(side_effect=s.rest)
        m.route(url__regex=re.escape(URL) + r"/storage/v1/.*").mock(side_effect=s.storage)
        s.respx = m
        yield s


@pytest.fixture
def odjemalec(nastavitve, supabase):
    app = ustvari_aplikacijo(nastavitve, httpx.AsyncClient())
    with TestClient(app) as c:
        c.app_ = app
        yield c
