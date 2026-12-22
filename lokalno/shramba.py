"""Predpomnilnik OPN na disku: ista parcela drugič ne porabi žetonov za branje odloka.

Skupen je vsem opravilom, ki tečejo hkrati (niti), in vsem zagonom na računalniku (procesi)."""

from __future__ import annotations

import json
import os
import threading
from pathlib import Path

from app.opn.shramba import PomnilniskaShramba


class DiskShramba(PomnilniskaShramba):
    def __init__(self, pot: Path):
        super().__init__()
        self.pot, self._zaklep = pot, threading.Lock()
        self._preberi()

    def _preberi(self):
        """Doda zapise z diska, ki jih ta proces še nima (zapisal jih je drug zagon)."""
        try:
            d = json.loads(self.pot.read_text(encoding="utf-8"))
            viri, pogoji, besedila = {int(k): v for k, v in d["viri"].items()}, d["pogoji"], d["besedila"]
        except (OSError, ValueError, KeyError):
            return
        self._viri, self._pogoji, self._besedila = viri | self._viri, pogoji | self._pogoji, besedila | self._besedila

    def _shrani(self, dodaj, zapis):
        with self._zaklep:
            dodaj(*zapis)
            self._preberi()
            self.pot.parent.mkdir(parents=True, exist_ok=True)
            zacasna = self.pot.with_suffix(f".{os.getpid()}.tmp")
            zacasna.write_text(json.dumps({"viri": self._viri, "pogoji": self._pogoji, "besedila": self._besedila},
                                          ensure_ascii=False), encoding="utf-8")
            zacasna.replace(self.pot)

    def shrani_vire(self, zapis):
        self._shrani(super().shrani_vire, (zapis,))

    def shrani_pogoje(self, zapis):
        self._shrani(super().shrani_pogoje, (zapis,))

    def shrani_besedilo(self, pot, besedilo):
        self._shrani(super().shrani_besedilo, (pot, besedilo))
