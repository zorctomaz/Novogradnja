// 3D model na telefonu: platno čez cel okvir, vse kontrole strani pa v spodnjem listu z zavihki (Pogled, Etaža,
// Prikaz, Sonce, Rast vrta, Vrt, Podatki …), ki ga odpre gumb spodaj desno. Kaže se en zavihek naenkrat, da
// model ostane viden tudi med nastavljanjem. Elemente strani samo prestavimo, zato njihova koda deluje naprej;
// ko zaslon ni več telefonski, se vrnejo na svoje mesto. Vstavi ga ogled.html (js/telefon.js pove, kdaj je telefon).
// Strani piše Claude po vzorcu primer.html oziroma predloga.html, zato noben element ni obvezen.
(() => {
  const CSS = `
  #ngList,#ngGumb,#ngVrh{display:none}
  .ngTel{--t:12px;--r:12px;--b:12px;--l:12px}
  .ngTel #ngGumb{display:grid;place-items:center;position:fixed;right:var(--r);bottom:var(--b);width:52px;height:52px;min-height:0;padding:0;border:2px solid #fff;border-radius:50%;background:#4a2f22;color:#fff;box-shadow:0 3px 14px rgba(0,0,0,.4);z-index:2147483645;cursor:pointer}
  .ngTel.ngOdprt #ngGumb{display:none}
  .ngTel #ngVrh{display:flex;flex-wrap:wrap;gap:8px;position:fixed;top:var(--t);left:calc(var(--l) + 60px);right:var(--r);z-index:2147483644;pointer-events:none}
  .ngTel #ngVrh button{pointer-events:auto;min-height:44px;padding:0 16px;border:0;border-radius:999px;background:#4a2f22;color:#fff;font:600 14px system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.35);cursor:pointer}
  .ngTel #ngVrh #ngPozor{background:#a3271a}
  .ngTel #ngVrh [hidden]{display:none}
  .ngTel.ngOdprt #ngList{display:flex;flex-direction:column;position:fixed;left:0;right:0;bottom:0;max-height:50%;z-index:2147483647;box-sizing:border-box;padding:6px var(--r) var(--b) var(--l);background:rgba(255,250,241,.96);color:#4a2f22;border-radius:16px 16px 0 0;box-shadow:0 -6px 24px rgba(74,47,34,.3);font:14px/1.45 system-ui,sans-serif}
  @media(orientation:landscape){.ngTel.ngOdprt #ngList{left:auto;width:min(400px,60vw);max-height:100%;padding-left:12px;border-radius:16px 0 0 0}}
  #ngGlava{display:flex;gap:6px;align-items:center;flex:none}
  #ngZav{display:flex;gap:4px;flex:1;min-width:0;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}
  #ngZav::-webkit-scrollbar{display:none}
  .ngTel #ngGlava button{flex:none;min-height:44px;padding:0 12px;border:0;border-bottom:3px solid transparent;border-radius:0;background:none;color:#6b4f3f;font:600 14px system-ui,sans-serif;white-space:nowrap;cursor:pointer}
  .ngTel #ngZav button[aria-selected=true]{color:#96412a;border-bottom-color:#b35234}
  .ngTel #ngGlava #ngZapri{width:44px;padding:0;font-size:20px;color:#4a2f22}
  #ngTelo{display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain;padding:10px 0 2px;min-height:0}
  #ngTelo>*{flex:none}
  .ngTel #ngTelo .ngVrtPodatki{order:1}
  .ngTel #ngTelo#ngTelo#ngTelo .ngSkrit{display:none!important}
  .ngTel #ngTelo #bar{display:block;padding:0;border:0;background:none;overflow:visible;-webkit-mask-image:none;mask-image:none}
  .ngTel #ngTelo #bar>*{display:flex;flex-wrap:wrap;gap:8px;align-items:center;width:100%;padding:0;margin:0;border:0}
  .ngTel #ngTelo #bar>*+*{margin-top:8px}
  .ngTel #ngTelo .ngIme{display:none}
  .ngTel #ngTelo button,.ngTel #ngTelo select{min-height:44px}
  .ngTel #ngTelo input[type=range]{flex:1 1 140px;min-width:0;height:44px}
  .ngTel #ngTelo #info,.ngTel #ngTelo #side,.ngTel #ngTelo #legend,.ngTel #ngTelo>header,.ngTel #ngTelo .ngOznaka{display:block!important;position:static!important;width:auto!important;max-width:none!important;max-height:none!important;margin:0 0 8px!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;color:inherit!important;backdrop-filter:none!important;overflow:visible!important}
  .ngTel #ngTelo>header h1{font-size:17px}
  .ngTel #ngTelo #ngDesno{position:static!important;display:flex!important;flex-flow:row wrap!important;gap:8px!important;align-items:center!important}
  .ngTel #ngTelo #ngDesno button{min-height:44px!important;border-radius:999px!important;padding:0 16px!important;box-shadow:none!important}
  .ngTel .ngKartica{position:fixed!important;top:auto!important;left:var(--l)!important;right:var(--r)!important;bottom:calc(var(--b) + 64px)!important;max-width:380px!important;max-height:45%!important;overflow:auto!important;display:none!important}
  .ngTel .ngKartica.ngVidna{display:flex!important;flex-flow:row nowrap!important;align-items:flex-start!important}
  .ngTel .ngKartica>:not([role=status]):not(.ngKZapri){display:none!important}
  .ngTel .ngKartica>[role=status]{flex:1}
  .ngKZapri{display:none}
  .ngTel .ngKartica .ngKZapri{display:block;order:9;flex:none;width:44px;height:44px;min-height:0;padding:0;border:0;border-radius:50%;background:#4a2f22;color:#fff;font:600 18px system-ui,sans-serif;cursor:pointer}
  .ngTel #ngTelo .ngVrtPodatki{position:static!important;max-width:none!important;max-height:none!important;align-items:stretch!important;margin-top:8px}
  .ngTel #ngTelo .ngVrtPodatki>*{width:auto!important;max-width:none!important}
  .ngTel #card{top:auto;left:var(--l);right:var(--r);width:auto;max-width:380px;bottom:calc(var(--b) + 64px);max-height:45%;overflow:auto}
  .ngTel #digBox,.ngTel #exp{top:auto;left:var(--l);right:var(--r);width:auto;max-width:380px;bottom:calc(var(--b) + 64px);max-height:calc(100% - var(--b) - 76px);overflow:auto;z-index:4}
  .ngTel main{display:block;position:relative}
  .ngTel main #stage{position:absolute;inset:0}
  .ngTel #stage #rooms{top:auto;left:var(--l);right:calc(var(--r) + 64px);bottom:var(--b);max-width:none;flex-direction:row;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}
  .ngTel #stage #rooms button{flex:none;min-height:48px;white-space:nowrap}
  .ngTel #joy{left:calc(var(--l) + 6px);bottom:calc(var(--b) + 64px)}
  .ngTel #walkHelp{top:calc(var(--t) + 54px);bottom:auto;font-size:12px}
  .ngTel .ngTrak{display:none!important}
  .ngTel .ngTrak.ngVidna{display:flex!important;align-items:center;gap:12px;position:fixed!important;inset:calc(var(--t) + 54px) var(--r) auto var(--l)!important;width:auto!important;max-width:480px!important;transform:none!important;z-index:2147483644!important;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,.3)}
  .ngTel .ngTrak button{flex:none}`;

  const $ = (id) => document.getElementById(id), koren = document.documentElement;
  const nov = (oznaka, id, lastnosti) => Object.assign(document.createElement(oznaka), { id }, lastnosti);
  const gumbi = (ime) => [...document.querySelectorAll("button")].find((b) => ime.test(b.textContent.trim()) && !b.closest("#ngVrh,#ngZav"));
  // načini, iz katerih mora biti izhod na dosegu tudi pri zaprtem listu: [id v vzorcu, napis gumba, izhod, zasede dno zaslona]
  const NACINI = [["bWalk", /^sprehod$/i, "Končaj sprehod", true], ["bIn", /^notranjost$/i, "Zapri notranjost", true], ["bDig", /^izkop$/i, "Zapri izkop", false]];
  const nacini = () => NACINI.map(([id, ime, izhod, dno]) => ({ gumb: $(id) || gumbi(ime), izhod, dno }));

  let list = null, telo = null, zav = null, gumb = null, vrh = null, izhod = null, pozor = null;
  let aktiven = "", deli = new Map(), dotik = -1e9, poslano = null;
  const nazaj = [];  // [element, oznaka mesta], da ga lahko vrnemo

  function ustvari() {
    document.head.append(nov("style", "ngTelSlog", { textContent: CSS }));
    list = nov("section", "ngList"); list.setAttribute("aria-label", "Pogled in prikaz");
    list.innerHTML = '<div id="ngGlava"><div id="ngZav" role="tablist"></div><button type="button" id="ngZapri" aria-label="Zapri">✕</button></div><div id="ngTelo" role="tabpanel"></div>';
    gumb = nov("button", "ngGumb", { type: "button", title: "Pogled in prikaz" });
    gumb.setAttribute("aria-label", "Pogled in prikaz"); gumb.setAttribute("aria-controls", "ngList");
    gumb.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>';
    vrh = nov("div", "ngVrh");
    pozor = nov("button", "ngPozor", { type: "button", textContent: "⚠ Opozorilo", hidden: true });
    izhod = nov("button", "ngIzhod", { type: "button", hidden: true });
    vrh.append(izhod, pozor);
    document.body.append(gumb, vrh, list);
    telo = $("ngTelo"); zav = $("ngZav");
    gumb.addEventListener("click", () => odpri(true));
    $("ngZapri").addEventListener("click", () => odpri(false));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && jeOdprt()) odpri(false); });
    zav.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) izberi(b.textContent); });
    pozor.addEventListener("click", () => document.querySelectorAll(".ngTrak").forEach((t) => t.classList.toggle("ngVidna")));
    izhod.addEventListener("click", () => { const n = nacini().find(vklopljen); if (n) n.gumb.click(); });
    // izbira pogleda, sprehoda, izkopa ali izvoza pokaže rezultat čez cel zaslon; ostale nastavitve pustijo list odprt
    telo.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (aktiven === "Pogled" || b.id === "bExp" || nacini().some((n) => n.gumb === b)) odpri(false);
      zlozi();
    });
    addEventListener("pointerup", (e) => { if (e.target.tagName === "CANVAS") dotik = performance.now(); }, true);
    // gumbi vrta, izkop in drsnik rasti se na stran dodajo šele med nalaganjem modela
    new MutationObserver(kmalu).observe(document.body, { childList: true });
    new MutationObserver(stanje).observe(document.body, { subtree: true, attributeFilter: ["aria-pressed"] });
  }
  const vklopljen = (n) => n.gumb && n.gumb.getAttribute("aria-pressed") === "true";
  const jeTelefon = () => koren.classList.contains("ngTel"), jeOdprt = () => koren.classList.contains("ngOdprt");
  let caka = 0;
  const kmalu = () => { if (!caka && jeTelefon()) caka = setTimeout(() => { caka = 0; if (jeTelefon()) zberi(); }, 50); };

  function odpri(da) {
    koren.classList.toggle("ngOdprt", da);
    if (da) { zberi(); (zav.querySelector("[aria-selected=true]") || $("ngZapri")).focus(); } else gumb.focus({ preventScroll: true });
    kartica(false); stanje();
  }
  // zgornji gumb za izhod iz načina; konfigurator skrije svoja gumba, kadar je list odprt ali način zasede dno
  function stanje() {
    if (!jeTelefon()) return;
    const n = nacini().find(vklopljen);
    izhod.hidden = !n; if (n) izhod.textContent = n.izhod;
    const zaseden = jeOdprt() || !!(n && n.dno);
    if (zaseden !== poslano) { poslano = zaseden; parent.postMessage({ ng: "telefon", zaseden }, "*"); }
  }

  function prestavi(e, kam) {
    if (!e || kam.contains(e)) return;
    const mesto = document.createComment("ng"); e.replaceWith(mesto); nazaj.push([e, mesto]); kam.append(e);
  }
  // kartica gozdnega vrta (js/vrt-v-prizoru.js) nima id: otrok strani s podatki v [role=status]
  const vrtPodatki = () => document.querySelector(".ngVrtPodatki") || [...document.body.children].find((e) => e.tagName === "DIV" && !e.id && e.querySelector(":scope>[role=status]"));
  function kartica(da) {  // da: podatki dotaknjene rastline nad modelom, sicer v listu
    const k = vrtPodatki(); if (!k) return;
    if (!da) prestavi(k, telo); else if (k.parentNode !== document.body) document.body.append(k);
    k.classList.toggle("ngKartica", da); k.classList.toggle("ngVidna", da);
  }
  function pripraviKartico() {
    const k = vrtPodatki(); if (!k || k.classList.contains("ngVrtPodatki")) return;
    k.classList.add("ngVrtPodatki");
    const x = nov("button", "", { type: "button", className: "ngKZapri", textContent: "✕" });
    x.removeAttribute("id"); x.setAttribute("aria-label", "Zapri"); x.addEventListener("click", () => kartica(false)); k.append(x);
    new MutationObserver(() => { if (jeTelefon() && performance.now() - dotik < 300) { if (jeOdprt()) odpri(false); kartica(true); } })
      .observe(k.querySelector("[role=status]"), { childList: true });
    kartica(false);
  }

  const najmanjsi = (vzorec) => [...document.querySelectorAll("body *")].filter((e) => !/^(SCRIPT|STYLE)$/.test(e.tagName) && !e.closest("#ngList,#ngVrh,#info") && vzorec.test(e.textContent)).pop();
  // en zavihek na skupino kontrol; ime je napis skupine
  function imeSkupine(e) {
    if (e.tagName === "BUTTON") return e.textContent.trim();
    const s = e.firstElementChild;
    if (s && s.tagName === "SPAN") { s.classList.add("ngIme"); return s.textContent.trim(); }
    return (e.tagName === "LABEL" && e.firstChild.textContent.trim()) || "Prikaz";
  }
  function zberi() {
    pripraviKartico();
    const bar = $("bar"), desno = $("ngDesno"), info = $("info"), side = $("side");
    [document.querySelector("body>header"), bar, desno, side, info, $("legend")].forEach((e) => prestavi(e, telo));
    // napis o izdelavi (»Popravek: …«) med podatke, opozorilo o odstranjeni stavbi za gumb zgoraj
    const oz = $("ng-cena") || najmanjsi(/^\s*(Popravek|Izdelava strani|Zasnova): [^\n]{1,160}$/);
    if (oz) { oz.classList.add("ngOznaka"); prestavi(oz, telo); }
    if (!document.querySelector(".ngTrak")) {
      let t = najmanjsi(/^\s*(⚠\s*)?Opozorilo:/);
      while (t && !t.querySelector("button") && t.parentElement !== document.body && /^\s*(⚠\s*)?Opozorilo:/.test(t.parentElement.textContent)) t = t.parentElement;
      if (t && getComputedStyle(t).display !== "none" && !t.contains(document.querySelector("canvas"))) {
        t.classList.add("ngTrak"); pozor.hidden = false;
        t.addEventListener("click", (e) => { if (e.target.closest("button")) { t.classList.remove("ngVidna"); pozor.hidden = true; } });
      }
    }
    if (info && info.tagName === "DETAILS") info.open = true;

    deli = new Map();
    const dodaj = (ime, ...e) => { e = e.filter(Boolean); if (e.length) deli.set(ime, [...(deli.get(ime) || []), ...e]); };
    if (bar) for (const e of bar.children) {
      if (e.id === "bList" && side) { e.classList.add("ngSkrit"); dodaj("Rastline", side); }  // seznam je v listu, gumb zanj ni potreben
      else dodaj(imeSkupine(e), e);
    }
    const vDesno = desno ? [...desno.querySelectorAll("button")] : [], vrt = vrtPodatki();
    if (vDesno.length) dodaj(vDesno.length > 1 ? "Vrt in izkop" : vDesno[0].textContent.trim(), desno, vrt && telo.contains(vrt) ? vrt : null);
    dodaj("Podatki", document.querySelector("#ngTelo>header"), info, info && info.contains($("legend")) ? null : $("legend"), document.querySelector(".ngOznaka"));
    zlozi(); stanje();
  }
  function zlozi() {
    // skupina, ki jo stran sama skrije (rast ob izklopljenem vrtu), nima zavihka
    const imena = [...deli].filter(([, e]) => e.some((x) => x.style.display !== "none")).map(([ime]) => ime);
    if (!imena.includes(aktiven)) aktiven = imena[0] || "";
    if ([...zav.children].map((b) => b.textContent).join("|") !== imena.join("|"))
      zav.replaceChildren(...imena.map((ime) => { const b = document.createElement("button"); b.type = "button"; b.textContent = ime; b.setAttribute("role", "tab"); return b; }));
    for (const b of zav.children) b.setAttribute("aria-selected", String(b.textContent === aktiven));
    for (const [ime, e] of deli) for (const x of e) x.classList.toggle("ngSkrit", ime !== aktiven);
  }
  function izberi(ime) {
    aktiven = ime; zlozi(); telo.scrollTop = 0;
    const b = zav.querySelector("[aria-selected=true]"); if (b) b.scrollIntoView({ block: "nearest", inline: "center" });
  }

  function nacin(da) {
    if (da === jeTelefon()) return;
    if (da) { if (!list) ustvari(); koren.classList.add("ngTel"); poslano = null; zberi(); return; }
    kartica(false);
    koren.classList.remove("ngTel", "ngOdprt");
    document.querySelectorAll(".ngSkrit").forEach((e) => e.classList.remove("ngSkrit"));
    document.querySelectorAll(".ngTrak").forEach((e) => e.classList.remove("ngTrak", "ngVidna"));
    pozor.hidden = true;
    while (nazaj.length) { const [e, mesto] = nazaj.pop(); mesto.replaceWith(e); }
    const info = $("info"); if (info && info.tagName === "DETAILS") info.open = false;
    parent.postMessage({ ng: "telefon", zaseden: false }, "*");
  }
  addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== parent || !d || d.ng !== "telefonNacin") return;
    nacin(d.da === true);
    ["--t", "--r", "--b", "--l"].forEach((s, i) => { const v = parseFloat((d.rob || [])[i]) || 0; if (d.da) koren.style.setProperty(s, Math.max(12, v) + "px"); else koren.style.removeProperty(s); });
  });
  const javi = () => parent.postMessage({ ng: "telefonPripravljen" }, "*");
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", javi); else javi();
})();
