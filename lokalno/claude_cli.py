"""Odjemalec z enakim vmesnikom kot `anthropic.Anthropic`, ki namesto Claude API kliče
Claude Code (`claude -p`) na tem računalniku. Zato gre poraba v uporabnikovo naročnino,
koda v streznik/app pa ostane nespremenjena.

Podprto je le, kar strežnik uporablja: beta.messages.stream, beta.messages.parse in
messages.create s spletnim iskanjem.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
from contextlib import nullcontext
from pathlib import Path
from types import SimpleNamespace as NS

from pydantic import ValidationError

from app.napake import NapakaObdelave

KLJUCI = ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")
CAS_S = 3000
# sporočila Claude Code, ko je naročnina izčrpana (»You've hit your session limit«, »usage limit reached«)
OMEJITEV = re.compile(r"(usage|session|weekly|hourly|5-hour|hit your)\b.{0,30}\blimit", re.I)


class NapakaClaude(NapakaObdelave):
    pass


def najdi_claude() -> str:
    pot = os.environ.get("CLAUDE_EXE") or shutil.which("claude")
    if not pot:
        for p in (Path.home() / ".local/bin/claude.exe", Path.home() / ".local/bin/claude"):
            if p.exists():
                return str(p)
        raise NapakaClaude("Ukaza »claude« ni na tem računalniku. Namestite Claude Code (claude.com/code) in se prijavite.")
    return pot


def okolje_narocnine() -> dict:
    """Brez ključa API v okolju: poraba mora iti v naročnino, ne na račun API."""
    return {k: v for k, v in os.environ.items()
            if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT")}


def _besedilo(x) -> str:
    return x if isinstance(x, str) else "\n\n".join(b["text"] for b in x if b.get("type") == "text")


def _json(s: str) -> str:
    m = re.search(r"```(?:json)?\s*\n(.*?)```", s, re.S)
    s = m.group(1) if m else s
    i, j = s.find("{"), s.rfind("}")
    return s[i:j + 1] if 0 <= i < j else s


def _s_slikami(messages) -> str | None:
    """Sporočilo s slikami v obliki stream-json; None, če slik ni in zadošča navadno besedilo."""
    if not any(isinstance(m["content"], list) and any(b.get("type") == "image" for b in m["content"]) for m in messages):
        return None
    bloki = [b for m in messages for b in (m["content"] if isinstance(m["content"], list) else [{"type": "text", "text": m["content"]}])]
    return json.dumps({"type": "user", "message": {"role": "user", "content": bloki}}) + "\n"


def _sestavi(dogodki: list[dict]) -> str | None:
    """Celoten odgovor, kadar ga je Claude Code zaradi meje izhodnih žetonov razdelil; None, če je bil v enem kosu.

    Ob dosegu meje Claude Code sam pošlje »Output token limit hit. Resume directly …«, v »result« pa vrne le zadnji kos."""
    kosi, zdaj, oznaka = [], "", None
    for d in dogodki:
        m = d.get("message")
        if not isinstance(m, dict) or not isinstance(m.get("content"), (str, list)):
            continue
        t = _besedilo(m["content"])
        if d.get("type") == "assistant":
            # bloki istega sporočila pridejo vsak v svojem dogodku; novo sporočilo brez nadaljevanja zamenja prejšnje
            zdaj, oznaka = (zdaj + t if m.get("id") == oznaka else t), m.get("id")
        elif d.get("type") == "user" and d.get("isSynthetic") and "output token limit" in t.lower():
            kosi.append(zdaj)
            zdaj, oznaka = "", None
    return "".join([*kosi, zdaj]) if kosi else None


def _izid(izpis: str) -> dict:
    """Končni dogodek »result« s celotnim odgovorom: izpis je en dogodek na vrstico (stream-json) ali en JSON."""
    try:
        d = json.loads(izpis)
    except ValueError:
        d = [json.loads(v) for v in izpis.splitlines() if v.strip()]
    d = d if isinstance(d, list) else [d]
    izid = next(x for x in reversed(d) if x.get("type", "result") == "result")
    celota = None if izid.get("is_error") else _sestavi(d)
    return izid if celota is None else izid | {"result": celota}


class ClaudeCLI:
    def __init__(self, exe: str | None = None, prehod=None, merilec=None):
        """prehod: skupen semafor vseh opravil, ki omeji število hkratnih procesov `claude -p`.
        merilec: skupen omejitev.Merilec; brez njega se odstotki naročnine ne merijo."""
        self.merilec = merilec
        self.exe = exe or najdi_claude()
        self.prehod = prehod or nullcontext()
        self.omejitev = False  # naročnina je izčrpana
        self.nezakljuceno = False  # konca opravila ni bilo mogoče zapisati v bazo
        self._zaklep = threading.Lock()
        self.poraba = {k: 0 for k in KLJUCI}
        self.klici = 0
        self.usd = 0.0  # vrednost po ceniku API, kot jo izračuna Claude Code; ni račun
        self.messages = NS(create=self._create)
        self.beta = NS(messages=NS(parse=self._parse, stream=self._stream))

    @property
    def zetoni(self) -> int:
        return sum(self.poraba.values())

    def _klic(self, *, model, max_tokens, system, messages, output_config=None, orodja: str = "", **_):
        slike = _s_slikami(messages)
        sporocilo = slike or "\n\n".join(_besedilo(m["content"]) for m in messages)
        # vsi dogodki, ne le končni: samo iz njih je mogoče sestaviti odgovor, daljši od meje izhodnih žetonov
        oblika = ["--output-format", "stream-json", "--verbose"] + (["--input-format", "stream-json"] if slike else [])
        okolje = okolje_narocnine()
        okolje["CLAUDE_CODE_MAX_OUTPUT_TOKENS"] = str(max(max_tokens, 32000))
        with tempfile.TemporaryDirectory() as mapa:
            navodila = Path(mapa) / "navodila.txt"
            navodila.write_text(_besedilo(system), encoding="utf-8")
            ukaz = [self.exe, "-p", *oblika, "--model", model, "--system-prompt-file", str(navodila),
                    "--effort", (output_config or {}).get("effort", "low"), "--safe-mode", "--strict-mcp-config",
                    "--no-session-persistence", "--tools", orodja]
            if orodja:
                ukaz += ["--allowedTools", orodja]
            try:
                with self.prehod:
                    p = subprocess.run(ukaz, input=sporocilo, capture_output=True, text=True, encoding="utf-8",
                                       errors="replace", cwd=mapa, env=okolje, timeout=CAS_S)
            except subprocess.TimeoutExpired as e:
                raise NapakaClaude(f"Claude Code ni odgovoril v {CAS_S // 60} minutah.") from e
        try:
            d = _izid(p.stdout)
        except (ValueError, StopIteration) as e:
            raise NapakaClaude(f"Claude Code se je ustavil (koda {p.returncode}): {(p.stderr or p.stdout)[-400:].strip()}") from e
        u = d.get("usage") or {}
        with self._zaklep:
            self.klici += 1
            self.usd += float(d.get("total_cost_usd") or 0)
            for k in KLJUCI:
                self.poraba[k] += int(u.get(k) or 0)
        if d.get("is_error"):
            opis = str(d.get("result") or d.get("subtype") or "neznana napaka")
            self.omejitev = self.omejitev or bool(OMEJITEV.search(opis))
            raise NapakaClaude(f"Claude Code: {opis[:400]}")
        usage = NS(**{k: int(u.get(k) or 0) for k in KLJUCI}, server_tool_use=None)
        stop = d.get("stop_reason")
        return NS(content=[NS(type="text", text=str(d.get("result") or ""))], usage=usage, model=model,
                  stop_reason=stop if stop in ("max_tokens", "refusal") else "end_turn")

    def _create(self, *, tools=None, **kw):
        return self._klic(orodja="WebSearch,WebFetch" if tools else "", **kw)

    def _stream(self, **kw):
        klic = self._klic

        class Tok:
            def __enter__(self):
                return self

            def __exit__(self, *_):
                return False

            def get_final_message(self):
                return klic(**kw)
        return Tok()

    def _parse(self, *, output_format, system, messages, **kw):
        """Strukturiran odgovor: shema gre v navodila, odgovor preveri pydantic; en ponovni poskus."""
        shema = json.dumps(output_format.model_json_schema(), ensure_ascii=False)
        navodila = (_besedilo(system) + "\n\nOdgovori SAMO z enim JSON objektom po tej shemi, brez razlage in brez "
                    "oznak ```. Vsa polja so obvezna; kjer podatka ni, uporabi null ali prazen seznam, če shema to dovoli.\n" + shema)
        skupaj, napaka = {k: 0 for k in KLJUCI}, ""
        for _ in range(2):
            s = messages + ([{"role": "user", "content": "Prejšnji odgovor ni ustrezal shemi: " + napaka}] if napaka else [])
            odg = self._klic(system=navodila, messages=s, **kw)
            for k in KLJUCI:
                skupaj[k] += getattr(odg.usage, k)
            odg.usage = NS(**skupaj, server_tool_use=None)
            odg.parsed_output = None
            if odg.stop_reason != "end_turn":
                return odg
            try:
                odg.parsed_output = output_format.model_validate_json(_json(odg.content[0].text))
                return odg
            except ValidationError as e:
                napaka = str(e)[:1500]
        return odg
