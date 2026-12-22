// Gumb »Izkop« prestavi v desno skupino gumbov (desno, nad gumbom »Pregled projekta« na sredini),
// kjer sta tudi »Gozdni vrt« in »Rastline in cene« (js/vrt-v-prizoru.js). Tako ne stoji zgoraj za
// besedilom in se ne prekriva s ploščami na levi. Vstavi ga ogled.html; deluje tudi v model.html.
(() => {
  const skupina = () => {
    let g = document.getElementById("ngDesno");
    if (!g) {
      g = document.createElement("div"); g.id = "ngDesno";
      g.style.cssText = "position:fixed;right:0;bottom:calc(50% + 82px);z-index:2147483646;display:flex;flex-direction:column;gap:6px;align-items:flex-end;font:13px/1.35 system-ui,sans-serif";
      document.body.appendChild(g);
    }
    return g;
  };
  const najdi = () => document.getElementById("bDig") ||
    [...document.querySelectorAll("button")].find((b) => /^izkop$/i.test(b.textContent.trim()));
  const prestavi = () => {
    const b = najdi();
    if (!b || b.dataset.ngDesno) return !!b;
    b.dataset.ngDesno = "1";
    const st = document.createElement("style");
    st.textContent = `button[data-ng-desno="1"]{position:static!important;order:3;transform:none!important;margin:0!important;width:auto!important;height:auto!important;min-height:36px!important;padding:0 14px 0 12px!important;border:0!important;border-radius:999px 0 0 999px!important;background:#6b4f3f!important;color:#fff!important;font:600 13px system-ui,sans-serif!important;cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.3)!important}
button[data-ng-desno="1"][aria-pressed=true]{background:#b35234!important}`;
    document.head.appendChild(st);
    skupina().appendChild(b);
    return true;
  };
  const zacni = () => {
    if (prestavi()) return;
    const mo = new MutationObserver(() => { if (prestavi()) mo.disconnect(); });
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 20000);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", zacni); else zacni();
})();
