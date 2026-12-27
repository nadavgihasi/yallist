ALTER TABLE "activity" ADD COLUMN "from_user" uuid;--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "to_user" uuid;--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_from_user_profiles_id_fk" FOREIGN KEY ("from_user") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_to_user_profiles_id_fk" FOREIGN KEY ("to_user") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;