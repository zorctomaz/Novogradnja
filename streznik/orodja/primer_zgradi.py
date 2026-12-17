"""Iz model.html (zidanica 861) naredi primer strani za vrsto »zgradi«: brez vgrajenega terena.

Zagon iz korena repozitorija:  python3 streznik/orodja/primer_zgradi.py
Ponovi ob vsaki večji spremembi model.html, da Claude dobi najnovejši vzorec.
"""
import re
from pathlib import Path

koren = Path(__file__).resolve().parents[2]
s = (koren / "model.html").read_text(encoding="utf-8")
m = re.search(r"const D0=\{.*?\};\n", s)
if not m:
    raise SystemExit("V model.html ni vrstice const D0={...};")
s = s.replace(m.group(0), "const D0=null; // teren vzorca 861 (v primeru izpuščen)\n", 1)
(koren / "streznik/app/zgradi/primer.html").write_text(s, encoding="utf-8")
print("primer.html:", len(s.encode()), "B")
