'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { 
  ArrowLeft, 
  Plus, 
  Trash2, 
  IndianRupee, 
  Calendar, 
  FileText, 
  AlertCircle,
  Activity,
  Award,
  Wallet,
  Settings
} from 'lucide-react';
import Link from 'next/link';

interface Employee {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  daily_wage_rate: number;
  status: 'active' | 'inactive';
}

interface LedgerRow {
  id: string;
  employee_id: string;
  date: string;
  type: 'wage' | 'bonus' | 'deduction' | 'payment' | 'opening_balance';
  category: string;
  description: string;
  credit: number;
  debit: number;
  created_at: string;
}

export default function EmployeeDetailPage() {
  const router = useRouter();
  const { id } = useParams() as { id: string };
  const supabase = createClient();

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [runningBalance, setRunningBalance] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form states for new transaction
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txType, setTxType] = useState<'wage' | 'bonus' | 'deduction' | 'payment'>('payment');
  const [txCategory, setTxCategory] = useState('regular_payment');
  const [txAmount, setTxAmount] = useState('');
  const [txDescription, setTxDescription] = useState('');

  // Handle transaction category defaults when type changes
  useEffect(() => {
    if (txType === 'wage') setTxCategory('additional_wage');
    else if (txType === 'bonus') setTxCategory('festival_bonus');
    else if (txType === 'deduction') setTxCategory('cash_advance');
    else if (txType === 'payment') setTxCategory('regular_payment');
  }, [txType]);

  async function loadData() {
    try {
      setLoading(true);
      
      // 1. Fetch user role
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();
        setIsAdmin(profile?.role === 'admin');
      }

      // 2. Fetch Employee details
      const { data: emp, error: empError } = await supabase
        .from('employees')
        .select('*')
        .eq('id', id)
        .single();

      if (empError) throw empError;
      setEmployee(emp as Employee);

      // 3. Fetch Ledger list (union of transactions and opening balances)
      const { data: rawLedger, error: ledError } = await supabase
        .from('v_employee_ledger')
        .select('*')
        .eq('employee_id', id);

      if (ledError) throw ledError;

      // Sort chronologically ascending to calculate running balance correctly
      const sortedLedger = (rawLedger as LedgerRow[] || []).sort((a, b) => {
        const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
        if (dateDiff !== 0) return dateDiff;
        // If dates are identical, sort by creation time
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });

      // Compute running balance column
      let runningSum = 0;
      const ledgerWithBalances = sortedLedger.map((row) => {
        runningSum = runningSum + Number(row.credit) - Number(row.debit);
        return {
          ...row,
          running_balance: runningSum
        };
      });

      setRunningBalance(runningSum);
      // Reverse to show newest transactions first in the UI table
      setLedger(ledgerWithBalances.reverse());

    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to load ledger details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [id, supabase]);

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txAmount || parseFloat(txAmount) <= 0) {
      setActionError('Please enter a valid amount greater than zero.');
      return;
    }

    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated.');

      const { error } = await supabase
        .from('wage_transactions')
        .insert({
          employee_id: id,
          transaction_date: txDate,
          transaction_type: txType,
          amount: parseFloat(txAmount),
          category: txCategory,
          description: txDescription || null,
          created_by: user.id
        });

      if (error) throw error;

      setActionSuccess('Transaction recorded successfully.');
      setTxAmount('');
      setTxDescription('');
      
      // Reload Ledger
      await loadData();
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to record transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTransaction = async (txId: string, type: string) => {
    if (!isAdmin) {
      setActionError('Only administrators are allowed to delete ledger logs.');
      return;
    }

    if (!confirm('Are you sure you want to permanently delete this transaction? This action will recalculate the running balance.')) {
      return;
    }

    try {
      setActionError(null);
      
      // If it's opening_balance, we delete from opening_balances table. Else wage_transactions.
      if (type === 'opening_balance') {
        const { error } = await supabase
          .from('opening_balances')
          .delete()
          .eq('id', txId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('wage_transactions')
          .delete()
          .eq('id', txId);
        if (error) throw error;
      }

      setActionSuccess('Transaction deleted and ledger updated.');
      await loadData();
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to delete transaction.');
    }
  };

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-sub)' }}>Loading profile ledger...</div>;
  }

  if (!employee) {
    return (
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <p style={{ color: 'var(--text-sub)' }}>Employee not found.</p>
        <Link href="/dashboard/employees" className="btn btn-secondary" style={{ marginTop: '16px' }}>
          Back to Directory
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Back button */}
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

      {/* Main Grid: Info + Forms */}
      <div className="dashboard-grid animate-fade-in">
        
        {/* Left Column: Ledger History & Profile Details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Profile Details Header Card */}
          <div className="card" style={{ display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'rgba(99, 102, 241, 0.1)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '22px'
            }}>
              {employee.full_name.charAt(0)}
            </div>
            
            <div style={{ flex: 1 }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '20px', fontWeight: 700, color: 'var(--text-main)' }}>
                {employee.full_name}
              </h2>
              <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: 'var(--text-sub)', flexWrap: 'wrap', marginTop: '4px' }}>
                {employee.phone && <span>Phone: {employee.phone}</span>}
                {employee.email && <span>Email: {employee.email}</span>}
                <span>Status: <strong style={{ color: employee.status === 'active' ? 'var(--success)' : 'var(--danger)' }}>{employee.status}</strong></span>
              </div>
            </div>

            {/* Account Balance Highlight */}
            <div style={{
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid var(--border-muted)',
              padding: '12px 24px',
              borderRadius: 'var(--radius-md)',
              textAlign: 'right'
            }}>
              <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600, textTransform: 'uppercase' }}>
                Remaining Balance
              </span>
              <div className={runningBalance > 0 ? 'ledger-in' : runningBalance < 0 ? 'ledger-out' : ''} style={{
                fontFamily: 'var(--font-display)',
                fontSize: '24px',
                fontWeight: 700,
                marginTop: '2px'
              }}>
                {runningBalance < 0 ? '-' : ''}₹{Math.abs(runningBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          {/* Feedback alerts */}
          {actionError && (
            <div className="badge-danger" style={{ display: 'flex', gap: '8px', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '13px' }}>
              <AlertCircle size={16} />
              <span>{actionError}</span>
            </div>
          )}
          {actionSuccess && (
            <div className="badge-success" style={{ display: 'flex', gap: '8px', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '13px' }}>
              <AlertCircle size={16} />
              <span>{actionSuccess}</span>
            </div>
          )}

          {/* Ledger Table Card */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 600 }}>Ledger Transaction Logs</h3>
            
            {ledger.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-dim)', fontSize: '13px' }}>
                No transaction logs recorded yet. Use the entry form to register initial or manual wages/payments.
              </div>
            ) : (
              <>
                {/* Desktop View Table */}
                <div className="table-container desktop-only">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Category & Description</th>
                        <th>Earned (+)</th>
                        <th>Paid (-)</th>
                        <th>Running Balance</th>
                        {isAdmin && <th style={{ width: '40px' }}></th>}
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.map((row) => {
                        const bal = (row as any).running_balance;
                        return (
                          <tr key={row.id}>
                            <td style={{ whiteSpace: 'nowrap', color: 'var(--text-sub)', fontSize: '13px' }}>
                              {new Date(row.date).toLocaleDateString('en-IN', { month: 'short', day: '2-digit', year: 'numeric' })}
                            </td>
                            <td>
                              <div style={{ fontWeight: 600, fontSize: '13px' }}>
                                {row.category.replace('_', ' ').toUpperCase()}
                              </div>
                              {row.description && (
                                <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                                  {row.description}
                                </div>
                              )}
                            </td>
                            <td className="ledger-in" style={{ fontWeight: 600 }}>
                              {row.credit > 0 ? `₹${row.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                            </td>
                            <td className="ledger-out" style={{ fontWeight: 600 }}>
                              {row.debit > 0 ? `₹${row.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                            </td>
                            <td style={{ fontWeight: 700, color: bal > 0 ? 'var(--success)' : bal < 0 ? 'var(--danger)' : 'inherit' }}>
                              {bal < 0 ? '-' : ''}₹{Math.abs(bal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            {isAdmin && (
                              <td>
                                <button 
                                  onClick={() => handleDeleteTransaction(row.id, row.type)}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--text-dim)',
                                    cursor: 'pointer',
                                    padding: '4px'
                                  }}
                                  onMouseEnter={(e) => e.currentTarget.style.color = 'var(--danger)'}
                                  onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-dim)'}
                                  title="Delete Log"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile View Card List */}
                <div className="mobile-card-list mobile-only">
                  {ledger.map((row) => {
                    const bal = (row as any).running_balance;
                    return (
                      <div 
                        key={row.id} 
                        className="mobile-card-item"
                        style={{ borderLeft: `4px solid ${row.credit > 0 ? 'var(--success)' : 'var(--danger)'}` }}
                      >
                        <div className="mobile-card-row" style={{ alignItems: 'flex-start' }}>
                          <div>
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600 }}>
                              {new Date(row.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                            <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '2px', color: 'var(--text-main)' }}>
                              {row.category.replace('_', ' ').toUpperCase()}
                            </div>
                            {row.description && (
                              <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '4px' }}>
                                {row.description}
                              </div>
                            )}
                          </div>
                          {isAdmin && (
                            <button
                              onClick={() => handleDeleteTransaction(row.id, row.type)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--text-dim)',
                                cursor: 'pointer',
                                padding: '6px'
                              }}
                            >
                              <Trash2 size={15} style={{ color: 'var(--danger)' }} />
                            </button>
                          )}
                        </div>

                        <div className="mobile-card-row" style={{ paddingTop: '8px', borderTop: '1px dashed var(--border-muted)', marginTop: '4px' }}>
                          <div>
                            <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block' }}>TRANSACTION</span>
                            <span className={row.credit > 0 ? 'ledger-in' : 'ledger-out'} style={{ fontWeight: 700, fontSize: '14px' }}>
                              {row.credit > 0 ? `+₹${row.credit.toLocaleString('en-IN')}` : `-₹${row.debit.toLocaleString('en-IN')}`}
                            </span>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block' }}>RUNNING BALANCE</span>
                            <span style={{ fontWeight: 700, fontSize: '14px', color: bal > 0 ? 'var(--success)' : bal < 0 ? 'var(--danger)' : 'var(--text-main)' }}>
                              {bal < 0 ? '-' : ''}₹{Math.abs(bal).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

        </div>

        {/* Right Column: Record Transaction Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          <div className="card">
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 600, marginBottom: '20px' }}>
              Record Ledger Entry
            </h3>

            <form onSubmit={handleCreateTransaction}>
              
              <div className="form-group">
                <label className="form-label">Date</label>
                <div style={{ position: 'relative' }}>
                  <Calendar size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                  <input
                    type="date"
                    className="form-control"
                    style={{ width: '100%', paddingLeft: '36px' }}
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Transaction Type</label>
                <select
                  className="form-control"
                  style={{ width: '100%' }}
                  value={txType}
                  onChange={(e: any) => setTxType(e.target.value)}
                >
                  <option value="payment">Payment (Disbursed Salary)</option>
                  <option value="wage">Wage (Additional Work / Manual)</option>
                  <option value="bonus">Bonus (Festival / Incentives)</option>
                  <option value="deduction">Deduction (Advance / Penalty)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Category</label>
                <select
                  className="form-control"
                  style={{ width: '100%' }}
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                >
                  {txType === 'payment' && (
                    <>
                      <option value="regular_payment">Regular Payment (Bank/Cash)</option>
                      <option value="cash_advance">Advance Repayment</option>
                    </>
                  )}
                  {txType === 'wage' && (
                    <>
                      <option value="additional_wage">Additional Labor Wage</option>
                      <option value="standard_wage">Standard Daily Wage</option>
                    </>
                  )}
                  {txType === 'bonus' && (
                    <>
                      <option value="festival_bonus">Festival Bonus</option>
                      <option value="additional_wage">Performance Incentive</option>
                    </>
                  )}
                  {txType === 'deduction' && (
                    <>
                      <option value="cash_advance">Advance salary debit</option>
                      <option value="penalty">Workspace Damage/Late Penalty</option>
                    </>
                  )}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Amount (₹)</label>
                <div style={{ position: 'relative' }}>
                  <IndianRupee size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-control"
                    style={{ width: '100%', paddingLeft: '36px' }}
                    placeholder="0.00"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '24px' }}>
                <label className="form-label">Description / Note</label>
                <div style={{ position: 'relative' }}>
                  <FileText size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                  <input
                    type="text"
                    className="form-control"
                    style={{ width: '100%', paddingLeft: '36px' }}
                    placeholder="e.g. Paid in cash by Supervisor"
                    value={txDescription}
                    onChange={(e) => setTxDescription(e.target.value)}
                  />
                </div>
              </div>

              <button 
                type="submit" 
                className="btn btn-primary" 
                style={{ width: '100%', padding: '12px' }}
                disabled={submitting}
              >
                {submitting ? 'Submitting...' : 'Record Transaction'}
              </button>
            </form>
          </div>

          {/* Quick Stats side card */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h4 style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-sub)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Wage Config
            </h4>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
              <span style={{ color: 'var(--text-dim)' }}>Daily Base Rate:</span>
              <strong style={{ color: 'var(--text-main)' }}>
                ₹{Number(employee.daily_wage_rate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
              <span style={{ color: 'var(--text-dim)' }}>Standard Pay multiplier:</span>
              <strong style={{ color: 'var(--text-main)' }}>1.0x (Full Day)</strong>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
