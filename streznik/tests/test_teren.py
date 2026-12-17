import math
import os

import numpy as np
import pytest

from app.gis.teren import _mreza, _ravnina


def test_mreza_in_ravnina_iz_plastnic():
    # nagnjena ravnina: z = 300 + 0.5 * y (y = sever), pada proti jugu za 50 %
    crte = [([[0, y], [100, y]], 300 + 0.5 * y) for y in range(0, 101, 10)]
    H = _mreza(crte, [], 0, 0, 101, 101)
    assert abs(H[50, 50] - 325) < 0.3
    naklon, az = _ravnina(H, np.ones_like(H, bool))
    assert abs(naklon - 50) < 1
    assert abs(az - 180) < 1


def test_premalo_podatkov():
    from app.opn.pis import NapakaPIS
    with pytest.raises(NapakaPIS):
        _mreza([([[0, 0], [1, 0]], 300)], [], 0, 0, 5, 5)


@pytest.mark.skipif(not os.environ.get("GIS_OMREZJE"), reason="potrebuje dostop do ipi/pis.eprostor.gov.si")
def test_parcela_861_korita():
    import httpx
    from app.gis.teren import teren_parcele
    with httpx.Client() as h:
        d = teren_parcele(h, 1432, "861")
    assert d["area"] == pytest.approx(2179.1, abs=1)
    assert 40 < d["naklon"] < 50 and 130 < d["az"] < 165
    assert d["zone_m2"] == pytest.approx(115, abs=5)
    assert d["grid"]["nx"] * d["grid"]["ny"] == len(d["grid"]["h"])
