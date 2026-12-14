-- ==============================================================================
-- SMART WALLET - SUPABASE CLOUD DATABASE SCHEMA
-- Zero Cold-Start • RLS Multi-tenant Security • Offline-First Idempotent Sync
-- ==============================================================================

-- 1. Enable UUID generator extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. User Profiles Table (Mirrors Supabase Auth Users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    avatar_url TEXT,
    username TEXT UNIQUE,
    email TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Upgrade path for existing databases
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;

-- 3. Wallets Table
CREATE TABLE IF NOT EXISTS public.wallets (
    id TEXT PRIMARY KEY DEFAULT ('SW-' || floor(random() * 9000000000 + 1000000000)::text),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    balance NUMERIC(15, 3) NOT NULL DEFAULT 0.000,
    currency VARCHAR(10) NOT NULL DEFAULT 'TND',
    account_number TEXT UNIQUE,
    label TEXT NOT NULL DEFAULT 'Compte Principal',
    wallet_type VARCHAR(20) NOT NULL DEFAULT 'MAIN',
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Upgrade path for existing databases
ALTER TABLE public.wallets ALTER COLUMN balance TYPE NUMERIC(15, 3);
ALTER TABLE public.wallets ALTER COLUMN balance SET DEFAULT 0.000;
ALTER TABLE public.wallets ALTER COLUMN currency SET DEFAULT 'TND';
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS label TEXT NOT NULL DEFAULT 'Compte Principal';
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS wallet_type VARCHAR(20) NOT NULL DEFAULT 'MAIN';
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT TRUE;

-- 4. Transactions Table (Idempotent offline sync via text id / clientUuid)
CREATE TABLE IF NOT EXISTS public.transactions (
    id TEXT PRIMARY KEY, -- Accepts UUID or client-generated clientUuid (e.g. tx_1729112345_abc123)
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount NUMERIC(15, 3) NOT NULL CHECK (amount > 0),
    type VARCHAR(20) NOT NULL CHECK (type IN ('DEBIT', 'CREDIT')),
    category VARCHAR(50) NOT NULL DEFAULT 'AUTRE',
    description TEXT,
    payment_method VARCHAR(50) DEFAULT 'Carte',
    sender_account_number TEXT,
    recipient_account_number TEXT,
    notes TEXT,
    tags TEXT[] NOT NULL DEFAULT '{}',
    splits JSONB NOT NULL DEFAULT '[]'::jsonb,
    receipt_url TEXT,
    wallet_id TEXT REFERENCES public.wallets(id) ON DELETE SET NULL,
    reversed BOOLEAN NOT NULL DEFAULT FALSE,
    reversal_of_id TEXT,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Upgrade path for existing databases
ALTER TABLE public.transactions ALTER COLUMN amount TYPE NUMERIC(15, 3);
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS splits JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS receipt_url TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS wallet_id TEXT REFERENCES public.wallets(id) ON DELETE SET NULL;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS reversed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS reversal_of_id TEXT;

-- NOT VALID: enforced on new and updated rows without failing on legacy data
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_amount_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_amount_check CHECK (amount > 0) NOT VALID;

-- Ownerless legacy rows are kept; NOT NULL is applied once none remain
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.transactions WHERE user_id IS NULL) THEN
        RAISE WARNING 'public.transactions has rows with NULL user_id: assign or delete them, then re-run this script';
    ELSE
        ALTER TABLE public.transactions ALTER COLUMN user_id SET NOT NULL;
    END IF;
END $$;

-- 5. Budgets Table
CREATE TABLE IF NOT EXISTS public.budgets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL,
    monthly_limit NUMERIC(15, 3) NOT NULL DEFAULT 500.000,
    month_year VARCHAR(10) NOT NULL, -- Format: YYYY-MM
    rollover BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(user_id, category, month_year)
);

-- Upgrade path for existing databases
ALTER TABLE public.budgets ALTER COLUMN monthly_limit TYPE NUMERIC(15, 3);
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS rollover BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL;

-- 6. Cards Table
CREATE TABLE IF NOT EXISTS public.cards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    wallet_id TEXT REFERENCES public.wallets(id) ON DELETE SET NULL,
    label TEXT NOT NULL DEFAULT 'Vaultis Platinum',
    masked_pan TEXT NOT NULL,
    last4 VARCHAR(4) NOT NULL,
    expiry VARCHAR(5) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FROZEN','CANCELLED')),
    daily_limit NUMERIC(15, 3) NOT NULL DEFAULT 1000.000,
    monthly_limit NUMERIC(15, 3) NOT NULL DEFAULT 5000.000,
    online_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    contactless_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Ensures each authenticated user can only access their personal records
-- ==============================================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

-- Wallets Policies
DROP POLICY IF EXISTS "Users can view their own wallets" ON public.wallets;
CREATE POLICY "Users can view their own wallets"
    ON public.wallets FOR SELECT
    USING (auth.uid() = user_id);

-- No client INSERT/UPDATE on wallets: wallets are provisioned by handle_new_user() and mutated only inside atomic ledger RPCs
DROP POLICY IF EXISTS "Users can update their own wallets" ON public.wallets;
DROP POLICY IF EXISTS "Users can insert their own wallet" ON public.wallets;

-- Transactions Policies (owner only)
DROP POLICY IF EXISTS "Users can view their own transactions" ON public.transactions;
CREATE POLICY "Users can view their own transactions"
    ON public.transactions FOR SELECT
    USING (auth.uid() = user_id);

-- No client INSERT/UPDATE on transactions: rows are written only by the atomic ledger RPCs.
-- A directly written row moves no money, yet undo_transaction_rpc would still "refund" it.
DROP POLICY IF EXISTS "Users can insert their own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can update their own transactions" ON public.transactions;

-- Budgets Policies
DROP POLICY IF EXISTS "Users can view their own budgets" ON public.budgets;
CREATE POLICY "Users can view their own budgets"
    ON public.budgets FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage their own budgets" ON public.budgets;
CREATE POLICY "Users can manage their own budgets"
    ON public.budgets FOR ALL
    USING (auth.uid() = user_id);

-- Cards Policies
DROP POLICY IF EXISTS "Users can view their own cards" ON public.cards;
CREATE POLICY "Users can view their own cards"
    ON public.cards FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own cards" ON public.cards;
CREATE POLICY "Users can insert their own cards"
    ON public.cards FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own cards" ON public.cards;
CREATE POLICY "Users can update their own cards"
    ON public.cards FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own cards" ON public.cards;
CREATE POLICY "Users can delete their own cards"
    ON public.cards FOR DELETE
    USING (auth.uid() = user_id);

-- ==============================================================================
-- AUTOMATIC PROFILE TRIGGER ON SUPABASE AUTH SIGNUP
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, avatar_url, username, email)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
        NEW.raw_user_meta_data->>'avatar_url',
        NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
        NEW.email
    );

    INSERT INTO public.wallets (user_id, balance, currency, account_number)
    VALUES (
        NEW.id,
        0.000,
        'TND',
        'SW-' || floor(random() * 9000000000 + 1000000000)::text
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Drop trigger if already exists then recreate
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_timestamp ON public.transactions(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON public.wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_timestamp ON public.transactions(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_category_timestamp ON public.transactions(user_id, category, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_cards_user_id ON public.cards(user_id);

-- ==============================================================================
-- ATOMIC LEDGER RPCs
-- The only write path for balances and ledger rows (replaces the balance trigger)
-- ==============================================================================
DROP TRIGGER IF EXISTS tr_update_wallet_balance ON public.transactions;
DROP FUNCTION IF EXISTS public.update_wallet_balance_on_tx();

-- Expense (DEBIT) or deposit (CREDIT), idempotent on p_id
CREATE OR REPLACE FUNCTION public.record_transaction_rpc(
    p_id TEXT,
    p_type VARCHAR,
    p_amount NUMERIC(15, 3),
    p_category VARCHAR,
    p_description TEXT,
    p_payment_method VARCHAR,
    p_timestamp TIMESTAMPTZ
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_existing public.transactions;
    v_wallet public.wallets;
    v_tx public.transactions;
    v_card public.cards;
    v_daily_spent NUMERIC(15, 3);
    v_monthly_spent NUMERIC(15, 3);
    v_day_start TIMESTAMPTZ;
    v_month_start TIMESTAMPTZ;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    -- Parameter typmods are not enforced by Postgres, so precision and NaN are checked here
    IF p_amount IS NULL OR p_amount = 'NaN'::numeric OR p_amount <= 0 OR p_amount <> ROUND(p_amount, 3) THEN
        RAISE EXCEPTION 'Amount must be greater than zero with at most 3 decimal places';
    END IF;
    IF p_type IS NULL OR p_type NOT IN ('DEBIT', 'CREDIT') THEN
        RAISE EXCEPTION 'Type must be DEBIT or CREDIT';
    END IF;

    SELECT * INTO v_existing FROM public.transactions WHERE id = p_id;
    IF FOUND THEN
        IF v_existing.user_id = auth.uid() THEN
            RETURN v_existing;
        END IF;
        RAISE EXCEPTION 'Unauthorized: transaction ID conflict';
    END IF;

    SELECT * INTO v_wallet FROM public.wallets
    WHERE user_id = auth.uid() ORDER BY is_primary DESC, id LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO public.wallets (user_id, balance, currency, account_number)
        VALUES (auth.uid(), 0.000, 'TND', 'SW-' || floor(random() * 9000000000 + 1000000000)::text)
        RETURNING * INTO v_wallet;
    END IF;

    -- A concurrent retry of p_id may have committed while we waited for the lock
    SELECT * INTO v_existing FROM public.transactions WHERE id = p_id AND user_id = auth.uid();
    IF FOUND THEN
        RETURN v_existing;
    END IF;

    -- Card control enforcement for DEBIT via Carte
    IF p_type = 'DEBIT' AND COALESCE(p_payment_method, 'Carte') = 'Carte' THEN
        SELECT * INTO v_card FROM public.cards
        WHERE user_id = auth.uid() AND status <> 'CANCELLED'
        ORDER BY created_at DESC LIMIT 1;
        IF FOUND THEN
            IF v_card.status = 'FROZEN' THEN
                RAISE EXCEPTION 'Card is frozen';
            END IF;
            v_day_start := date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
            v_month_start := date_trunc('month', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
            SELECT
                COALESCE(SUM(amount) FILTER (WHERE timestamp >= v_day_start), 0),
                COALESCE(SUM(amount) FILTER (WHERE timestamp >= v_month_start), 0)
            INTO v_daily_spent, v_monthly_spent
            FROM public.transactions
            WHERE user_id = auth.uid()
              AND type = 'DEBIT'
              AND COALESCE(payment_method, 'Carte') = 'Carte';
            IF v_daily_spent + ROUND(p_amount, 3) > v_card.daily_limit THEN
                RAISE EXCEPTION 'Daily card limit exceeded';
            END IF;
            IF v_monthly_spent + ROUND(p_amount, 3) > v_card.monthly_limit THEN
                RAISE EXCEPTION 'Monthly card limit exceeded';
            END IF;
        END IF;
    END IF;

    -- Checked after the retry lookup: a replayed expense must return its row, not fail on the spent balance
    IF p_type = 'DEBIT' AND v_wallet.balance < ROUND(p_amount, 3) THEN
        RAISE EXCEPTION 'Insufficient balance';
    END IF;

    UPDATE public.wallets
    SET balance = balance + CASE WHEN p_type = 'CREDIT' THEN p_amount ELSE -p_amount END,
        updated_at = NOW()
    WHERE id = v_wallet.id;

    INSERT INTO public.transactions (id, user_id, wallet_id, amount, type, category, description, payment_method, timestamp)
    VALUES (
        p_id, auth.uid(), v_wallet.id, p_amount, p_type,
        COALESCE(NULLIF(UPPER(TRIM(p_category)), ''), 'AUTRE'),
        p_description,
        COALESCE(p_payment_method, 'Carte'),
        COALESCE(p_timestamp, NOW())
    )
    RETURNING * INTO v_tx;

    RETURN v_tx;
END;
$$;

-- P2P transfer: sender DEBIT row (p_id) + recipient CREDIT row (p_id || '_credit')
CREATE OR REPLACE FUNCTION public.transfer_funds_rpc(
    p_id TEXT,
    p_recipient_account TEXT,
    p_amount NUMERIC(15, 3),
    p_description TEXT,
    p_timestamp TIMESTAMPTZ
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_existing public.transactions;
    v_sender public.wallets;
    v_recipient public.wallets;
    v_first public.wallets;
    v_second public.wallets;
    v_tx public.transactions;
    v_account TEXT := UPPER(REPLACE(COALESCE(p_recipient_account, ''), ' ', ''));
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    IF p_amount IS NULL OR p_amount = 'NaN'::numeric OR p_amount <= 0 OR p_amount <> ROUND(p_amount, 3) THEN
        RAISE EXCEPTION 'Amount must be greater than zero with at most 3 decimal places';
    END IF;

    SELECT * INTO v_existing FROM public.transactions WHERE id = p_id;
    IF FOUND THEN
        IF v_existing.user_id = auth.uid() THEN
            RETURN v_existing;
        END IF;
        RAISE EXCEPTION 'Unauthorized: transaction ID conflict';
    END IF;

    SELECT * INTO v_sender FROM public.wallets
    WHERE user_id = auth.uid() ORDER BY is_primary DESC, id LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sender wallet not found';
    END IF;

    SELECT * INTO v_recipient FROM public.wallets
    WHERE v_account <> '' AND UPPER(REPLACE(account_number, ' ', '')) = v_account
    ORDER BY created_at, id LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Recipient account not found';
    END IF;
    IF v_recipient.user_id = auth.uid() THEN
        RAISE EXCEPTION 'Cannot transfer money to yourself';
    END IF;

    -- Lock both wallets in ascending id order to prevent deadlocks
    SELECT * INTO v_first FROM public.wallets WHERE id = LEAST(v_sender.id, v_recipient.id) FOR UPDATE;
    SELECT * INTO v_second FROM public.wallets WHERE id = GREATEST(v_sender.id, v_recipient.id) FOR UPDATE;
    IF v_first.id = v_sender.id THEN
        v_sender := v_first;
        v_recipient := v_second;
    ELSE
        v_sender := v_second;
        v_recipient := v_first;
    END IF;

    -- A concurrent retry of p_id may have committed while we waited for the locks
    SELECT * INTO v_existing FROM public.transactions WHERE id = p_id AND user_id = auth.uid();
    IF FOUND THEN
        RETURN v_existing;
    END IF;

    IF v_sender.balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient balance';
    END IF;

    UPDATE public.wallets SET balance = balance - p_amount, updated_at = NOW() WHERE id = v_sender.id;
    UPDATE public.wallets SET balance = balance + p_amount, updated_at = NOW() WHERE id = v_recipient.id;

    INSERT INTO public.transactions (
        id, user_id, amount, type, category, description, payment_method,
        sender_account_number, recipient_account_number, timestamp
    )
    VALUES (
        p_id, auth.uid(), p_amount, 'DEBIT', 'TRANSFERT', COALESCE(p_description, 'Transfert P2P'), 'Virement P2P',
        v_sender.account_number, v_recipient.account_number, COALESCE(p_timestamp, NOW())
    )
    RETURNING * INTO v_tx;

    INSERT INTO public.transactions (
        id, user_id, amount, type, category, description, payment_method,
        sender_account_number, recipient_account_number, timestamp
    )
    VALUES (
        p_id || '_credit', v_recipient.user_id, p_amount, 'CREDIT', 'TRANSFERT', COALESCE(p_description, 'Transfert P2P'), 'Virement P2P',
        v_sender.account_number, v_recipient.account_number, COALESCE(p_timestamp, NOW())
    );

    RETURN v_tx;
END;
$$;

-- Immutable append-only reversal: lock row, mark reversed, insert counter-balancing REVERSAL row, and log audit event
CREATE OR REPLACE FUNCTION public.undo_transaction_rpc(p_tx_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tx public.transactions;
    v_wallet public.wallets;
    v_rev_type VARCHAR(20);
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    SELECT * INTO v_tx FROM public.transactions WHERE id = p_tx_id AND user_id = auth.uid() FOR UPDATE;
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF v_tx.reversed THEN
        RAISE EXCEPTION 'Transaction already reversed';
    END IF;

    IF v_tx.reversal_of_id IS NOT NULL OR v_tx.category = 'REVERSAL' THEN
        RAISE EXCEPTION 'Reversal transaction cannot be reversed';
    END IF;

    -- Reversing one leg of a transfer would create or destroy money
    IF v_tx.sender_account_number IS NOT NULL OR v_tx.recipient_account_number IS NOT NULL THEN
        RAISE EXCEPTION 'P2P transfers cannot be undone';
    END IF;

    SELECT * INTO v_wallet FROM public.wallets
    WHERE (v_tx.wallet_id IS NOT NULL AND id = v_tx.wallet_id AND user_id = auth.uid())
       OR (v_tx.wallet_id IS NULL AND user_id = auth.uid())
    ORDER BY is_primary DESC, id LIMIT 1 FOR UPDATE;

    UPDATE public.wallets
    SET balance = balance + CASE WHEN v_tx.type = 'DEBIT' THEN v_tx.amount ELSE -v_tx.amount END,
        updated_at = NOW()
    WHERE id = v_wallet.id;

    UPDATE public.transactions
    SET reversed = TRUE
    WHERE id = v_tx.id;

    v_rev_type := CASE WHEN v_tx.type = 'DEBIT' THEN 'CREDIT' ELSE 'DEBIT' END;

    INSERT INTO public.transactions (
        id, user_id, wallet_id, amount, type, category, description, payment_method, reversal_of_id, reversed, timestamp
    )
    VALUES (
        p_tx_id || '_rev',
        auth.uid(),
        v_wallet.id,
        v_tx.amount,
        v_rev_type,
        'REVERSAL',
        'Annulation #' || p_tx_id,
        v_tx.payment_method,
        p_tx_id,
        FALSE,
        NOW()
    );

    INSERT INTO public.audit_events (user_id, action, entity_type, entity_id, details)
    VALUES (
        auth.uid(),
        'TRANSACTION_REVERSED',
        'TRANSACTION',
        p_tx_id,
        jsonb_build_object('reversal_id', p_tx_id || '_rev', 'amount', v_tx.amount, 'type', v_rev_type)
    );

    RETURN TRUE;
END;
$$;

-- Update mutable metadata/splits/receipt on an existing transaction owned by the caller
CREATE OR REPLACE FUNCTION public.update_transaction_rpc(
    p_tx_id TEXT,
    p_category VARCHAR,
    p_description TEXT,
    p_timestamp TIMESTAMPTZ,
    p_notes TEXT,
    p_tags TEXT[],
    p_splits JSONB,
    p_receipt_url TEXT
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tx public.transactions;
    v_elem JSONB;
    v_split_amount NUMERIC;
    v_split_total NUMERIC := 0;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    SELECT * INTO v_tx FROM public.transactions WHERE id = p_tx_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaction not found';
    END IF;
    IF v_tx.user_id <> auth.uid() THEN
        RAISE EXCEPTION 'Unauthorized: transaction does not belong to caller';
    END IF;

    IF p_splits IS NOT NULL THEN
        IF jsonb_typeof(p_splits) <> 'array' THEN
            RAISE EXCEPTION 'Splits must be a JSON array';
        END IF;
        IF jsonb_array_length(p_splits) > 0 THEN
            FOR v_elem IN SELECT * FROM jsonb_array_elements(p_splits)
            LOOP
                IF v_elem->>'amount' IS NULL OR (v_elem->>'amount')::numeric <= 0 THEN
                    RAISE EXCEPTION 'Each split amount must be greater than zero';
                END IF;
                v_split_amount := (v_elem->>'amount')::numeric;
                v_split_total := v_split_total + v_split_amount;
            END LOOP;
            IF v_split_total > v_tx.amount THEN
                RAISE EXCEPTION 'Split total exceeds transaction amount';
            END IF;
        END IF;
    END IF;

    UPDATE public.transactions
    SET category = COALESCE(NULLIF(UPPER(TRIM(p_category)), ''), v_tx.category),
        description = COALESCE(p_description, v_tx.description),
        timestamp = COALESCE(p_timestamp, v_tx.timestamp),
        notes = NULLIF(p_notes, ''),
        tags = COALESCE(p_tags, v_tx.tags),
        splits = COALESCE(p_splits, v_tx.splits),
        receipt_url = NULLIF(p_receipt_url, '')
    WHERE id = p_tx_id
    RETURNING * INTO v_tx;

    RETURN v_tx;
END;
$$;

-- Inter-wallet transfer with optional FX conversion rate
CREATE OR REPLACE FUNCTION public.transfer_between_wallets_rpc(
    p_id TEXT,
    p_from_wallet_id TEXT,
    p_to_wallet_id TEXT,
    p_amount NUMERIC(15, 3),
    p_fx_rate NUMERIC(15, 6),
    p_description TEXT
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_existing public.transactions;
    v_first public.wallets;
    v_second public.wallets;
    v_from public.wallets;
    v_to public.wallets;
    v_credited NUMERIC(15, 3);
    v_tx public.transactions;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    IF p_amount IS NULL OR p_amount = 'NaN'::numeric OR p_amount <= 0 OR p_amount <> ROUND(p_amount, 3) THEN
        RAISE EXCEPTION 'Amount must be greater than zero with at most 3 decimal places';
    END IF;
    IF p_from_wallet_id IS NULL OR p_to_wallet_id IS NULL OR p_from_wallet_id = p_to_wallet_id THEN
        RAISE EXCEPTION 'Source and destination wallets must be distinct';
    END IF;

    SELECT * INTO v_existing FROM public.transactions WHERE id = p_id;
    IF FOUND THEN
        IF v_existing.user_id = auth.uid() THEN
            RETURN v_existing;
        END IF;
        RAISE EXCEPTION 'Unauthorized: transaction ID conflict';
    END IF;

    -- Lock both wallets in ascending id order to prevent deadlocks
    SELECT * INTO v_first FROM public.wallets WHERE id = LEAST(p_from_wallet_id, p_to_wallet_id) FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Wallet not found';
    END IF;
    SELECT * INTO v_second FROM public.wallets WHERE id = GREATEST(p_from_wallet_id, p_to_wallet_id) FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Wallet not found';
    END IF;

    IF v_first.user_id <> auth.uid() OR v_second.user_id <> auth.uid() THEN
        RAISE EXCEPTION 'Unauthorized wallet access';
    END IF;

    IF v_first.id = p_from_wallet_id THEN
        v_from := v_first;
        v_to := v_second;
    ELSE
        v_from := v_second;
        v_to := v_first;
    END IF;

    -- A concurrent retry of p_id may have committed while we waited for the locks
    SELECT * INTO v_existing FROM public.transactions WHERE id = p_id AND user_id = auth.uid();
    IF FOUND THEN
        RETURN v_existing;
    END IF;

    IF v_from.balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient balance';
    END IF;

    v_credited := ROUND(p_amount * COALESCE(NULLIF(p_fx_rate, 0), 1), 3);

    UPDATE public.wallets SET balance = balance - p_amount, updated_at = NOW() WHERE id = v_from.id;
    UPDATE public.wallets SET balance = balance + v_credited, updated_at = NOW() WHERE id = v_to.id;

    INSERT INTO public.transactions (
        id, user_id, wallet_id, amount, type, category, description, payment_method,
        sender_account_number, recipient_account_number, timestamp
    )
    VALUES (
        p_id, auth.uid(), v_from.id, p_amount, 'DEBIT', 'TRANSFERT',
        COALESCE(NULLIF(TRIM(p_description), ''), 'Transfert multi-portefeuille'),
        'Inter-wallet FX',
        v_from.account_number, v_to.account_number, NOW()
    )
    RETURNING * INTO v_tx;

    RETURN v_tx;
END;
$$;

REVOKE ALL ON FUNCTION public.record_transaction_rpc(TEXT, VARCHAR, NUMERIC, VARCHAR, TEXT, VARCHAR, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transfer_funds_rpc(TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.undo_transaction_rpc(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_transaction_rpc(TEXT, VARCHAR, TEXT, TIMESTAMPTZ, TEXT, TEXT[], JSONB, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transfer_between_wallets_rpc(TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_transaction_rpc(TEXT, VARCHAR, NUMERIC, VARCHAR, TEXT, VARCHAR, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_funds_rpc(TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.undo_transaction_rpc(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_transaction_rpc(TEXT, VARCHAR, TEXT, TIMESTAMPTZ, TEXT, TEXT[], JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_between_wallets_rpc(TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TEXT) TO authenticated;

-- ==============================================================================
-- DASHBOARD ANALYTICS
-- Aggregated in SQL so that API row limits never truncate the totals
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_dashboard_analytics_rpc(
    p_days INTEGER DEFAULT 30,
    p_reference_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_days INTEGER := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
    v_ref_date DATE := COALESCE(p_reference_date, CURRENT_DATE);
    v_account TEXT;
    v_window_start DATE;
    v_window_from TIMESTAMPTZ;
    v_window_to TIMESTAMPTZ;
    v_month_start TIMESTAMPTZ;
    v_next_month_start TIMESTAMPTZ;
    v_prev_month_start TIMESTAMPTZ;
    v_curr_revenues NUMERIC;
    v_curr_expenses NUMERIC;
    v_prev_revenues NUMERIC;
    v_prev_expenses NUMERIC;
    v_savings NUMERIC;
    v_prev_savings NUMERIC;
    v_opening NUMERIC;
    v_chart JSONB;
    v_categories JSONB;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    v_window_start := v_ref_date - (v_days - 1);
    v_window_from := v_window_start::timestamptz;
    v_window_to := (v_ref_date + 1)::timestamptz;
    -- Calendar months, as in the Spring API's AnalyticsService
    v_month_start := date_trunc('month', v_ref_date::timestamp)::date::timestamptz;
    v_next_month_start := (date_trunc('month', v_ref_date::timestamp) + INTERVAL '1 month')::date::timestamptz;
    v_prev_month_start := (date_trunc('month', v_ref_date::timestamp) - INTERVAL '1 month')::date::timestamptz;

    -- NULL when the caller has no wallet: rows are then classified by type alone
    SELECT account_number INTO v_account FROM public.wallets
    WHERE user_id = auth.uid() ORDER BY is_primary DESC, id LIMIT 1;

    WITH ledger AS (
        SELECT
            t.amount,
            t.timestamp AS ts,
            COALESCE(
                t.type = 'CREDIT'
                OR (t.recipient_account_number = v_account AND t.sender_account_number IS DISTINCT FROM v_account),
                FALSE
            ) AS is_inflow
        FROM public.transactions t
        WHERE t.user_id = auth.uid()
    )
    SELECT
        COALESCE(SUM(amount) FILTER (WHERE is_inflow AND ts >= v_month_start AND ts < v_next_month_start), 0),
        COALESCE(SUM(amount) FILTER (WHERE NOT is_inflow AND ts >= v_month_start AND ts < v_next_month_start), 0),
        COALESCE(SUM(amount) FILTER (WHERE is_inflow AND ts >= v_prev_month_start AND ts < v_month_start), 0),
        COALESCE(SUM(amount) FILTER (WHERE NOT is_inflow AND ts >= v_prev_month_start AND ts < v_month_start), 0),
        COALESCE(SUM(CASE WHEN is_inflow THEN amount ELSE -amount END) FILTER (WHERE ts < v_window_from), 0)
    INTO v_curr_revenues, v_curr_expenses, v_prev_revenues, v_prev_expenses, v_opening
    FROM ledger;

    v_savings := GREATEST(0, ROUND(v_curr_revenues - v_curr_expenses, 3));
    v_prev_savings := GREATEST(0, ROUND(v_prev_revenues - v_prev_expenses, 3));

    WITH daily AS (
        SELECT
            l.ts::date AS tx_date,
            SUM(l.amount) FILTER (WHERE l.is_inflow) AS inflow,
            SUM(l.amount) FILTER (WHERE NOT l.is_inflow) AS outflow
        FROM (
            SELECT
                t.amount,
                t.timestamp AS ts,
                COALESCE(
                    t.type = 'CREDIT'
                    OR (t.recipient_account_number = v_account AND t.sender_account_number IS DISTINCT FROM v_account),
                    FALSE
                ) AS is_inflow
            FROM public.transactions t
            WHERE t.user_id = auth.uid() AND t.timestamp >= v_window_from AND t.timestamp < v_window_to
        ) l
        GROUP BY l.ts::date
    ),
    series AS (
        SELECT
            s.day_ts::date AS tx_date,
            COALESCE(d.inflow, 0) AS inflow,
            COALESCE(d.outflow, 0) AS outflow
        FROM generate_series(v_window_start::timestamp, v_ref_date::timestamp, INTERVAL '1 day') AS s(day_ts)
        LEFT JOIN daily d ON d.tx_date = s.day_ts::date
    ),
    running AS (
        SELECT
            tx_date,
            inflow,
            outflow,
            v_opening + SUM(inflow - outflow) OVER (ORDER BY tx_date) AS balance
        FROM series
    )
    SELECT jsonb_agg(
        jsonb_build_object(
            'date', to_char(tx_date, 'YYYY-MM-DD'),
            'label', to_char(tx_date, 'DD/MM'),
            'amount', ROUND(balance, 3),
            'dailyInflow', ROUND(inflow, 3),
            'dailyOutflow', ROUND(outflow, 3),
            'dailyNet', ROUND(inflow - outflow, 3)
        )
        ORDER BY tx_date
    )
    INTO v_chart
    FROM running;

    SELECT COALESCE(
        jsonb_agg(jsonb_build_object('category', c.category, 'total', c.total) ORDER BY c.total DESC, c.category),
        '[]'::jsonb
    )
    INTO v_categories
    FROM (
        SELECT t.category, ROUND(SUM(t.amount), 3) AS total
        FROM public.transactions t
        WHERE t.user_id = auth.uid()
          AND t.type = 'DEBIT'
          -- A DEBIT row addressed to the caller's own account is an inflow, not spending
          AND NOT COALESCE(t.recipient_account_number = v_account AND t.sender_account_number IS DISTINCT FROM v_account, FALSE)
          AND t.timestamp >= v_month_start
          AND t.timestamp < v_next_month_start
        GROUP BY t.category
    ) c;

    RETURN jsonb_build_object(
        'stats', jsonb_build_object(
            'totalRevenues', ROUND(v_curr_revenues, 3),
            'totalExpenses', ROUND(v_curr_expenses, 3),
            'totalSavings', v_savings,
            'revenuesTrend', CASE
                WHEN v_prev_revenues > 0 THEN ROUND(((v_curr_revenues - v_prev_revenues) / v_prev_revenues) * 100, 1)
                WHEN v_curr_revenues > 0 THEN 100
                ELSE 0 END,
            'expensesTrend', CASE
                WHEN v_prev_expenses > 0 THEN ROUND(((v_curr_expenses - v_prev_expenses) / v_prev_expenses) * 100, 1)
                WHEN v_curr_expenses > 0 THEN 100
                ELSE 0 END,
            'savingsTrend', CASE
                WHEN v_prev_savings > 0 THEN ROUND(((v_savings - v_prev_savings) / v_prev_savings) * 100, 1)
                WHEN v_savings > 0 THEN 100
                ELSE 0 END
        ),
        'chart', v_chart,
        'categoryBreakdown', v_categories
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_analytics_rpc(INTEGER, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dashboard_analytics_rpc(INTEGER, DATE) TO authenticated;

-- ==============================================================================
-- 3.4 BENEFICIARIES & MONEY REQUESTS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.beneficiaries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    handle TEXT,
    email TEXT,
    phone TEXT,
    favorite BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(user_id, account_number)
);

CREATE TABLE IF NOT EXISTS public.money_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    direction VARCHAR(20) NOT NULL DEFAULT 'OUTGOING' CHECK (direction IN ('OUTGOING','INCOMING')),
    counterparty_name TEXT NOT NULL,
    counterparty_account TEXT NOT NULL,
    amount NUMERIC(15, 3) NOT NULL CHECK (amount > 0),
    note TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','DECLINED','CANCELLED')),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    resolved_at TIMESTAMPTZ
);

ALTER TABLE public.beneficiaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.money_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own beneficiaries" ON public.beneficiaries;
CREATE POLICY "Users can view their own beneficiaries"
    ON public.beneficiaries FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own beneficiaries" ON public.beneficiaries;
CREATE POLICY "Users can insert their own beneficiaries"
    ON public.beneficiaries FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own beneficiaries" ON public.beneficiaries;
CREATE POLICY "Users can update their own beneficiaries"
    ON public.beneficiaries FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own beneficiaries" ON public.beneficiaries;
CREATE POLICY "Users can delete their own beneficiaries"
    ON public.beneficiaries FOR DELETE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view their own money requests" ON public.money_requests;
CREATE POLICY "Users can view their own money requests"
    ON public.money_requests FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own money requests" ON public.money_requests;
CREATE POLICY "Users can insert their own money requests"
    ON public.money_requests FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own money requests" ON public.money_requests;
CREATE POLICY "Users can update their own money requests"
    ON public.money_requests FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own money requests" ON public.money_requests;
CREATE POLICY "Users can delete their own money requests"
    ON public.money_requests FOR DELETE
    USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_user_id ON public.beneficiaries(user_id);
CREATE INDEX IF NOT EXISTS idx_money_requests_user_id ON public.money_requests(user_id);

CREATE OR REPLACE FUNCTION public.lookup_recipient_rpc(p_query TEXT)
RETURNS TABLE(account_number TEXT, full_name TEXT, username TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_trimmed TEXT := TRIM(COALESCE(p_query, ''));
    v_handle TEXT;
    v_account TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    IF v_trimmed = '' THEN
        RETURN;
    END IF;

    v_handle := REGEXP_REPLACE(v_trimmed, '^@+', '');
    v_account := UPPER(REPLACE(v_trimmed, ' ', ''));

    RETURN QUERY
    SELECT w.account_number, p.full_name, p.username
    FROM public.wallets w
    JOIN public.profiles p ON p.id = w.user_id
    WHERE w.user_id <> auth.uid()
      AND (
          (v_handle <> '' AND p.username = v_handle)
          OR LOWER(p.email) = LOWER(v_trimmed)
          OR (v_account <> '' AND UPPER(REPLACE(w.account_number, ' ', '')) = v_account)
      )
    ORDER BY w.is_primary DESC, w.created_at ASC, w.id ASC
    LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_recipient_rpc(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_recipient_rpc(TEXT) TO authenticated;

-- ==============================================================================
-- 3.5 SAVINGS GOALS & RECURRING BILLS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.savings_goals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    icon TEXT DEFAULT 'piggy-bank',
    target_amount NUMERIC(15, 3) NOT NULL CHECK (target_amount > 0),
    current_amount NUMERIC(15, 3) NOT NULL DEFAULT 0.000 CHECK (current_amount >= 0),
    target_date DATE,
    round_up_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.recurring_bills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    provider TEXT,
    category VARCHAR(50) NOT NULL DEFAULT 'FACTURES',
    amount NUMERIC(15, 3) NOT NULL CHECK (amount > 0),
    type VARCHAR(20) NOT NULL DEFAULT 'DEBIT' CHECK (type IN ('DEBIT','CREDIT')),
    cadence VARCHAR(20) NOT NULL DEFAULT 'MONTHLY' CHECK (cadence IN ('WEEKLY','MONTHLY','QUARTERLY','YEARLY')),
    next_due_date DATE NOT NULL,
    auto_pay BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_bills ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can view their own savings goals"
    ON public.savings_goals FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can insert their own savings goals"
    ON public.savings_goals FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can update their own savings goals"
    ON public.savings_goals FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own savings goals" ON public.savings_goals;
CREATE POLICY "Users can delete their own savings goals"
    ON public.savings_goals FOR DELETE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view their own recurring bills" ON public.recurring_bills;
CREATE POLICY "Users can view their own recurring bills"
    ON public.recurring_bills FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own recurring bills" ON public.recurring_bills;
CREATE POLICY "Users can insert their own recurring bills"
    ON public.recurring_bills FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own recurring bills" ON public.recurring_bills;
CREATE POLICY "Users can update their own recurring bills"
    ON public.recurring_bills FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own recurring bills" ON public.recurring_bills;
CREATE POLICY "Users can delete their own recurring bills"
    ON public.recurring_bills FOR DELETE
    USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_savings_goals_user_id ON public.savings_goals(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_bills_user_id ON public.recurring_bills(user_id);

CREATE OR REPLACE FUNCTION public.fund_savings_goal_rpc(
    p_goal_id UUID,
    p_amount NUMERIC(15, 3),
    p_direction VARCHAR
)
RETURNS public.savings_goals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_wallet public.wallets;
    v_goal public.savings_goals;
    v_dir VARCHAR := UPPER(TRIM(COALESCE(p_direction, '')));
    v_tx_id TEXT := 'goal_' || replace(uuid_generate_v4()::text, '-', '');
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    IF p_amount IS NULL OR p_amount = 'NaN'::numeric OR p_amount <= 0 OR p_amount <> ROUND(p_amount, 3) THEN
        RAISE EXCEPTION 'Amount must be greater than zero with at most 3 decimal places';
    END IF;
    IF v_dir NOT IN ('FUND', 'WITHDRAW') THEN
        RAISE EXCEPTION 'Direction must be FUND or WITHDRAW';
    END IF;

    SELECT * INTO v_wallet FROM public.wallets
    WHERE user_id = auth.uid() ORDER BY is_primary DESC, id ASC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Wallet not found';
    END IF;

    SELECT * INTO v_goal FROM public.savings_goals
    WHERE id = p_goal_id AND user_id = auth.uid() FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Savings goal not found';
    END IF;

    IF v_dir = 'FUND' THEN
        IF v_wallet.balance < p_amount THEN
            RAISE EXCEPTION 'Insufficient balance';
        END IF;

        UPDATE public.wallets
        SET balance = balance - p_amount, updated_at = NOW()
        WHERE id = v_wallet.id;

        UPDATE public.savings_goals
        SET current_amount = current_amount + p_amount, updated_at = NOW()
        WHERE id = v_goal.id
        RETURNING * INTO v_goal;

        INSERT INTO public.transactions (id, user_id, wallet_id, amount, type, category, description, payment_method, timestamp)
        VALUES (v_tx_id, auth.uid(), v_wallet.id, p_amount, 'DEBIT', 'AUTRE', 'Épargne: ' || v_goal.name, 'Épargne', NOW());
    ELSE
        IF v_goal.current_amount < p_amount THEN
            RAISE EXCEPTION 'Insufficient goal balance';
        END IF;

        UPDATE public.savings_goals
        SET current_amount = current_amount - p_amount, updated_at = NOW()
        WHERE id = v_goal.id
        RETURNING * INTO v_goal;

        UPDATE public.wallets
        SET balance = balance + p_amount, updated_at = NOW()
        WHERE id = v_wallet.id;

        INSERT INTO public.transactions (id, user_id, wallet_id, amount, type, category, description, payment_method, timestamp)
        VALUES (v_tx_id, auth.uid(), v_wallet.id, p_amount, 'CREDIT', 'REVENUS', 'Retrait épargne: ' || v_goal.name, 'Épargne', NOW());
    END IF;

    RETURN v_goal;
END;
$$;

REVOKE ALL ON FUNCTION public.fund_savings_goal_rpc(UUID, NUMERIC, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fund_savings_goal_rpc(UUID, NUMERIC, VARCHAR) TO authenticated;

-- ==============================================================================
-- 3.6 AUTO-CATEGORIZATION RULES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.categorization_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    pattern TEXT NOT NULL,
    category VARCHAR(50) NOT NULL,
    priority INTEGER NOT NULL DEFAULT 10,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.categorization_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own categorization rules" ON public.categorization_rules;
CREATE POLICY "Users can view their own categorization rules"
    ON public.categorization_rules FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own categorization rules" ON public.categorization_rules;
CREATE POLICY "Users can insert their own categorization rules"
    ON public.categorization_rules FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own categorization rules" ON public.categorization_rules;
CREATE POLICY "Users can update their own categorization rules"
    ON public.categorization_rules FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own categorization rules" ON public.categorization_rules;
CREATE POLICY "Users can delete their own categorization rules"
    ON public.categorization_rules FOR DELETE
    USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_categorization_rules_user_id ON public.categorization_rules(user_id);

-- ==============================================================================
-- SUPABASE REALTIME REPLICATION
-- ==============================================================================
-- Guarded so the script can be re-run (ADD TABLE errors on existing members)
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['wallets', 'transactions'] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
        END IF;
    END LOOP;
END $$;

-- ==============================================================================
-- 4.2 AUDIT EVENTS, 4.6 ACCOUNT DATA DELETION & STORAGE BUCKETS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.audit_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100),
    entity_id TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own audit events" ON public.audit_events;
CREATE POLICY "Users can view their own audit events"
    ON public.audit_events FOR SELECT
    USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_audit_events_user_ts ON public.audit_events(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.delete_own_account_data_rpc()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    DELETE FROM public.cards WHERE user_id = v_uid;
    DELETE FROM public.transactions WHERE user_id = v_uid;
    DELETE FROM public.budgets WHERE user_id = v_uid;
    DELETE FROM public.beneficiaries WHERE user_id = v_uid;
    DELETE FROM public.money_requests WHERE user_id = v_uid;
    DELETE FROM public.savings_goals WHERE user_id = v_uid;
    DELETE FROM public.recurring_bills WHERE user_id = v_uid;
    DELETE FROM public.categorization_rules WHERE user_id = v_uid;
    DELETE FROM public.audit_events WHERE user_id = v_uid;
    DELETE FROM public.wallets WHERE user_id = v_uid;
    DELETE FROM public.profiles WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account_data_rpc() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account_data_rpc() TO authenticated;

DO $$
BEGIN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('avatars', 'avatars', TRUE)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO storage.buckets (id, name, public)
    VALUES ('receipts', 'receipts', FALSE)
    ON CONFLICT (id) DO NOTHING;

    DROP POLICY IF EXISTS "Users can manage their own avatars" ON storage.objects;
    CREATE POLICY "Users can manage their own avatars"
        ON storage.objects FOR ALL
        TO authenticated
        USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
        WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

    DROP POLICY IF EXISTS "Users can manage their own receipts" ON storage.objects;
    CREATE POLICY "Users can manage their own receipts"
        ON storage.objects FOR ALL
        TO authenticated
        USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text)
        WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);
EXCEPTION
    WHEN OTHERS THEN NULL;
END $$;


