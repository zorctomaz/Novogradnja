"""Predpomnilnik OPN na disku: ista parcela drugič ne porabi žetonov za branje odloka."""

from __future__ import annotations

import json
import threading
from pathlib import Path

from app.opn.shramba import PomnilniskaShramba


class DiskShramba(PomnilniskaShramba):
    def __init__(self, pot: Path):
        super().__init__()
        self.pot, self._zaklep = pot, threading.Lock()
        try:
            d = json.loads(pot.read_text(encoding="utf-8"))
            self._viri = {int(k): v for k, v in d["viri"].items()}
            self._pogoji, self._besedila = d["pogoji"], d["besedila"]
        except (OSError, ValueError, KeyError):
            pass

    def _zapisi(self):
        with self._zaklep:
            self.pot.parent.mkdir(parents=True, exist_ok=True)
            zacasna = self.pot.with_suffix(".tmp")
            zacasna.write_text(json.dumps({"viri": self._viri, "pogoji": self._pogoji, "besedila": self._besedila},
                                          ensure_ascii=False), encoding="utf-8")
            zacasna.replace(self.pot)

    def shrani_vire(self, zapis):
        super().shrani_vire(zapis)
        self._zapisi()

    def shrani_pogoje(self, zapis):
        super().shrani_pogoje(zapis)
        self._zapisi()

    def shrani_besedilo(self, pot, besedilo):
        super().shrani_besedilo(pot, besedilo)
        self._zapisi()
