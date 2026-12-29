// Zaledje strani: plačilo, aktivacijska koda, prijava in projekti.
// Dva načina z enakim vmesnikom:
//   - "supabase": pravi strežnik (nastavitve v js/nastavitve.js)
//   - "demo":     vse v brskalniku (localStorage), za predstavitev toka
(function () {
  const N = window.NG_NASTAVITVE || {};
  const SB_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";

  const IZDELKI = [
    { id: "paket", naziv: "Paket: projekt na eni parceli", cena_centi: 3999,
      funkcije: ["parcela", "opn", "model3d", "izkop", "sadovnjak", "iskalnik", "izvoz", "vodnik", "plosca", "glas"] },
    { id: "sadovnjak", naziv: "Zasaditev: gozdni sadovnjak", cena_centi: 2000, funkcije: ["parcela", "sadovnjak"] },
    { id: "iskalnik", naziv: "Iskalnik parcel", cena_centi: 1000, funkcije: ["iskalnik"] },
  ];

  const evri = (c) => (c / 100).toLocaleString("sl-SI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const normKoda = (k) => { const n = String(k || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return n.startsWith("NG") ? n : "NG" + n; };

  class Napaka extends Error {}
  // starejše napake obdelav (pred razumljivimi sporočili strežnika) prevede v besedilo za stranko
  const ZACASNO = "To je začasna težava zunanjega strežnika, ne vaših podatkov. Poskusite znova čez nekaj minut.";
  // starejše napake in strani imajo zapisano porabo žetonov oziroma strošek; na strani se ne prikazuje
  const brezPorabe = (t) => t && t.replace(/\s*\([^()]*strošek [\d.]+ USD\)/g, "");
  const brezOznakePorabe = (html) => html.replace(/<div id="ng-cena"[^]*?<\/div>/, "");
  function razloziNapako(t) {
    t = brezPorabe(t);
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

    async function funkcija(ime, telo, zeton) {
      const r = await fetch(`${N.supabaseUrl.replace(/\/$/, "")}/functions/v1/${ime}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: N.supabaseKljuc, ...(zeton && { Authorization: `Bearer ${zeton}` }) },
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
      if (/(nastavitve|vhod)_check/.test(m)) return "Opisi projekta so skupaj predolgi (več kot približno 500.000 znakov). Skrajšajte jih in poskusite znova.";
      return m || "Prišlo je do napake.";
    };
    // administrator sme brati tudi tuje vrstice (RLS), zato svoje sezname omejimo na prijavljeni račun
    const mojId = async () => { const { data } = await (await c()).auth.getSession(); return data.session ? data.session.user.id : null; };
    const uporabnikIz = (u) => u && { id: u.id, email: u.email, ponudnik: (u.app_metadata && u.app_metadata.provider) || "email" };

    // pobriše vse datoteke v mapi vedra, tudi v podmapah (podmapa na seznamu nima id)
    async function pobrisiMapo(vedro, mapa) {
      for (let i = 0; i < 50; i++) {
        const { data, error } = await vedro.list(mapa, { limit: 1000 });
        if (error) throw error;
        if (!data.length) return;
        for (const m of data.filter((x) => !x.id)) await pobrisiMapo(vedro, `${mapa}/${m.name}`);
        const poti = data.filter((x) => x.id).map((x) => `${mapa}/${x.name}`);
        if (!poti.length) continue;
        const r = await vedro.remove(poti);
        if (r.error || !r.data.length) throw r.error || new Error("shramba izbrisa ni dovolila");
      }
      throw new Error("mapa ni prazna");
    }
    // predpona popravka, ki ga delavec uveljavi brez Claude (lokalno/popravek.py)
    const NASTAVITVE_VRTA = "Nastavitve vrta: ";
    async function vhodVerzije(db, projektId, verzija, vrsta) {
      const { data, error } = await db.from("obdelave").select("vhod").eq("id", verzija).eq("projekt_id", projektId).eq("vrsta", vrsta).single();
      if (error) throw new Napaka(prevod(error));
      return data.vhod;
    }
    // Novo opravilo nadomesti čakajoče, zato prevzame njegove dele za isto parcelo in še neizdelane popravke.
    // isti: del iste vrste v odprtem opravilu; caka: opravilo se še ni začelo; deli: deli, ki gredo v novo opravilo
    async function odprtiDeli(db, projektId, vhod, vrsta) {
      const { data, error } = await db.from("lokalna_opravila").select("stanje,vhod").eq("projekt_id", projektId)
        .in("stanje", ["cakajoce", "v_teku"]).order("ustvarjeno", { ascending: false }).limit(50);
      if (error) throw new Napaka(prevod(error));
      // »1432 Korita« in »1432« sta ista k. o. (enako kot parcela_opravila v bazi)
      const kljuc = (v) => { const ko = String(v.ko || "").trim().toLowerCase(); return ((ko.match(/\d{3,4}/) || [ko])[0]) + "/" + String(v.st || "").trim(); };
      const enaka = (v) => !!v && kljuc(v) === kljuc(vhod);
      const odprto = data.find((o) => Object.values(o.vhod).some(enaka)), prej = (odprto && odprto.vhod) || {};
      const caka = !!odprto && odprto.stanje === "cakajoce";
      return { isti: enaka(prej[vrsta]) ? prej[vrsta] : null, caka, enaka, deli: caka ? Object.fromEntries(Object.entries(prej).filter(([, v]) => enaka(v))) : {} };
    }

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
        const options = { redirectTo: nazaj };
        // Google naj vedno ponudi izbiro računa, sicer se tiho prijavi z zadnjim (morda napačnim)
        if (ponudnik === "google") options.queryParams = { prompt: "select_account" };
        const { error } = await (await c()).auth.signInWithOAuth({ provider: ponudnik, options });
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
      // gumb »Odpri projekt« v e-mailu po plačilu: enkraten žeton
      async prijavaZZetonom(zeton) {
        const { error } = await (await c()).auth.verifyOtp({ token_hash: zeton, type: "email" });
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
        const kdo = await mojId();
        if (!kdo) return [];
        const { data, error } = await (await c()).from("projekti").select("*").eq("lastnik", kdo).order("ustvarjeno", { ascending: false });
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // projekti drugih uporabnikov z e-mailom lastnika; null = račun ni administrator (odloči baza)
      async tujiProjekti() {
        const { data, error } = await (await c()).rpc("admin_projekti");
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // en tuj projekt za ogled v konfiguratorju ali null
      async tujProjekt(id) {
        const db = await c(), { data: v, error } = await db.rpc("admin_projekti", { p_id: id });
        if (error) throw new Napaka(prevod(error));
        if (!v || !v.length) return null;
        const { data, error: e2 } = await db.from("projekti").select("*").eq("id", id).single();
        if (e2) throw new Napaka(prevod(e2));
        return Object.assign(data, { email: v[0].email });
      },
      // nov prazen projekt brez naročila; null = račun ga mora najprej naročiti
      async novProjekt() {
        const { data, error } = await (await c()).rpc("ustvari_projekt");
        if (error) throw new Napaka(prevod(error));
        return data && data.id ? data : null;
      },
      // ali novProjekt() temu računu ustvari projekt brez naročila; ob napaki »ne«
      async smemNovProjekt() {
        const { data, error } = await (await c()).rpc("smem_nov_projekt");
        return !error && data === true;
      },
      // trajen izbris lastnega projekta (RPC preveri lastnika); datoteke se pobrišejo takoj za njim
      async izbrisiProjekt(id) {
        const { error } = await (await c()).rpc("izbrisi_projekt", { p_projekt: id });
        if (error) throw new Napaka(prevod(error));
        await this.pospraviIzbrisane();
      },
      // pobriše datoteke izbrisanih projektov; kar ne uspe, ostane za naslednje odprtje strani
      async pospraviIzbrisane() {
        try {
          const db = await c(), { data, error } = await db.from("izbrisani_projekti").select("id").is("ocisceno", null);
          if (error) throw error;
          for (const { id } of data) {
            for (const vedro of ["rezultati", "vzori"]) await pobrisiMapo(db.storage.from(vedro), id);
            const { error: e2 } = await db.rpc("potrdi_ocisceno", { p_projekt: id });
            if (e2) throw e2;
          }
        } catch (e) { console.warn("Datotek izbrisanega projekta še ni bilo mogoče pobrisati:", (e && e.message) || e); }
      },
      async shraniProjekt(id, sprememba) {
        const { data, error } = await (await c()).from("projekti").update(sprememba).eq("id", id).select().single();
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // gradnja na uporabnikovem računalniku (ukaz /zgradi_web): zapiše opravilo, računalnik ga prevzame
      async posljiLokalno(projektId, vhod) {
        const { data, error } = await (await c()).rpc("poslji_lokalno", { p_projekt: projektId, p_vhod: vhod });
        if (error) throw new Napaka(prevod(error));
        return data;
      },
      // Popravek odprte verzije (gumb »Posodobi« v ogled.html) kot opravilo za lokalno gradnjo. Vhod vsebuje le
      // popravljeni del (vrsta zgradi ali sadovnjak): kopijo vhoda verzije, popravek na koncu želja in
      // popravek = { osnova: <id verzije v obdelave>, popravki: [besedilo, …] }.
      // znova (le zgradi): namesto popravka polna gradnja objekta z vsemi željami verzije in tem besedilom.
      // novVrt: vrta za to parcelo še ni, zato ga opravilo zasnuje v celoti; verzija je takrat verzija 3D modela.
      async posljiPopravek(projektId, vrsta, verzija, besedilo, glas, novVrt = false, znova = false) {
        const db = await c();
        if (novVrt) {
          const { data: pr, error } = await db.from("projekti").select("funkcije").eq("id", projektId).single();
          if (error) throw new Napaka(prevod(error));
          if (!(pr.funkcije || []).includes("sadovnjak")) throw new Napaka("Ta projekt gozdnega vrta ne vključuje, zato ga ni mogoče zasnovati.");
        }
        const vhod = await vhodVerzije(db, projektId, verzija, novVrt ? "zgradi" : vrsta);
        const { isti, caka, deli, enaka } = await odprtiDeli(db, projektId, vhod, vrsta);
        if (caka && isti && !isti.popravek) {
          deli[vrsta] = { ...isti, zelje: [...(isti.zelje || []), besedilo].slice(-40) };  // čaka polna gradnja: popravek gre zraven
        } else if (novVrt) {
          const { objekt, ...projekt } = vhod.projekt || {};  // mere objekta doda delavec
          deli[vrsta] = { ko: vhod.ko, st: vhod.st, zelje: [...(vhod.zelje || []), besedilo].slice(-40), projekt };
        } else if (znova && vrsta === "zgradi") {
          const { popravek, ...prej } = vhod, cakajoci = (isti && isti.popravek && isti.popravek.popravki) || [];
          deli.zgradi = { ...prej, zelje: [...new Set([...(vhod.zelje || []), ...cakajoci, besedilo])].slice(-40), znova: true };
        } else {
          const popravki = [...((isti && isti.popravek && isti.popravek.popravki) || []), besedilo];
          // nastavitve s plošče »Vrt«, ki še čakajo, ostanejo v opravilu, med želje pa ne sodijo
          deli[vrsta] = { ...vhod, ...(isti && isti.vrt && { vrt: isti.vrt }), zelje: [...(vhod.zelje || []), ...popravki.filter((x) => !x.startsWith(NASTAVITVE_VRTA))].slice(-40),
            popravek: { osnova: verzija, popravki } };
        }
        // popravek, ki imenuje vrsto objekta (»zgradi zidanico«), popravi tudi zapis vrste, sicer ostane tista iz stare verzije
        const novaVrsta = vrsta === "zgradi" ? window.NGNamembnost.izZelja([besedilo]) : "";
        if (novaVrsta) {
          const z = deli.zgradi, pr = z.projekt || {};
          deli.zgradi = { ...z, objekt: { ...z.objekt, vrsta: novaVrsta }, projekt: { ...pr, objekt: { ...pr.objekt, vrsta: novaVrsta } } };
        }
        const o = await this.posljiLokalno(projektId, deli);
        // Popravek ostane tudi med željami projekta, da ga upošteva naslednja polna gradnja iste parcele.
        // Opravilo je že oddano, zato neuspeh tega zapisa ne sme sprožiti ponovnega pošiljanja.
        const { data: p } = await db.from("projekti").select("nastavitve").eq("id", projektId).single();
        const n = p && p.nastavitve;
        if (n && enaka(n.parcela)) {
          const zelje = [...(n.zelje || []), { besedilo, glas: !!glas, cas: new Date().toISOString() }].slice(-100);
          await db.from("projekti").update({ nastavitve: { ...n, zelje, ...(novaVrsta && { objekt: { ...n.objekt, vrsta: novaVrsta } }) } }).eq("id", projektId);
        }
        return o;
      },
      // Nova obdelava samo gozdnega vrta z nastavitvami s plošče »Vrt« (vrt: glej js/vrt-nastavitve.js); 3D model ostane, kakršen je.
      // verzija: zadnji vrt parcele, ki dobi nove nastavitve brez Claude; brez nje se vrt po »vhod« zasnuje na novo.
      // skrito namesto vrt (gumb »Posodobi«): druge nastavitve verzije ostanejo, dodane in odstranjene vrste so že v njenem izboru.
      async posljiVrt(projektId, { verzija, vhod, vrt, skrito, besedilo }) {
        const db = await c();
        const osnova = verzija ? await vhodVerzije(db, projektId, verzija, "sadovnjak") : vhod;
        const { isti, caka, deli } = await odprtiDeli(db, projektId, osnova, "sadovnjak");
        if (skrito) vrt = { ...((isti && isti.vrt) || { ...osnova.vrt, dodaj: [], odstrani: [] }), skrito };
        if (caka && isti && !isti.popravek) deli.sadovnjak = { ...isti, vrt };  // čaka polna gradnja: nastavitve gredo zraven
        else if (!verzija) deli.sadovnjak = { ...vhod, vrt };
        else {
          const cakajoci = ((isti && isti.popravek && isti.popravek.popravki) || []).filter((x) => !x.startsWith(skrito ? NASTAVITVE_VRTA + "prikaz rastlin" : NASTAVITVE_VRTA));
          deli.sadovnjak = { ...osnova, vrt, zelje: [...(osnova.zelje || []), ...cakajoci.filter((x) => !x.startsWith(NASTAVITVE_VRTA))].slice(-40),
            popravek: { osnova: verzija, popravki: [...cakajoci, NASTAVITVE_VRTA + besedilo] } };
        }
        return this.posljiLokalno(projektId, deli);
      },
      async lokalnoOpravilo(id) {
        const { data, error } = await (await c()).from("lokalna_opravila")
          .select("id,projekt_id,stanje,napredek,rezultati,nacin:poraba->>nacin,porocilo:poraba->porocilo,napaka").eq("id", id).maybeSingle();
        if (error) throw new Napaka(prevod(error));
        if (data) data.napaka = brezPorabe(data.napaka);
        return data;
      },
      // zadnje lokalno opravilo projekta in zadnje, ki ima kaj pokazati
      async lokalnaOpravila(projektId) {
        const q = (await c()).from("lokalna_opravila")
          .select("id,stanje,napredek,rezultati,nacin:poraba->>nacin,napaka,ustvarjeno,osvezeno,konec")
          .eq("projekt_id", projektId).neq("stanje", "preklicano").order("ustvarjeno", { ascending: false }).limit(20);
        const { data, error } = await q;
        if (error) throw new Napaka(prevod(error));
        const v = data || [];
        for (const o of v) o.napaka = brezPorabe(o.napaka);
        return { zadnje: v[0] || null, odprta: v.filter((o) => !o.konec).length, rezultat: v.find((o) => o.konec && (o.rezultati.zgradi || o.rezultati.sadovnjak)) || null };
      },
      // vsa poslana opravila projekta z vsebino, najnovejše prvo (plošča »Moje zahteve«)
      async zahteve(projektId) {
        const { data, error } = await (await c()).from("lokalna_opravila")
          .select("id,vhod,stanje,napredek,rezultati,nacin:poraba->>nacin,porocilo:poraba->porocilo,napaka,ustvarjeno,konec")
          .eq("projekt_id", projektId).order("ustvarjeno", { ascending: false }).limit(200);
        if (error) throw new Napaka(prevod(error));
        for (const o of data || []) o.napaka = brezPorabe(o.napaka);
        for (const { vhod } of data || []) if (vhod && vhod.zgradi)
          vhod.zgradi.objekt = window.NGNamembnost.prikazana({ ...vhod.zgradi, izbrana: ((vhod.zgradi.projekt || {}).objekt || {}).vrsta });
        return data || [];
      },
      // povpraševanje trgovini za razrez: e-mail pošlje strežniška funkcija v imenu prijavljenega lastnika projekta
      async posljiPovprasevanje(projektId, povprasevanje) {
        const { data } = await (await c()).auth.getSession();
        if (!data.session) throw new Napaka("Najprej se prijavite.");
        return funkcija("poslji-povprasevanje", { projekt: projektId, ...povprasevanje }, data.session.access_token);
      },
      async povprasevanja(projektId) {
        const { data, error } = await (await c()).from("povprasevanja").select("za,ustvarjeno").eq("projekt_id", projektId).not("poslano", "is", null).order("ustvarjeno", { ascending: false }).limit(5);
        if (error) throw new Napaka(prevod(error));
        return data || [];
      },
      // zadnja uspešna obdelava izbrane vrste za projekt (RLS: samo lastnik)
      async zadnjaObdelava(projektId, vrsta) {
        const { data, error } = await (await c()).from("obdelave").select("id,rezultat,datoteke,konec")
          .eq("projekt_id", projektId).eq("vrsta", vrsta).eq("stanje", "koncano")
          .order("konec", { ascending: false }).limit(1);
        if (error) throw new Napaka(prevod(error));
        return data && data[0] ? Object.assign({}, data[0].rezultat, { _id: data[0].id, _datoteke: data[0].datoteke || [], _konec: data[0].konec }) : null;
      },
      // vse obdelave prijavljenega lastnika, najnovejša prva; brez polnih rezultatov, ker so veliki
      // tujProjektId: namesto tega obdelave projekta, ki ga administrator samo gleda
      async seznamObdelav(tujProjektId) {
        const kdo = tujProjektId || await mojId();
        if (!kdo) return [];
        const { data, error } = await (await c()).from("obdelave")
          .select("id,projekt_id,vrsta,stanje,delavec,napaka,datoteke,ustvarjeno,zacetek,konec,ko:vhod->>ko,st:vhod->>st,objekt:vhod->objekt,zelje:vhod->zelje,izbrana:vhod->projekt->objekt->>vrsta,"
            + "sifra_ko:rezultat->parcela->>ko,popravek:rezultat->stroski->popravek,ocena:rezultat->skladnost->>skupna_ocena,stevilo:rezultat->stevilo")
          .eq(tujProjektId ? "projekt_id" : "lastnik", kdo).in("vrsta", ["opn", "zgradi", "sadovnjak"]).order("ustvarjeno", { ascending: false }).limit(500);
        if (error) throw new Napaka(prevod(error));
        return (data || []).map((o) => Object.assign(o, { napaka: razloziNapako(o.napaka), objekt: window.NGNamembnost.prikazana(o) }));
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
        return /\.html$/.test(pot) ? brezOznakePorabe(await data.text()) : data.text();
      },
      // slika primera objekta v zasebnem vedru »vzori«; vrne pot <projekt>/<ime>.jpg
      async naloziVzor(projektId, slika) {
        const pot = `${projektId}/${crypto.randomUUID()}.jpg`;
        const { error } = await (await c()).storage.from("vzori").upload(pot, slika, { contentType: "image/jpeg" });
        if (error) throw new Napaka("Slike ni bilo mogoče naložiti. Prijavite se znova in poskusite še enkrat.");
        return pot;
      },
      async slikaVzora(pot) {
        const { data, error } = await (await c()).storage.from("vzori").download(pot);
        if (error || !data) throw new Napaka("Slike ni bilo mogoče prenesti.");
        return data;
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
    const novaPrijavna = (email) => (st.prijavneKode[email.toLowerCase()] = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0"));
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
        const prijavna = novaPrijavna(n.email);
        posta(n.email, "Vaš projekt je odprt: Zgradimo", `Naročili ste: ${izd.naziv} (${evri(n.znesek_centi)}). Koda za prijavo je spodaj. Samo za prijavo z drugim e-mailom: ${koda}.`, prijavna);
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
        const koda = novaPrijavna(email);
        posta(email.toLowerCase(), "Koda za prijavo: Zgradimo", "Kodo vpišite na strani za prijavo. Velja eno uro.", koda);
      },
      async potrdiPrijavnoKodo(email, koda) {
        await zakasni();
        const e = String(email).toLowerCase();
        if (!st.prijavneKode[e] || st.prijavneKode[e] !== String(koda).replace(/\D/g, "")) throw new Napaka("Koda za prijavo ni pravilna ali je potekla.");
        delete st.prijavneKode[e];
        prijavi(e, "email");
      },
      async prijavaZZetonom() { throw new Napaka("V predstavitvenem načinu se prijavite s kodo."); },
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
      async tujiProjekti() { return null; },
      async tujProjekt() { return null; },
      async smemNovProjekt() { return false; },
      async novProjekt() { return null; },  // v predstavitvi vodi na (simulirano) naročilo
      async shraniProjekt(pid, sprememba) {
        await zakasni(200);
        const p = st.projekti.find((x) => x.id === pid && st.uporabnik && x.lastnik === st.uporabnik.id);
        if (!p) throw new Napaka("Projekt ne obstaja.");
        st.spremembe.push({ id: st.spremembe.length + 1, projekt_id: p.id, naziv: p.naziv, nastavitve: p.nastavitve, cas: new Date().toISOString() });
        Object.assign(p, sprememba, { spremenjeno: new Date().toISOString() }); shrani();
        return p;
      },
      async izbrisiProjekt(pid) {
        await zakasni(200);
        if (!st.projekti.some((x) => x.id === pid && st.uporabnik && x.lastnik === st.uporabnik.id)) throw new Napaka("Projekt ne obstaja.");
        st.projekti = st.projekti.filter((x) => x.id !== pid);
        st.spremembe = st.spremembe.filter((x) => x.projekt_id !== pid);
        st.obdelave = st.obdelave.filter((x) => x.projekt_id !== pid); shrani();
      },
      async pospraviIzbrisane() {},
      async zgodovina(pid) { return st.spremembe.filter((s) => s.projekt_id === pid).slice().reverse().slice(0, 50); },
      // samo v predstavitvenem načinu: »nabiralnik« namesto pravega e-maila
      nabiralnik() { return st.posta.slice(0, 20); },
      async seznamObdelav() { return st.uporabnik ? st.obdelave.filter((o) => o.lastnik === st.uporabnik.id) : []; },
      // predstavitveni način: primer za parcelo 861 k. o. 1432 Korita (Trebnje)
      async obdelava() {
        if (!window.NG_PRIMER_OPN) await nalozi("js/primer-opn.js");
        return window.NG_PRIMER_OPN;
      },
      async posljiLokalno() { throw new Napaka("V predstavitvenem načinu lokalna gradnja ni na voljo."); },
      async posljiVrt() { throw new Napaka("V predstavitvenem načinu lokalna gradnja ni na voljo."); },
      async posljiPopravek() { throw new Napaka("V predstavitvenem načinu lokalna gradnja ni na voljo."); },
      async posljiPovprasevanje() { throw new Napaka("V predstavitvenem načinu e-pošta ne odide. Popis lahko prenesete kot CSV."); },
      async povprasevanja() { return []; },
      async lokalnoOpravilo() { return null; },
      async lokalnaOpravila() { return { zadnje: null, odprta: 0, rezultat: null }; },
      async zahteve() { return []; },
      async zadnjaObdelava() { return null; },
      async datotekaRezultata() { throw new Napaka("V predstavitvenem načinu ni shranjenih rezultatov."); },
      ponastavi() { localStorage.removeItem(K); location.reload(); },
    };
  }

  window.NG = (N.supabaseUrl && N.supabaseKljuc) ? supabaseZaledje() : demoZaledje();
  window.NG.Napaka = Napaka;
})();
