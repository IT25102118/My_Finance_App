-- My Finance — Row Level Security Policies & Atomic RPC Functions

-- Enable RLS on EVERY table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_operations ENABLE ROW LEVEL SECURITY;

-- Profiles policy (uses id = auth.uid())
DROP POLICY IF EXISTS profiles_own ON public.profiles;
CREATE POLICY profiles_own ON public.profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Standard user_id ownership policies on all financial tables
DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'user_settings','wallets','categories','credit_cards','loans',
    'transactions','transaction_entries','loan_payments','budgets',
    'savings_goals','savings_allocations','reminders','notifications',
    'push_subscriptions','sync_operations'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_own ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_own ON public.%I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Automatically bootstrap profile, settings, and default Cash + Savings wallets on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', 'Personal User'), NEW.email)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.wallets (user_id, name, kind, opening_balance_minor, is_default)
  VALUES
    (NEW.id, 'Cash in Hand', 'cash', 0, TRUE),
    (NEW.id, 'Savings', 'savings', 0, TRUE);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Atomic wallet-to-wallet transfer RPC
CREATE OR REPLACE FUNCTION public.create_atomic_transfer(
  p_operation_id UUID,
  p_from_wallet_id UUID,
  p_to_wallet_id UUID,
  p_amount_minor BIGINT,
  p_date DATE,
  p_description TEXT DEFAULT 'Wallet transfer'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_tx_id UUID;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_from_wallet_id = p_to_wallet_id THEN RAISE EXCEPTION 'Source and destination wallets must differ'; END IF;
  IF p_amount_minor <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;

  -- Idempotency check
  SELECT id INTO v_tx_id FROM public.transactions WHERE user_id = v_user_id AND operation_id = p_operation_id;
  IF v_tx_id IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'duplicate', 'transaction_id', v_tx_id);
  END IF;

  -- Verify ownership of both wallets
  IF (SELECT count(*) FROM public.wallets WHERE user_id = v_user_id AND deleted_at IS NULL AND id IN (p_from_wallet_id, p_to_wallet_id)) <> 2 THEN
    RAISE EXCEPTION 'Invalid wallet selection';
  END IF;

  INSERT INTO public.transactions (
    user_id, operation_id, type, amount_minor, wallet_id, to_wallet_id, transaction_date, description
  ) VALUES (
    v_user_id, p_operation_id, 'transfer', p_amount_minor, p_from_wallet_id, p_to_wallet_id, p_date, p_description
  ) RETURNING id INTO v_tx_id;

  INSERT INTO public.transaction_entries (user_id, transaction_id, account_type, account_ref_id, delta_minor)
  VALUES
    (v_user_id, v_tx_id, 'wallet', p_from_wallet_id, -p_amount_minor),
    (v_user_id, v_tx_id, 'wallet', p_to_wallet_id, p_amount_minor);

  RETURN jsonb_build_object('status', 'applied', 'transaction_id', v_tx_id);
END;
$$;

-- Idempotent sync RPC with optimistic version conflict detection
CREATE OR REPLACE FUNCTION public.apply_sync_operation(
  p_operation_id UUID,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_action TEXT,
  p_base_version INTEGER,
  p_payload JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_status TEXT;
  v_current_version INTEGER;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  -- Duplicate operation prevention
  SELECT result_status INTO v_existing_status
  FROM public.sync_operations
  WHERE operation_id = p_operation_id AND user_id = v_user_id;

  IF v_existing_status IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'duplicate', 'previous', v_existing_status);
  END IF;

  -- Allowlist entity types
  IF p_entity_type NOT IN (
    'wallets','categories','transactions','credit_cards','loans',
    'loan_payments','budgets','savings_goals','savings_allocations',
    'reminders','notifications'
  ) THEN
    RAISE EXCEPTION 'Unsupported entity type: %', p_entity_type;
  END IF;

  -- Check version conflict for updates
  EXECUTE format('SELECT version FROM public.%I WHERE id = $1 AND user_id = $2', p_entity_type)
    INTO v_current_version
    USING p_entity_id, v_user_id;

  IF v_current_version IS NOT NULL AND p_base_version < v_current_version THEN
    INSERT INTO public.sync_operations (operation_id, user_id, entity_type, entity_id, action, result_status)
    VALUES (p_operation_id, v_user_id, p_entity_type, p_entity_id, p_action, 'conflict');

    RETURN jsonb_build_object(
      'status', 'conflict',
      'server_version', v_current_version,
      'message', 'Remote record was modified on another device.'
    );
  END IF;

  -- Mark delete tombstone
  IF p_action = 'delete' THEN
    EXECUTE format(
      'UPDATE public.%I SET deleted_at = timezone(''utc'', now()), version = version + 1 WHERE id = $1 AND user_id = $2',
      p_entity_type
    ) USING p_entity_id, v_user_id;
  END IF;

  -- Record applied idempotency token
  INSERT INTO public.sync_operations (operation_id, user_id, entity_type, entity_id, action, result_status)
  VALUES (p_operation_id, v_user_id, p_entity_type, p_entity_id, p_action, 'applied');

  RETURN jsonb_build_object('status', 'applied');
END;
$$;
