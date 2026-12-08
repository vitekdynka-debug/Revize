# ADR-0024: Protokol jen se závadným vybavením, počet kusů a fotka nálepky

**Stav:** přijato (2026-11-30)

## Kontext

Některé firmy neevidují všechno vybavení (např. ruční vozíky), v systému jsou jen kusy se
závadou. Protokol pak musí říct, kolik kusů se zkontrolovalo celkem, že tabulka obsahuje jen
vybavení se závadou, a ukázat nálepku, kterou se zkontrolované kusy označují (nosnost, datum
příští kontroly). Artikly bez závady (např. žebřík) do takového protokolu nepatří.

## Rozhodnutí

- **Počet zkontrolovaných kusů se ukládá ke kontrole, po typech vybavení**
  (`inspection.checked_counts`, `{typeId: počet}`). Zadává ho technik v terénu (panel _Fotky
  kontroly a počty_, přes frontu zápisů) nebo kancelář v detailu kontroly
  (`PUT /inspections/:id/checked-counts/:equipmentTypeId`). Prázdné = počet artiklů s výsledkem.
  Uzavřená kontrola ho nemění; každá změna je v historii změn.
- **Režim „jen se závadou“ je přepínač při generování protokolu** (`?items=defects`,
  zapamatuje se v prohlížeči). Tabulka na první straně i příloha 1 obsahují jen artikly se
  závadou (jak se tisknou: drobná závada regálu vynechaná z protokolu se nepočítá), nadpisy to
  říkají („Technické vybavení se závadou“, „Příloha 1 – tabulka kontrolovaného vybavení, které
  vykazovalo závady“) a pod údaji o kontrole je u každého typu věta „zkontrolováno celkem N ks,
  v protokolu je uvedeno jen vybavení se závadou (M ks)“.
- **Fotka nálepky patří ke kontrole** (`photo.purpose = 'label'`): technik ji vyfotí v terénu
  zvlášť, kancelář může kteroukoli celkovou fotku kontroly označit jako nálepku a zpět
  (`PUT /photos/:id/purpose`). Do Fotodokumentace nejde.
- **Text protokolu u typu vybavení** dostal značky `{{pocet_zkontrolovanych}}`, `{{pracoviste}}`
  (odrážky s halami, kde se typ kontroloval) a `{{foto_nalepky}}` (na samostatném řádku: fotky
  nálepky, 2 cm na výšku, neořezané – poměr stran jako po oříznutí v aplikaci). Text jako „Celkem bylo zkontrolováno {{pocet_zkontrolovanych}}
  mobilních zařízení…“ si tak uživatel napíše sám, pro každý typ jinak.

## Důsledky

- Migrace `0021_checked_counts_label_photo` (dva nové sloupce, výchozí hodnoty, nic se nemění).
- Stejné chování v PDF, náhledu, Wordu i v ukázce v prohlížeči.

## Doplnění 2026-11-30: úvodní text protokolu

- Typ vybavení má **úvodní text** (`equipment_type.protocol_intro`) zvlášť od pokynů ke kontrole:
  tiskne se hned za tabulkou s datem kontroly (PDF, náhled, Word), pokyny zůstávají na konci.
  Úvody typů v protokolu se jako pokyny tisknou každý jednou.
- Knihovna typů obsahuje vzorové úvody (`introText`, text pro mobilní vybavení pracovišť podle
  uživatele); editor typu je nabízí tlačítkem _Vzorový text…_ (`PROTOCOL_INTRO_SAMPLES`).
- Migrace `0022_protocol_intro` doplnila vzor stávajícím typům podle názvu (regál, pevný žebřík,
  žebřík, vázací, ocel, vrata, lešení, OOPP, paletový vozík, vozík/rudl/kontejner/mobilní/ostatní,
  jinak obecný text). Uživatel ho může upravit nebo smazat.
- Úvodní text jde v náhledu protokolu **upravit jen pro jednu kontrolu**
  (`inspection.protocol_intros`, `{typeId: text}`, `PUT /inspections/:id/protocol-intros/:typeId`,
  null = zpět text typu; jen otevřená kontrola, v historii změn). Uložený text může obsahovat
  značky, vyplní se při tisku.
- Protokol s více typy má **jeden úvod**: celý úvod hlavní sekce (technické vybavení –
  ostatní, jinak první typ s úvodem) a na konci „Dále byla provedena kontrola: • Žebřík – N ks“
  za ostatní typy. Obecný text (`combinedIntroTemplate`) jen když žádný typ úvod nemá. Upravený
  se ukládá pod klíčem `all`. Protokol jednoho typu má úvod toho typu (klíč = id typu).
- Popis artiklu pod kategorií začíná jeho vlastním typem („Ruční vozík s opěrnými tyčemi ·
  500 kg“); poznámka u typů vyhovuje / nevyhovuje je jen popis závady (ANO/NE říká zbytek);
  typ bez vypsaných artiklů nemá tabulku.

## Doplnění 2026-12-08: pokyny pro protokol a další zjištění

- Text _Pokyny k provádění kontrol_ jde upravit pro jednu kontrolu (`inspection.protocol_intros`
  pod klíčem `instructions:<vedoucí typ kategorie>`, se značkami, vyplní se při tisku).
- **Další zjištění** (`inspection_finding`: text, pořadí; fotky jsou fotky kontroly s
  `purpose = 'finding'` a `photo.finding_id`) se tisknou za kartami závad jako karty
  (PDF, náhled, Word); nejdou do Fotodokumentace. Zakládá je a maže kancelář v náhledu
  protokolu u otevřené kontroly (`GET|PUT|DELETE /inspections/:id/findings/:findingId`);
  smazání zjištění smaže i jeho fotky, smazání kontroly i zjištění.
