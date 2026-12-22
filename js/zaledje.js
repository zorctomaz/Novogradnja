// Zaledje strani: plačilo, aktivacijska koda, prijava in projekti.
// Dva načina z enakim vmesnikom:
//   - "supabase": pravi strežnik (nastavitve v js/nastavitve.js)
//   - "demo":     vse v brskalniku (localStorage), za predstavitev toka
(function () {
  const N = window.NG_NASTAVITVE || {};
  const SB_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";

  const IZDELKI = [
    { id: "paket", naziv: "Paket: projekt na eni parceli", cena_centi: 2999,
      funkcije: ["parcela", "opn", "model3d", "izkop", "sadovnjak", "iskalnik", "izvoz", "vodnik", "plosca", "glas"] },
    { id: "sadovnjak", naziv: "Zasaditev: gozdni sadovnjak", cena_centi: 2000, funkcije: ["parcela", "sadovnjak"] },
    { id: "iskalnik", naziv: "Iskalnik parcel", cena_centi: 1000, funkcije: ["iskalnik"] },
  ];

  const evri = (c) => (c / 100).toLocaleString("sl-SI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const normKoda = (k) => { const n = String(k || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return n.startsWith("NG") ? n : "NG" + n; };

  class Napaka extends Error {}
  // starejše napake obdelav (pred razumljivimi sporočili strežnika) prevede v besedilo za stranko
  const ZACASNO = "To je začasna težava zunanjega strežnika, ne vaših podatkov. Poskusite znova čez nekaj minut.";
  function razloziNapako(t) {
    const m = /^Napaka pri obdelavi \((\w+)\)\.?$/.exec(t || "");
    if (!m) return t;
    if (/^(Connect|Read|Write|Pool|Remote|Network)\w*(Error|Timeout)$|^(ConnectTimeout|ReadTimeout|APIConnectionError|APITimeoutError)$/.test(m[1]))
      return `Povezava do zunanjega vira (državni strežnik GURS/PIS ali Claude API) ni uspela (${m[1]}). ${ZACASNO}`;
    if (/^(RateLimitError|OverloadedError|InternalServerError)$/.test(m[1]))
      return `Claude API je bil preobremenjen (${m[1]}). ${ZACASNO}`;
    return `Nepričakovana napaka na strežniku (${m[1]}). Poskusite znova; če se ponovi, nam pišite na novogradnja@fotra.net.`;
  }

  // ------------------------------------------------------------------ Supabase
  function nalozi(src) {
    return new Promise((ok, ne) => {
      const s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = () => ne(new Napaka("Povezave s strežnikom ni bilo mogoče vzpostaviti."));
      document.head.append(s);
    });
  }

  function supabaseZaledje() {
    let sb;
    const pripravi = (async () => {
      if (!window.supabase) await nalozi(SB_JS);
      sb = window.supabase.createClient(N.supabaseUrl, N.supabaseKljuc, {
        auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
      });
      return sb;
    })();
    const c = async () => sb || pripravi;

    async function funkcija(ime, telo) {
      const r = await fetch(`${N.supabaseUrl.replace(/\/$/, "")}/functions/v1/${ime}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: N.supabaseKljuc },
        body: JSON.stringify(telo),
      }).catch(() => { throw new Napaka("Strežnik se ne odziva. Preverite povezavo in poskusite znova."); });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Napaka(d.napaka || "Prišlo je do napake. Poskusite znova.");
      return d;
    }
    const prevod = (e) => {
      const m = (e && e.message) || "";
      if (/token has expired|invalid/i.test(m) && /otp|token/i.test(m)) return "Koda za prijavo ni pravilna ali je potekla.";
      if (/rate limit|security purposes/i.test(m)) return "Preveč zahtev. Počakajte minuto in poskusite znova.";
      return m || "Prišlo je do napake.";
    };
    const uporabnikIz = (u) => u && { id: u.id, email: u.email, ponudnik: (u.app_metadata && u.app_metadata.provider) || "email" };

    return {
      nacin: "supabase",
      evri, IZDELKI,
      async izdelki() {
        const { data, error } = await (await c()).from("izdelki").select("id,naziv,cena_centi,funkcije").order("cena_centi", { ascending: false });
        return error || !data ? IZDELKI : data;
      },
      naroci: (o) => funkcija("naroci", { izdelek: o.izdelek, email: o.email, soglasje_pogoji: !!o.pogoji, soglasje_odstop: !!o.odstop }),
      placajSimulacija: (narocilo) => funkcija("placaj-simulacija", { narocilo }),
      posljiKodoZnova: (email) => funkcija("poslji-kodo", { email }),
      async uporabnik() {
        const { data } = await (await c()).auth.getSession();
        return uporabnikIz(data.session && data.session.user);
      },
      async obSpremembi(cb) {
        (await c()).auth.onAuthStateChange((_d, s) => setTimeout(() => cb(uporabnikIz(s && s.user)), 0));
      },
      async prijavaPonudnik(ponudnik, nazaj) {
        const { error } = await (await c()).auth.signInWithOAuth({ provider: ponudnik, options: { redirectTo: nazaj } });
        if (error) throw new Napaka(prevod(error));
      },
      async posljiPrijavnoKodo(email) {
        const { error } = await (await c()).auth.signInWithOtp({
          email,
          // e-mail vsebuje kodo (lastna predloga) ali povezavo (privzeta predloga Supabase); oboje deluje
          options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname },
        });
        if (error) throw new Napaka(prevod(error));
      },
      async potrdiPrijavnoKodo(email, koda) {
        const { error } = await (await c()).auth.verifyOtp({ email, token: String(koda).replace(/\D/g, ""), type: "email" });
        if (error) throw new Napaka(prevod(error));
      },
      async odjava() { await (await c()).auth.signOut(); },
      async aktivirajKodo(koda) {
        const { data, error } = await (await c()).rpc("aktiviraj_kodo", { koda });
        if (error) throw new Napaka(prevod(error));
        if (!data || !data.id) throw new Napaka("Koda ni pravilna, je že porabljena ali je potekla.");
        return data;
      },
      // odklene vsa plačana, še neporabljena naročila na e-mail prijavljenega uporabnika (brez vnosa kode)
      async aktivirajNakupe() {
        const { data, error } = await (await c()).rpc("aktiviraj_moje_nakupe");
        if (error) return [];  // funkcija še ni nameščena ali e-mail ni potrjen: ostane vnos kode
        return Array.isArray(data) ? data.filter((p) => p && p.id) : [];
      },
      async projekti() {
        const { data, error } = await (await c()).from("projekti").select("*").order("ustvarjeno", { ascending: false });
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // nov prazen projekt brez naročila; null = račun ga mora najprej naročiti
      async novProjekt() {
        const { data, error } = await (await c()).rpc("ustvari_projekt");
        if (error) throw new Napaka(prevod(error));
        return data && data.id ? data : null;
      },
      async shraniProjekt(id, sprememba) {
        const { data, error } = await (await c()).from("projekti").update(sprememba).eq("id", id).select().single();
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // opravilo na strežniku za obdelavo parcel (npr. "opn"); počaka na rezultat
      async opravilo(projektId, vrsta, vhod, obNapredku) {
        const url = (N.streznikUrl || "").replace(/\/$/, "");
        if (!url) throw new Napaka("Strežnik za obdelavo še ni povezan. Poskusite kasneje.");
        const { data } = await (await c()).auth.getSession();
        const zeton = data.session && data.session.access_token;
        if (!zeton) throw new Napaka("Prijava je potekla. Prijavite se znova.");
        const klic = async (pot, moznosti = {}) => {
          const r = await fetch(url + pot, { ...moznosti, headers: { "Content-Type": "application/json", Authorization: `Bearer ${zeton}` } })
            .catch(() => { throw new Napaka("Strežnik se ne odziva. Poskusite znova."); });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) throw new Napaka(d.napaka || "Prišlo je do napake na strežniku.");
          return d;
        };
        const { id } = await klic("/opravila", { method: "POST", body: JSON.stringify({ projekt_id: projektId, vrsta, vhod }) });
        for (let i = 0; i < 270; i++) {
          await new Promise((ok) => setTimeout(ok, i < 10 ? 2000 : 4000));
          const o = await klic(`/opravila/${id}`);
          if (obNapredku) obNapredku(o.stanje);
          if (o.stanje === "koncano") return Object.assign({}, o.rezultat, { _id: o.id, _datoteke: o.datoteke || [] });
          if (o.stanje === "napaka") throw new Napaka(razloziNapako(o.napaka) || "Obdelava ni uspela.");
        }
        throw new Napaka("Obdelava traja predolgo. Poskusite znova kasneje.");
      },
      // ali sme ta račun sprožiti generiranje (seznam public.dovoljeni_generatorji); ob napaki »ne«
      async smemGenerirati() {
        const { data, error } = await (await c()).rpc("smem_generirati");
        return !error && data === true;
      },
      // gradnja na uporabnikovem računalniku (ukaz /zgradi_web): zapiše opravilo, računalnik ga prevzame
      async posljiLokalno(projektId, vhod) {
        const { data, error } = await (await c()).rpc("poslji_lokalno", { p_projekt: projektId, p_vhod: vhod });
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // Popravek odprte verzije (gumb »Popravki« v ogled.html) kot opravilo za lokalno gradnjo. Vhod vsebuje le
      // popravljeni del (vrsta zgradi ali sadovnjak): kopijo vhoda verzije, popravek na koncu želja in
      // popravek = { osnova: <id verzije v obdelave>, popravki: [besedilo, …] }.
      async posljiPopravek(projektId, vrsta, verzija, besedilo, glas) {
        const db = await c();
        const [osn, lok] = await Promise.all([
          db.from("obdelave").select("vhod").eq("id", verzija).eq("projekt_id", projektId).eq("vrsta", vrsta).single(),
          db.from("lokalna_opravila").select("stanje,vhod").eq("projekt_id", projektId)
            .in("stanje", ["cakajoce", "v_teku"]).order("ustvarjeno", { ascending: false }).limit(1),
        ]);
        if (osn.error || lok.error) throw new Napaka(prevod(osn.error || lok.error));
        const vhod = osn.data.vhod;
        const enaka = (v) => !!v && String(v.ko) === String(vhod.ko) && String(v.st) === String(vhod.st);
        // Novo opravilo nadomesti čakajoče, zato prevzame njegove dele za isto parcelo in še neizdelane popravke.
        const odprto = lok.data[0], prej = (odprto && odprto.vhod) || {}, isti = enaka(prej[vrsta]) ? prej[vrsta] : null;
        const caka = !!odprto && odprto.stanje === "cakajoce";
        const deli = caka ? Object.fromEntries(Object.entries(prej).filter(([, v]) => enaka(v))) : {};
        if (caka && isti && !isti.popravek) {
          deli[vrsta] = { ...isti, zelje: [...(isti.zelje || []), besedilo].slice(-40) };  // čaka polna gradnja: popravek gre zraven
        } else {
          const popravki = [...((isti && isti.popravek && isti.popravek.popravki) || []), besedilo];
          deli[vrsta] = { ...vhod, zelje: [...(vhod.zelje || []), ...popravki].slice(-40), popravek: { osnova: verzija, popravki } };
        }
        const o = await this.posljiLokalno(projektId, deli);
        // Popravek ostane tudi med željami projekta, da ga upošteva naslednja polna gradnja iste parcele.
        // Opravilo je že oddano, zato neuspeh tega zapisa ne sme sprožiti ponovnega pošiljanja.
        const { data: p } = await db.from("projekti").select("nastavitve").eq("id", projektId).single();
        const n = p && p.nastavitve;
        if (n && enaka(n.parcela)) {
          const zelje = [...(n.zelje || []), { besedilo, glas: !!glas, cas: new Date().toISOString() }].slice(-100);
          await db.from("projekti").update({ nastavitve: { ...n, zelje } }).eq("id", projektId);
        }
        return o;
      },
      async lokalnoOpravilo(id) {
        const { data, error } = await (await c()).from("lokalna_opravila")
          .select("id,projekt_id,stanje,napredek,rezultati,napaka").eq("id", id).maybeSingle();
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // zadnje lokalno opravilo projekta in zadnje, ki ima kaj pokazati
      async lokalnaOpravila(projektId) {
        const q = (await c()).from("lokalna_opravila")
          .select("id,stanje,napredek,rezultati,poraba,napaka,ustvarjeno,osvezeno,konec")
          .eq("projekt_id", projektId).neq("stanje", "preklicano").order("ustvarjeno", { ascending: false }).limit(20);
        const { data, error } = await q;
        if (error) throw new Napaka(prevod(error));
        const v = data || [];
        return { zadnje: v[0] || null, rezultat: v.find((o) => o.konec && (o.rezultati.zgradi || o.rezultati.sadovnjak)) || null };
      },
      // zadnja uspešna obdelava izbrane vrste za projekt (RLS: samo lastnik)
      async zadnjaObdelava(projektId, vrsta) {
        const { data, error } = await (await c()).from("obdelave").select("id,rezultat,datoteke,konec")
          .eq("projekt_id", projektId).eq("vrsta", vrsta).eq("stanje", "koncano")
          .order("konec", { ascending: false }).limit(1);
        if (error) throw new Napaka(prevod(error));
        return data && data[0] ? Object.assign({}, data[0].rezultat, { _id: data[0].id, _datoteke: data[0].datoteke || [], _konec: data[0].konec }) : null;
      },
      // vse obdelave prijavljenega lastnika, najnovejša prva (RLS); brez polnih rezultatov, ker so veliki
      async seznamObdelav() {
        const { data, error } = await (await c()).from("obdelave")
          .select("id,projekt_id,vrsta,stanje,napaka,datoteke,ustvarjeno,zacetek,konec,ko:vhod->>ko,st:vhod->>st,objekt:vhod->objekt,zelje:vhod->zelje,"
            + "sifra_ko:rezultat->parcela->>ko,stroski:rezultat->stroski,ocena:rezultat->skladnost->>skupna_ocena,stevilo:rezultat->stevilo")
          .in("vrsta", ["opn", "zgradi", "sadovnjak"]).order("ustvarjeno", { ascending: false }).limit(500);
        if (error) throw new Napaka(prevod(error));
        return (data || []).map((o) => Object.assign(o, { napaka: razloziNapako(o.napaka) }));
      },
      // poln rezultat ene obdelave (verzije)
      async obdelava(id) {
        const { data, error } = await (await c()).from("obdelave").select("id,rezultat,datoteke,konec").eq("id", id).single();
        if (error) throw new Napaka(prevod(error));
        return Object.assign({}, data.rezultat, { _id: data.id, _datoteke: data.datoteke || [], _konec: data.konec });
      },
      // zadnje obdelave, ki so končale z napako (za vrstico »Napake« v moj.html)
      async napakeObdelav(projektId, n = 3) {
        const { data, error } = await (await c()).from("obdelave").select("vrsta,napaka,konec,ustvarjeno")
          .eq("projekt_id", projektId).eq("stanje", "napaka")
          .order("ustvarjeno", { ascending: false }).limit(n);
        if (error) throw new Napaka(prevod(error));
        return (data || []).map((o) => Object.assign(o, { napaka: razloziNapako(o.napaka) }));
      },
      // besedilo datoteke rezultata iz zasebnega vedra (pot: <projekt>/<obdelava>/<ime>)
      async datotekaRezultata(pot) {
        const { data, error } = await (await c()).storage.from("rezultati").download(pot);
        if (error || !data) throw new Napaka("Datoteke ni bilo mogoče prenesti. Prijavite se znova in poskusite še enkrat.");
        return data.text();
      },
      async zgodovina(id) {
        const { data, error } = await (await c()).from("projekt_spremembe").select("id,naziv,nastavitve,cas")
          .eq("projekt_id", id).order("id", { ascending: false }).limit(50);
        if (error) throw new Napaka(prevod(error));
        return data;
      },
    };
  }

  // ------------------------------------------------------------------ predstavitveni način
  function demoZaledje() {
    const K = "ng-demo-v1";
    const beri = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
    const st = Object.assign({ narocila: [], kode: [], projekti: [], spremembe: [], posta: [], uporabnik: null, prijavneKode: {}, obdelave: [] }, beri());
    const shrani = () => localStorage.setItem(K, JSON.stringify(st));
    const posl = [];
    const id = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
    const zakasni = (ms = 350) => new Promise((r) => setTimeout(r, ms));
    const obvesti = () => posl.forEach((cb) => cb(st.uporabnik));
    const abc = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    const novaKoda = () => { const b = crypto.getRandomValues(new Uint8Array(10)); const s = [...b].map((x) => abc[x % abc.length]).join(""); return `NG-${s.slice(0, 5)}-${s.slice(5)}`; };
    const posta = (za, zadeva, besedilo, koda) => { st.posta.unshift({ id: id(), za, zadeva, besedilo, koda, cas: new Date().toISOString() }); shrani(); };
    const prijavi = (email, ponudnik) => { st.uporabnik = { id: "demo-" + email.toLowerCase(), email: email.toLowerCase(), ponudnik }; shrani(); obvesti(); };

    return {
      nacin: "demo",
      evri, IZDELKI,
      async izdelki() { return IZDELKI; },
      async naroci(o) {
        await zakasni();
        const izd = IZDELKI.find((i) => i.id === o.izdelek);
        if (!izd) throw new Napaka("Neznan izdelek.");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email || "")) throw new Napaka("Vpišite veljaven e-mail.");
        if (!o.pogoji || !o.odstop) throw new Napaka("Potrebni sta obe soglasji.");
        const n = { id: id(), email: o.email.toLowerCase(), izdelek: izd.id, znesek_centi: izd.cena_centi, stanje: "odprto" };
        st.narocila.push(n); shrani();
        return { narocilo: n.id, znesek_centi: izd.cena_centi, naziv: izd.naziv, simulacija: true };
      },
      async placajSimulacija(narocilo) {
        await zakasni(900);
        const n = st.narocila.find((x) => x.id === narocilo);
        if (!n) throw new Napaka("Naročilo ne obstaja.");
        if (n.stanje === "placano") return { placano: true, poslano: false };
        n.stanje = "placano";
        const koda = novaKoda();
        st.kode.push({ koda: normKoda(koda), narocilo: n.id, porabil: null });
        const izd = IZDELKI.find((i) => i.id === n.izdelek);
        posta(n.email, `Vaša koda za projekt: ${koda}`, `Naročili ste: ${izd.naziv} (${evri(n.znesek_centi)}). Prijavite se in vnesite kodo.`, koda);
        return { placano: true, poslano: true };
      },
      async posljiKodoZnova(email) {
        await zakasni();
        for (const n of st.narocila.filter((x) => x.email === String(email).toLowerCase() && x.stanje === "placano")) {
          const k = st.kode.find((x) => x.narocilo === n.id && !x.porabil);
          if (!k) continue;
          const koda = novaKoda(); k.koda = normKoda(koda);
          posta(n.email, `Vaša koda za projekt: ${koda}`, "Nova koda (prejšnja ne velja več).", koda);
        }
        return { ok: true, sporocilo: "Če za ta e-mail obstaja plačano naročilo, smo vam poslali novo kodo." };
      },
      async uporabnik() { return st.uporabnik; },
      async obSpremembi(cb) { posl.push(cb); },
      async prijavaPonudnik(ponudnik) {
        await zakasni();
        const zadnji = st.narocila.length ? st.narocila[st.narocila.length - 1].email : "gost@primer.si";
        prijavi(zadnji, ponudnik);
      },
      async posljiPrijavnoKodo(email) {
        await zakasni();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || "")) throw new Napaka("Vpišite veljaven e-mail.");
        const koda = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
        st.prijavneKode[email.toLowerCase()] = koda;
        posta(email.toLowerCase(), "Koda za prijavo: Zgradimo", "Kodo vpišite na strani za prijavo. Velja eno uro.", koda);
      },
      async potrdiPrijavnoKodo(email, koda) {
        await zakasni();
        const e = String(email).toLowerCase();
        if (!st.prijavneKode[e] || st.prijavneKode[e] !== String(koda).replace(/\D/g, "")) throw new Napaka("Koda za prijavo ni pravilna ali je potekla.");
        delete st.prijavneKode[e];
        prijavi(e, "email");
      },
      async odjava() { st.uporabnik = null; shrani(); obvesti(); },
      async aktivirajKodo(koda) {
        await zakasni();
        if (!st.uporabnik) throw new Napaka("Za aktivacijo kode se prijavite.");
        const k = st.kode.find((x) => x.koda === normKoda(koda));
        if (!k || (k.porabil && k.porabil !== st.uporabnik.id)) throw new Napaka("Koda ni pravilna, je že porabljena ali je potekla.");
        if (k.porabil) return st.projekti.find((p) => p.narocilo_id === k.narocilo);
        const n = st.narocila.find((x) => x.id === k.narocilo);
        const izd = IZDELKI.find((i) => i.id === n.izdelek);
        const p = { id: id(), lastnik: st.uporabnik.id, narocilo_id: n.id, izdelek: izd.id, funkcije: izd.funkcije,
          naziv: izd.naziv, nastavitve: {}, stanje: "prejeto", ustvarjeno: new Date().toISOString(), spremenjeno: new Date().toISOString() };
        k.porabil = st.uporabnik.id; st.projekti.push(p); shrani();
        return p;
      },
      async aktivirajNakupe() {
        if (!st.uporabnik) return [];
        const nova = [];
        for (const n of st.narocila.filter((x) => x.email === st.uporabnik.email && x.stanje === "placano")) {
          const k = st.kode.find((x) => x.narocilo === n.id && !x.porabil);
          if (k) nova.push(await this.aktivirajKodo(k.koda));
        }
        return nova;
      },
      async projekti() { return st.uporabnik ? st.projekti.filter((p) => p.lastnik === st.uporabnik.id).slice().reverse() : []; },
      async novProjekt() { return null; },  // v predstavitvi vodi na (simulirano) naročilo
      async shraniProjekt(pid, sprememba) {
        await zakasni(200);
        const p = st.projekti.find((x) => x.id === pid && st.uporabnik && x.lastnik === st.uporabnik.id);
        if (!p) throw new Napaka("Projekt ne obstaja.");
        st.spremembe.push({ id: st.spremembe.length + 1, projekt_id: p.id, naziv: p.naziv, nastavitve: p.nastavitve, cas: new Date().toISOString() });
        Object.assign(p, sprememba, { spremenjeno: new Date().toISOString() }); shrani();
        return p;
      },
      async zgodovina(pid) { return st.spremembe.filter((s) => s.projekt_id === pid).slice().reverse().slice(0, 50); },
      // samo v predstavitvenem načinu: »nabiralnik« namesto pravega e-maila
      nabiralnik() { return st.posta.slice(0, 20); },
      // predstavitveni način: vrne primer za parcelo 861 k. o. 1432 Korita (Trebnje)
      async opravilo(projektId, vrsta, _vhod, obNapredku) {
        const zacetek = new Date().toISOString();
        if (vrsta === "zgradi") throw new Napaka("V predstavitvenem načinu 3D modela ne gradimo. Primer: model.html");
        if (vrsta !== "opn") throw new Napaka("V predstavitvenem načinu je na voljo le primer pogojev OPN.");
        if (obNapredku) obNapredku("v_teku");
        if (!window.NG_PRIMER_OPN) await nalozi("js/primer-opn.js");
        await new Promise((ok) => setTimeout(ok, 1200));
        const zdaj = new Date().toISOString(), r = window.NG_PRIMER_OPN;
        st.obdelave.unshift({ id: id(), lastnik: st.uporabnik.id, projekt_id: projektId, vrsta, stanje: "koncano", datoteke: [], ustvarjeno: zacetek, zacetek, konec: zdaj,
          ko: r.parcela.ko, st: r.parcela.st, sifra_ko: r.parcela.ko, stroski: { skupaj_usd: 0 }, ocena: r.skladnost.skupna_ocena });
        shrani();
        return r;
      },
      async seznamObdelav() { return st.uporabnik ? st.obdelave.filter((o) => o.lastnik === st.uporabnik.id) : []; },
      async obdelava() {
        if (!window.NG_PRIMER_OPN) await nalozi("js/primer-opn.js");
        return window.NG_PRIMER_OPN;
      },
      async smemGenerirati() { return true; },
      async posljiLokalno() { throw new Napaka("V predstavitvenem načinu lokalna gradnja ni na voljo."); },
      async posljiPopravek() { throw new Napaka("V predstavitvenem načinu lokalna gradnja ni na voljo."); },
      async lokalnoOpravilo() { return null; },
      async lokalnaOpravila() { return { zadnje: null, rezultat: null }; },
      async zadnjaObdelava() { return null; },
      async datotekaRezultata() { throw new Napaka("V predstavitvenem načinu ni shranjenih rezultatov."); },
      ponastavi() { localStorage.removeItem(K); location.reload(); },
    };
  }

  window.NG = (N.supabaseUrl && N.supabaseKljuc) ? supabaseZaledje() : demoZaledje();
  window.NG.Napaka = Napaka;
})();
