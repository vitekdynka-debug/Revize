# ADR-0026: Závady jako bubliny a předběžný artikl

**Stav:** přijato (2026-12-08)

## Kontext

Popis závady technik psal jako prostý text oddělený čárkami. V protokolu je potřeba odlišit
závažné části (důvod vyřazení z provozu) od méně závažných. Dále je potřeba v terénu rychle
zaznamenat artikl jen fotkami (štítek, celkový pohled) a údaje opsat později v kanceláři.

## Rozhodnutí

- **Bubliny závady:** `inspection_result.defect_parts` (JSON `[{text, severe}]`). Technik píše
  část závady a Enter (nebo čárka) z ní udělá bublinu; klepnutím ji označí jako závažnou.
  `defect_description` se z bublin skládá (spojené čárkou), takže exporty, historie a starší
  klienti fungují beze změny; starší popisy se v editoru rozdělí na bubliny (všechny méně
  závažné). Nesplněný kontrolní bod přidá svou bublinu (závažnou u červeného bodu).
- V protokolu (PDF, náhled, Word) jsou závažné bubliny **červeně a tučně**, ostatní černě –
  v poznámce tabulky i na kartě závady.
- Nadpisy skupin závad, které nebrání provozu (žluté, zelené, „nebránící bezpečnému
  provozu“) a _Další zjištění_, jsou černé; červené jen pro závady bránící provozu.
- **Předběžný artikl:** `item.needs_details` (přepínač ve formuláři artiklu). V terénu stačí typ
  a fotky artiklu; v kanceláři filtr _K doplnění_ a štítek, fotky artiklu jsou v detailu vedle
  formuláře (otevřou se v plné velikosti). Kancelář po doplnění přepínač vypne.

## Důsledky

- Migrace `0028_defect_parts` a `0029_item_needs_details` (nové sloupce, výchozí hodnoty).
