ALTER TABLE "businesses" ADD COLUMN "account_holder_name" varchar(200);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "bank_account_number" varchar(34);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "bank_name" varchar(200);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "branch_name" varchar(200);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "ifsc_code" varchar(11);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "bank_city" varchar(100);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "bank_state" varchar(100);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "transfer_modes" jsonb;