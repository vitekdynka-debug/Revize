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
  nálepky, 4,5 cm na výšku). Text jako „Celkem bylo zkontrolováno {{pocet_zkontrolovanych}}
  mobilních zařízení…“ si tak uživatel napíše sám, pro každý typ jinak.

## Důsledky

- Migrace `0021_checked_counts_label_photo` (dva nové sloupce, výchozí hodnoty, nic se nemění).
- Stejné chování v PDF, náhledu, Wordu i v ukázce v prohlížeči.
