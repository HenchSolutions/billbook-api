DROP INDEX "idx_parties_business_deleted";--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_parties_business_active" ON "parties" USING btree ("business_id","is_active");--> statement-breakpoint
ALTER TABLE "parties" DROP COLUMN "is_deleted";--> statement-breakpoint
ALTER TABLE "parties" DROP COLUMN "deleted_at";