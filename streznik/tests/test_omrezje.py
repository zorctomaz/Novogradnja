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
