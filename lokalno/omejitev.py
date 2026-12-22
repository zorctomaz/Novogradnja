"""Poraba omejitve naročnine v odstotkih (5-urno okno in teden) pred gradnjo in po njej.

Prebere jo ukaz `claude -p "/usage"`, ki se izvede brez modela in ne porabi žetonov. Odstotki so cela števila
za ves račun, zato je razlika natančna na približno 1 % in zajame tudi drugo hkratno delo s Claude.
Merjenje gradnje nikoli ne ustavi: če odstotkov ni mogoče prebrati, jih v izpisu ni.
"""

from __future__ import annotations

import json
import re
import subprocess
import tempfile
import threading
from datetime import datetime, timedelta

CAS_S = 30
IME = {"okno": "Okno 5 ur", "teden": "Teden"}
VRSTICA = {"okno": re.compile(r"^Current session: (\d+)% used(.*)$", re.M),
           "teden": re.compile(r"^Current week \(all models\): (\d+)% used(.*)$", re.M)}


def razcleni(besedilo: str) -> dict | None:
    """{"okno": (odstotek, besedilo o ponastavitvi), "teden": …}; None, če odstotkov ni."""
    r = {}
    for k, vzorec in VRSTICA.items():
        if m := vzorec.search(besedilo):
            p = re.search(r"resets ([^(\n]+)", m[2])
            r[k] = (int(m[1]), p[1].strip() if p else "")
    return r or None


def preberi(exe: str, okolje: dict) -> dict | None:
    try:
        with tempfile.TemporaryDirectory() as mapa:
            p = subprocess.run([exe, "-p", "/usage", "--output-format", "json", "--safe-mode", "--strict-mcp-config",
                                "--no-session-persistence"], stdin=subprocess.DEVNULL, capture_output=True, text=True,
                               encoding="utf-8", errors="replace", cwd=mapa, env=okolje, timeout=CAS_S)
        d = json.loads(p.stdout)
        if isinstance(d, list):
            d = next(x for x in reversed(d) if x.get("type") == "result")
        return razcleni(str(d.get("result") or ""))
    except (OSError, subprocess.SubprocessError, ValueError, StopIteration, AttributeError):
        return None


def _cas(b: str) -> datetime | None:
    for oblika in ("%Y %b %d, %I:%M%p", "%Y %b %d, %I%p"):
        try:
            return datetime.strptime("2028 " + b, oblika)  # leto ni izpisano; prestopno dovoli 29. 2.
        except ValueError:
            pass
    return None


def _ponastavljeno(pred: tuple[int, str], po: tuple[int, str]) -> bool:
    a, b = _cas(pred[1]), _cas(po[1])
    # izpisani čas lahko zaniha za minuto, novo okno pa je premaknjeno za ure
    return po[0] < pred[0] or bool(a and b and abs(b - a) > timedelta(minutes=10))


def razlika(pred: dict | None, po: dict | None) -> dict | None:
    r = {}
    for k in IME:
        if pred and po and k in pred and k in po:
            nov = _ponastavljeno(pred[k], po[k])
            r[k] = {"pred": pred[k][0], "po": po[k][0], "poraba": None if nov else po[k][0] - pred[k][0]}
    return r or None


def vrstice(r: dict | None) -> list[str]:
    """»Okno 5 ur: Pred: 11 % / Po: 19 % (poraba 8 %)«; obliko bere tudi aplikacija »novogradnja«."""
    def poraba(n):
        return "okno se je vmes ponastavilo" if n is None else f"poraba {n} %" if n else "poraba pod 1 %"
    return [f"{IME[k]}: Pred: {r[k]['pred']} % / Po: {r[k]['po']} % ({poraba(r[k]['poraba'])})" for k in IME if r and k in r]


class Merilec:
    """Skupen vsem opravilom enega zagona; ve, katera so tekla hkrati in si zato delijo izmerjeno razliko."""

    def __init__(self, beri):
        self._beri, self._zaklep = beri, threading.Lock()
        self._tece: list[dict] = []
        self._prvi = self._zadnji = None

    def zacni(self) -> dict:
        m = {"pred": self._beri(), "hkrati": False}
        with self._zaklep:
            self._prvi = self._prvi or m["pred"]
            self._tece.append(m)
            if len(self._tece) > 1:
                for x in self._tece:
                    x["hkrati"] = True
        return m

    def koncaj(self, m: dict) -> dict | None:
        po = self._beri()
        with self._zaklep:
            self._tece.remove(m)
            self._zadnji = po or self._zadnji
        r = razlika(m["pred"], po)
        return r and r | {"hkrati": m["hkrati"]}

    def skupaj(self) -> dict | None:
        return razlika(self._prvi, self._zadnji)
