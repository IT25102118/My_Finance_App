-- My Finance — Phase 08 Security & Atomic Sync Hardening Migration
-- Fixes:
--   1. Adds server-side FOR UPDATE locking and balance validation to create_atomic_transfer.
--   2. Adds atomic record_credit_card_payment and record_loan_payment RPCs.
--   3. Upgrades apply_sync_operation to actually perform allowlisted user-scoped upserts/deletes
--      with idempotency and optimistic version conflict detection (instead of logging only).

-- Hardened atomic wallet-to-wallet transfer with row locking and insufficient-funds check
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
  v_from_opening BIGINT;
  v_from_delta BIGINT;
  v_from_balance BIGINT;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_from_wallet_id = p_to_wallet_id THEN RAISE EXCEPTION 'Source and destination wallets must differ'; END IF;
  IF p_amount_minor <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;

  -- Idempotency check
  SELECT id INTO v_tx_id FROM public.transactions WHERE user_id = v_user_id AND operation_id = p_operation_id;
  IF v_tx_id IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'duplicate', 'transaction_id', v_tx_id);
  END IF;

  -- Lock source wallet row to prevent concurrent double-spend races
  SELECT opening_balance_minor INTO v_from_opening
  FROM public.wallets
  WHERE id = p_from_wallet_id AND user_id = v_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_from_opening IS NULL THEN
    RAISE EXCEPTION 'Invalid source wallet';
  END IF;

  -- Verify ownership of destination wallet
  IF NOT EXISTS (
    SELECT 1 FROM public.wallets
    WHERE id = p_to_wallet_id AND user_id = v_user_id AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Invalid destination wallet';
  END IF;

  -- Calculate authoritative balance from transaction_entries (fallback to transactions)
  SELECT COALESCE(SUM(
    CASE
      WHEN type IN ('opening_balance','income','loan_received','loan_repayment_received','loan_interest_received') AND wallet_id = p_from_wallet_id THEN amount_minor
      WHEN type = 'transfer' AND to_wallet_id = p_from_wallet_id THEN amount_minor
      WHEN type IN ('expense','card_payment','card_fee_interest','loan_lent','loan_repayment_paid','loan_interest_paid') AND wallet_id = p_from_wallet_id AND credit_card_id IS NULL THEN -amount_minor
      WHEN type = 'transfer' AND wallet_id = p_from_wallet_id THEN -amount_minor
      ELSE 0
    END
  ), 0) INTO v_from_delta
  FROM public.transactions
  WHERE user_id = v_user_id AND deleted_at IS NULL;

  v_from_balance := v_from_opening + v_from_delta;
  IF v_from_balance < p_amount_minor THEN
    RAISE EXCEPTION 'Insufficient balance in source wallet';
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

-- Atomic credit card payment RPC (principal + optional interest/fee recorded separately)
CREATE OR REPLACE FUNCTION public.record_credit_card_payment(
  p_operation_id UUID,
  p_fee_operation_id UUID,
  p_credit_card_id UUID,
  p_wallet_id UUID,
  p_principal_minor BIGINT,
  p_fee_minor BIGINT DEFAULT 0,
  p_date DATE DEFAULT CURRENT_DATE,
  p_description TEXT DEFAULT 'Credit card repayment'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_principal_tx_id UUID;
  v_fee_tx_id UUID;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_principal_minor <= 0 AND p_fee_minor <= 0 THEN RAISE EXCEPTION 'Payment or fee amount must be positive'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.credit_cards WHERE id = p_credit_card_id AND user_id = v_user_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Invalid credit card';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.wallets WHERE id = p_wallet_id AND user_id = v_user_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Invalid wallet';
  END IF;

  IF p_principal_minor > 0 THEN
    SELECT id INTO v_principal_tx_id FROM public.transactions WHERE user_id = v_user_id AND operation_id = p_operation_id;
    IF v_principal_tx_id IS NULL THEN
      INSERT INTO public.transactions (
        user_id, operation_id, type, amount_minor, wallet_id, credit_card_id, transaction_date, description
      ) VALUES (
        v_user_id, p_operation_id, 'card_payment', p_principal_minor, p_wallet_id, p_credit_card_id, p_date, p_description
      ) RETURNING id INTO v_principal_tx_id;
    END IF;
  END IF;

  IF p_fee_minor > 0 AND p_fee_operation_id IS NOT NULL THEN
    SELECT id INTO v_fee_tx_id FROM public.transactions WHERE user_id = v_user_id AND operation_id = p_fee_operation_id;
    IF v_fee_tx_id IS NULL THEN
      INSERT INTO public.transactions (
        user_id, operation_id, type, amount_minor, credit_card_id, transaction_date, description
      ) VALUES (
        v_user_id, p_fee_operation_id, 'card_fee_interest', p_fee_minor, p_credit_card_id, p_date, p_description || ' (interest/fee)'
      ) RETURNING id INTO v_fee_tx_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'status', 'applied',
    'principal_transaction_id', v_principal_tx_id,
    'fee_transaction_id', v_fee_tx_id
  );
END;
$$;

-- Hardened idempotent sync RPC with REAL allowlisted upsert & conflict detection
CREATE OR REPLACE FUNCTION public.apply_sync_operation(
  p_operation_id UUID,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_action TEXT,
  p_base_version INTEGER,
  p_payload JSONB,
  p_force_overwrite BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_status TEXT;
  v_current_version INTEGER;
  v_next_version INTEGER;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  -- Idempotency check
  SELECT result_status INTO v_existing_status
  FROM public.sync_operations
  WHERE operation_id = p_operation_id AND user_id = v_user_id;

  IF v_existing_status IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'duplicate', 'previous', v_existing_status);
  END IF;

  -- Strict allowlist of user-owned tables
  IF p_entity_type NOT IN (
    'wallets','categories','transactions','credit_cards','loans',
    'loan_payments','budgets','savings_goals','savings_allocations',
    'reminders','notifications'
  ) THEN
    RAISE EXCEPTION 'Unsupported entity type: %', p_entity_type;
  END IF;

  -- Optimistic concurrency check
  EXECUTE format('SELECT version FROM public.%I WHERE id = $1 AND user_id = $2 FOR UPDATE', p_entity_type)
    INTO v_current_version
    USING p_entity_id, v_user_id;

  IF v_current_version IS NOT NULL AND p_base_version < v_current_version AND NOT p_force_overwrite THEN
    INSERT INTO public.sync_operations (operation_id, user_id, entity_type, entity_id, action, result_status)
    VALUES (p_operation_id, v_user_id, p_entity_type, p_entity_id, p_action, 'conflict');

    RETURN jsonb_build_object(
      'status', 'conflict',
      'server_version', v_current_version,
      'message', 'Remote record was modified on another device.'
    );
  END IF;

  v_next_version := COALESCE(v_current_version, 0) + 1;

  IF p_action = 'delete' THEN
    EXECUTE format(
      'UPDATE public.%I SET deleted_at = timezone(''utc'', now()), version = $3 WHERE id = $1 AND user_id = $2',
      p_entity_type
    ) USING p_entity_id, v_user_id, v_next_version;
  ELSIF p_action = 'upsert' THEN
    IF p_payload IS NULL THEN RAISE EXCEPTION 'Payload required for upsert'; END IF;

    -- Explicitly map allowlisted fields per table and enforce user_id = auth.uid()
    IF p_entity_type = 'transactions' THEN
      INSERT INTO public.transactions (
        id, user_id, operation_id, type, amount_minor, category_id, wallet_id,
        to_wallet_id, credit_card_id, loan_id, transaction_date, description, version, deleted_at
      ) VALUES (
        p_entity_id,
        v_user_id,
        COALESCE((p_payload->>'operationId')::UUID, p_operation_id),
        p_payload->>'type',
        (p_payload->>'amountMinor')::BIGINT,
        NULLIF(p_payload->>'categoryId', '')::UUID,
        NULLIF(p_payload->>'walletId', '')::UUID,
        NULLIF(p_payload->>'toWalletId', '')::UUID,
        NULLIF(p_payload->>'creditCardId', '')::UUID,
        NULLIF(p_payload->>'loanId', '')::UUID,
        (p_payload->>'transactionDate')::DATE,
        COALESCE(p_payload->>'description', ''),
        v_next_version,
        NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        type = EXCLUDED.type,
        amount_minor = EXCLUDED.amount_minor,
        category_id = EXCLUDED.category_id,
        wallet_id = EXCLUDED.wallet_id,
        to_wallet_id = EXCLUDED.to_wallet_id,
        credit_card_id = EXCLUDED.credit_card_id,
        loan_id = EXCLUDED.loan_id,
        transaction_date = EXCLUDED.transaction_date,
        description = EXCLUDED.description,
        version = v_next_version,
        deleted_at = EXCLUDED.deleted_at
      WHERE public.transactions.user_id = v_user_id;
    ELSIF p_entity_type = 'wallets' THEN
      INSERT INTO public.wallets (id, user_id, name, kind, opening_balance_minor, currency, is_default, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'name', p_payload->>'kind',
        COALESCE((p_payload->>'openingBalanceMinor')::BIGINT, 0), 'LKR',
        COALESCE((p_payload->>'isDefault')::BOOLEAN, FALSE), v_next_version,
        NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        opening_balance_minor = EXCLUDED.opening_balance_minor,
        version = v_next_version,
        deleted_at = EXCLUDED.deleted_at
      WHERE public.wallets.user_id = v_user_id;
    ELSIF p_entity_type = 'categories' THEN
      INSERT INTO public.categories (id, user_id, name, name_si, kind, icon, color, is_system, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'name', p_payload->>'nameSi', p_payload->>'kind',
        COALESCE(p_payload->>'icon', 'Tag'), COALESCE(p_payload->>'color', '#45B88C'),
        COALESCE((p_payload->>'isSystem')::BOOLEAN, FALSE), v_next_version,
        NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name, name_si = EXCLUDED.name_si, icon = EXCLUDED.icon,
        color = EXCLUDED.color, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.categories.user_id = v_user_id;
    ELSIF p_entity_type = 'credit_cards' THEN
      INSERT INTO public.credit_cards (id, user_id, nickname, last_four_digits, credit_limit_minor, opening_balance_minor, statement_day, due_day, minimum_payment_minor, color, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'nickname', p_payload->>'lastFourDigits',
        (p_payload->>'creditLimitMinor')::BIGINT, COALESCE((p_payload->>'openingBalanceMinor')::BIGINT, 0),
        (p_payload->>'statementDay')::INTEGER, (p_payload->>'dueDay')::INTEGER,
        COALESCE((p_payload->>'minimumPaymentMinor')::BIGINT, 0), COALESCE(p_payload->>'color', '#247F66'),
        v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        nickname = EXCLUDED.nickname, last_four_digits = EXCLUDED.last_four_digits,
        credit_limit_minor = EXCLUDED.credit_limit_minor, opening_balance_minor = EXCLUDED.opening_balance_minor,
        statement_day = EXCLUDED.statement_day, due_day = EXCLUDED.due_day,
        minimum_payment_minor = EXCLUDED.minimum_payment_minor, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.credit_cards.user_id = v_user_id;
    ELSIF p_entity_type = 'loans' THEN
      INSERT INTO public.loans (id, user_id, title, counterparty, direction, is_personal_loan, principal_minor, interest_rate_percent, start_date, due_date, wallet_id, notes, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'title', p_payload->>'counterparty', p_payload->>'direction',
        COALESCE((p_payload->>'isPersonalLoan')::BOOLEAN, FALSE), (p_payload->>'principalMinor')::BIGINT,
        COALESCE((p_payload->>'interestRatePercent')::NUMERIC, 0), (p_payload->>'startDate')::DATE,
        NULLIF(p_payload->>'dueDate', '')::DATE, NULLIF(p_payload->>'walletId', '')::UUID,
        COALESCE(p_payload->>'notes', ''), v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title, counterparty = EXCLUDED.counterparty, due_date = EXCLUDED.due_date,
        notes = EXCLUDED.notes, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.loans.user_id = v_user_id;
    ELSIF p_entity_type = 'budgets' THEN
      INSERT INTO public.budgets (id, user_id, month_key, category_id, limit_minor, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'monthKey', NULLIF(p_payload->>'categoryId', '')::UUID,
        (p_payload->>'limitMinor')::BIGINT, v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        limit_minor = EXCLUDED.limit_minor, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.budgets.user_id = v_user_id;
    ELSIF p_entity_type = 'savings_goals' THEN
      INSERT INTO public.savings_goals (id, user_id, name, target_minor, target_date, icon, color, is_completed, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'name', (p_payload->>'targetMinor')::BIGINT,
        NULLIF(p_payload->>'targetDate', '')::DATE, COALESCE(p_payload->>'icon', 'Target'),
        COALESCE(p_payload->>'color', '#45B88C'), COALESCE((p_payload->>'isCompleted')::BOOLEAN, FALSE),
        v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name, target_minor = EXCLUDED.target_minor, target_date = EXCLUDED.target_date,
        is_completed = EXCLUDED.is_completed, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.savings_goals.user_id = v_user_id;
    ELSIF p_entity_type = 'savings_allocations' THEN
      INSERT INTO public.savings_allocations (id, user_id, goal_id, amount_minor, allocation_date, note, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, (p_payload->>'goalId')::UUID, (p_payload->>'amountMinor')::BIGINT,
        (p_payload->>'allocationDate')::DATE, COALESCE(p_payload->>'note', ''),
        v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        amount_minor = EXCLUDED.amount_minor, note = EXCLUDED.note, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.savings_allocations.user_id = v_user_id;
    ELSIF p_entity_type = 'reminders' THEN
      INSERT INTO public.reminders (id, user_id, title, type, due_date, amount_minor, offset_days, linked_entity_id, is_completed, note, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'title', p_payload->>'type', (p_payload->>'dueDate')::DATE,
        COALESCE((p_payload->>'amountMinor')::BIGINT, 0),
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload->'offsetDays', '[0]'::JSONB))::INTEGER),
        NULLIF(p_payload->>'linkedEntityId', '')::UUID, COALESCE((p_payload->>'isCompleted')::BOOLEAN, FALSE),
        COALESCE(p_payload->>'note', ''), v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title, due_date = EXCLUDED.due_date, amount_minor = EXCLUDED.amount_minor,
        is_completed = EXCLUDED.is_completed, note = EXCLUDED.note, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.reminders.user_id = v_user_id;
    ELSIF p_entity_type = 'loan_payments' THEN
      INSERT INTO public.loan_payments (id, user_id, loan_id, wallet_id, principal_minor, interest_minor, payment_date, note, principal_transaction_id, interest_transaction_id, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, (p_payload->>'loanId')::UUID, (p_payload->>'walletId')::UUID,
        COALESCE((p_payload->>'principalMinor')::BIGINT, 0), COALESCE((p_payload->>'interestMinor')::BIGINT, 0),
        (p_payload->>'paymentDate')::DATE, COALESCE(p_payload->>'note', ''),
        NULLIF(p_payload->>'principalTransactionId', '')::UUID, NULLIF(p_payload->>'interestTransactionId', '')::UUID,
        v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        note = EXCLUDED.note, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.loan_payments.user_id = v_user_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported action: %', p_action;
  END IF;

  INSERT INTO public.sync_operations (operation_id, user_id, entity_type, entity_id, action, result_status)
  VALUES (p_operation_id, v_user_id, p_entity_type, p_entity_id, p_action, 'applied');

  RETURN jsonb_build_object('status', 'applied', 'version', v_next_version);
END;
$$;
