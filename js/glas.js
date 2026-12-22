// Govor v besedilo (slovenščina): skupni gumb »Govori« za moj.html (želje) in ogled.html (popravki).
// Gumb ima v sebi <span> z napisom; stanje je element za kratka sporočila.
(() => {
  // obBesedilu(besedilo) dobi končan stavek, obStanju(true|false) začetek in konec poslušanja; vrne { ustavi } ali null, če brskalnik govora ne podpira
  function mikrofon(b, stanje, { navodilo, niPodpore, obBesedilu, obStanju = () => {} }) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { b.disabled = true; stanje.textContent = "Ta brskalnik ne podpira prepoznave govora. " + niPodpore; return null; }
    let r = null;
    b.addEventListener("click", () => {
      if (r) { r.stop(); return; }
      r = new SR(); r.lang = "sl-SI"; r.interimResults = true; r.continuous = false;
      b.setAttribute("aria-pressed", "true"); b.querySelector("span").textContent = "Poslušam …"; stanje.textContent = navodilo; obStanju(true);
      r.onresult = (e) => { const t = [...e.results].map((x) => x[0].transcript).join(" "); stanje.textContent = "»" + t + "«"; if (e.results[e.results.length - 1].isFinal) obBesedilu(t); };
      r.onerror = (e) => { stanje.textContent = e.error === "not-allowed" ? "Dovolite dostop do mikrofona v brskalniku." : "Govora ni bilo mogoče prepoznati. Poskusite znova."; };
      r.onend = () => { r = null; b.setAttribute("aria-pressed", "false"); b.querySelector("span").textContent = "Govori"; obStanju(false); };
      r.start();
    });
    return { ustavi: () => { if (r) r.stop(); } };
  }
  window.NGGlas = { mikrofon };
})();
