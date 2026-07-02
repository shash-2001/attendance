-- 1. Create Profiles Table (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'supervisor' CHECK (role IN ('admin', 'supervisor')),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
CREATE POLICY "Users can view all profiles" ON public.profiles
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
    FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Trigger to automatically create profile on sign up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', new.email),
    COALESCE(new.raw_user_meta_data->>'role', 'supervisor')
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- 2. Create Employees Table
CREATE TABLE IF NOT EXISTS public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    daily_wage_rate NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (daily_wage_rate >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);

-- Enable RLS on employees
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;


-- 3. Create Opening Balances Table
CREATE TABLE IF NOT EXISTS public.opening_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE UNIQUE NOT NULL,
    amount NUMERIC(12, 2) NOT NULL, -- Positive = Credit (company owes employee); Negative = Debit (employee owes company/advance)
    balance_date DATE NOT NULL,
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- Enable RLS on opening_balances
ALTER TABLE public.opening_balances ENABLE ROW LEVEL SECURITY;


-- 4. Create Attendance Table
CREATE TABLE IF NOT EXISTS public.attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE NOT NULL,
    attendance_date DATE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'half_day', 'paid_leave')),
    wage_multiplier NUMERIC(3, 2) NOT NULL CHECK (wage_multiplier >= 0 AND wage_multiplier <= 1.0),
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    CONSTRAINT unique_employee_date UNIQUE (employee_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_employee_date ON public.attendance(employee_id, attendance_date);

-- Enable RLS on attendance
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;


-- 5. Create Wage Transactions Table
CREATE TABLE IF NOT EXISTS public.wage_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE NOT NULL,
    attendance_id UUID REFERENCES public.attendance(id) ON DELETE SET NULL UNIQUE, -- Unique: one standard wage per attendance
    transaction_date DATE NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('wage', 'bonus', 'deduction', 'payment')),
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    category TEXT NOT NULL CHECK (category IN ('standard_wage', 'additional_wage', 'festival_bonus', 'cash_advance', 'penalty', 'regular_payment')),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_employee_date ON public.wage_transactions(employee_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON public.wage_transactions(transaction_type);

-- Enable RLS on wage_transactions
ALTER TABLE public.wage_transactions ENABLE ROW LEVEL SECURITY;


-- 6. RLS Helper function to resolve role
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER;


-- 7. Define RLS Policies for Admin and Supervisor Roles
-- Employees:
DROP POLICY IF EXISTS "Authenticated users can select employees" ON public.employees;
CREATE POLICY "Authenticated users can select employees" ON public.employees
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins and supervisors can insert employees" ON public.employees;
CREATE POLICY "Admins and supervisors can insert employees" ON public.employees
    FOR INSERT TO authenticated WITH CHECK (public.get_user_role() IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "Admins and supervisors can update employees" ON public.employees;
CREATE POLICY "Admins and supervisors can update employees" ON public.employees
    FOR UPDATE TO authenticated USING (public.get_user_role() IN ('admin', 'supervisor')) WITH CHECK (public.get_user_role() IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "Admins can delete employees" ON public.employees;
CREATE POLICY "Admins can delete employees" ON public.employees
    FOR DELETE TO authenticated USING (public.get_user_role() = 'admin');

-- Opening Balances:
DROP POLICY IF EXISTS "Authenticated users can select opening balances" ON public.opening_balances;
CREATE POLICY "Authenticated users can select opening balances" ON public.opening_balances
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins and supervisors can insert opening balances" ON public.opening_balances;
CREATE POLICY "Admins and supervisors can insert opening balances" ON public.opening_balances
    FOR INSERT TO authenticated WITH CHECK (public.get_user_role() IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "Admins and supervisors can update opening balances" ON public.opening_balances;
CREATE POLICY "Admins and supervisors can update opening balances" ON public.opening_balances
    FOR UPDATE TO authenticated USING (public.get_user_role() IN ('admin', 'supervisor')) WITH CHECK (public.get_user_role() IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "Admins can delete opening balances" ON public.opening_balances;
CREATE POLICY "Admins can delete opening balances" ON public.opening_balances
    FOR DELETE TO authenticated USING (public.get_user_role() = 'admin');

-- Attendance:
DROP POLICY IF EXISTS "Authenticated users can select attendance" ON public.attendance;
CREATE POLICY "Authenticated users can select attendance" ON public.attendance
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins and supervisors can insert attendance" ON public.attendance;
CREATE POLICY "Admins and supervisors can insert attendance" ON public.attendance
    FOR INSERT TO authenticated WITH CHECK (public.get_user_role() IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "Admins and supervisors can update attendance" ON public.attendance;
CREATE POLICY "Admins and supervisors can update attendance" ON public.attendance
    FOR UPDATE TO authenticated USING (public.get_user_role() IN ('admin', 'supervisor')) WITH CHECK (public.get_user_role() IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "Admins can delete attendance" ON public.attendance;
CREATE POLICY "Admins can delete attendance" ON public.attendance
    FOR DELETE TO authenticated USING (public.get_user_role() = 'admin');

-- Wage Transactions:
DROP POLICY IF EXISTS "Authenticated users can select transactions" ON public.wage_transactions;
CREATE POLICY "Authenticated users can select transactions" ON public.wage_transactions
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins and supervisors can insert transactions" ON public.wage_transactions;
CREATE POLICY "Admins and supervisors can insert transactions" ON public.wage_transactions
    FOR INSERT TO authenticated WITH CHECK (public.get_user_role() IN ('admin', 'supervisor'));

DROP POLICY IF EXISTS "Admins can update transactions" ON public.wage_transactions;
CREATE POLICY "Admins can update transactions" ON public.wage_transactions
    FOR UPDATE TO authenticated USING (public.get_user_role() = 'admin') WITH CHECK (public.get_user_role() = 'admin');

DROP POLICY IF EXISTS "Admins can delete transactions" ON public.wage_transactions;
CREATE POLICY "Admins can delete transactions" ON public.wage_transactions
    FOR DELETE TO authenticated USING (public.get_user_role() = 'admin');


-- 8. Create Triggers for Automatic Daily Wages Generation
CREATE OR REPLACE FUNCTION public.process_attendance_wage()
RETURNS TRIGGER AS $$
DECLARE
    v_rate NUMERIC(12, 2);
    v_wage NUMERIC(12, 2);
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM public.wage_transactions WHERE attendance_id = OLD.id;
        RETURN OLD;
    END IF;

    -- Fetch the employee's standard rate at the time of recording
    SELECT daily_wage_rate INTO v_rate FROM public.employees WHERE id = NEW.employee_id;
    v_wage := ROUND(v_rate * NEW.wage_multiplier, 2);

    IF TG_OP = 'INSERT' THEN
        IF v_wage > 0 THEN
            INSERT INTO public.wage_transactions (
                employee_id, attendance_id, transaction_date, 
                transaction_type, amount, category, description, created_by
            ) VALUES (
                NEW.employee_id, NEW.id, NEW.attendance_date, 
                'wage', v_wage, 'standard_wage', 
                'Automated wage for ' || NEW.status || ' attendance.', NEW.created_by
            );
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF EXISTS (SELECT 1 FROM public.wage_transactions WHERE attendance_id = NEW.id) THEN
            IF v_wage > 0 THEN
                UPDATE public.wage_transactions 
                SET amount = v_wage, 
                    transaction_date = NEW.attendance_date,
                    description = 'Automated wage for ' || NEW.status || ' attendance.',
                    created_by = NEW.created_by
                WHERE attendance_id = NEW.id;
            ELSE
                DELETE FROM public.wage_transactions WHERE attendance_id = NEW.id;
            END IF;
        ELSE
            IF v_wage > 0 THEN
                INSERT INTO public.wage_transactions (
                    employee_id, attendance_id, transaction_date, 
                    transaction_type, amount, category, description, created_by
                ) VALUES (
                    NEW.employee_id, NEW.id, NEW.attendance_date, 
                    'wage', v_wage, 'standard_wage', 
                    'Automated wage for ' || NEW.status || ' attendance.', NEW.created_by
                );
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
-- Automated trigger disabled as per requirement to log wages manually

-- 9. Create Views for Dashboards & Ledger

-- Combined ledger view
CREATE OR REPLACE VIEW public.v_employee_ledger AS
SELECT 
    id,
    employee_id,
    transaction_date AS date,
    transaction_type AS type,
    category,
    description,
    -- Amount Owed (Company's debt to employee: wages/bonuses)
    CASE WHEN transaction_type IN ('wage', 'bonus') THEN amount ELSE 0.00 END AS credit,
    -- Amount Paid (Company clearing debt, or cash advance: payments/deductions)
    CASE WHEN transaction_type IN ('payment', 'deduction') THEN amount ELSE 0.00 END AS debit,
    created_at
FROM public.wage_transactions
UNION ALL
SELECT
    id,
    employee_id,
    balance_date AS date,
    'opening_balance' AS type,
    'past_balance' AS category,
    'Opening Balance: ' || COALESCE(note, 'Starting balance setup'),
    CASE WHEN amount >= 0 THEN amount ELSE 0.00 END AS credit,
    CASE WHEN amount < 0 THEN ABS(amount) ELSE 0.00 END AS debit,
    created_at
FROM public.opening_balances;

-- Remaining balance view per employee
CREATE OR REPLACE VIEW public.v_employee_balances AS
SELECT 
    e.id AS employee_id,
    e.full_name,
    e.daily_wage_rate,
    e.status,
    COALESCE(SUM(l.credit), 0.00) AS total_earned,
    COALESCE(SUM(l.debit), 0.00) AS total_paid,
    COALESCE(SUM(l.credit) - SUM(l.debit), 0.00) AS remaining_balance
FROM public.employees e
LEFT JOIN public.v_employee_ledger l ON e.id = l.employee_id
GROUP BY e.id, e.full_name, e.daily_wage_rate, e.status;

-- Monthly summaries view
CREATE OR REPLACE VIEW public.v_monthly_summaries AS
SELECT 
    EXTRACT(YEAR FROM transaction_date)::integer AS year,
    EXTRACT(MONTH FROM transaction_date)::integer AS month,
    COALESCE(SUM(CASE WHEN transaction_type = 'wage' THEN amount ELSE 0.00 END), 0.00) AS total_wages,
    COALESCE(SUM(CASE WHEN transaction_type = 'bonus' THEN amount ELSE 0.00 END), 0.00) AS total_bonuses,
    COALESCE(SUM(CASE WHEN transaction_type = 'deduction' THEN amount ELSE 0.00 END), 0.00) AS total_deductions,
    COALESCE(SUM(CASE WHEN transaction_type = 'payment' THEN amount ELSE 0.00 END), 0.00) AS total_payments,
    COALESCE(SUM(CASE WHEN transaction_type IN ('wage', 'bonus') THEN amount ELSE 0.00 END) - 
             SUM(CASE WHEN transaction_type IN ('payment', 'deduction') THEN amount ELSE 0.00 END), 0.00) AS net_change
FROM public.wage_transactions
GROUP BY EXTRACT(YEAR FROM transaction_date), EXTRACT(MONTH FROM transaction_date);

-- Yearly summaries view
CREATE OR REPLACE VIEW public.v_yearly_summaries AS
SELECT 
    EXTRACT(YEAR FROM transaction_date)::integer AS year,
    COALESCE(SUM(CASE WHEN transaction_type = 'wage' THEN amount ELSE 0.00 END), 0.00) AS total_wages,
    COALESCE(SUM(CASE WHEN transaction_type = 'bonus' THEN amount ELSE 0.00 END), 0.00) AS total_bonuses,
    COALESCE(SUM(CASE WHEN transaction_type = 'deduction' THEN amount ELSE 0.00 END), 0.00) AS total_deductions,
    COALESCE(SUM(CASE WHEN transaction_type = 'payment' THEN amount ELSE 0.00 END), 0.00) AS total_payments
FROM public.wage_transactions
GROUP BY EXTRACT(YEAR FROM transaction_date);


-- 10. Database Schema updates to allow both Wage and Payment transactions on the same attendance day
ALTER TABLE public.wage_transactions DROP CONSTRAINT IF EXISTS wage_transactions_attendance_id_key;
ALTER TABLE public.wage_transactions DROP CONSTRAINT IF EXISTS wage_transactions_attendance_id_type_key;
ALTER TABLE public.wage_transactions ADD CONSTRAINT wage_transactions_attendance_id_type_key UNIQUE (attendance_id, transaction_type);


-- 11. RPC function to save attendance, auto-accrue daily wage, and record daily cash payments
DROP FUNCTION IF EXISTS public.save_attendance_with_wage(UUID, DATE, TEXT, NUMERIC, TEXT, NUMERIC, UUID);
CREATE OR REPLACE FUNCTION public.save_attendance_with_wage(
    p_employee_id UUID,
    p_date DATE,
    p_status TEXT,
    p_multiplier NUMERIC,
    p_note TEXT,
    p_payment_amount NUMERIC, -- This is the cash payment given to the employee
    p_user_id UUID
) RETURNS VOID AS $$
DECLARE
    v_attendance_id UUID;
    v_rate NUMERIC;
    v_wage NUMERIC;
BEGIN
    -- 1. Upsert attendance record
    INSERT INTO public.attendance (employee_id, attendance_date, status, wage_multiplier, note, created_by)
    VALUES (p_employee_id, p_date, p_status, p_multiplier, p_note, p_user_id)
    ON CONFLICT (employee_id, attendance_date) 
    DO UPDATE SET 
        status = EXCLUDED.status,
        wage_multiplier = EXCLUDED.wage_multiplier,
        note = EXCLUDED.note,
        created_by = EXCLUDED.created_by
    RETURNING id INTO v_attendance_id;

    -- 2. Fetch employee's standard rate to calculate daily wage credit
    SELECT daily_wage_rate INTO v_rate FROM public.employees WHERE id = p_employee_id;
    v_wage := ROUND(v_rate * p_multiplier, 2);

    -- 3. Upsert standard daily wage credit (only if they worked / wage is > 0)
    IF v_wage > 0 THEN
        INSERT INTO public.wage_transactions (employee_id, attendance_id, transaction_date, transaction_type, amount, category, description, created_by)
        VALUES (p_employee_id, v_attendance_id, p_date, 'wage', v_wage, 'standard_wage', 'Daily wage accrued for ' || p_status || ' attendance.', p_user_id)
        ON CONFLICT (attendance_id, transaction_type) 
        DO UPDATE SET 
            amount = EXCLUDED.amount,
            transaction_date = EXCLUDED.transaction_date,
            created_by = EXCLUDED.created_by;
    ELSE
        -- Delete wage transaction if absent
        DELETE FROM public.wage_transactions WHERE attendance_id = v_attendance_id AND transaction_type = 'wage';
    END IF;

    -- 4. Upsert cash payment debit (if any amount was given to the employee)
    IF p_payment_amount > 0 THEN
        INSERT INTO public.wage_transactions (employee_id, attendance_id, transaction_date, transaction_type, amount, category, description, created_by)
        VALUES (p_employee_id, v_attendance_id, p_date, 'payment', p_payment_amount, 'regular_payment', 'Daily payment logged during attendance.', p_user_id)
        ON CONFLICT (attendance_id, transaction_type) 
        DO UPDATE SET 
            amount = EXCLUDED.amount,
            transaction_date = EXCLUDED.transaction_date,
            created_by = EXCLUDED.created_by;
    ELSE
        -- Delete payment transaction if no cash was given
        DELETE FROM public.wage_transactions WHERE attendance_id = v_attendance_id AND transaction_type = 'payment';
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

