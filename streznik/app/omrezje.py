"""Skupni HTTP odjemalec za klice javnih virov (GURS, PIS, PISRS, občine, shramba).

Državni strežniki (ipi.eprostor.gov.si, pis.eprostor.gov.si, oba na istem naslovu
163.159.10.119) občasno zavrnejo ali prekinejo povezavo iz oblaka. Brez ponovitve je
cela obdelava padla s »ConnectError« v nekaj sekundah.

Zato odjemalec:
  - neuspelo vzpostavitev povezave takoj ponovi (httpx, PONOVITVE krat),
  - za državne strežnike ponovi še s počasnejšimi premori (ZAMIKI_DRZAVNI_S), ker se
    zavrnitev zaradi preobremenitve navadno sprosti šele po minuti ali dveh,
  - omeji hkratne klice na državne strežnike (paket zažene več obdelav hkrati, vsaka
    pošlje veliko WFS/WMS zahtev; preveč hkratnih povezav s skupnega naslova Cloud Run
    lahko sproži zavrnitev).
"""
from __future__ import annotations

import logging
import threading
import time

import httpx

log = logging.getLogger("omrezje")

PONOVITVE = 4  # httpx ponovi le ConnectError/ConnectTimeout, s premori 0,5 · 2^n s
ZAMIKI_DRZAVNI_S = (5, 20, 45, 90)  # dodatni poskusi za *.gov.si po neuspeli povezavi
NAJVEC_HKRATI_DRZAVNI = 3
_drzavni = threading.BoundedSemaphore(NAJVEC_HKRATI_DRZAVNI)


def drzavni(host: str) -> bool:
    return host.endswith(".gov.si")


class _Prenos(httpx.HTTPTransport):
    def handle_request(self, request: httpx.Request) -> httpx.Response:
        if not drzavni(request.url.host):
            return super().handle_request(request)
        for i, zamik in enumerate((*ZAMIKI_DRZAVNI_S, None)):
            try:
                with _drzavni:
                    return super().handle_request(request)
            except (httpx.ConnectError, httpx.ConnectTimeout) as e:
                log.warning("povezava do %s ni uspela (%s: %s), poskus %s", request.url.host,
                            type(e).__name__, e, i + 1)
                if zamik is None:
                    raise
                time.sleep(zamik)
        raise AssertionError("nedosegljivo")  # pragma: no cover


def odjemalec(**kw) -> httpx.Client:
    return httpx.Client(transport=_Prenos(retries=PONOVITVE), **kw)


def preveri_vire(timeout: float = 10) -> dict:
    """Ali strežnik doseže državne vire (za /zdravje?viri=1): stanje, čas, napaka."""
    from .opn.pis import PIS, UA, WFS_RPE

    preizkusi = {
        "pis": f"{PIS}/municipalities?term=Korita",
        "ipi": f"{WFS_RPE}?service=WFS&version=2.0.0&request=GetCapabilities",
    }
    out = {}
    with httpx.Client(transport=httpx.HTTPTransport(retries=0), timeout=timeout) as http:
        for ime, url in preizkusi.items():
            t = time.monotonic()
            try:
                r = http.get(url, headers=UA)
                out[ime] = {"stanje": r.status_code, "s": round(time.monotonic() - t, 2)}
            except httpx.HTTPError as e:
                out[ime] = {"napaka": f"{type(e).__name__}: {e}", "s": round(time.monotonic() - t, 2)}
    return out
