CREATE TABLE "units" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer,
	"value" varchar(50) NOT NULL,
	"label" varchar(100) NOT NULL,
	"type" varchar(20) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_units_business_id" ON "units" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_units_type" ON "units" USING btree ("type");
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_units_global_value" ON "units" ("value") WHERE "business_id" IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_units_business_value" ON "units" ("business_id","value") WHERE "business_id" IS NOT NULL;
--> statement-breakpoint
INSERT INTO "units" ("business_id", "value", "label", "type") VALUES
(NULL, 'nos', 'Numbers (nos)', 'STOCK'),
(NULL, 'pcs', 'Pieces (pcs)', 'STOCK'),
(NULL, 'kg', 'Kilograms (kg)', 'STOCK'),
(NULL, 'g', 'Grams (g)', 'STOCK'),
(NULL, 'l', 'Litres (l)', 'STOCK'),
(NULL, 'ml', 'Millilitres (ml)', 'STOCK'),
(NULL, 'm', 'Metres (m)', 'STOCK'),
(NULL, 'sqft', 'Square feet (sqft)', 'STOCK'),
(NULL, 'sqm', 'Square metres (sqm)', 'STOCK'),
(NULL, 'box', 'Box', 'STOCK'),
(NULL, 'pack', 'Pack', 'STOCK'),
(NULL, 'set', 'Set', 'STOCK'),
(NULL, 'doz', 'Dozen (doz)', 'STOCK'),
(NULL, 'carton', 'Carton', 'STOCK'),
(NULL, 'bottle', 'Bottle', 'STOCK'),
(NULL, 'bag', 'Bag', 'STOCK'),
(NULL, 'roll', 'Roll', 'STOCK'),
(NULL, 'pair', 'Pair', 'STOCK'),
(NULL, 'hr', 'Hours (hr)', 'SERVICE'),
(NULL, 'day', 'Day', 'SERVICE'),
(NULL, 'week', 'Week', 'SERVICE'),
(NULL, 'project', 'Project', 'SERVICE'),
(NULL, 'task', 'Task', 'SERVICE'),
(NULL, 'session', 'Session', 'SERVICE'),
(NULL, 'visit', 'Visit', 'SERVICE'),
(NULL, 'job', 'Job', 'SERVICE');