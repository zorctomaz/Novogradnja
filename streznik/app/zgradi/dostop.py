"""Dostop z avtom: koda (ne Claude) poišče pot od ceste do objekta, ki jo avto res prevozi.

Pot se išče po mreži terena z upoštevano smerjo vožnje, zato zavoji niso ostrejši od obračalnega kroga avta, vzdolžni
naklon pa ne presega dovoljenega. Teren ob poti sme škarpa (vkop ali nasip) premakniti največ za NAJVEC_SKARPA.
Če poti ni, garaže ni: model je ne sme narisati.
"""

from __future__ import annotations

import math
import re

import numpy as np
import shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from shapely.geometry import LineString, Point, Polygon
from shapely.validation import make_valid

from .lega import najdi_lege

SIRINA = 3.0           # vozišče dovoza
NAJVEC_NAKLON = 0.15   # vzdolžni naklon
NAJVEC_SKARPA = 1.5    # vkop ali nasip ob robu dovoza
OB_CESTI = 6.0         # toliko sme biti parcela oddaljena od roba ceste (bankina, natančnost osi ceste)
NIVOJI = np.array([-1.0, -0.5, 0.0, 0.5, 1.0])  # premik dovoza od naravnega terena
SMERI = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]  # (vzhod, sever)
NAJVEC_CELIC = 9000    # pri večji parceli se mreža razredči na 2 m
NAPIS = {
    "ni_podatka": "GURS v okolici parcele ne pozna nobene ceste.",
    "ni_dostopa": "Parcela se ne dotika nobene znane ceste; dostop bi šel čez tuje zemljišče.",
}


class Dostop:
    """Prevozne točke na eni parceli. stanje: »cesta«, »ni_podatka« ali »ni_dostopa«."""

    def __init__(self, T: dict):
        self.T, self.G = T, T["grid"]
        self.h = np.asarray(self.G["h"], float).reshape(self.G["ny"], self.G["nx"]) / 100
        self.parcela = make_valid(Polygon(T["parcel"]))
        ceste = [(LineString(c["p"]), float(c["w"])) for c in T.get("roads") or [] if len(c["p"]) >= 2]
        self.stavbe = [(i, bool(b.get("na_parceli")), make_valid(Polygon(b["p"])))
                       for i, b in enumerate(T.get("bld") or []) if len(b["p"]) >= 3]
        blizu = [(c, w) for c, w in ceste if c.distance(self.parcela) <= w / 2 + OB_CESTI]
        self.stanje = "cesta" if blizu else "ni_dostopa" if ceste else "ni_podatka"
        self._mreze: dict[frozenset, _Mreza] = {}
        if blizu:
            self.cesta = shapely.union_all([c.buffer(w / 2 + 0.3) for c, w in blizu])

    def visina(self, x, z):
        """Naravni teren (m nad T.floor), bilinearno; enako kot hNat v strani."""
        fx, fy = np.asarray(x, float) - self.G["x0"], self.G["z0"] - np.asarray(z, float)
        i = np.clip(np.floor(fx).astype(int), 0, self.G["nx"] - 2)
        j = np.clip(np.floor(fy).astype(int), 0, self.G["ny"] - 2)
        a, b, h = fx - i, fy - j, self.h
        return (h[j, i] * (1 - a) * (1 - b) + h[j, i + 1] * a * (1 - b) + h[j + 1, i] * (1 - a) * b + h[j + 1, i + 1] * a * b)

    def _mreza(self, odstranjene) -> _Mreza:
        k = frozenset(odstranjene)
        if k not in self._mreze:
            self._mreze[k] = _Mreza(self, k)
        return self._mreze[k]

    def do_objekta(self, lega: dict) -> dict | None:
        """Najlažji dovoz do garažnih vrat na eni od strani ovoja lege; None, če ga ni."""
        if self.stanje != "cesta":
            return None
        m = self._mreza(b["bld"] for b in lega.get("odstraniti_stavbe") or [])
        r = math.radians(lega["rotation_y_stopinj"])
        c, s = math.cos(r), math.sin(r)
        ax, az = lega["lokalna_x_m"] / 2, lega["lokalna_z_m"] / 2

        def svet(lx, lz):
            return lega["x"] + lx * c + lz * s, lega["z"] - lx * s + lz * c

        ovoj = _ovoj(lega)
        mozne = []
        for stran, nx, nz, pol, rob in (("x+", 1, 0, az, ax), ("x-", -1, 0, az, ax), ("z+", 0, 1, ax, az), ("z-", 0, -1, ax, az)):
            if pol < 2:
                continue
            noter = svet(-nx, -nz)
            smer = (noter[0] - lega["x"], noter[1] - lega["z"])  # vožnja proti vratom
            for t in np.arange(-pol + 1.8, pol - 1.8 + 1e-6, 1.0):
                lx, lz = (nx * rob, t) if nx else (t, nz * rob)
                vrata = svet(lx, lz)
                mozne += m.konci(vrata, smer, stran, round(float(t), 1))
        prostor = ovoj.buffer(SIRINA / 2 + 0.2)
        for cena, konec, vrata, stran, t in sorted(mozne, key=lambda q: q[0])[:40]:
            pot = m.pot(konec)
            if any(prostor.contains(Point(x, z)) for x, z, _ in pot) or LineString([p[:2] for p in pot] + [vrata]).crosses(ovoj):
                continue
            return self._opis([*pot, (*vrata, pot[-1][2])]) | {"stran_objekta": stran, "vrata_vzdolz_strani_m": t}
        return None

    def parkirisce(self, lega: dict | None = None) -> dict | None:
        """Najbližje mesto na parceli, kamor pride avto, ko do objekta ne more."""
        if self.stanje != "cesta":
            return None
        m = self._mreza(())
        ovoj = None
        if lega:
            ovoj = Point(lega["x"], lega["z"]).buffer(math.hypot(*lega["ovoj_m"]) / 2 + 2)
        for konec in m.na_parceli():
            x, z = m.xz(konec)
            if ovoj is None or not ovoj.contains(Point(x, z)):
                return self._opis(m.pot(konec))
        return None

    def _opis(self, pot: list[tuple]) -> dict:
        ceste = [Point(p[:2]).within(self.cesta) for p in pot]
        zac = max((i for i, na in enumerate(ceste) if na), default=0)
        pot = pot[zac:]
        d = [math.dist(a[:2], b[:2]) for a, b in zip(pot, pot[1:])]
        nakloni = [abs(b[2] - a[2]) / k for a, b, k in zip(pot, pot[1:], d) if k > 0.1]
        tuje = LineString([p[:2] for p in pot]).difference(self.parcela.union(self.cesta)).length if len(pot) > 1 else 0
        skarpa = max(abs(y - float(self.visina(x, z))) for x, z, y in pot)
        return {"os": [[round(float(x), 1), round(float(z), 1), round(self.T["floor"] + float(y), 2)] for x, z, y in pot],
                "dolzina_m": round(sum(d)), "naklon_najvec_pct": round(100 * max(nakloni, default=0)),
                "vkop_ali_nasip_v_osi_m": round(skarpa, 1), "zunaj_parcele_m": round(tuje, 1)}


class _Mreza:
    """Najcenejše poti od ceste do vseh stanj (celica, smer vožnje, nivo) z Dijkstro."""

    def __init__(self, d: Dostop, odstranjene: frozenset):
        self.d = d
        obmocje = d.parcela.buffer(-SIRINA / 2).union(d.parcela.buffer(OB_CESTI).intersection(d.cesta.buffer(OB_CESTI)))
        ovire = [g.buffer(SIRINA / 2 + 0.5) for i, _, g in d.stavbe if i not in odstranjene]
        if ovire:
            obmocje = obmocje.difference(shapely.union_all(ovire))
        G = d.G
        vozno = np.zeros((G["ny"], G["nx"]), bool)
        xs, zs = G["x0"] + np.arange(G["nx"]), G["z0"] - np.arange(G["ny"])
        X, Z = np.meshgrid(xs, zs)
        shapely.prepare(obmocje)
        vozno |= shapely.contains_xy(obmocje, X, Z)
        k = 1 if vozno.sum() <= NAJVEC_CELIC else 2
        self.vozno, self.X, self.Z, self.H = (a[::k, ::k] for a in (vozno, X, Z, d.h))
        self.k = k
        self.ny, self.nx = self.vozno.shape
        self.nivo0 = int(np.flatnonzero(NIVOJI == 0)[0])
        na_cesti = shapely.contains_xy(d.cesta, self.X, self.Z) & self.vozno
        zunaj = ~shapely.contains_xy(d.parcela, self.X, self.Z) & ~na_cesti
        gy, gx = np.gradient(self.H, k)
        self.celice = np.full(self.vozno.shape, -1)
        jj, ii = np.nonzero(self.vozno)
        self.celice[jj, ii] = np.arange(len(jj))
        self.jj, self.ii = jj, ii
        S, N = len(SMERI), len(NIVOJI)
        # škarpa ob robu dovoza: premik v osi in prečni padec terena čez pol širine
        dovoljen = np.zeros((len(jj), S, N), bool)
        for q, (e, n) in enumerate(SMERI):
            precno = np.abs(gx * -n + gy * e)[jj, ii] / math.hypot(e, n)
            dovoljen[:, q] = np.abs(NIVOJI)[None, :] + precno[:, None] * SIRINA / 2 <= NAJVEC_SKARPA
        dovoljen[na_cesti[jj, ii]] = False
        dovoljen[na_cesti[jj, ii], :, self.nivo0] = True
        self.S, self.N = S, N
        self.cesta = na_cesti[jj, ii]
        od, do, cene = [], [], []
        for q, (e, n) in enumerate(SMERI):
            korakov = {1: (4, 3), 2: (2, 2)}[k][1 if e and n else 0]
            a = np.arange(len(jj))
            prosto = np.ones(len(jj), bool)
            for kk in range(1, korakov + 1):
                jn, in_ = jj + n * kk, ii + e * kk
                ok = (jn >= 0) & (jn < self.ny) & (in_ >= 0) & (in_ < self.nx)
                prosto &= ok
                prosto[prosto] &= self.vozno[jn[prosto], in_[prosto]]
            a = a[prosto]
            b = self.celice[jj[a] + n * korakov, ii[a] + e * korakov]
            a, b = a[~self.cesta[b]], b[~self.cesta[b]]  # na cesto se pot ne vrača
            dol = math.hypot(e, n) * korakov * k
            ha, hb = self.H[jj[a], ii[a]], self.H[jj[b], ii[b]]
            teza = dol * (1 + 2 * zunaj[jj[b], ii[b]])
            for na in range(N):
                for nb in range(N):
                    dobro = np.abs(hb + NIVOJI[nb] - ha - NIVOJI[na]) <= NAJVEC_NAKLON * dol
                    dobro &= dovoljen[b, q, nb]
                    for zasuk in (-1, 0, 1):
                        p = (q + zasuk) % S
                        g = dobro & dovoljen[a, p, na]
                        od.append(self._st(a[g], p, na))
                        do.append(self._st(b[g], q, nb))
                        cene.append(teza[g] + 1.5 * abs(NIVOJI[nb]) + abs(zasuk))
        n = len(jj) * S * N
        graf = coo_matrix((np.concatenate(cene), (np.concatenate(od), np.concatenate(do))), shape=(n, n)).tocsr()
        izvori = np.concatenate([self._st(np.flatnonzero(self.cesta), q, self.nivo0) for q in range(S)])
        if len(izvori):
            self.cena, self.pred, _ = dijkstra(graf, indices=izvori, min_only=True, return_predecessors=True)
        else:
            self.cena, self.pred = np.full(n, np.inf), np.full(n, -9999)

    def _st(self, celica, smer, nivo):
        return (celica * self.S + smer) * self.N + nivo

    def xz(self, stanje) -> tuple[float, float]:
        c = stanje // (self.S * self.N)
        return float(self.X[self.jj[c], self.ii[c]]), float(self.Z[self.jj[c], self.ii[c]])

    def y(self, stanje) -> float:
        c = stanje // (self.S * self.N)
        return float(self.H[self.jj[c], self.ii[c]] + NIVOJI[stanje % self.N])

    def pot(self, stanje) -> list[tuple[float, float, float]]:
        p = []
        while stanje >= 0:
            p.append((*self.xz(stanje), self.y(stanje)))
            stanje = self.pred[stanje]
        return p[::-1]

    def konci(self, vrata, smer, stran, t) -> list[tuple]:
        """Stanja 4,5–7 m pred vrati v njihovi osi, iz katerih avto zapelje naravnost v garažo."""
        l = math.hypot(*smer)
        ux, uz = smer[0] / l, smer[1] / l
        hv = float(self.d.visina(*vrata))
        izid = []
        for dalj in (5.0, 6.0, 7.0):
            x, z = vrata[0] - ux * dalj, vrata[1] - uz * dalj
            i, j = round((x - self.d.G["x0"]) / self.k), round((self.d.G["z0"] - z) / self.k)
            if not (0 <= i < self.nx and 0 <= j < self.ny) or self.celice[j, i] < 0:
                continue
            c = self.celice[j, i]
            for q, (e, n) in enumerate(SMERI):
                if (e * ux - n * uz) / math.hypot(e, n) < math.cos(math.radians(24)):
                    continue
                for nivo in range(self.N):
                    st = self._st(c, q, nivo)
                    # tla garaže so v višini dovoza; pred vrati sme biti največ 1,25 m vkopa ali nasipa
                    if np.isfinite(self.cena[st]) and self.pred[st] >= 0 and abs(self.y(st) - hv) <= 1.25:
                        izid.append((float(self.cena[st]) + 2 * abs(self.y(st) - hv), st, vrata, stran, t))
        return izid

    def na_parceli(self):
        """Dosegljiva stanja vsaj 3 m znotraj parcele, najcenejša prva."""
        notri = shapely.contains_xy(self.d.parcela.buffer(-3), self.X[self.jj, self.ii], self.Z[self.jj, self.ii])
        cena = self.cena.reshape(len(self.jj), -1)
        naj = np.where(notri & ~self.cesta, cena.min(axis=1, initial=np.inf), np.inf)
        for c in np.argsort(naj, kind="stable")[:400]:
            if not np.isfinite(naj[c]):
                return
            yield int(c * self.S * self.N + cena[c].argmin())


GARAZA = re.compile(r"gara[zž]|carport|nadstre[sš]\w*\s+za\s+avt", re.I)
LOCENA_GARAZA = [(7, 6.5), (7, 4)]  # ovoj za dva avta in za enega


def lege_z_dostopom(T: dict, opn: dict | None) -> tuple[dict | None, dict]:
    """(možne lege s ključem »dovoz«, opis dostopa za Claude)."""
    d = Dostop(T)
    opis: dict = {"stanje": d.stanje}
    if d.stanje != "cesta":
        return najdi_lege(T, opn), opis | {"garaza_dovoljena": False, "razlog": NAPIS[d.stanje]}
    lege = najdi_lege(T, opn, dovoz=d.do_objekta)
    seznam = (lege or {}).get("lege", [])
    if any(l["dovoz"] for l in seznam):
        return lege, opis | {"garaza_dovoljena": True, "kje": "samo pri legi, ki ima »dovoz«, na navedeni strani in v višini konca dovoza"}
    locene = [l for l in (najdi_lege(T, opn, ovoji=LOCENA_GARAZA, dovoz=d.do_objekta) or {}).get("lege", [])
              if l["dovoz"] and not l["odstraniti_stavbe"]] if lege else []
    for g in sorted(locene, key=lambda l: (-l["ovoj_m"][1], l["dovoz"]["dolzina_m"])):
        zasedeno = _ovoj(g).union(LineString([p[:2] for p in g["dovoz"]["os"]]).buffer(SIRINA / 2)).buffer(1)
        proste = [l for l in seznam if not _ovoj(l).intersects(zasedeno)]
        if proste:
            return lege | {"lege": proste}, opis | {
                "garaza_dovoljena": True, "kje": "samo ločena garaža ob dovozu; do hiše avto ne pride, vodi le pešpot", "locena_garaza": g}
    return lege, opis | {"garaza_dovoljena": False, "razlog": "Do objekta ni poti z naklonom do 15 % in škarpo do 1,5 m.",
                         "parkirisce": d.parkirisce(seznam[0] if seznam else None)}


def do_obstojecega(T: dict, tloris: dict | None) -> dict:
    """Opis dostopa za objekt, ki v modelu že stoji; tloris: {x, z, lx, lz, rot} iz preverbe modela."""
    d = Dostop(T)
    if d.stanje != "cesta":
        return {"garaza_dovoljena": False, "razlog": NAPIS[d.stanje]}
    if not tloris:
        return {"garaza_dovoljena": None, "razlog": "Lege objekta ni bilo mogoče izmeriti; dovoz izpelji od ceste in upoštevaj vse omejitve."}
    # stavbe, ki jih je gradnja objektu umaknila, v terenu še vedno so
    o = {"x": tloris["x"], "z": tloris["z"], "rotation_y_stopinj": tloris["rot"], "lokalna_x_m": tloris["lx"], "lokalna_z_m": tloris["lz"],
         "ovoj_m": [tloris["lx"], tloris["lz"]]}
    o["odstraniti_stavbe"] = [{"bld": i} for i, na_parceli, g in d.stavbe if na_parceli and g.distance(_ovoj(o)) < 1]
    pot = d.do_objekta(o)
    if pot:
        return {"garaza_dovoljena": True, "dovoz": pot}
    return {"garaza_dovoljena": False, "razlog": "Do objekta ni poti z naklonom do 15 % in škarpo do 1,5 m.", "parkirisce": d.parkirisce(o)}


def _ovoj(l: dict) -> Polygon:
    r = math.radians(l["rotation_y_stopinj"])
    c, s, a, b = math.cos(r), math.sin(r), l["lokalna_x_m"] / 2, l["lokalna_z_m"] / 2
    return Polygon([(l["x"] + x * c + z * s, l["z"] - x * s + z * c) for x, z in ((-a, -b), (a, -b), (a, b), (-a, b))])
