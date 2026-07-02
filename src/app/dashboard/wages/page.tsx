'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { 
  CircleDollarSign, 
  Search, 
  Calendar, 
  User, 
  Plus, 
  Filter, 
  AlertCircle, 
  CheckCircle,
  FileText,
  IndianRupee
} from 'lucide-react';
import Link from 'next/link';

interface TransactionRow {
  id: string;
  employee_id: string;
  employee_name: string;
  transaction_date: string;
  transaction_type: 'wage' | 'bonus' | 'deduction' | 'payment';
  amount: number;
  category: string;
  description: string;
}

interface Employee {
  id: string;
  full_name: string;
}

export default function WagesPage() {
  const supabase = createClient();

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [filteredTransactions, setFilteredTransactions] = useState<TransactionRow[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Form states for new quick transaction
  const [showAddForm, setShowAddForm] = useState(false);
  const [txEmployeeId, setTxEmployeeId] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txType, setTxType] = useState<'wage' | 'bonus' | 'deduction' | 'payment'>('payment');
  const [txCategory, setTxCategory] = useState('regular_payment');
  const [txAmount, setTxAmount] = useState('');
  const [txDescription, setTxDescription] = useState('');
  
  // Feedback alerts
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync category when type changes in quick form
  useEffect(() => {
    if (txType === 'wage') setTxCategory('additional_wage');
    else if (txType === 'bonus') setTxCategory('festival_bonus');
    else if (txType === 'deduction') setTxCategory('cash_advance');
    else if (txType === 'payment') setTxCategory('regular_payment');
  }, [txType]);

  async function loadData() {
    try {
      setLoading(true);
      setError(null);

      // 1. Fetch active employees for dropdown
      const { data: emps, error: empError } = await supabase
        .from('employees')
        .select('id, full_name')
        .eq('status', 'active')
        .order('full_name', { ascending: true });

      if (empError) throw empError;
      setEmployees(emps || []);

      // 2. Fetch all transactions joined with employee name
      const { data: txs, error: txError } = await supabase
        .from('wage_transactions')
        .select(`
          id,
          employee_id,
          transaction_date,
          transaction_type,
          amount,
          category,
          description,
          employees ( full_name )
        `)
        .order('transaction_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (txError) throw txError;

      const formattedTxs = (txs || []).map((t: any) => ({
        id: t.id,
        employee_id: t.employee_id,
        employee_name: t.employees?.full_name || 'Deleted Employee',
        transaction_date: t.transaction_date,
        transaction_type: t.transaction_type,
        amount: Number(t.amount),
        category: t.category,
        description: t.description || ''
      }));

      setTransactions(formattedTxs);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to fetch transaction records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [supabase]);

  // Apply filters
  useEffect(() => {
    let result = [...transactions];

    if (typeFilter !== 'all') {
      result = result.filter(tx => tx.transaction_type === typeFilter);
    }

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      result = result.filter(tx => 
        tx.employee_name.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q)
      );
    }

    setFilteredTransactions(result);
  }, [transactions, typeFilter, searchQuery]);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txEmployeeId) {
      setError('Please select an employee.');
      return;
    }
    if (!txAmount || parseFloat(txAmount) <= 0) {
      setError('Please enter a valid amount greater than zero.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated.');

      const { error: insertError } = await supabase
        .from('wage_transactions')
        .insert({
          employee_id: txEmployeeId,
          transaction_date: txDate,
          transaction_type: txType,
          amount: parseFloat(txAmount),
          category: txCategory,
          description: txDescription || null,
          created_by: user.id
        });

      if (insertError) throw insertError;

      setSuccess('Transaction logged successfully.');
      setTxAmount('');
      setTxDescription('');
      setTxEmployeeId('');
      setShowAddForm(false);
      
      // Reload lists
      await loadData();
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to submit quick transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      
      {/* Top Filter and Add Block */}
      <div className="filter-bar animate-fade-in" style={{ gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '10px', flex: 1, minWidth: '220px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="form-control"
              placeholder="Search logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '36px' }}
            />
          </div>

          <select
            className="form-control"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            style={{ width: '130px', flexShrink: 0 }}
          >
            <option value="all">All Entries</option>
            <option value="payment">Payments</option>
            <option value="wage">Wages</option>
            <option value="bonus">Bonuses</option>
            <option value="deduction">Deductions</option>
          </select>
        </div>

        <button 
          onClick={() => setShowAddForm(!showAddForm)} 
          className="btn btn-primary"
          style={{ flexShrink: 0 }}
        >
          <Plus size={16} />
          <span>Quick Record</span>
        </button>
      </div>

      {/* Quick Entry Form Card */}
      {showAddForm && (
        <div className="card animate-fade-in" style={{ borderColor: 'var(--border-focused)', padding: '16px' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>
            Quick Log Entry
          </h3>
          <form onSubmit={handleQuickSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Employee *</label>
                <select
                  className="form-control"
                  value={txEmployeeId}
                  onChange={(e) => setTxEmployeeId(e.target.value)}
                  required
                >
                  <option value="">-- Select Employee --</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Date *</label>
                <input
                  type="date"
                  className="form-control"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Transaction Type</label>
                <select
                  className="form-control"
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
            </div>

            <div className="form-row" style={{ marginBottom: '16px' }}>
              <div className="form-group">
                <label className="form-label">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="form-control"
                  placeholder="0.00"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description / Note</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Paid via digital UPI transfer"
                  value={txDescription}
                  onChange={(e) => setTxDescription(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button 
                type="button" 
                onClick={() => setShowAddForm(false)} 
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting ? 'Recording...' : 'Log Entry'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <div className="badge-danger animate-fade-in" style={{ display: 'flex', gap: '8px', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '13px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="badge-success animate-fade-in" style={{ display: 'flex', gap: '8px', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '13px' }}>
          <CheckCircle size={16} style={{ flexShrink: 0 }} />
          <span>{success}</span>
        </div>
      )}

      {/* Logs Table / List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-sub)' }}>
          <div style={{ width: '28px', height: '28px', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 14px' }} />
          <span>Loading ledger logs...</span>
        </div>
      ) : filteredTransactions.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
          <p style={{ color: 'var(--text-sub)' }}>No logs found matching filters.</p>
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="table-container desktop-only animate-fade-in">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee Name</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((tx) => {
                  const isEarn = tx.transaction_type === 'wage' || tx.transaction_type === 'bonus';
                  let badgeClass = 'badge-info';
                  if (tx.transaction_type === 'wage' || tx.transaction_type === 'bonus') badgeClass = 'badge-success';
                  else if (tx.transaction_type === 'deduction') badgeClass = 'badge-warning';

                  return (
                    <tr key={tx.id}>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-sub)' }}>
                        {new Date(tx.transaction_date).toLocaleDateString('en-IN', { month: 'short', day: '2-digit', year: 'numeric' })}
                      </td>
                      <td>
                        <Link 
                          href={`/dashboard/employees/${tx.employee_id}`}
                          style={{ textDecoration: 'none', fontWeight: 600, color: 'var(--primary)' }}
                        >
                          {tx.employee_name}
                        </Link>
                      </td>
                      <td>
                        <span className={`badge ${badgeClass}`}>
                          {tx.transaction_type}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-sub)' }}>
                          {tx.category.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: isEarn ? 'var(--success)' : 'var(--danger)' }}>
                        {isEarn ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ color: 'var(--text-dim)', fontSize: '13px' }}>
                        {tx.description || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List View */}
          <div className="mobile-card-list mobile-only animate-fade-in">
            {filteredTransactions.map((tx) => {
              const isEarn = tx.transaction_type === 'wage' || tx.transaction_type === 'bonus';
              let badgeClass = 'badge-info';
              if (tx.transaction_type === 'wage' || tx.transaction_type === 'bonus') badgeClass = 'badge-success';
              else if (tx.transaction_type === 'deduction') badgeClass = 'badge-warning';

              return (
                <div 
                  key={tx.id} 
                  className="mobile-card-item"
                  style={{ borderLeft: `4px solid ${isEarn ? 'var(--success)' : 'var(--danger)'}` }}
                >
                  <div className="mobile-card-row">
                    <div>
                      <Link 
                        href={`/dashboard/employees/${tx.employee_id}`}
                        style={{ textDecoration: 'none', fontWeight: 700, fontSize: '14px', color: 'var(--primary)' }}
                      >
                        {tx.employee_name}
                      </Link>
                      <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                        {new Date(tx.transaction_date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                    </div>
                    <span className={`badge ${badgeClass}`}>
                      {tx.transaction_type}
                    </span>
                  </div>

                  <div className="mobile-card-row" style={{ paddingTop: '8px', borderTop: '1px dashed var(--border-muted)', marginTop: '2px' }}>
                    <div>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block' }}>CATEGORY</span>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-sub)' }}>
                        {tx.category.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block' }}>AMOUNT</span>
                      <span style={{ fontWeight: 700, fontSize: '14px', color: isEarn ? 'var(--success)' : 'var(--danger)' }}>
                        {isEarn ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {tx.description && (
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '4px', backgroundColor: 'rgba(255,255,255,0.01)', padding: '6px 8px', borderRadius: 'var(--radius-sm)' }}>
                      {tx.description}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

