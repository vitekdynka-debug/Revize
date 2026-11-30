ALTER TABLE "equipment_type" ADD COLUMN "protocol_intro" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Existing types get the sample introduction matching their name (ADR-0024).
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola regálových systémů dle ČSN EN 15635.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} regálů.
Zkontrolované kusy byly označeny nálepkou s vyznačením data příští kontroly a nosnosti:

{{foto_nalepky}}$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%regál%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola pevných žebříků dle ČSN EN ISO 14122-4.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} pevných žebříků.
Zkontrolované kusy byly označeny nálepkou s vyznačením data příští kontroly a nosnosti:

{{foto_nalepky}}$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%pevn%žebř%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola přenosných žebříků dle ČSN EN 131.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} žebříků.
Zkontrolované kusy byly označeny nálepkou s vyznačením data příští kontroly a nosnosti:

{{foto_nalepky}}$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%žebř%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola vázacích prostředků.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} vázacích prostředků.$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%vázac%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola ocelových konstrukcí.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} ocelových konstrukcí.$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%ocel%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola sekčních vrat.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} sekčních vrat.$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%vrat%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola pojízdných lešení.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} pojízdných lešení.
Zkontrolované kusy byly označeny nálepkou s vyznačením data příští kontroly a nosnosti:

{{foto_nalepky}}$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%lešen%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola osobních ochranných pracovních prostředků.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} kusů OOPP.$intro$ WHERE "protocol_intro" = '' AND ("name" ILIKE '%oopp%' OR "name" ILIKE '%ochrann%');--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola paletových vozíků.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} paletových vozíků.
Zkontrolované kusy byly označeny nálepkou s vyznačením data příští kontroly a nosnosti:

{{foto_nalepky}}$intro$ WHERE "protocol_intro" = '' AND "name" ILIKE '%paletov%vozík%';--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola mobilního vybavení pracovišť: pomocných vozíčků, mobilních montážních stolů a přípravků a mobilních zásobníků na materiál (zařízení opatřená pojezdovými kolečky) a vybavení pracovišť (nábytek, podpěry na materiál, pomocné regály, nářadí a pomůcky).
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} mobilních zařízení, pomocných regálů a podpěr na materiál.
Tyto zkontrolované mobilní prostředky, pomocné regály a podpěry na materiál byly označeny nálepkou s vyznačením data příští kontroly a nosnosti:

{{foto_nalepky}}

Ostatní technické vybavení jako zejména nábytek, nářadí a pomůcky po kontrole označeno nebylo.$intro$ WHERE "protocol_intro" = '' AND ("name" ILIKE '%vozík%' OR "name" ILIKE '%rudl%' OR "name" ILIKE '%kontejner%' OR "name" ILIKE '%mobiln%' OR "name" ILIKE '%ostatní%');--> statement-breakpoint
UPDATE "equipment_type" SET "protocol_intro" = $intro$Dne {{datum_kontroly}} byla provedena kontrola technického vybavení.
Byla zkontrolována pracoviště:
{{pracoviste}}

Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} kusů technického vybavení.$intro$ WHERE "protocol_intro" = '' AND true;
