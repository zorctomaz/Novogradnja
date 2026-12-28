#!/usr/bin/env python3
"""Lokalna gradnja za novogradnja.fotra.net (ukaz /zgradi_web v Claude Code).

  python lokalno/zgradi_web.py             zgradi vsa čakajoča opravila (več hkrati) in konča
  python lokalno/zgradi_web.py --hkrati 5  največ 5 hkrati (1 do 6, privzeto 3; tudi ZGRADIMO_HKRATI)
  python lokalno/zgradi_web.py cakaj       enako, a do 80 minut vsakih 10 sekund preverja bazo
  python lokalno/zgradi_web.py ustavi      ustavi čakanje; začete gradnje se dokončajo
  python lokalno/zgradi_web.py kljuc       odpre obrazec za skrivni ključ Supabase (enkrat)
  python lokalno/zgradi_web.py izbrisi-kljuc
  python lokalno/zgradi_web.py seznam      izpiše aktivna opravila in zgodovino (bere jo aplikacija »novogradnja«)

Ta datoteka uporablja le standardno knjižnico: ob prvem zagonu pripravi lokalno/.venv s
knjižnicami strežnika in se zažene v njem.
"""

from __future__ import annotations

import hashlib
import os
import subprocess
import sys
from pathlib import Path

TU = Path(__file__).resolve().parent
VENV = TU / ".venv"
ZAHTEVE = TU.parent / "streznik" / "requirements.txt"


def _python() -> Path:
    return VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def pripravi_okolje() -> None:
    oznaka = VENV / ".zahteve"
    odtis = hashlib.sha256(ZAHTEVE.read_bytes()).hexdigest()
    if _python().exists() and oznaka.exists() and oznaka.read_text() == odtis:
        return
    if sys.version_info < (3, 12):
        sys.exit(f"Potreben je Python 3.12 ali novejši (ta je {sys.version.split()[0]}).")
    print("Prvi zagon: nameščam knjižnice (minuta ali dve) …", flush=True)
    subprocess.run([sys.executable, "-m", "venv", str(VENV)], check=True)
    subprocess.run([str(_python()), "-m", "pip", "install", "-q", "--disable-pip-version-check",
                    "-r", str(ZAHTEVE)], check=True)
    oznaka.write_text(odtis)


def posodobi_kodo() -> None:
    """Pred vsakim čakanjem prevzame zadnjo objavljeno kodo, da gradnja nikoli ne teče s starimi pravili. Brez omrežja teče obstoječa."""
    git = ["git", "-C", str(TU.parent)]
    try:
        veja = subprocess.run([*git, "branch", "--show-current"], capture_output=True, text=True, timeout=20).stdout.strip()
        if veja == "main":  # razvojne veje ne spreminja
            r = subprocess.run([*git, "pull", "--ff-only", "-q"], capture_output=True, text=True, timeout=90)
            if r.returncode:
                print("OPOZORILO: nove kode ni bilo mogoče prevzeti, gradnja teče z obstoječo.", flush=True)
        r = subprocess.run([*git, "log", "-1", "--format=Koda: %h (%cd)", "--date=format:%d. %m. %Y %H:%M"], capture_output=True, text=True, timeout=20)
        print(r.stdout.strip(), flush=True)
    except (OSError, subprocess.SubprocessError):
        print("OPOZORILO: nove kode ni bilo mogoče preveriti.", flush=True)


if __name__ == "__main__":
    if sys.argv[1:2] == ["cakaj"] or not sys.argv[1:] or sys.argv[1].startswith("--"):
        posodobi_kodo()
    pripravi_okolje()
    okolje = os.environ | {"PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1"}
    skripta = "seznam.py" if sys.argv[1:] == ["seznam"] else "delavec.py"
    sys.exit(subprocess.run([str(_python()), str(TU / skripta), *sys.argv[1:]], env=okolje).returncode)
