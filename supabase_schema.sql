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
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Upgrade path for existing databases
ALTER TABLE public.wallets ALTER COLUMN balance TYPE NUMERIC(15, 3);
ALTER TABLE public.wallets ALTER COLUMN balance SET DEFAULT 0.000;
ALTER TABLE public.wallets ALTER COLUMN currency SET DEFAULT 'TND';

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
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Upgrade path for existing databases
ALTER TABLE public.transactions ALTER COLUMN amount TYPE NUMERIC(15, 3);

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
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(user_id, category, month_year)
);

-- Upgrade path for existing databases
ALTER TABLE public.budgets ALTER COLUMN monthly_limit TYPE NUMERIC(15, 3);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Ensures each authenticated user can only access their personal records
-- ==============================================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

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
    WHERE user_id = auth.uid() ORDER BY id LIMIT 1 FOR UPDATE;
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

    -- Checked after the retry lookup: a replayed expense must return its row, not fail on the spent balance
    IF p_type = 'DEBIT' AND v_wallet.balance < ROUND(p_amount, 3) THEN
        RAISE EXCEPTION 'Insufficient balance';
    END IF;

    UPDATE public.wallets
    SET balance = balance + CASE WHEN p_type = 'CREDIT' THEN p_amount ELSE -p_amount END,
        updated_at = NOW()
    WHERE id = v_wallet.id;

    INSERT INTO public.transactions (id, user_id, amount, type, category, description, payment_method, timestamp)
    VALUES (
        p_id, auth.uid(), p_amount, p_type,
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
    WHERE user_id = auth.uid() ORDER BY id LIMIT 1;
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

-- Delete one of the caller's expenses/deposits and reverse its effect on the balance
CREATE OR REPLACE FUNCTION public.undo_transaction_rpc(p_tx_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted public.transactions;
    v_wallet public.wallets;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    DELETE FROM public.transactions WHERE id = p_tx_id AND user_id = auth.uid() RETURNING * INTO v_deleted;
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Reversing one leg of a transfer would create or destroy money (raising rolls back the delete)
    IF v_deleted.sender_account_number IS NOT NULL OR v_deleted.recipient_account_number IS NOT NULL THEN
        RAISE EXCEPTION 'P2P transfers cannot be undone';
    END IF;

    SELECT * INTO v_wallet FROM public.wallets
    WHERE user_id = auth.uid() ORDER BY id LIMIT 1 FOR UPDATE;

    UPDATE public.wallets
    SET balance = balance + CASE WHEN v_deleted.type = 'DEBIT' THEN v_deleted.amount ELSE -v_deleted.amount END,
        updated_at = NOW()
    WHERE id = v_wallet.id;

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.record_transaction_rpc(TEXT, VARCHAR, NUMERIC, VARCHAR, TEXT, VARCHAR, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transfer_funds_rpc(TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.undo_transaction_rpc(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_transaction_rpc(TEXT, VARCHAR, NUMERIC, VARCHAR, TEXT, VARCHAR, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_funds_rpc(TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.undo_transaction_rpc(TEXT) TO authenticated;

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

