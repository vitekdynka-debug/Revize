ALTER TABLE "equipment_type" ADD COLUMN "protocol_category" text;--> statement-breakpoint
-- Hand carts, trolleys and containers are printed as "Technické vybavení – ostatní" (ADR-0025).
UPDATE "equipment_type" SET "protocol_category" = 'Technické vybavení – ostatní' WHERE "protocol_category" IS NULL AND "name" <> 'Technické vybavení – ostatní' AND "name" NOT ILIKE '%paletov%' AND ("name" ILIKE '%ruční vozík%' OR "name" ILIKE '%vozíč%' OR "name" ILIKE '%rudl%' OR "name" ILIKE '%kontejner%' OR "name" ILIKE '%pojízdn%stůl%');
