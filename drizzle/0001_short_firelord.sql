CREATE INDEX "idx_credit_notes_business_deleted" ON "credit_notes" USING btree ("business_id","is_deleted");--> statement-breakpoint
CREATE INDEX "idx_invoices_business_deleted" ON "invoices" USING btree ("business_id","is_deleted");--> statement-breakpoint
CREATE INDEX "idx_invoices_business_status" ON "invoices" USING btree ("business_id","status");--> statement-breakpoint
CREATE INDEX "idx_parties_business_deleted" ON "parties" USING btree ("business_id","is_deleted");--> statement-breakpoint
CREATE INDEX "idx_products_business_deleted" ON "products" USING btree ("business_id","is_deleted");--> statement-breakpoint
CREATE INDEX "idx_subscriptions_business_status" ON "subscriptions" USING btree ("business_id","status");