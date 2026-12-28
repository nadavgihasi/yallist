CREATE TABLE "trip_rides" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"seats" integer,
	"place" text,
	"leaves_at" text,
	"driver_id" uuid,
	"since" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_rides_trip_id_user_id_pk" PRIMARY KEY("trip_id","user_id"),
	CONSTRAINT "trip_rides_kind_check" CHECK ("trip_rides"."kind" in ('car', 'seat', 'own')),
	CONSTRAINT "trip_rides_seats_check" CHECK (("trip_rides"."kind" = 'car') = ("trip_rides"."seats" is not null) and "trip_rides"."seats" between 1 and 8),
	CONSTRAINT "trip_rides_driver_check" CHECK (("trip_rides"."kind" = 'seat') = ("trip_rides"."driver_id" is not null) and "trip_rides"."driver_id" <> "trip_rides"."user_id")
);
--> statement-breakpoint
ALTER TABLE "trip_rides" ADD CONSTRAINT "trip_rides_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_rides" ADD CONSTRAINT "trip_rides_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_rides" ADD CONSTRAINT "trip_rides_driver_id_profiles_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;