-- My Finance — Phase 09 Ledger Invariants, Cross-Tenant FK Ownership & Default Wallet Deduplication
-- Prevents:
--   1. Duplicate default Cash / Savings wallets when initializing the same account on multiple devices.
--   2. Generic sync RPC bypassing FK ownership checks (cross-user UUID probing/linking).
--   3. Generic sync RPC bypassing positive amount checks, transfer wallet distinctness, or source wallet balance.
--   4. Unauthorized force-overwrite of non-owned rows.

-- 1. Guarantee at most one active default wallet per kind ('cash' / 'savings') per user
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallets_default_per_kind
  ON public.wallets (user_id, kind)
  WHERE is_default = TRUE AND deleted_at IS NULL;

-- 2. Strict ownership verification helper for referenced UUID foreign keys
CREATE OR REPLACE FUNCTION public.assert_owned_fk(
  p_table TEXT,
  p_ref_id UUID,
  p_user_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_exists BOOLEAN;
BEGIN
  IF p_ref_id IS NULL THEN
    RETURN;
  END IF;
  IF p_table NOT IN ('wallets','categories','credit_cards','loans','savings_goals','transactions') THEN
    RAISE EXCEPTION 'Invalid FK table: %', p_table;
  END IF;
  EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = $1 AND user_id = $2)', p_table)
    INTO v_exists
    USING p_ref_id, p_user_id;
  IF NOT v_exists THEN
    RAISE EXCEPTION 'Referenced % record is not owned by the authenticated user', p_table;
  END IF;
END;
$$;

-- 3. Phase 09 Hardened apply_sync_operation with ownership, balance & ledger invariant enforcement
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
  v_current_owner UUID;
  v_next_version INTEGER;
  v_tx_type TEXT;
  v_amount BIGINT;
  v_wallet_id UUID;
  v_to_wallet_id UUID;
  v_card_id UUID;
  v_loan_id UUID;
  v_cat_id UUID;
  v_goal_id UUID;
  v_from_opening BIGINT;
  v_from_delta BIGINT;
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

  -- Verify target ID does not belong to another user (prevents cross-user force-overwrite)
  EXECUTE format('SELECT user_id, version FROM public.%I WHERE id = $1 FOR UPDATE', p_entity_type)
    INTO v_current_owner, v_current_version
    USING p_entity_id;

  IF v_current_owner IS NOT NULL AND v_current_owner <> v_user_id THEN
    RAISE EXCEPTION 'Access denied: record belongs to another user';
  END IF;

  -- Optimistic concurrency check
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

    IF p_entity_type = 'transactions' THEN
      v_tx_type := p_payload->>'type';
      v_amount := (p_payload->>'amountMinor')::BIGINT;
      v_cat_id := NULLIF(p_payload->>'categoryId', '')::UUID;
      v_wallet_id := NULLIF(p_payload->>'walletId', '')::UUID;
      v_to_wallet_id := NULLIF(p_payload->>'toWalletId', '')::UUID;
      v_card_id := NULLIF(p_payload->>'creditCardId', '')::UUID;
      v_loan_id := NULLIF(p_payload->>'loanId', '')::UUID;

      IF v_amount IS NULL OR v_amount <= 0 THEN
        RAISE EXCEPTION 'Transaction amount_minor must be strictly positive';
      END IF;

      -- Enforce ownership on ALL referenced foreign keys
      PERFORM public.assert_owned_fk('categories', v_cat_id, v_user_id);
      PERFORM public.assert_owned_fk('wallets', v_wallet_id, v_user_id);
      PERFORM public.assert_owned_fk('wallets', v_to_wallet_id, v_user_id);
      PERFORM public.assert_owned_fk('credit_cards', v_card_id, v_user_id);
      PERFORM public.assert_owned_fk('loans', v_loan_id, v_user_id);

      -- Transfer invariants & locked balance check
      IF v_tx_type = 'transfer' THEN
        IF v_wallet_id IS NULL OR v_to_wallet_id IS NULL OR v_wallet_id = v_to_wallet_id THEN
          RAISE EXCEPTION 'Transfer requires two distinct owned wallets';
        END IF;

        SELECT opening_balance_minor INTO v_from_opening
        FROM public.wallets
        WHERE id = v_wallet_id AND user_id = v_user_id AND deleted_at IS NULL
        FOR UPDATE;

        SELECT COALESCE(SUM(
          CASE
            WHEN id = p_entity_id THEN 0
            WHEN type IN ('opening_balance','income','loan_received','loan_repayment_received','loan_interest_received') AND wallet_id = v_wallet_id THEN amount_minor
            WHEN type = 'transfer' AND to_wallet_id = v_wallet_id THEN amount_minor
            WHEN type IN ('expense','card_payment','card_fee_interest','loan_lent','loan_repayment_paid','loan_interest_paid') AND wallet_id = v_wallet_id AND credit_card_id IS NULL THEN -amount_minor
            WHEN type = 'transfer' AND wallet_id = v_wallet_id THEN -amount_minor
            ELSE 0
          END
        ), 0) INTO v_from_delta
        FROM public.transactions
        WHERE user_id = v_user_id AND deleted_at IS NULL;

        IF (COALESCE(v_from_opening, 0) + v_from_delta) < v_amount THEN
          RAISE EXCEPTION 'Insufficient balance in source wallet for transfer';
        END IF;
      END IF;

      INSERT INTO public.transactions (
        id, user_id, operation_id, type, amount_minor, category_id, wallet_id,
        to_wallet_id, credit_card_id, loan_id, transaction_date, description, version, deleted_at
      ) VALUES (
        p_entity_id, v_user_id, COALESCE((p_payload->>'operationId')::UUID, p_operation_id),
        v_tx_type, v_amount, v_cat_id, v_wallet_id, v_to_wallet_id, v_card_id, v_loan_id,
        (p_payload->>'transactionDate')::DATE, COALESCE(p_payload->>'description', ''),
        v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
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
      -- Prevent creating duplicate default wallet on sync
      IF COALESCE((p_payload->>'isDefault')::BOOLEAN, FALSE) AND EXISTS (
        SELECT 1 FROM public.wallets
        WHERE user_id = v_user_id AND kind = p_payload->>'kind' AND is_default = TRUE AND deleted_at IS NULL AND id <> p_entity_id
      ) THEN
        UPDATE public.wallets
        SET opening_balance_minor = COALESCE((p_payload->>'openingBalanceMinor')::BIGINT, opening_balance_minor),
            version = version + 1
        WHERE user_id = v_user_id AND kind = p_payload->>'kind' AND is_default = TRUE AND deleted_at IS NULL;
      ELSE
        INSERT INTO public.wallets (id, user_id, name, kind, opening_balance_minor, currency, is_default, version, deleted_at)
        VALUES (
          p_entity_id, v_user_id, p_payload->>'name', p_payload->>'kind',
          COALESCE((p_payload->>'openingBalanceMinor')::BIGINT, 0), 'LKR',
          COALESCE((p_payload->>'isDefault')::BOOLEAN, FALSE), v_next_version,
          NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
        )
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, opening_balance_minor = EXCLUDED.opening_balance_minor,
          version = v_next_version, deleted_at = EXCLUDED.deleted_at
        WHERE public.wallets.user_id = v_user_id;
      END IF;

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
      IF COALESCE((p_payload->>'creditLimitMinor')::BIGINT, 0) <= 0 THEN
        RAISE EXCEPTION 'Credit limit must be positive';
      END IF;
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
      v_wallet_id := NULLIF(p_payload->>'walletId', '')::UUID;
      PERFORM public.assert_owned_fk('wallets', v_wallet_id, v_user_id);
      INSERT INTO public.loans (id, user_id, title, counterparty, direction, is_personal_loan, principal_minor, interest_rate_percent, start_date, due_date, wallet_id, notes, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'title', p_payload->>'counterparty', p_payload->>'direction',
        COALESCE((p_payload->>'isPersonalLoan')::BOOLEAN, FALSE), (p_payload->>'principalMinor')::BIGINT,
        COALESCE((p_payload->>'interestRatePercent')::NUMERIC, 0), (p_payload->>'startDate')::DATE,
        NULLIF(p_payload->>'dueDate', '')::DATE, v_wallet_id,
        COALESCE(p_payload->>'notes', ''), v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title, counterparty = EXCLUDED.counterparty, due_date = EXCLUDED.due_date,
        notes = EXCLUDED.notes, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.loans.user_id = v_user_id;

    ELSIF p_entity_type = 'loan_payments' THEN
      v_loan_id := (p_payload->>'loanId')::UUID;
      v_wallet_id := (p_payload->>'walletId')::UUID;
      PERFORM public.assert_owned_fk('loans', v_loan_id, v_user_id);
      PERFORM public.assert_owned_fk('wallets', v_wallet_id, v_user_id);
      PERFORM public.assert_owned_fk('transactions', NULLIF(p_payload->>'principalTransactionId', '')::UUID, v_user_id);
      PERFORM public.assert_owned_fk('transactions', NULLIF(p_payload->>'interestTransactionId', '')::UUID, v_user_id);
      INSERT INTO public.loan_payments (id, user_id, loan_id, wallet_id, principal_minor, interest_minor, payment_date, note, principal_transaction_id, interest_transaction_id, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, v_loan_id, v_wallet_id,
        COALESCE((p_payload->>'principalMinor')::BIGINT, 0), COALESCE((p_payload->>'interestMinor')::BIGINT, 0),
        (p_payload->>'paymentDate')::DATE, COALESCE(p_payload->>'note', ''),
        NULLIF(p_payload->>'principalTransactionId', '')::UUID, NULLIF(p_payload->>'interestTransactionId', '')::UUID,
        v_next_version, NULLIF(p_payload->>'deletedAt', '')::TIMESTAMPTZ
      )
      ON CONFLICT (id) DO UPDATE SET
        note = EXCLUDED.note, version = v_next_version, deleted_at = EXCLUDED.deleted_at
      WHERE public.loan_payments.user_id = v_user_id;

    ELSIF p_entity_type = 'budgets' THEN
      v_cat_id := NULLIF(p_payload->>'categoryId', '')::UUID;
      PERFORM public.assert_owned_fk('categories', v_cat_id, v_user_id);
      INSERT INTO public.budgets (id, user_id, month_key, category_id, limit_minor, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, p_payload->>'monthKey', v_cat_id,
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
      v_goal_id := (p_payload->>'goalId')::UUID;
      PERFORM public.assert_owned_fk('savings_goals', v_goal_id, v_user_id);
      INSERT INTO public.savings_allocations (id, user_id, goal_id, amount_minor, allocation_date, note, version, deleted_at)
      VALUES (
        p_entity_id, v_user_id, v_goal_id, (p_payload->>'amountMinor')::BIGINT,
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
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported action: %', p_action;
  END IF;

  INSERT INTO public.sync_operations (operation_id, user_id, entity_type, entity_id, action, result_status)
  VALUES (p_operation_id, v_user_id, p_entity_type, p_entity_id, p_action, 'applied');

  RETURN jsonb_build_object('status', 'applied', 'version', v_next_version);
END;
$$;
