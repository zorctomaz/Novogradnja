import httpx

from app.napake import opis_napake


def _zahteva(url):
    return httpx.Request("GET", url)


def test_povezava_do_gurs_je_razumljiva():
    e = httpx.ConnectError("zavrnjeno", request=_zahteva("https://ipi.eprostor.gov.si/wfs-si-gurs-kn/ows"))
    t = opis_napake(e)
    assert "GURS" in t and "ConnectError" in t and "Poskusite znova" in t and "kvoto" in t


def test_casovna_omejitev_supabase():
    e = httpx.ReadTimeout("počasi", request=_zahteva("https://abc.supabase.co/storage/v1/x"))
    assert opis_napake(e).startswith("Vir »shramba projektov (Supabase)« se ni odzval")


def test_napaka_5xx_in_4xx():
    z = _zahteva("https://pis.eprostor.gov.si/x")
    e5 = httpx.HTTPStatusError("x", request=z, response=httpx.Response(503, request=z))
    e4 = httpx.HTTPStatusError("x", request=z, response=httpx.Response(404, request=z))
    assert "503" in opis_napake(e5) and "začasna" in opis_napake(e5)
    assert "404" in opis_napake(e4) and "novogradnja@fotra.net" in opis_napake(e4)


def test_claude_omejitev_in_neznana_napaka():
    import anthropic
    z = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    e = anthropic.RateLimitError("x", response=httpx.Response(429, request=z), body=None)
    assert "Claude API" in opis_napake(e) and "začasna" in opis_napake(e)
    assert "KeyError" in opis_napake(KeyError("x"))
