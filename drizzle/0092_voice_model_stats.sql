-- Live voice counted per day and model (numbers only, no person), so the Admin page can compare voice models. Safe to re-run.
CREATE TABLE IF NOT EXISTS "voice_model_stats" (
	"day" date NOT NULL,
	"model" text NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"seconds" bigint DEFAULT 0 NOT NULL,
	"priced_calls" integer DEFAULT 0 NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	"priced_seconds" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "voice_model_stats_day_model_pk" PRIMARY KEY("day","model")
);
