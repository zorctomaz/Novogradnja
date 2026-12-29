// Konfigurator na telefonu (ogled.html): 3D pogled čez cel zaslon. Vrstica z orodji postane izvlečni meni na levi
// (gumb zgoraj levo), »Posodobi« okrogel gumb spodaj levo. Kontrole modela (pogled, etaže, sonce, rast vrta …)
// v modelu samem zloži js/model-telefon.js; ta stran mu pove, ali je zaslon telefonski in kolikšni so varni robovi.
// Sporočila: model → { ng: telefonPripravljen | telefon, zaseden }, sem → { ng: telefonNacin, da, rob }.
(() => {
  const TELEFON = "(max-width:700px),(max-height:500px) and (pointer:coarse)";
  const CSS = `
  #teMeni,#teZastor,#teCel{display:none}
  .tel #model,.tel #prazno,.tel #sporocilo{top:0}
  .tel #model{height:100%}
  .tel #teMeni{display:grid;place-items:center;position:fixed;left:max(12px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));width:48px;height:48px;padding:0;border:0;border-radius:50%;background:rgba(255,250,241,.94);color:#4a2f22;box-shadow:0 2px 12px rgba(74,47,34,.35);z-index:2147483640;cursor:pointer}
  .tel #teMeni:focus-visible{outline:3px solid #4a2f22;outline-offset:2px}
  .tel #teZastor.on{display:block;position:fixed;inset:0;z-index:2147483646;background:rgba(74,47,34,.35)}
  .tel #orVrstica{inset:0 auto 0 0;width:min(270px,80vw);height:auto;flex-direction:column;align-items:stretch;gap:6px;overflow:hidden auto;overscroll-behavior:contain;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));border:0;box-shadow:8px 0 30px rgba(74,47,34,.25);transform:translateX(-105%);visibility:hidden;transition:transform .2s ease,visibility .2s}
  .tel #orVrstica.on{transform:none;visibility:visible}
  .tel #orVrstica a,.tel #orVrstica button{min-height:44px;font-size:15px}
  .tel .orSk{flex-direction:column;gap:6px;padding:0;border:0;border-radius:0;background:none}
  .tel .orSk b{display:block;margin:8px 4px 0;color:#6b4f3f;font:600 13px system-ui,sans-serif}
  .tel #orVrstica .orSk button{padding:0 14px;background:#fffaf1}
  .tel #orVrstica .orSk button:disabled{background:transparent}
  .tel #orProjekt{display:contents}
  .tel #teCel:not([hidden]){display:inline-flex}
  .tel #orIme{position:fixed;top:max(12px,env(safe-area-inset-top));left:calc(max(12px,env(safe-area-inset-left)) + 58px);right:max(12px,env(safe-area-inset-right));z-index:2147483640;pointer-events:none}
  .tel #orIme label{display:none}
  .tel #orIme input{pointer-events:auto;height:48px;width:auto;max-width:min(280px,100%);min-width:0;font-size:16px;background:rgba(255,250,241,.94);box-shadow:0 2px 12px rgba(74,47,34,.35)}
  .tel #orImeNapaka{right:auto;left:12px;top:calc(max(12px,env(safe-area-inset-top)) + 54px)}
  .tel.teZaseden:has(#model) #orIme{display:none}
  .tel #orPas,.tel #pgPas{top:0;padding-top:env(safe-area-inset-top)}
  .tel #pgPas{padding:max(16px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) 28px 18px}
  .tel #orPas header button,.tel #pgZapri{min-height:44px}
  .tel #ppGumb{display:flex;justify-content:center;line-height:0;left:max(12px,env(safe-area-inset-left));top:auto;bottom:max(12px,env(safe-area-inset-bottom));transform:none;width:52px;height:52px;min-height:0;padding:0;gap:0;border-width:2px;font-size:0}
  .tel #ppOkno{top:max(8px,env(safe-area-inset-top));transform:none;max-height:calc(100dvh - 16px)}
  .tel.teZaseden:has(#model) #ppGumb,.tel.teZaseden:has(#model) #teMeni{display:none}
  @media(prefers-reduced-motion:reduce){.tel #orVrstica{transition:none}}`;

  // vrstica: element z gumbi orodij (js/orodja3d.js), v katerem so že vsi gumbi; desno: povezava na projekte,
  // na telefonu prva v meniju, sicer na desnem robu vrstice; ime: polje z imenom projekta, na telefonu vedno
  // vidno zgoraj ob gumbu za meni, sicer ob povezavi
  function pripravi(vrstica, desno, ime) {
    const mestoImena = document.createComment("ime"); ime.before(mestoImena);
    const koren = document.documentElement, mq = matchMedia(TELEFON);
    const nov = (oznaka, lastnosti) => Object.assign(document.createElement(oznaka), lastnosti);
    document.head.append(nov("style", { textContent: CSS }));
    const meni = nov("button", { id: "teMeni", type: "button", title: "Meni projekta" });
    meni.setAttribute("aria-label", "Meni projekta"); meni.setAttribute("aria-controls", "orVrstica");
    meni.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    const zastor = nov("div", { id: "teZastor" });
    // cel zaslon skrije še vrstici brskalnika; iPhone tega ne podpira, tam gumba ni
    const cel = nov("button", { id: "teCel", type: "button", textContent: "Cel zaslon", hidden: !document.fullscreenEnabled });
    document.body.append(meni, zastor);
    vrstica.append(cel);

    const odpri = (da) => {
      vrstica.classList.toggle("on", da); zastor.classList.toggle("on", da); meni.setAttribute("aria-expanded", String(da));
      if (da) vrstica.querySelector("a,button").focus();
    };
    odpri(false);
    const zapri = () => { if (vrstica.classList.contains("on")) { odpri(false); meni.focus(); } };
    meni.addEventListener("click", () => odpri(true));
    zastor.addEventListener("click", zapri);
    addEventListener("keydown", (e) => { if (e.key === "Escape") zapri(); });
    vrstica.addEventListener("click", (e) => { if (e.target.closest("button")) odpri(false); });
    cel.addEventListener("click", () => { (document.fullscreenElement ? document.exitFullscreen() : koren.requestFullscreen()).catch(() => {}); });
    document.addEventListener("fullscreenchange", () => { cel.textContent = document.fullscreenElement ? "Zapri cel zaslon" : "Cel zaslon"; });

    // okvir z modelom varnih robov naprave ne pozna, zato jih izmerimo tukaj
    const merilo = nov("div");
    merilo.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.body.append(merilo);
    // zgornji rob je pod imenom projekta, da ga gumbi modela ne prekrijejo
    const sporoci = () => {
      const f = document.getElementById("model"), s = getComputedStyle(merilo);
      if (f) f.contentWindow.postMessage({ ng: "telefonNacin", da: mq.matches, rob: [Math.max(12, parseFloat(s.paddingTop) || 0) + 54 + "px", s.paddingRight, s.paddingBottom, s.paddingLeft] }, "*");
    };
    const nacin = () => { koren.classList.toggle("tel", mq.matches); if (mq.matches) { vrstica.prepend(desno); document.body.append(ime); } else { vrstica.append(desno); mestoImena.after(ime); } if (!mq.matches) odpri(false); sporoci(); };
    mq.addEventListener("change", nacin);
    addEventListener("resize", sporoci);
    addEventListener("message", (e) => {
      const f = document.getElementById("model"), d = e.data;
      if (!f || e.source !== f.contentWindow || !d) return;
      if (d.ng === "telefonPripravljen") { koren.classList.remove("teZaseden"); sporoci(); }
      else if (d.ng === "telefon") koren.classList.toggle("teZaseden", d.zaseden === true);
    });
    nacin();
  }
  window.NGTelefon = { pripravi };
})();
