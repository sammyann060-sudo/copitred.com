-- Apply the new 2.4% default to future copy trades and the platform setting.
-- Existing copy trades keep their stored rate so their agreed terms do not change.
ALTER TABLE public.treasury_settings
  ALTER COLUMN trade_profit_rate SET DEFAULT 0.024;

UPDATE public.treasury_settings
SET trade_profit_rate = 0.024,
    updated_at = now()
WHERE id = 1;

ALTER TABLE public.copy_trade_signals
  ALTER COLUMN profit_rate SET DEFAULT 0.024;

ALTER TABLE public.copy_trades
  ALTER COLUMN profit_rate SET DEFAULT 0.024;
