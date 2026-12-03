-- Ensure the CASE expression is cast to the transactions enum before insertion.
CREATE OR REPLACE FUNCTION public.open_copy_trade_atomic(
  _user_id UUID,
  _signal_id UUID,
  _code_entered TEXT,
  _trade_type TEXT,
  _amount NUMERIC,
  _profit_rate NUMERIC,
  _closes_at TIMESTAMPTZ,
  _description TEXT
)
RETURNS public.copy_trades
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trade public.copy_trades;
  v_wallet_rows INTEGER;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'User is required.';
  END IF;

  IF _trade_type NOT IN ('daily', 'locked7', 'locked30') THEN
    RAISE EXCEPTION 'Invalid copy trade type.';
  END IF;

  IF _amount <= 0 THEN
    RAISE EXCEPTION 'Copy trade amount must be positive.';
  END IF;

  UPDATE public.wallets
  SET balance = round(balance - _amount, 2),
      updated_at = now()
  WHERE user_id = _user_id
    AND balance >= _amount;

  GET DIAGNOSTICS v_wallet_rows = ROW_COUNT;
  IF v_wallet_rows = 0 THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  INSERT INTO public.copy_trades (
    user_id,
    signal_id,
    code_entered,
    trade_type,
    amount,
    profit_rate,
    closes_at,
    status
  )
  VALUES (
    _user_id,
    _signal_id,
    COALESCE(_code_entered, ''),
    _trade_type,
    round(_amount, 2),
    _profit_rate,
    _closes_at,
    'open'
  )
  RETURNING * INTO v_trade;

  INSERT INTO public.transactions (user_id, kind, amount, description, ref_id)
  VALUES (
    _user_id,
    (CASE WHEN _signal_id IS NULL THEN 'copy_trade_loss' ELSE 'copy_trade_open' END)::public.txn_kind,
    -round(_amount, 2),
    _description,
    v_trade.id
  );

  RETURN v_trade;
END;
$$;
