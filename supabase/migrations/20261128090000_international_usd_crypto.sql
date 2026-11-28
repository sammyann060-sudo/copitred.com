-- The application now treats wallet amounts as USD and uses crypto for both
-- payment directions. Existing numeric balances are retained without FX conversion.
ALTER TABLE public.withdrawals
  ALTER COLUMN mpesa_phone DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS crypto_address TEXT,
  ADD COLUMN IF NOT EXISTS crypto_currency TEXT,
  ADD COLUMN IF NOT EXISTS crypto_network TEXT;

ALTER TABLE public.treasury_settings
  ALTER COLUMN deposit_fee_rate SET DEFAULT 0,
  ALTER COLUMN withdrawal_fee_rate SET DEFAULT 0.02;

UPDATE public.treasury_settings
SET deposit_fee_rate = 0,
    withdrawal_fee_rate = 0.02,
    min_deposit = 10,
    min_withdrawal = 1
WHERE id = 1;
