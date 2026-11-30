# ADR-0025: Kategorie typu vybavení v protokolu

**Stav:** přijato (2026-11-30)

## Kontext

Ruční vozíky, rudly, rollkontejnery a podobné vybavení pracovišť se evidují jako samostatné
typy (vlastní pole, vlastní seznamy), ale v protokolu je zákazník chce vidět jen jako
„Technické vybavení – ostatní“: jednu tabulku, jeden úvod a jeden počet kusů.

## Rozhodnutí

- Typ vybavení má **kategorii v protokolu** (`equipment_type.protocol_category`, prázdná = název
  typu). Typy se stejnou kategorií (a typ, který se tak jmenuje) tvoří v protokolu jednu sekci:
  nadpis a tabulka pod názvem kategorie, sečtené počty zkontrolovaných kusů, pracoviště všech
  typů, jeden úvod (typu pojmenovaného jako kategorie, jinak prvního typu s úvodem; upravený
  pro kontrolu pod klíčem tohoto typu) a jejich pokyny, každý text jednou.
- Artikly si v tabulkách a přílohách nechávají vlastní popis (`itemTypeLabel`, např. „Ruční
  vozík na deskový materiál“), aby šly rozlišit.
- ZIP „protokol po typech“ dělá jeden protokol na kategorii.
- Knihovna: ruční vozík / rudl a rollkontejner mají kategorii „Technické vybavení – ostatní“
  a úvod pro mobilní vybavení pracovišť. Migrace `0024_protocol_category` ji doplnila
  stávajícím typům s názvem obsahujícím ruční vozík, vozíček, rudl, kontejner nebo pojízdný stůl
  (ne paletový vozík).

## Důsledky

- V editoru typu je pole _Kategorie v protokolu_ s nabídkou používaných kategorií a názvů typů.
- Protokol jen pro vybrané typy (výběr typů v náhledu) dál funguje po typech; typy jedné
  kategorie vybrané spolu dají jednu sekci.

## Doplnění 2026-11-30: kontrola pracovišť

- Typ má přepínač **Kontrola pracovišť** (`equipment_type.workplace_check`). Úvodní text
  protokolu se tiskne jen u takových typů (vybavení pracovišť, vozíky); protokol žebříků nebo
  regálů úvod nemá. V protokolu s více typy je úvod kontroly pracovišť a ostatní typy se do něj
  doplní („Dále byla provedena kontrola: …“); bez kontroly pracovišť není úvod žádný, pokud ho
  kancelář pro protokol nenapíše sama.
- Knihovna: technické vybavení – ostatní, ruční vozík / rudl a rollkontejner mají přepínač
  zapnutý; migrace `0026_workplace_check` ho zapnula typu „Technické vybavení – ostatní“ a typům
  této kategorie.
- V kanceláři jde ve formuláři artiklu založit nové umístění (dosud jen v terénu).
