"""Iz model.html (zidanica 861) naredi primer strani za vrsto »zgradi«: brez vgrajenega terena in z
gradniki oblik (app/zgradi/gradniki.js: strehe, poševni vrhovi sten, lamele, ravnine), ki jih model.html nima.

Zagon iz korena repozitorija:  python3 streznik/orodja/primer_zgradi.py
Ponovi ob vsaki večji spremembi model.html ali gradniki.js, da Claude dobi najnovejši vzorec.
"""
import re
from pathlib import Path

koren = Path(__file__).resolve().parents[2]
zgradi = koren / "streznik/app/zgradi"

STREHA = """// STREHA in zatrepa: gradnika streha() in stenaPod(); oblika je le zgled, izberi svojo
const S=streha(gR,{x0:-hx,x1:hx,z0:-hz,z1:hz,tip:'dvokapna',os:'z',nk:B.pitch,kap:B.kap,ovS:B.ovS,ovG:B.ovG,m:[mTile,mPine,mFrame]});
for(const sz of [-1,1]){const z=sz*(hz-te/2); stenaPod(gR,'x',z,-hx,hx,B.kap,a=>S.visina(a,z),te,[],mLarch,mPine,sz,[0]);}
function setRoof(k){for(const p of roofPanels) p.material[0]=k=='tile'?mTile:mShingle;}

"""


def sestavi(s: str, gradniki: str) -> str:
    def zamenjaj(vzorec: str, novo: str, besedilo: str) -> str:
        besedilo, n = re.subn(vzorec, lambda _: novo, besedilo, count=1, flags=re.S)
        if n != 1:
            raise SystemExit(f"V model.html ni dela {vzorec!r}.")
        return besedilo

    # deli spletnega mesta (prijava, meni, vrt v prizoru), ki v samostojno stran ne sodijo
    s = zamenjaj(r"<style>\.np-cta[^\n]*\n", "", s)
    s = zamenjaj(r'<div class="np-cta">[^\n]*?</div>(?=\s*</header>)', "", s)
    s = re.sub(r'<script[^>]* src="js/[^>]*></script>\n?', "", s)
    s = zamenjaj(r'<script type="module">\s*// primer gozdnega vrta.*?</script>\n?', "", s)
    s = zamenjaj(r"const D0=\{[^\n]*?\};\n", "const D0=null; // teren vzorca 861 (v primeru izpuščen)\n", s)
    s = zamenjaj(r"// KLET \(zidana\)", gradniki.rstrip() + "\n\n// KLET (zidana)", s)
    return zamenjaj(r"// STREHA — .*?(?=// napisi prostorov)", STREHA, s)


if __name__ == "__main__":
    html = sestavi((koren / "model.html").read_text(encoding="utf-8"), (zgradi / "gradniki.js").read_text(encoding="utf-8"))
    (zgradi / "primer.html").write_text(html, encoding="utf-8")
    print("primer.html:", len(html.encode()), "B")
