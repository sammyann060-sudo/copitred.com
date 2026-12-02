-- Kenya is UTC+3 year-round. Supabase Postgres defaults to UTC, so 07:00 UTC
-- is the assistant's daily 10:00 Africa/Nairobi fallback run.
DO $$
DECLARE
  prior_job_id BIGINT;
BEGIN
  IF to_regnamespace('cron') IS NULL OR to_regnamespace('net') IS NULL THEN
    RAISE EXCEPTION 'Supabase Cron (pg_cron) and pg_net must be enabled to schedule CopiChat Assistant fallback';
  END IF;

  SELECT jobid INTO prior_job_id FROM cron.job WHERE jobname = 'copichat-assistant-fallback-1000';
  IF prior_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(prior_job_id);
  END IF;

  PERFORM cron.schedule(
    'copichat-assistant-fallback-1000',
    '0 7 * * *',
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
        body := jsonb_build_object('source', 'copichat-1000-fallback')
      )
      WHERE EXISTS (
        SELECT 1 FROM vault.decrypted_secrets
        WHERE name = 'copichat_cron_secret'
      );
    $job$
  );
END;
$$;
