"""Pas rož ob hiši (js/vrt-v-prizoru.js): vsak mesec prevladuje vrsta iz koledarja, rastline so v pasu, vrata so prosta."""
import json
import pathlib
import shutil
import subprocess

import pytest

from app import sadovnjak

from .test_sadovnjak import T

KOREN = pathlib.Path(__file__).resolve().parents[2]
CENIK = json.loads((KOREN / "streznik/app/sadovnjak/cenik.json").read_text(encoding="utf-8"))
PREIZKUS = """
const izid = [];
for (const [w, l, dodatek] of [[10, 8, 0], [14, 7, 0], [7, 6, 0], [12, 9, 5], [20, 12, 6]]) {
  const d = 0.25, nx = w / d + 2, nz = (l + dodatek) / d + 2, v = new Uint8Array(nx * nz);
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) if (j <= l / d || i <= nx / 2) v[j * nx + i] = 1;  // z dodatkom tloris v obliki L
  const prosto = (x, z) => !(z > 0 && Math.abs(x - 3) < 0.8), M = { x0: 0, z0: 0, d, nx, nz, v };
  const R = razporediPas(M, 3, prosto, new Set()), doHise = razdaljaDoHise(M);
  izid.push({ n: R.length, razdalje: R.map((p) => doHise(p.x, p.z)), vhod: R.filter((p) => !prosto(p.x, p.z)).length,
    meseci: Object.fromEntries(['sonce', 'senca'].map((s) => [s, CENIK.pas[s].map((_, m) => prevladuje(R.filter((p) => p.s === s), m))])),
    brez: razporediPas(M, 3, prosto, new Set(['Sivka', 'Teloh'])).filter((p) => p.sp === 'Sivka' || p.sp === 'Teloh').length });
}
console.log(JSON.stringify(izid));
"""


def _med(s, a, b):
    return s[s.index(a):s.index(b)]


@pytest.mark.skipif(not shutil.which("node"), reason="ni programa node")
def test_vsak_mesec_prevladuje_vrsta_iz_koledarja():
    s = (KOREN / "js/vrt-v-prizoru.js").read_text(encoding="utf-8")
    koda = "\n".join([_med(s, "const RUMENA", "const ZIMZELENA"), _med(s, "/*PAS*/", "/*KONEC PAS*/"),
                      _med(s, "function razdaljaDoHise", "\nconst KOSENO"), f"const CENIK = {json.dumps({'pas': CENIK['pas']})};", PREIZKUS])
    r = subprocess.run(["node", "--input-type=commonjs"], input=koda, capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr
    for i in json.loads(r.stdout):
        assert i["meseci"] == CENIK["pas"]
        assert i["n"] > 100 and i["vhod"] == 0 and i["brez"] == 0
        assert min(i["razdalje"]) > 0.3 and max(i["razdalje"]) < 3.9


def test_vrste_pasu_so_v_ceniku():
    assert all(len(v) == 12 and set(v) <= set(CENIK["vrste"]) for v in CENIK["pas"].values())


def test_nacrt_pove_kje_sme_biti_pas():
    N = sadovnjak.NastavitveVrta
    plan = sadovnjak.razporedi(T, sadovnjak.PRIVZETO, nastavitve=N(cvetje_brez=["Sivka"]))
    assert plan["pas"] == {"m": 3.0, "brez": ["Sivka"], "meje": [T["parcel"]]}
    assert sadovnjak.razporedi(T, sadovnjak.PRIVZETO, nastavitve=N(pas=False))["pas"] is None
    # gradbena parcela znotraj okoliške: pas sme stati na obeh
    okoliska = sadovnjak.razporedi(T | {"vrt": {"st": "1"}}, sadovnjak.PRIVZETO)
    assert okoliska["pas"]["meje"] == [T["parcel"], T["zone"]]
