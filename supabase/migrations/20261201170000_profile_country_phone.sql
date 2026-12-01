ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_code TEXT,
  ADD COLUMN IF NOT EXISTS country_name TEXT;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_country_code_format;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_country_code_format
  CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$');
