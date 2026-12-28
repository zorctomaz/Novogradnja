"""Preverba 3D modela po gradnji: model odpre v Chromu ali Edgeu brez okna, preverba.js pa v njem poišče okna na zaprti
strehi, frčade brez prostora, stebre in dele v zraku, prevelike previse, garažo brez dovoza ter vrata v prazno in naredi posnetke zaslona.

Ročni zagon:  python lokalno/preverba.py model.html [mapa za slike]
"""

from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

CAS_S = 150
SKRIPTA = Path(__file__).with_name("preverba.js")

# napake zbira že od začetka strani; sicer bi se stran z napako v skripti le tiho ustavila
ZACETEK = """<script>(()=>{let poslano=false; window.__ngIzid=(d)=>{if(poslano) return; poslano=true; fetch('/izid',{method:'POST',body:JSON.stringify(d)});};
addEventListener('error',(e)=>{if(e.message) window.__ngIzid({napake:['Stran se ne zažene: '+e.message+(e.lineno?' (vrstica '+e.lineno+')':'')],slike:[],frcade:0}); else if(e.target&&e.target.tagName==='SCRIPT') window.__ngIzid({neizvedeno:'knjižnice Three.js ni bilo mogoče naložiti'});},true);
addEventListener('unhandledrejection',(e)=>console.warn(e.reason));})();</script>"""


@dataclass
class Izid:
    napake: list[str] = field(default_factory=list)
    slike: dict[str, bytes] = field(default_factory=dict)  # ime → JPEG
    frcade: int = 0
    tloris: dict | None = None  # obris objekta v prizoru {x, z, lx, lz, rot}; iz njega koda poišče dovoz
    neizvedeno: str = ""  # razlog, če preverbe ni bilo mogoče narediti


def najdi_brskalnik() -> str | None:
    if os.environ.get("ZGRADIMO_BRSKALNIK"):
        return os.environ["ZGRADIMO_BRSKALNIK"]
    for koren in filter(None, (os.environ.get(k) for k in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"))):
        for p in ("Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"):
            if (Path(koren) / p).is_file():
                return str(Path(koren) / p)
    mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    return next(filter(None, map(shutil.which, ("google-chrome", "chromium", "chromium-browser", "msedge"))),
                mac if Path(mac).is_file() else None)


def okolica(html: str) -> dict:
    """Ceste iz terena, ki je vstavljen v stran; {} če ga ni mogoče prebrati."""
    m = re.search(r"\b(?:TEREN|D0)\s*=\s*(?=\{)", html)
    try:
        T = json.JSONDecoder().raw_decode(html, m.end())[0] if m else {}
    except ValueError:
        return {}
    return {"roads": T.get("roads") or []} if T else {}


def pripravi(html: str) -> str:
    zacetek = ZACETEK + f"<script>window.__okolica={json.dumps(okolica(html))};</script>"
    i = html.lower().find("<head>")
    html = html[:i + 6] + zacetek + html[i + 6:] if i >= 0 else zacetek + html
    # pred skripto strani, da prestreže že prvi izris; importmap mora biti pred vsakim modulom
    return html.replace('<script type="module">', '<script type="module" src="/preverba.js"></script>\n<script type="module">', 1)


def preveri(html: str, cas_s: float = CAS_S) -> Izid:
    exe = najdi_brskalnik()
    if not exe:
        return Izid(neizvedeno="na računalniku ni brskalnika Chrome ali Edge")
    stran, dobljeno, prispelo = pripravi(html).encode(), {}, threading.Event()

    class Streznik(BaseHTTPRequestHandler):
        def _vrni(self, koda, vsebina=b"", mime="text/plain"):
            self.send_response(koda)
            self.send_header("Content-Type", mime + "; charset=utf-8")
            self.send_header("Content-Length", str(len(vsebina)))
            self.end_headers()
            self.wfile.write(vsebina)

        def do_GET(self):
            if self.path == "/preverba.js":
                self._vrni(200, SKRIPTA.read_bytes(), "text/javascript")
            elif self.path == "/":
                self._vrni(200, stran, "text/html")
            else:
                self._vrni(404)

        def do_POST(self):
            telo = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            self._vrni(204)
            try:
                dobljeno.update(json.loads(telo))
            except ValueError:
                dobljeno["neizvedeno"] = "izida ni bilo mogoče prebrati"
            prispelo.set()

        def log_message(self, *_):
            pass

    s = ThreadingHTTPServer(("127.0.0.1", 0), Streznik)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    try:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as mapa:
            ukaz = [exe, "--headless=new", f"--user-data-dir={mapa}", "--no-first-run", "--no-default-browser-check", "--mute-audio",
                    "--enable-unsafe-swiftshader", "--window-size=1280,800", *os.environ.get("ZGRADIMO_BRSKALNIK_MOZNOSTI", "").split(),
                    f"http://127.0.0.1:{s.server_address[1]}/"]
            p = subprocess.Popen(ukaz, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                if not prispelo.wait(cas_s):
                    return Izid(neizvedeno=f"model se v {cas_s:.0f} s ni izrisal")
            finally:
                p.terminate()
                try:
                    p.wait(10)
                except subprocess.TimeoutExpired:
                    p.kill()
    except OSError as e:
        return Izid(neizvedeno=f"brskalnika ni bilo mogoče zagnati ({e})")
    finally:
        s.shutdown()
        s.server_close()
    if dobljeno.get("neizvedeno"):
        return Izid(neizvedeno=str(dobljeno["neizvedeno"])[:400])
    return Izid(napake=[str(x) for x in dobljeno.get("napake") or []], frcade=int(dobljeno.get("frcade") or 0), tloris=dobljeno.get("tloris"),
                slike={x["ime"]: base64.b64decode(x["jpg"]) for x in dobljeno.get("slike") or []})


def shrani_slike(izid: Izid, mapa: Path) -> list[Path]:
    mapa.mkdir(parents=True, exist_ok=True)
    poti = []
    for ime, b in izid.slike.items():
        (mapa / f"{ime}.jpg").write_bytes(b)
        poti.append(mapa / f"{ime}.jpg")
    return poti


if __name__ == "__main__":
    r = preveri(Path(sys.argv[1]).read_text(encoding="utf-8"))
    print("NI IZVEDENO: " + r.neizvedeno if r.neizvedeno else "\n".join(r.napake) or f"V REDU (frčad: {r.frcade})")
    if len(sys.argv) > 2:
        print(*shrani_slike(r, Path(sys.argv[2])), sep="\n")
    sys.exit(2 if r.neizvedeno else 1 if r.napake else 0)
