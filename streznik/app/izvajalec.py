"""Izvajanje opravil v ozadju.

Opravilo je najprej zapisano v bazo (`obdelave`), šele nato ga delavec prevzame z
atomarnim `prevzemi_obdelavo` (FOR UPDATE SKIP LOCKED). Zato se nič ne izgubi, če se
instanca ustavi: po poteku zakupa ga prevzame naslednji delavec (največ N poskusov).
"""

from __future__ import annotations

import asyncio
import logging
import os
import socket
import uuid

import httpx
from pydantic import ValidationError

from .baza import SupabaseBaza
from .napake import NapakaObdelave
from .nastavitve import Nastavitve
from .vrste import VRSTE

log = logging.getLogger("izvajalec")


class Izvajalec:
    def __init__(self, n: Nastavitve, baza: SupabaseBaza):
        self.n = n
        self.baza = baza
        self.ime = f"{os.environ.get('K_REVISION', socket.gethostname())}/{uuid.uuid4().hex[:8]}"
        self._naloga: asyncio.Task | None = None
        self._se_enkrat = False

    def zbudi(self) -> None:
        """Zažene zanko, če ne teče; če teče, poskrbi, da po koncu še enkrat pogleda."""
        if self._naloga and not self._naloga.done():
            self._se_enkrat = True
            return
        self._naloga = asyncio.create_task(self._zanka())

    async def pocakaj(self) -> None:
        while self._naloga and not self._naloga.done():
            await self._naloga

    async def _zanka(self) -> None:
        while True:
            self._se_enkrat = False
            try:
                o = await self.baza.prevzemi(self.ime)
            except Exception:
                log.exception("prevzem opravila ni uspel")
                return
            if o is None:
                if self._se_enkrat:
                    continue
                return
            await self.izvedi(o)

    async def izvedi(self, o: dict) -> None:
        oid, vrsta = o["id"], o["vrsta"]
        log.info("opravilo %s (%s), poskus %s", oid, vrsta, o.get("poskusi"))
        try:
            v = VRSTE.get(vrsta)
            if v is None:
                raise ValueError(f"Neznana vrsta opravila: {vrsta}")
            vhod = v.vhod.model_validate(o.get("vhod") or {})
            omejitev = v.casovna_omejitev_s or self.n.casovna_omejitev_s
            rez = await asyncio.wait_for(asyncio.to_thread(v.obdelaj, vhod), omejitev)
            poti = []
            for ime, (vsebina, mime) in rez.datoteke.items():
                pot = f"{o['projekt_id']}/{oid}/{ime}"
                await self.baza.shrani_datoteko(pot, vsebina, mime)
                poti.append(pot)
            await self.baza.zakljuci(oid, self.ime, rezultat=rez.povzetek, datoteke=poti)
            log.info("opravilo %s končano", oid)
        except NapakaObdelave as e:
            await self._napaka(oid, str(e))
        except (ValidationError, ValueError) as e:
            await self._napaka(oid, f"Neveljavni podatki: {e}")
        except asyncio.TimeoutError:
            await self._napaka(oid, "Obdelava je trajala predolgo.")
        except httpx.TransportError as e:
            log.exception("opravilo %s: vir ni dosegljiv", oid)
            try:
                gostitelj = e.request.url.host
            except RuntimeError:  # napaka brez zahteve
                gostitelj = "zunanjega vira"
            await self._napaka(oid, f"Povezava do {gostitelj} ni uspela ({type(e).__name__}). "
                                    "Poskusi znova čez nekaj minut.")
        except Exception as e:  # noqa: BLE001 — opravilo mora vedno dobiti končno stanje
            log.exception("opravilo %s ni uspelo", oid)
            await self._napaka(oid, f"Napaka pri obdelavi ({type(e).__name__}).")

    async def _napaka(self, oid: str, sporocilo: str) -> None:
        try:
            await self.baza.zakljuci(oid, self.ime, napaka=sporocilo)
        except Exception:
            log.exception("zapis napake za %s ni uspel", oid)
