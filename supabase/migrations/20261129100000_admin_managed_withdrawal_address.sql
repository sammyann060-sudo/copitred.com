ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS crypto_withdrawal_address TEXT;

CREATE OR REPLACE FUNCTION public.guard_crypto_withdrawal_address()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     AND OLD.crypto_withdrawal_address IS DISTINCT FROM NEW.crypto_withdrawal_address THEN
    RAISE EXCEPTION 'Withdrawal address changes require an administrator.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_crypto_withdrawal_address ON public.profiles;
CREATE TRIGGER profiles_guard_crypto_withdrawal_address
  BEFORE UPDATE OF crypto_withdrawal_address ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_crypto_withdrawal_address();
