# Terén – návod pro techniky (M5)

Terénní režim je na adrese `https://<server>/admin/teren` (ukázka se smyšlenými daty na
`https://<server>/ukazka/teren`) a v ukázkové verzi na
`https://vitekdynka-debug.github.io/Revize/app/teren`. Technik (role Technik) se sem dostane
rovnou po přihlášení, administrátor přes menu **Kontroly v terénu**.

Na iPadu otevřete adresu v Safari a zvolte **Sdílet → Přidat na plochu**. Aplikace se pak spouští
přes celou obrazovku jako běžná aplikace.

## Zahájení kontroly

1. Klepněte na **Zahájit kontrolu**.
2. Vyberte zákazníka a provozovnu.
3. Případně vyberte typy vybavení (nic nevybráno = všechny typy).
4. Datum je dnešní. Klepněte na **Zahájit**.

Rozpracované kontroly jsou na úvodní stránce i s postupem. Ke stejné kontrole se může připojit víc
techniků současně. Stačí v ní zapsat první výsledek.

## Práce v kontrole

- **Seznam** je seřazený podle umístění (hala › řada › pozice) a čísla artiklu.
  - Filtry: _Nezkontrolované_ / _Závady_ / _Vše_, hala, typ a hledání (číslo TZ, označení,
    QR kód, výrobce…). Označení se hledá bez ohledu na velká písmena a pomlčky (`ž01` najde
    „Ž-01“).
  - Nahoře je počet zkontrolovaných a počty v pořádku, závad a vyřazených. Počty se řídí
    filtrem haly, typu a hledání (vyfiltrované regály = kolik regálů zbývá); celkový stav je
    vedle v závorce.
  - V řádku je druh a typ artiklu, např. _Paletový regál_ (pole Typ regálu + typ Regál).
  - Klepnutím na řádek otevřete kartu artiklu. Po uložení výsledku se vrátíte do seznamu.
  - Na kartě jsou šipky **‹ ›** na předchozí a další artikl seznamu (v pořadí a s filtry
    seznamu).
- **Skenovat:** kamera zůstává zapnutá mezi artikly.
  - Načte se jen kód pod křížem a teprve po třech shodných přečteních, takže sousední štítky na
    archu nevadí.
  - Po zavření karty se pokračuje dalším kódem.
  - **Zavřít** skener ukončí. U podporovaných zařízení je k dispozici svítilna a zoom.
- **Číslo:**
  - Pětimístné číslo se otevře samo po páté číslici.
  - Čtyřmístné číslo zadejte s nulou na začátku (`04001`).
  - Jiné délky potvrďte **OK**.
  - **Označení** bez klávesnice: nad číslicemi jsou tlačítka s písmennými částmi označení
    artiklů v kontrole (např. **Ž**, **NH**, **AG**, **ŽLS**). Zadejte je v pořadí jako na
    štítku: **AG** + 01 najde AG01, 01 + **ŽLS** najde 01-ŽLS (pomlčky a mezery se nepočítají).
    Artikl se otevře sám, jakmile označení jednoznačně odpovídá; jinak potvrďte **OK**.
- **Bluetooth čtečka** v režimu klávesnice funguje kdykoli, když je otevřená kontrola. Najde
  artikl podle QR kódu, čísla TZ i označení.
- **Neznámý kód:** aplikace nabídne **Založit artikl s tímto kódem**. QR kód se předvyplní.
  Je-li v kódu číslo TZ (štítek z tiskárny), nabídne **Založit artikl s číslem TZ …** a předvyplní
  číslo TZ. Má-li kontrola artikly **bez čísla TZ** (regály, nebo číslo chybělo v evidenci),
  nabídne i **Přiřadit číslo TZ … artiklu bez čísla**: předvybraný je artikl, jehož kartu jste
  měli otevřenou naposledy (najděte ho podle označení, pak naskenujte štítek).
- **QR kódy na štítcích:** stačí, když tiskárna do QR kódu vloží jen číslo TZ (`12447`). Aplikace
  přečte i text jako na štítku (`TZ: 12 447`, `TZ12447`). V aplikaci se pak nic nepáruje, artikl
  se najde podle čísla TZ. Doporučení pro tisk: kód aspoň 15–20 mm, korekce chyb Q, kolem volný
  okraj, matný povrch.
- **Nové umístění:** ve formuláři nového artiklu je pod polem Umístění tlačítko **Nové
  umístění**. Vyberete nadřazené umístění (např. Hala A) a napíšete název (např. Řada 9).
  Umístění se uloží do iPadu a odešle se před artiklem, takže funguje i bez signálu. Upravit nebo
  přesunout umístění jde jen v kanceláři.

Nový artikl jde v terénu uložit i bez povinných údajů (např. když chybí štítek s výrobcem);
kancelář ho pak najde přepínačem _Jen neúplné_ a doplní.

- **Typ vybavení** nabízí nejdřív typy, které v kontrole už jsou; ostatní jsou pod **Další
  typy…**.
- Textová pole (výrobce, popis…) při psaní nabízejí hodnoty, které už mají artikly v této
  kontrole.
- **Založit podobný** (na kartě artiklu) otevře nový artikl se stejným typem, umístěním a údaji;
  vyplníte jen číslo TZ a označení.
- **Počet kusů:** více stejných artiklů najednou (např. 4 ruční vozíky). Každý kus má svůj
  řádek s číslem TZ a označením, ostatní údaje jsou společné.

## Karta artiklu

- Ukazuje číslo, typ, umístění, QR kód, hodnoty polí a případný dřívější výsledek v této kontrole.
- **Kontrolní body:** u regálů (a typů, které je mají nastavené v kanceláři) je nad výsledkem
  přepínač **ANO / NE** pro každý bod, např. _Kotvení do podlahy_ a _Štítek s nosností_.
  Výchozí je ANO. **NE** vloží text bodu do popisu závady a nastaví žlutou závadu (u ostatních
  typů závadu nebránící provozu); popis můžete doplnit. S odpovědí NE nejde uložit V pořádku.
- **Regály** (typy se zapnutým hodnocením rizika podle ČSN EN 15635):
  - **V pořádku** uloží výsledek jedním klepnutím.
  - **Závada** má úroveň rizika. Napište popis, případně přidejte fotky závady a klepněte
    na **Uložit závadu**.
    - **Zelená:** poškození v mezích tolerance. Lze dále používat, poškození se zaznamená
      a sleduje při dalších kontrolách. V protokolu je „schopno bezpečného provozu: ANO“.
    - **Žlutá:** nebezpečné poškození. Poškozenou část vyprázdnit a do opravy nezaplňovat.
      Neopraví-li se do 4 týdnů, platí červené riziko. V protokolu je „NE“.
    - **Červená:** velmi vážné poškození. Okamžitě vyprázdnit a vyřadit z užívání až do opravy.
      Artikl se hned označí jako vyřazený. Vrátit ho do provozu může jen kancelář (s důvodem,
      zapíše se do auditu).
  - U zelené a žluté je zaškrtávátko **Zahrnout do protokolu** (výchozí zapnuté). Červená
    závada je v protokolu vždy.
- **Ostatní vybavení** (žebříky, pevné žebříky…):
  - **Vyhovuje** uloží výsledek jedním klepnutím.
  - **Závada – provoz možný:** závada nebránící bezpečnému provozu (např. chybí štítek,
    opotřebení). Vybavení zůstává v provozu, závada se zapíše do protokolu i s fotkami
    („schopno bezpečného provozu: ANO“).
  - **Nevyhovuje:** závada bránící bezpečnému provozu. Artikl se vyřadí z užívání až do opravy
    (jako červená u regálů), v protokolu je „NE“.
  - Obě závady jsou v protokolu vždy, každá ve své skupině. Popište závadu a klepněte na
    **Uložit závadu** / **Uložit – nevyhovuje**.
- U každé závady je zaškrtávátko **Zahrnout fotky do protokolu** (výchozí zapnuté). Vypnuté:
  fotky zůstanou u výsledku (export, kancelář), ale do protokolu se netisknou. Změnit to jde
  i v kanceláři.
- **Fotky artiklu** (výrobní štítek, celkový pohled) jdou přidat i u artiklu v pořádku. Když
  artikl ještě nemá výsledek nebo má závadu, aplikace se po klepnutí na **Vyfotit** zeptá, zda
  fotka patří **k závadě** (tiskne se do protokolu) nebo **k artiklu**. Zůstávají
  u artiklu i pro další kontroly.
- Hned po vyfocení se otevře **Upravit fotku**: tlačítky **Doleva** / **Doprava** fotku otočíte
  o 90°, tažením rohů ji oříznete (tažením uprostřed výřez posunete), **Celá** výřez zruší.
  **Šipka** a **Kolečko** přidají červenou značku, kterou ukážete na závadu: značku posunete
  tažením, bílým bodem změníte směr a délku šipky nebo velikost kolečka, **Smazat značku** odebere
  vybranou. Značky se vykreslí přímo do fotky (protokol, ZIP, kancelář).
  **Uložit fotku** ji teprve uloží do zařízení, **Zahodit** ji zahodí. Úprava se provede
  na původní fotce, kvalita se tím nesnižuje.
- **Upravit údaje** (vpravo nahoře na kartě) otevře formulář artiklu: číslo TZ, označení, QR kód,
  umístění, typ, příští kontrola a údaje typu (výrobce, nosnost…). Uloží se jen to, co jste
  změnili, nejdřív do zařízení a pak na server (funguje i bez signálu). Dole ve formuláři je
  **Vyřadit z evidence** (artikl už u zákazníka není): s důvodem, artikl zmizí ze seznamu kontroly,
  zůstane v historii a zapíše se do historie změn. Vrátit do evidence ho jde v kanceláři. Stav
  provozu a interval kontrol mění kancelář.
- Fotku zobrazíte klepnutím na náhled. Tam ji jde i smazat.
- **Rozepsaná závada** se průběžně ukládá do zařízení: popis zůstane, i když mezitím fotíte,
  kartu zavřete nebo se aplikace po focení znovu načte. Zmizí až po uložení výsledku.
- Klepnutím do vyplněného pole se kurzor postaví na konec textu.
- **Zrušit výsledek** vrátí artikl mezi nezkontrolované. Aplikace upozorní, kolik fotek
  závady se s výsledkem smaže; fotky artiklu zůstanou.

Když dva technici zapíšou tentýž artikl, platí výsledek zapsaný později. Ten přepsaný zůstane
v auditu.

## Popis závady jako bubliny

- Napište část závady a stiskněte **Enter** (nebo čárku) – vznikne bublina. Další část, Enter…
- Klepnutím na bublinu ji označíte jako **závažnou** (důvod vyřazení z provozu): zčervená
  a v protokolu bude červeně a tučně, ostatní černě. Křížkem bublinu odeberete.
- Text, který ještě není bublinou, se uloží také.

## Předběžný artikl

Když není čas opisovat štítek: nový artikl s přepínačem **Předběžný artikl** – stačí typ
(a umístění), pak na kartě artiklu vyfoťte štítek a artikl (_Fotky artiklu_). Kancelář údaje
doplní z fotek; v seznamu má artikl štítek _předběžný_.

## Fotky kontroly a ukončení

- **Fotky kontroly:** celkové fotky (hala, přístup, situace), které nepatří k žádnému artiklu.
- **Fotka nálepky:** ve stejném panelu zvlášť – nálepka s nosností a datem příští kontroly,
  vloží se do protokolu.
- **Zkontrolováno celkem:** tamtéž u každého typu vybavení počet kusů, které jste zkontrolovali,
  i když nejsou v evidenci (firmy, které evidují jen kusy se závadou). Uloží se v zařízení
  a odešle jako ostatní výsledky. Prázdné = počet zkontrolovaných artiklů.
- **Ukončit práci** ukáže souhrn a vrátí vás na úvodní stránku.
  - Výsledky se ukládají průběžně, takže nic dalšího ukládat nemusíte.
  - Kontrola zůstává otevřená. Uzavření, protokol a exporty dělá kancelář (M7).

## Práce bez signálu

- **Ukládání:** každý výsledek, fotka i nový artikl se nejdřív uloží do iPadu a teprve potom se
  ukáže jako uložený. Na server se odešle sám, jakmile je připojení. Zavřít aplikaci nebo vypnout
  iPad nevadí.
- **Stav v záhlaví:** _Vše odesláno_ / _Neodesláno: N_ / _Offline_ / _Vyžaduje pozornost_.
  Klepnutím zobrazíte seznam změn v zařízení. Jsou tam tlačítka **Odeslat nyní** a **Stáhnout
  neodeslaná data** (ZIP s daty a fotkami pro kancelář, kdyby se iPad už nikdy nepřipojil).
  Ikonka mráčku u artiklu v seznamu znamená, že jeho změny ještě čekají.
- **Před odjezdem** otevřete kontrolu, dokud máte signál. Seznam artiklů se uloží do iPadu.
- **Bez připojení nejde:** zahájit novou kontrolu, smazat fotku, která už je na serveru,
  a přihlásit se.
- **Odmítnutá změna** (např. číslo artiklu už mezitím založil někdo jiný) zůstane v seznamu jako
  _Vyžaduje pozornost_ s důvodem. Nic se nesmaže. Po vyřešení klepněte na **Zkusit znovu**.
- **Odhlášení:** pokud něco čeká na odeslání, aplikace se zeptá. Data zůstanou v iPadu a odešlou se
  po vašem dalším přihlášení.

## Ukázková verze

Na GitHub Pages jsou data jen v prohlížeči, ve kterém pracujete. Nezadávejte skutečná data
zákazníků. Obnovit ukázková data jde v uživatelském menu.

## iPad: klávesnice a Apple Pencil

- **Malá klávesnice velikosti iPhonu** je plovoucí klávesnice iPadu. Zapne se stažením
  klávesnice dvěma prsty k sobě (často omylem) a iPad si ji pamatuje. Plnou klávesnici vrátíte
  **roztažením malé klávesnice dvěma prsty** od sebe, nebo jejím přetažením ke spodnímu okraji.
  Plovoucí klávesnici iPad ukazuje také, když je aplikace v úzkém okně (Slide Over, úzký Split
  View nebo malé okno ve Stage Manageru). Aplikace typ klávesnice zvolit nemůže.
- S plnou klávesnicí se karta artiklu i formuláře posunou tak, aby pole, do kterého píšete,
  zůstalo nad klávesnicí; pod obsahem je místo, takže jde odrolovat i k tlačítku Uložit.

- **Malá klávesnice nebo jen lišta dole:** iPad ukáže místo klávesnice jen lištu, když je
  připojená Bluetooth klávesnice nebo **Bluetooth čtečka** (hlásí se jako klávesnice). Klávesnici
  vyvoláte podržením šipky ⌄ na liště nebo tlačítkem čtečky pro zobrazení klávesnice iOS (u většiny
  čteček dvojstisk spouště, viz návod čtečky). Malá plovoucí klávesnice se roztáhne zpět
  roztažením dvěma prsty.
- Pole pro označení a QR kód píší velkými písmeny a bez opravy slov, číslo TZ otevře číselnou
  klávesnici.
- **Apple Pencil:** všechna tlačítka reagují i na tužku, číselník i na rychlé klepání za sebou.
