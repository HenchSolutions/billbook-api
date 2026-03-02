DROP INDEX "idx_items_business_deleted";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_items_business_active" ON "items" USING btree ("business_id","is_active");--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "is_deleted";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "deleted_at";