"""Skupni HTTP odjemalec za klice javnih virov (GURS, PIS, PISRS, občine, shramba).

Državni strežniki (ipi.eprostor.gov.si, pis.eprostor.gov.si) občasno zavrnejo ali
prekinejo povezavo. Brez ponovitve je cela obdelava padla s »ConnectError« že v
nekaj sekundah, zato odjemalec neuspelo vzpostavitev povezave ponovi.
"""
from __future__ import annotations

import httpx

PONOVITVE = 4  # httpx ponovi le ConnectError/ConnectTimeout, s premori 0,5 · 2^n s


def odjemalec(**kw) -> httpx.Client:
    return httpx.Client(transport=httpx.HTTPTransport(retries=PONOVITVE), **kw)
