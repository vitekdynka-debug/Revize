ALTER TABLE "equipment_type" ADD COLUMN "workplace_check" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Workplace equipment (carts and "Technické vybavení – ostatní") prints the introduction (ADR-0025).
UPDATE "equipment_type" SET "workplace_check" = true WHERE "name" = 'Technické vybavení – ostatní' OR "protocol_category" = 'Technické vybavení – ostatní';
