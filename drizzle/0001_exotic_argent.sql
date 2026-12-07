CREATE TABLE "request_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "request_limits_positive" CHECK ("request_limits"."count" > 0)
);
--> statement-breakpoint
CREATE INDEX "request_limits_expiry_idx" ON "request_limits" USING btree ("expires_at");