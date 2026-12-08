# Kancelář – návod k evidenci (M3, M4, M7)

Přihlášení na `https://<server>/` (účet administrátora z `.env`).

1. **Zákazníci → Nový zákazník:** název, IČO, adresa, kontakt.
2. **Detail zákazníka → Nová provozovna.**
3. **Provozovna → Umístění:**
   - _Hlavní umístění_ (např. Hala A), pod ním **＋** (např. Řada 1).
   - Pro pozice zvolte v menu **⋯ → Přidat řadu podřízených** („Pozice“ od 1 do 20).
   - Šipky mění pořadí, **⋯ → Přesunout** přesune umístění i s podřízenými a artikly.
   - Archivovat jde jen umístění, ve kterém nejsou artikly.
4. **Typy vybavení → Nový typ:**
   - _Z knihovny podle norem:_ žebříky, pevné žebříky, vázací prostředky (textilní pásy,
     kruhové smyce, lana, řetězové úvazky), ocelové konstrukce, regál (paletový, policový, konzolový, vjezdový…) a typy z formuláře protokolu (sekční vrata, pojízdné lešení, OOPP, vozíky,
     rollkontejnery, ostatní vybavení), viz [typy-vybaveni.md](typy-vybaveni.md).
   - _Prázdný typ:_ vlastní pole.
   - **Sloučit typy…** (např. dřívější „Regál paletový / policový / konzolový / vjezdový“ do jednoho
     „Regál“): zvolíte **cílový typ** – jeho nastavení zůstane (pole, interval, text protokolu,
     hodnocení rizika) – a typy, které se do něj sloučí. Cílový typ dostane pole, která neměl,
     artikly přejdou do něj a původní druh se jim zapíše do pole („Typ regálu“ = „Paletový“ …).
     Sloučené typy se archivují. Před sloučením se ukáže náhled. Sloučení je v auditu.
   - **Pole:** popisek (z něj vznikne klíč), druh, povinnost, jednotka, hodnoty číselníku
     a nabízené hodnoty. Uložené pole nejde smazat, jde jen archivovat, aby se neztratila data.
   - **Druh pole** jde změnit i u uloženého pole a u typů z knihovny (např. text → číslo). Před
     uložením se ukáže, kolik hodnot u artiklů se převede a které ne. Ty, které převést nejde,
     zůstanou jako text k opravě a původní hodnoty jsou v auditu.
   - **Předvyplnit jako součin polí** (u číselného pole): např. _Nosnost pole_ = _Nosnost
     úrovně_ × _Počet úrovní_. Ve formuláři artiklu se hodnota spočítá sama, dokud ji nepřepíšete.
   - U celočíselných polí (počty) začne šipka nahoru na prázdném poli od 1.
   - **Text protokolu** se zástupnými údaji (Zákazník, Datum kontroly…) a náhled.
   - **Hodnocení rizika podle ČSN EN 15635** (zelená / žlutá / červená) je zapnuté jen u regálů.
     U ostatních typů technik hodnotí **Vyhovuje / Závada – provoz možný / Nevyhovuje**. V protokolu
     jsou závady ve skupinách „Závady nebránící bezpečnému provozu“ (ANO, zůstává v provozu)
     a „Závady bránící bezpečnému provozu“ (NE, vyřazeno z provozu), vždy i s fotkami.
   - **Stáhnout nastavení / Nahrát nastavení** (nahoře v Typech vybavení): nastavení všech typů
     jako soubor JSON, např. pro přenos do ukázkové instance nebo na jiný server. Při nahrání
     se typ stejného názvu upraví, jinak se založí; co pravidla nedovolí (např. odebrání pole,
     které artikly používají), se přeskočí s důvodem.
   - **Kontrolní body v terénu:** otázky, na které technik u každého artiklu odpoví ANO / NE
     (regály: _Kotvení do podlahy_, _Štítek s nosností_). Ke každému bodu text závady a úroveň
     (výchozí žlutá). Při NE se závada zapíše s tímto textem. Body jde přidat, upravit a odebrat;
     klíč bodu se po uložení nemění.
5. **Artikly:**
   - Filtrujte zákazníka a provozovnu, pak **Nový artikl**. Pole se nabídnou podle typu.
   - **Číslo TZ** má 4 nebo 5 číslic a v celé evidenci je jen jednou. `04001` = `4001`.
     Nepovinné: regály ho nemají a jinde ho můžete doplnit později (i v terénu naskenováním
     štítku). Artikl bez čísla se zobrazuje podle označení, přepínač **Jen bez čísla TZ** je
     vyfiltruje (i pro Export evidence).
   - **Označení** (např. Ž-01, u regálu A1-12) je nepovinné a v provozovně jen jednou. Velikost
     písmen, mezery a pomlčky se při porovnání nepočítají. Hledat jde podle obojího.
   - Kliknutím na řádek artikl upravíte. Změna stavu (vyřazen z provozu ↔ v provozu) vyžaduje
     důvod a zapíše se do auditu.
   - **Neúplné artikly:** povinná pole typu vybavení uložení nebrání. Formulář upozorní „Chybí
     povinné údaje: …“ a artikl se uloží; v seznamu má štítek _neúplný_ (najetím myší je vidět,
     co chybí) a přepínač **Jen neúplné** je vyfiltruje (i pro Export evidence). Nutná je jen
     provozovna a typ vybavení. Chybná hodnota (např.
     text v číselném poli) se dál odmítne.
   - **Hromadné úpravy** vybraných artiklů: přesun, stav, příští kontrola, vyřazení a **Nastavit
     údaj…** (např. _Typ regálu_ = Paletový u všech vybraných regálů). Nabízí údaje, které mají
     všechny vybrané artikly; _Jen u artiklů, kde údaj chybí_ nepřepíše vyplněné hodnoty.
   - V seznamu je u artiklu druh a typ, např. _Příruční regál_: typové označení artiklu (pole
     _Systém / typové označení_), jinak hodnota pole _Typ regálu_ (u žebříků _Typ žebříku_),
     a název typu. Pole _Podtyp_ se připojí za název, např. _Ruční vozík na deskový materiál_.
     Takhle je artikl uvedený i ve sloupci _Typ vybavení_ přílohy 1 a v protokolu, kde nemá číslo
     TZ ani označení, stojí v prvním sloupci místo nich.
   - **K doplnění:** předběžné artikly založené v terénu jen s fotkami. V detailu artiklu jsou
     fotky (štítek) vpravo vedle formuláře, klepnutím se otevřou v plné velikosti. Po opsání
     údajů vypněte přepínač _Předběžný artikl_.
   - **Filtry podle kontrol:** _Příští kontrola_ (po termínu, do 30 / 60 / 90 dní) a _Poslední
     kontrola → Nezkontrolované v poslední kontrole_ (artikl existoval při poslední uzavřené
     kontrole své provozovny, která zahrnovala jeho typ, ale nemá v ní výsledek). Filtry platí
     i pro Export evidence.
   - V detailu artiklu (v Artiklech i v detailu kontroly) jsou nahoře šipky **Předchozí / Další**
     s pořadím („3 / 9“): procházejí artikly v pořadí a s filtry seznamu. Neuložené změny ve
     formuláři se přechodem zahodí.
   - **Historie kontrol** v detailu artiklu (i v detailu kontroly): každá kontrola provozovny,
     která artikl zahrnovala, s výsledkem, závadou, kdo zapsal a počtem fotek, nebo
     „Nezkontrolován“. Datum otevře kontrolu.
   - **Export evidence**: artikly podle zvoleného filtru (bez filtru celá databáze, včetně
     artiklů vyřazených z evidence).
     - Excel: list _Vše_ a list pro každý typ vybavení – zákazník, provozovna, číslo TZ,
       označení, typ, umístění, **V provozu (ANO/NE)**, všechna pole, příští a poslední kontrola,
       výsledek, **schopno bezpečného provozu (ANO/NE)** a poznámka jako v Příloze 1. List
       **Historie kontrol** má každý výsledek každé kontroly (datum, stav kontroly, výsledek,
       vyřazení, poznámka, zahrnutí do protokolu, kdo a kdy zapsal, počet fotek závady).
     - CSV: evidence a zvlášť historie kontrol.
   - Stažené soubory mají v názvu čas (`…_1012.xlsx`), takže se nikdy nesplete starší soubor
     se stejným názvem ve Stažených souborech.
   - Hromadné akce na zaškrtnutých artiklech: přesun, stav, datum příští kontroly, vyřazení
     z evidence.
6. **Historie změn** (administrátor, oprávnění `audit.read`): kdo, kdy a co změnil – artikly,
   výsledky kontrol, fotky (i smazané a přesunuté), typy vybavení, zákazníci, uživatelé
   i přihlášení. Filtry podle oblasti, uživatele a data, u změn je vidět původní a nová hodnota.
   Záznamy nejdou upravit ani smazat. Starší záznamy načte tlačítko _Načíst starší_.
7. **Uživatelé:** technici (role Technik) a další administrátoři. Technikovi jde zaškrtnout
   **Oprávnění navíc** po oblastech: Zákazníci a provozovny, Typy vybavení, Uzavírání kontrol,
   Mazání kontrol, Nastavení firmy, Historie změn, Uživatelé (poslední dává fakticky práva
   administrátora). Platí hned; v seznamu uživatelů jsou vidět u role. Technik provádí kontroly
   v terénu, upravuje a zakládá artikly a smí **importovat** evidenci (menu Import). Reset hesla a deaktivace
   uživatele okamžitě odhlásí ze všech zařízení. **Smazat uživatele** (v jeho úpravě, s
   potvrzením) účet zruší: nepřihlásí se a zmizí ze seznamu. Jeho jméno zůstane u provedených
   kontrol a v auditu a e-mail jde použít pro nový účet. Vlastní účet ani posledního
   administrátora smazat nejde.
8. **Import (XLSX/CSV):**
   - Zvolte zákazníka, provozovnu a typ vybavení. **Stáhnout šablonu** dá XLSX se správnými
     sloupci, číselníky jako rozbalovací seznam a listem _Nápověda_.
   - Nahrajte soubor (XLSX nebo CSV do 10 MB a 20 000 řádků). CSV může být v UTF-8 i ve
     Windows-1250 a oddělovač (`;`, `,`, tabulátor) se pozná sám. Starý formát `.xls` uložte
     v Excelu jako `.xlsx`.
   - **Mapování:** ke každému poli vyberte sloupec, vedle uvidíte ukázku hodnot. Systém navrhne
     sloupce podle záhlaví a pro daný typ si pamatuje poslední použité mapování. Umístění může
     být ve více sloupcích (Hala, Řada, Pozice) nebo v jednom s oddělovačem (`Hala A / Řada 1`).
   - **Hodnoty…** u každého pole (platí jen pro to jedno pole, ne pro celý soubor):
     - _Hodnota pro všechny artikly_ se použije, když pole v souboru nemá sloupec, nebo když je
       buňka prázdná (např. nosnost „150 kg“). Při aktualizaci nepřepíše vyplněnou hodnotu
       artiklu.
     - _Nahradit hodnoty ve sloupci_ ukáže všechny hodnoty sloupce s počtem řádků. Ke každé
       můžete zadat náhradu (např. „Kolo“ → „Opěrný“) a ta platí pro všechny řádky. Velikost
       písmen ani diakritika nehrají roli.
     - _Vynechat_ u hodnoty ji nenaimportuje (pole zůstane prázdné).
     - Náhrady i hodnoty si systém zapamatuje s mapováním typu pro příští soubor.
   - **Číslo TZ a Označení** mají také **Hodnoty…** (náhrady a vynechání, sloupec „Převezme se
     jako“ ukáže, co z hodnoty bude):
     - Když je v jednom sloupci u některých řádků číslo TZ a u jiných označení, vyberte ten
       sloupec pro obojí. Platné číslo TZ (`12447`) půjde do čísla, ostatní (`15-RVLS`) do
       označení.
     - Hodnota ve sloupci Číslo TZ, která není číslo TZ, se převezme jako označení, pokud ho
       řádek nemá; jinak se artikl naimportuje bez čísla (varování).
     - Řádky bez čísla TZ se naimportují bez čísla (regály, nebo číslo doplníte na provozovně).
       Přepínač _Artiklům bez čísla TZ přidělit další volné číslo_ je ve výchozím stavu
       vypnutý.
     - Při aktualizaci se artikl bez čísla najde podle označení a číslo z řádku se mu doplní.
   - **Režim:** _Jen nové artikly_ (existující číslo je chyba), nebo _Nové i aktualizovat
     existující_. Při aktualizaci prázdná buňka hodnotu artiklu nemaže.
   - **Kontrola:** ukáže, co se založí, aktualizuje a které řádky mají chybu a proč. Do databáze
     se zatím nic nezapsalo.
     - _Varování_ (hodnota převzatá jako text, nová hodnota číselníku, chybějící povinný údaj)
       import nezastaví. Takové hodnoty doplníte nebo opravíte u artiklu.
     - **Seznam problémů:** každá nevyhovující hodnota pole je tu jednou i s počtem řádků.
       _Nahradit_ ji změní za jinou hodnotu ve všech řádcích toho pole. _Přijmout_ ji
       naimportuje tak, jak je. _Přeskočit_ ji nenaimportuje a pole zůstane prázdné. Po náhradě
       nebo přeskočení se kontrola spustí znovu a náhrady se zapamatují s mapováním.
     - _Chyby_ (neplatné nebo duplicitní číslo, obsazený QR kód) opravte v souboru, nebo
       zaškrtněte _Přeskočit řádky s chybami_.
   - **Importovat:** proběhne najednou v jedné transakci, takže buď vše, nebo nic. Chybějící
     umístění se založí. Každý artikl má záznam
     v auditu.
9. **Nastavení** (administrátor):
   - Název firmy, IČO, adresa a kontakty.
   - **Datum vydání formuláře** a **Verze** v hlavičce stránek: datum vydání formuláře je den,
     kdy byl text protokolu interně schválen, a nastavuje se u každého typu vybavení (Typy
     vybavení → _Datum vydání formuláře_); protokol více typů vezme nejnovější z nich. Zde
     vyplněné datum platí pro typy bez vlastního, prázdné = v hlavičce nic. Verze: prázdné = 1,
     po každém znovuotevření o 1 víc.
   - **Oprávnění technika** má každý uživatel ve svém profilu (**Můj účet → Profil technika**,
     administrátor i v Uživatelé): **obecné** a **pro každý typ vybavení** zvlášť (vázací
     prostředky, regály…). Pod podpisem se tiskne oprávnění vedoucího technika pro typy
     v protokolu: u jednoho typu jen jeho oprávnění, u více typů po řádcích „Typ: oprávnění“;
     typy bez vlastního oprávnění použijí obecné.
   - Logo (PNG/JPEG), datum vydání a verze formuláře (hlavička stránek), text v zápatí stránek
     a doplňující text na konec protokolu.
   - Text o rozsahu kontroly je u každého typu vybavení v **Typy vybavení → Text protokolu**.
     Používá zástupné údaje (Naše firma, Zákazník, Provozovna, Datum kontroly…).
10. **Kontroly:**
    - Přehled otevřených a uzavřených kontrol s postupem a počtem závad. Řádek otevře detail
      s výsledky všech artiklů (filtry Závady a Nezkontrolované).
    - **Klepnutím na řádek** se otevře artikl: jde opravit výsledek (výsledek, popis závady,
      zahrnutí do protokolu), prohlížet, přidávat a mazat fotky a přesouvat je mezi _Fotky
      závady_ (tisknou se do protokolu) a _Fotky artiklu_ (štítek, celkový pohled – netisknou
      se), a upravit artikl (označení, pole, umístění). Výsledek a fotky jdou měnit jen
      u otevřené kontroly, oprava se zapíše jako nový výsledek a do auditu.
    - **Příští kontrola** se u otevřené kontroly ukazuje podle intervalů (datum kontroly + interval).
      Při uzavření dostane každý artikl příští kontrolu podle svého intervalu: **artikl → hala
      (umístění) → provozovna → typ vybavení** (výchozí 12 měsíců). Interval se nastavuje u artiklu
      (Interval kontrol), u umístění (menu umístění → Upravit) a u provozovny. Vyplněné datum
      v dialogu uzavření platí pro všechny artikly.
    - **Uzavření kontroly** smaže ze serveru fotky závad z předchozích kontrol stejných artiklů
      (nahradí je fotky nové kontroly). Dialog ukáže, kolik jich bude, a připomene zálohu přes
      Export → Fotky (ZIP) u předchozí kontroly. Vypnout to jde v Nastavení.
    - Ve sloupci **Fotky** je u závady s fotkami zaškrtávátko **do protokolu**: vypnuté fotky se
      do protokolu netisknou (zůstávají v exportu). Jde měnit, dokud je kontrola otevřená;
      změna se zapíše do auditu.
    - **Kontrola více typů najednou:** v terénu se při zahájení zvolí více typů vybavení (nebo
      žádný = všechny). V kanceláři v náhledu protokolu **Typy vybavení v protokolu**: prázdné =
      všechny typy v jednom protokolu s texty všech kategorií, nebo libovolná kombinace, nebo
      jeden typ (soubor má typ v názvu). **Stáhnout → PDF – každý typ zvlášť (ZIP)** vytvoří
      zvláštní protokol pro každý typ najednou.
    - **Protokol:** náhled přesně v podobě tisku, **Tisk** a **Stáhnout**: PDF (A4), PDF se
      dvěma stranami na list (A4 na šířku; Příloha 1 na šířku dostane celý list sama) a Word (DOCX, dá se dál upravovat). Dokud kontrola
      není uzavřená, je protokol označený jako předběžný.
    - **Rozvržení protokolu** se volí samo, aby měl protokol co nejméně stran:
      - Když se tabulka vybavení vejde na první stranu, je v protokolu. Když ne, protokol na ni
        jen odkáže („Kontrolované vybavení viz Příloha 1 – tabulka kontrolovaného vybavení“)
        a vytiskne ji na konci na A4 na šířku se zvolenými sloupci (číslo TZ, označení, typ,
        umístění, schopno bezpečného provozu, poznámka…). Nezpůsobilé vybavení je tučně
        a červeně. Přepínač _Tabulku vybavení vždy jako Přílohu 1_ ji tam dá vždy.
      - Závady jsou seskupené podle závažnosti (červené, bránící bezpečnému provozu, žluté, zelené, nebránící bezpečnému provozu – co znamenají,
        je napsáno jednou u skupiny) a pak podle pracoviště (hala). Karty jsou kompaktní: číslo TZ,
        označení, řada a pozice, popis a fotky, v jednom až třech sloupcích.
      - Přepínač **Co nejkratší protokol** (zapamatuje se) vždy zvolí nejmenší fotky (3,5 cm)
        a víc sloupců závad, i když by se protokol vešel do 8 stran.
      - Přepínač **Fotodokumentace kontroly** (zapamatuje se): vypnutý vynechá celkové fotky
        kontroly (hala, přístup), třeba když jsou jen pro vás. Fotky závad zůstávají.
      - Přepínač **Nezkontrolované v tabulce** (zapamatuje se): vypnutý vynechá artikly bez
        výsledku z tabulky vybavení i z přílohy 1.
      - V pokynech pro protokol tlačítko _Vložit pokyny typu…_ vloží přednastavený text
        kteréhokoli typu vybavení.
      - Závady zapsané jako bubliny: závažné jsou v protokolu červeně a tučně, ostatní černě.
        Nadpisy závad nebránících provozu jsou černé.
      - **Pokyny k provádění kontrol** jdou v náhledu upravit pro tento protokol (u každého
        typu / kategorie), stejně jako úvodní text; typ vybavení se nemění.
      - **Další zjištění** (v náhledu, _Přidat zjištění_): text a fotky na konec závad, např.
        závada mnoha kusů jednoho druhu. V protokolu jsou za kartami závad pod nadpisem _Další
        zjištění_. Jen u otevřené kontroly.
      - Přepínač **Kontrola pracovišť (úvodní text)** (zapamatuje se): vypnutý vynechá úvodní
        text za tabulkou s datem.
      - Přepínač **Jen vybavení se závadou** (zapamatuje se): pro firmy, které evidují jen
        závadné kusy. Tabulka i příloha 1 obsahují jen artikly se závadou a pod údaji o kontrole
        je u každého typu věta „zkontrolováno celkem N ks, v protokolu je uvedeno jen vybavení
        se závadou“. Počet N zadáte v detailu kontroly v části **Fotky kontroly a počty**
        (_Zkontrolováno celkem_; prázdné = počet zkontrolovaných artiklů), zadat ho může i
        technik v terénu.
      - **Úvodní text protokolu** (u typu vybavení) se tiskne hned za tabulkou s datem
        kontroly, nad tabulkou vybavení – jen u typů se zapnutým přepínačem **Kontrola
        pracovišť** (vybavení pracovišť, vozíky). Žebříky a regály úvod nemají. Tlačítko _Vzorový text…_ nabízí připravené texty
        (regály, vozíky a mobilní vybavení pracovišť, paletové vozíky, žebříky, pevné žebříky,
        vázací prostředky, ostatní vybavení). Typy z knihovny ho mají vyplněný, stávající typy
        dostaly vzor podle názvu. Text _Pokyny k provádění kontrol_ zůstává na konci protokolu.
      - **Úvodní text tohoto protokolu** (v náhledu protokolu, u každého typu): text předvyplněný
        údaji této kontroly můžete upravit jen pro ni, např. „Byla zkontrolována pracoviště
        v Hale C1“. Typ vybavení se nemění; _Vrátit text typu_ vrátí původní znění. Jde to jen
        u otevřené kontroly. Značka `{{provozovna}}` vypíše název provozovny, `{{pracoviste}}`
        haly z umístění artiklů, `{{pocet Žebřík}}` počet jedné kategorie. Značky se doplní až
        při tisku, takže po změně počtu se text sám opraví. Text uložený před touto úpravou
        (s čísly napevno) vrátíte tlačítkem _Vrátit text typu_.
      - **Kategorie v protokolu** (u typu vybavení): typy se stejnou kategorií se v protokolu
        vypíšou dohromady pod jejím názvem – jedna tabulka, jeden úvod, sečtené počty. Ruční
        vozíky, rudly a kontejnery mají kategorii _Technické vybavení – ostatní_, v evidenci
        zůstávají zvlášť a u artiklů v tabulce je dál jejich vlastní popis.
      - Protokol s **více typy** má jeden úvod: celý úvod hlavní části (technické vybavení –
        ostatní, jinak prvního typu) a na konci „Dále byla provedena kontrola: • Žebřík – 5 ks“
        za ostatní typy. V náhledu se upravuje jako
        _Úvodní text tohoto protokolu – všechny typy_. Protokol jednoho typu má úvod toho typu.
      - Do textu protokolu u typu vybavení můžete psát značky `{{pocet_zkontrolovanych}}`,
        `{{pracoviste}}` (odrážky s halami) a `{{foto_nalepky}}` (na samostatném řádku: vloží
        fotku nálepky). Fotku nálepky vyfotí technik v terénu, nebo v detailu kontroly označíte
        celkovou fotku tlačítkem _Použít jako nálepku_. Příklad textu:

        ```
        Dne {{datum_kontroly}} byla provedena kontrola mobilního vybavení pracovišť.
        Byla zkontrolována pracoviště:
        {{pracoviste}}

        Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} mobilních zařízení. Byla označena
        nálepkou s datem příští kontroly a nosností:

        {{foto_nalepky}}

        Ostatní technické vybavení (nábytek, nářadí a pomůcky) označeno nebylo.
        ```

      - Volba _Všechny / Červené a žluté / Jen červené_ je vidět jen u kontrol s regály.
      - Fotky mají kolem 5 cm na výšku (nejlépe se čtou), dokud má protokol nejvýš 8 stran.
        U delších protokolů se volí nejmenší rozměry, nikdy ale pod 3,5 cm. Fotky se vkládají
        v rozlišení 300 dpi přesně podle tištěné velikosti, mírně oříznuté (až na čtverec), aby
        se dvě vešly vedle sebe.
      - Karty závad jsou v řadách po 1–3. Karty jedné řady jsou zarovnané a stejně vysoké a řada
        se nikdy nerozdělí na dvě stránky (popis závady zůstane u svých fotek).
      - Volba **Všechny závady / Červené a žluté / Jen červené** určuje, které závady dostanou
        v protokolu kartu s fotkami. Tabulka vybavení dál uvádí výsledky všech artiklů.
      - Varování a podpisy se vejdou-li, pokračují na první straně a závady na straně s texty.
      - **Stáhnout → Jen příloha 1** vytiskne tabulku samostatně (PDF nebo Word).
      - Výběr sloupců si prohlížeč pamatuje. Fotky z iPadu se v protokolu objeví,
        až se odešlou (stav „Vše odesláno“).
    - **Filtry** nad tabulkou výsledků: hala, typ vybavení, technik, den kontroly a hledání
      (číslo TZ, označení, popis závady). Počty u _Vše / V pořádku / Závady / Vyřazené /
      Nezkontrolované_ se řídí ostatními filtry; šipky v detailu artiklu procházejí jen
      vyfiltrované řádky. _Zrušit filtry_ vrátí celý seznam.
    - **Uzavřít kontrolu:** výsledky se uzamknou a zkontrolované artikly dostanou datum příští
      kontroly. Je to buď zadané datum, nebo datum kontroly plus interval typu (obvykle 12 měsíců).
      Nezkontrolované artikly se v protokolu uvedou jako nezkontrolované.
    - **Znovu otevřít:** jen s uvedením důvodu, zapíše se do auditu.
    - **Smazat kontrolu** (administrátor): smaže kontrolu i s výsledky a fotkami závad, např.
      zkušební kontrolu. Nejde vrátit zpět; artikly zůstanou a datum příští kontroly ani
      vyřazení z provozu, které kontrola zapsala, se nemění. Zapíše se do historie změn.
    - **Export:**
      - **Datum kontroly** artiklu je den, kdy technik výsledek poprvé zapsal; pozdější úpravy ho
        nemění. Při úpravě výsledku v kanceláři je volba _Změnit datum kontroly na dnešek_
        (výchozí vypnutá). Protokol uvede v „Kontrola provedena dne“ všechny dny, kdy se
        kontrolovalo (kontrola na dvakrát), a Příloha 1 má vždy sloupec _Datum kontroly_.
      - **Příští kontrola** v exportu i v příloze je vyplněná už před uzavřením: datum kontroly
        - interval artiklu (stejně jako ji pak zapíše uzavření).
      - Fotky v ZIP stahuje přímo prohlížeč (i stovky fotek): soubor se ukládá, jak přichází, a
        průběh ukazuje prohlížeč.
      - _Výsledky – Excel_: list se souhrnem a list pro každý typ vybavení s jeho poli.
      - _Výsledky – CSV_: jedna tabulka, otevře se rovnou v českém Excelu.
      - _Fotky (ZIP s popisy)_: fotky závad pojmenované podle čísla artiklu (`10001_01.jpg`),
        fotky artiklů (`10001_artikl_01.jpg`),
        fotky kontroly (`kontrola_01.jpg`) a seznam `fotky.csv`. Popis (artikl, umístění,
        závada, technik) je zapsaný přímo ve fotce (EXIF/IPTC), takže ho ukáže i prohlížeč fotek.
        V ukázce na GitHub Pages fotky popis nemají. Volby _Všechny fotky_, _Jen fotky závad_
        (`fotky-zavady-….zip`) a _Jen fotky artiklů_ (`fotky-artikly-….zip`) ukazují počet fotek;
        prázdná volba je zašedlá.
