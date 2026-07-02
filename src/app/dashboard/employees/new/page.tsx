'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ArrowLeft, User, Phone, Mail, IndianRupee, Calendar, ShieldAlert } from 'lucide-react';
import Link from 'next/link';

export default function NewEmployeePage() {
  const router = useRouter();
  const supabase = createClient();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dailyRate, setDailyRate] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [openingBalance, setOpeningBalance] = useState('');
  const [openingBalanceDate, setOpeningBalanceDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [openingBalanceNote, setOpeningBalanceNote] = useState('Initial setup');

  useEffect(() => {
    async function checkRole() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();
        setIsAdmin(profile?.role === 'admin' || profile?.role === 'supervisor');
      } else {
        setIsAdmin(false);
      }
    }
    checkRole();
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName) {
      setError('Please provide the employee\'s full name.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated.');

      // 1. Insert Employee Profile
      const { data: employee, error: empError } = await supabase
        .from('employees')
        .insert({
          full_name: fullName,
          phone: phone || null,
          email: email || null,
          daily_wage_rate: parseFloat(dailyRate) || 0.0,
          status,
          created_by: user.id
        })
        .select()
        .single();

      if (empError) throw empError;

      // 2. Insert Opening Balance if specified
      if (openingBalance.trim() !== '') {
        const amount = parseFloat(openingBalance);
        if (!isNaN(amount)) {
          const { error: balError } = await supabase
            .from('opening_balances')
            .insert({
              employee_id: employee.id,
              amount: amount,
              balance_date: openingBalanceDate,
              note: openingBalanceNote || 'Initial setup',
              created_by: user.id
            });

          if (balError) throw balError;
        }
      }

      router.push('/dashboard/employees');
      router.refresh();
    } catch (err: any) {
      console.error('Submission error:', err);
      console.log('Detailed DB Error:', {
        message: err?.message,
        details: err?.details,
        hint: err?.hint,
        code: err?.code
      });
      const detailedMsg = err?.message || err?.details || 'Failed to create employee profile.';
      setError(`${detailedMsg} ${err?.code ? `(Code: ${err.code})` : ''}`);
      setLoading(false);
    }
  };

  if (isAdmin === null) {
    return <div style={{ padding: '24px', textAlign: 'center' }}>Checking permissions...</div>;
  }

  if (isAdmin === false) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '60vh'
      }}>
        <div className="card" style={{ maxWidth: '400px', textAlign: 'center', padding: '32px' }}>
          <ShieldAlert size={48} style={{ color: 'var(--danger)', marginBottom: '16px' }} />
          <h2 style={{ marginBottom: '8px', fontFamily: 'var(--font-display)' }}>Access Denied</h2>
          <p style={{ color: 'var(--text-sub)', fontSize: '14px', marginBottom: '24px' }}>
            Only administrators are authorized to add new employee profiles.
          </p>
          <Link href="/dashboard/employees" className="btn btn-secondary" style={{ width: '100%' }}>
            Back to Directory
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Back link */}
      <div>
        <Link href="/dashboard/employees" style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          color: 'var(--text-sub)',
          textDecoration: 'none',
          fontSize: '13px',
          fontWeight: 600
        }}>
          <ArrowLeft size={14} />
          <span>Back to directory</span>
        </Link>
      </div>

      {/* Main Card Form */}
      <div className="card">
        <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: '24px' }}>Register Employee</h2>
        
        {error && (
          <div className="badge-danger" style={{ padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '13px', marginBottom: '20px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Section: Profile */}
          <h3 style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', marginBottom: '16px', borderBottom: '1px solid var(--border-muted)', paddingBottom: '6px' }}>
            Employee Profile
          </h3>

          <div className="form-group">
            <label className="form-label" htmlFor="fullName">Full Name *</label>
            <div style={{ position: 'relative' }}>
              <User size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
              <input
                id="fullName"
                type="text"
                className="form-control"
                style={{ width: '100%', paddingLeft: '36px' }}
                placeholder="e.g. Rajesh Kumar"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="phone">Phone Number</label>
              <div style={{ position: 'relative' }}>
                <Phone size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <input
                  id="phone"
                  type="tel"
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="email">Email Address</label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <input
                  id="email"
                  type="email"
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  placeholder="rajesh@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="dailyRate">Daily Wage Rate (₹) *</label>
              <div style={{ position: 'relative' }}>
                <IndianRupee size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <input
                  id="dailyRate"
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  placeholder="500.00"
                  value={dailyRate}
                  onChange={(e) => setDailyRate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="status">Status</label>
              <select
                id="status"
                className="form-control"
                value={status}
                onChange={(e: any) => setStatus(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* Section: Opening Balance */}
          <h3 style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', marginTop: '24px', marginBottom: '16px', borderBottom: '1px solid var(--border-muted)', paddingBottom: '6px' }}>
            Past / Opening Balance (Optional)
          </h3>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="openingBalance">Balance Amount (₹)</label>
              <div style={{ position: 'relative' }}>
                <IndianRupee size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <input
                  id="openingBalance"
                  type="number"
                  step="0.01"
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  placeholder="e.g. 1500 (Company owes) or -500 (Advance)"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                />
              </div>
              <span style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>
                Use positive value for wages due. Use negative value for cash advances.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="openingBalanceDate">Effective Date</label>
              <div style={{ position: 'relative' }}>
                <Calendar size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <input
                  id="openingBalanceDate"
                  type="date"
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  value={openingBalanceDate}
                  onChange={(e) => setOpeningBalanceDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '28px' }}>
            <label className="form-label" htmlFor="openingBalanceNote">Note / Description</label>
            <input
              id="openingBalanceNote"
              type="text"
              className="form-control"
              placeholder="e.g. Unpaid balance from June 2026"
              value={openingBalanceNote}
              onChange={(e) => setOpeningBalanceNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <Link href="/dashboard/employees" className="btn btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Registering...' : 'Register Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
