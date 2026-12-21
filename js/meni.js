// Skupni meni na vseh straneh: povezava »Prijava« se preimenuje v »Moj projekt«,
// ko je obiskovalec že prijavljen (seja Supabase v localStorage; brez nalaganja knjižnice).
(function () {
  let prijavljen = false;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (/^sb-.+-auth-token$/.test(k) && localStorage.getItem(k)) { prijavljen = true; break; }
    }
  } catch (e) { /* zasebni način brez localStorage */ }
  if (!prijavljen) return;
  document.querySelectorAll("[data-prijava]").forEach((a) => { a.textContent = "Moj projekt"; });
})();
