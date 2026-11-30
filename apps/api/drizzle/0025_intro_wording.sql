-- The user's wording of the introductions: "Byly zkontrolovány pracoviště:" (ADR-0024).
UPDATE "equipment_type" SET "protocol_intro" = replace("protocol_intro", 'Byla zkontrolována pracoviště:', 'Byly zkontrolovány pracoviště:') WHERE "protocol_intro" LIKE '%Byla zkontrolována pracoviště:%';
