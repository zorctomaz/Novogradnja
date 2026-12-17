import asyncio
import time

import httpx
import jwt
import pytest

from app.avtentikacija import NapakaPrijave, Preverjalnik

from .conftest import URL


def preveri(n, glava):
    async def f():
        async with httpx.AsyncClient() as h:
            return await Preverjalnik(n, h).preveri(glava)
    return asyncio.run(f())


def test_veljaven_es256(nastavitve, supabase, zeton):
    u = preveri(nastavitve, f"Bearer {zeton('abc')}")
    assert u.id == "abc" and u.email == "abc@primer.si"


@pytest.mark.parametrize("glava", [None, "", "Basic x", "Bearer ni.jwt"])
def test_brez_zetona(nastavitve, supabase, glava):
    with pytest.raises(NapakaPrijave):
        preveri(nastavitve, glava)


@pytest.mark.parametrize("dodatno", [
    {"exp": int(time.time()) - 120},
    {"aud": "drugo"},
    {"iss": "https://drug.supabase.co/auth/v1"},
    {"role": "anon"},
])
def test_zavrnjen(nastavitve, supabase, zeton, dodatno):
    with pytest.raises(NapakaPrijave):
        preveri(nastavitve, f"Bearer {zeton(**dodatno)}")


def test_tuj_kljuc(nastavitve, supabase):
    from cryptography.hazmat.primitives.asymmetric import ec
    tuj = ec.generate_private_key(ec.SECP256R1())
    z = jwt.encode({"sub": "x", "aud": "authenticated", "role": "authenticated", "iss": f"{URL}/auth/v1",
                    "exp": int(time.time()) + 60}, tuj, algorithm="ES256", headers={"kid": "kljuc-1"})
    with pytest.raises(NapakaPrijave):
        preveri(nastavitve, f"Bearer {z}")


def test_hs256_z_lokalno_skrivnostjo(nastavitve, supabase):
    from dataclasses import replace
    n = replace(nastavitve, supabase_jwt_skrivnost="s" * 32)
    z = jwt.encode({"sub": "h", "aud": "authenticated", "role": "authenticated", "iss": f"{URL}/auth/v1",
                    "exp": int(time.time()) + 60}, "s" * 32, algorithm="HS256")
    assert preveri(n, f"Bearer {z}").id == "h"
    slab = jwt.encode({"sub": "h", "aud": "authenticated", "role": "authenticated", "iss": f"{URL}/auth/v1",
                       "exp": int(time.time()) + 60}, "x" * 32, algorithm="HS256")
    with pytest.raises(NapakaPrijave):
        preveri(n, f"Bearer {slab}")


def test_hs256_prek_auth(nastavitve, supabase):
    z = jwt.encode({"sub": "h", "exp": int(time.time()) + 60}, "x" * 32, algorithm="HS256")
    supabase.respx.get(f"{URL}/auth/v1/user").mock(side_effect=[
        httpx.Response(200, json={"id": "h", "email": "h@primer.si", "role": "authenticated"}),
        httpx.Response(401, json={}),
    ])
    assert preveri(nastavitve, f"Bearer {z}").id == "h"
    with pytest.raises(NapakaPrijave):
        preveri(nastavitve, f"Bearer {z}")


def test_alg_none_zavrnjen(nastavitve, supabase):
    z = jwt.encode({"sub": "x"}, None, algorithm="none")
    with pytest.raises(NapakaPrijave):
        preveri(nastavitve, f"Bearer {z}")
