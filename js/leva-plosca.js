// Sporoči konfiguratorju (ogled.html), ali je v modelu odprta plošča na levi (»Parcela in objekt« ali kartica
// rastline), da se gumb »Posodobi« takrat skrije. Vstavi ga ogled.html; model teče v peskovniku,
// zato gre sporočilo prek postMessage in nosi samo da/ne.
(() => {
  const ZLOZLJIVE = "details", DRUGE = "#card";
  // prostor gumba: levi rob, sredina višine (gumb je visok 64 px, vrstica nad modelom ga zamakne za okoli 26 px)
  const prekriva = (e) => {
    const r = e.getBoundingClientRect(), y = innerHeight / 2;
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && r.left < 210 && r.right > 10 && r.top < y + 40 && r.bottom > y - 65;
  };
  const levo = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left < 210 && r.left + r.width / 2 < innerWidth * 0.6; };
  let zadnje = null, caka = 0;
  const preveri = () => {
    caka = 0;
    const da = [...document.querySelectorAll(ZLOZLJIVE)].some((e) => e.open && levo(e)) || [...document.querySelectorAll(DRUGE)].some(prekriva);
    if (da !== zadnje) { zadnje = da; parent.postMessage({ ng: "levaPlosca", odprta: da }, "*"); }
  };
  const kmalu = () => { if (!caka) caka = setTimeout(preveri, 30); };
  const zacni = () => {
    // ob odprtju zložena, da je gumb »Posodobi« najprej viden
    const info = document.getElementById("info");
    if (info && info.tagName === "DETAILS") info.open = false;
    document.addEventListener("toggle", kmalu, true);
    addEventListener("resize", kmalu);
    const ro = new ResizeObserver(kmalu);  // prikaz, skritje in sprememba velikosti
    document.querySelectorAll(DRUGE).forEach((e) => ro.observe(e));
    document.querySelectorAll(ZLOZLJIVE).forEach((e) => ro.observe(e));
    preveri();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", zacni); else zacni();
})();
