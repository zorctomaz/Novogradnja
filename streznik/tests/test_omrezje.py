import httpcore
import httpx
import pytest

from app.omrezje import PONOVITVE, odjemalec


def test_odjemalec_ponovi_neuspelo_povezavo(monkeypatch):
    poskusi = []

    def zavrni(*a, **kw):
        poskusi.append(1)
        raise httpcore.ConnectError("zavrnjeno")

    monkeypatch.setattr("time.sleep", lambda s: None)
    with odjemalec() as http:
        monkeypatch.setattr(http._transport._pool._network_backend, "connect_tcp", zavrni)
        with pytest.raises(httpx.ConnectError):
            http.get("http://127.0.0.1:9/")
    assert len(poskusi) == PONOVITVE + 1


def test_drzavni_strezniki_ponovljeni_s_premori(monkeypatch):
    import app.omrezje as om

    premori, poskusi = [], []

    def zavrni(*a, **kw):
        poskusi.append(1)
        raise httpcore.ConnectError("zavrnjeno")

    monkeypatch.setattr("time.sleep", lambda s: premori.append(s))
    with odjemalec() as http:
        monkeypatch.setattr(http._transport._pool._network_backend, "connect_tcp", zavrni)
        with pytest.raises(httpx.ConnectError):
            http.get("https://pis.eprostor.gov.si/x")
    assert len(poskusi) == (PONOVITVE + 1) * (len(om.ZAMIKI_DRZAVNI_S) + 1)
    assert [p for p in premori if p >= 5] == list(om.ZAMIKI_DRZAVNI_S)


def test_preveri_vire_vrne_napako(monkeypatch):
    import app.omrezje as om

    def zavrni(self, request):
        raise httpx.ConnectError("[Errno 111] Connection refused", request=request)

    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", zavrni)
    v = om.preveri_vire()
    assert "Connection refused" in v["pis"]["napaka"] and "ipi" in v
