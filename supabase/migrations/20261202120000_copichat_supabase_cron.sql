-- Hobby Vercel projects allow the payout cron once daily, but reject the
-- hourly CopiChat scheduler. Run the HTTP trigger from Supabase Cron instead.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $$
DECLARE
  prior_job_id BIGINT;
BEGIN
  IF to_regnamespace('cron') IS NULL OR to_regnamespace('net') IS NULL THEN
    RAISE EXCEPTION 'Supabase Cron (pg_cron) and pg_net must be enabled to schedule CopiChat Assistant';
  END IF;

  SELECT jobid INTO prior_job_id FROM cron.job WHERE jobname = 'copichat-assistant-hourly';
  IF prior_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(prior_job_id);
  END IF;

  PERFORM cron.schedule(
    'copichat-assistant-hourly',
    '5 * * * *',
    $job$
      SELECT net.http_post(
        url := 'https://www.copitred.site/api/public/cron/copichat-agent',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', (
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'copichat_cron_secret'
            LIMIT 1
          )
        ),
        body := jsonb_build_object('source', 'supabase-cron')
      )
      WHERE EXISTS (
        SELECT 1 FROM vault.decrypted_secrets
        WHERE name = 'copichat_cron_secret'
      );
    $job$
  );
END;
$$;
