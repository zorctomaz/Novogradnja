"""Napake, katerih besedilo sme videti stranka (izvajalec ga zapiše v obdelave.napaka nespremenjeno)."""


class NapakaObdelave(Exception):
    pass


# znani zunanji viri: gostitelj → ime, ki ga razume stranka
VIRI = {
    "ipi.eprostor.gov.si": "državni strežnik GURS (kataster, teren in prostorski podatki)",
    "pis.eprostor.gov.si": "državni Prostorski informacijski sistem (PIS)",
    "pisrs.si": "državni pravno-informacijski sistem PISRS (odloki OPN)",
    "www.uradni-list.si": "Uradni list RS",
    "uradni-list.si": "Uradni list RS",
    "api.anthropic.com": "Claude API (umetna inteligenca)",
}
ZACASNO = "To je začasna težava zunanjega strežnika, ne vaših podatkov. Poskusite znova čez nekaj minut; neuspela obdelava se ne šteje v kvoto."


def _vir(gostitelj: str | None) -> str:
    if not gostitelj:
        return "zunanji strežnik"
    if gostitelj.endswith(".supabase.co"):
        return "shramba projektov (Supabase)"
    if gostitelj in VIRI:
        return VIRI[gostitelj]
    return f"strežnik {gostitelj}"


def _gostitelj(e: Exception) -> str | None:
    try:
        return e.request.url.host  # httpx.RequestError / HTTPStatusError, anthropic.APIError
    except Exception:  # noqa: BLE001 — napaka brez zahteve
        return None


def opis_napake(e: Exception) -> str:
    """Razumljivo besedilo za stranko za nepričakovano napako (vrsta, vir, kaj storiti)."""
    import httpx

    try:
        import anthropic
    except ImportError:  # pragma: no cover
        anthropic = None

    ime = type(e).__name__
    if anthropic is not None and isinstance(e, anthropic.APIError):
        vir = VIRI["api.anthropic.com"]
        if isinstance(e, (anthropic.APIConnectionError, anthropic.APITimeoutError)):
            return f"Povezava do {vir} ni uspela ({ime}). {ZACASNO}"
        if isinstance(e, anthropic.RateLimitError):
            return f"{vir} je trenutno preobremenjen ali je dosežena omejitev porabe ({ime}). {ZACASNO}"
        status = getattr(e, "status_code", None)
        if status and status >= 500:
            return f"{vir} je vrnil napako {status} ({ime}). {ZACASNO}"
        return (f"{vir} je zavrnil zahtevo ({ime}{f', {status}' if status else ''}). "
                "To ni začasna težava; pišite nam na novogradnja@fotra.net.")
    if isinstance(e, httpx.TimeoutException):
        return f"Vir »{_vir(_gostitelj(e))}« se ni odzval pravočasno ({ime}). {ZACASNO}"
    if isinstance(e, httpx.TransportError):
        vzrok = str(e).strip()[:120]
        return (f"Povezava do vira »{_vir(_gostitelj(e))}« ni uspela ({ime}{f': {vzrok}' if vzrok else ''}). "
                f"{ZACASNO}")
    if isinstance(e, httpx.HTTPStatusError):
        status = e.response.status_code
        vir = _vir(_gostitelj(e))
        if status >= 500 or status == 429:
            return f"Vir »{vir}« je vrnil napako {status}. {ZACASNO}"
        return f"Vir »{vir}« je zavrnil zahtevo (napaka {status}). Pišite nam na novogradnja@fotra.net."
    return f"Nepričakovana napaka na strežniku ({ime}). Poskusite znova; če se ponovi, nam pišite na novogradnja@fotra.net."
