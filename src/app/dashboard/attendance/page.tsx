'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Calendar, Search, Save, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';

interface Employee {
  id: string;
  full_name: string;
  daily_wage_rate: number;
}

interface AttendanceRecord {
  employee_id: string;
  full_name: string;
  daily_wage_rate: number;
  status: 'present' | 'absent' | 'half_day' | 'paid_leave';
  multiplier: number;
  note: string;
  payment_amount: string;
  existingId?: string;
}

export default function AttendancePage() {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<AttendanceRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    async function loadAttendanceData() {
      try {
        setLoading(true);
        setError(null);
        setSuccess(null);

        const { data: emps, error: empError } = await supabase
          .from('employees')
          .select('id, full_name, daily_wage_rate')
          .eq('status', 'active')
          .order('full_name', { ascending: true });

        if (empError) throw empError;
        const employeeList = emps as Employee[] || [];

        const { data: atts, error: attError } = await supabase
          .from('attendance')
          .select('id, employee_id, status, wage_multiplier, note, wage_transactions ( amount, transaction_type )')
          .eq('attendance_date', selectedDate);

        if (attError) throw attError;
        const existingLogs = atts || [];

        const mergedRecords = employeeList.map((emp) => {
          const log = existingLogs.find((l: any) => l.employee_id === emp.id);
          
          let paymentAmount = '';
          if (log) {
            const txs = log.wage_transactions;
            if (txs && Array.isArray(txs)) {
              const payTx = txs.find((t: any) => t.transaction_type === 'payment');
              paymentAmount = payTx?.amount !== undefined && payTx?.amount !== null ? String(payTx.amount) : '';
            } else if (txs && (txs as any).transaction_type === 'payment') {
              paymentAmount = String((txs as any).amount);
            }
          }

          return {
            employee_id: emp.id,
            full_name: emp.full_name,
            daily_wage_rate: emp.daily_wage_rate,
            status: log ? (log.status as any) : 'present',
            multiplier: log ? Number(log.wage_multiplier) : 1.0,
            note: log ? (log.note || '') : '',
            payment_amount: paymentAmount,
            existingId: log ? log.id : undefined
          };
        });

        setRecords(mergedRecords);
      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Failed to load attendance logs.');
      } finally {
        setLoading(false);
      }
    }

    loadAttendanceData();
  }, [selectedDate, supabase]);

  const handleStatusChange = (employeeId: string, status: 'present' | 'absent' | 'half_day' | 'paid_leave') => {
    let multiplier = 1.0;
    if (status === 'absent') multiplier = 0.0;
    else if (status === 'half_day') multiplier = 0.5;
    setRecords(prev => prev.map(rec =>
      rec.employee_id === employeeId ? { ...rec, status, multiplier } : rec
    ));
  };

  const handlePaymentAmountChange = (employeeId: string, payment_amount: string) => {
    setRecords(prev => prev.map(rec =>
      rec.employee_id === employeeId ? { ...rec, payment_amount } : rec
    ));
  };

  const handleNoteChange = (employeeId: string, note: string) => {
    setRecords(prev => prev.map(rec =>
      rec.employee_id === employeeId ? { ...rec, note } : rec
    ));
  };

  const markAllPresent = () => {
    setRecords(prev => prev.map(rec => ({ ...rec, status: 'present', multiplier: 1.0 })));
  };

  const markAllAbsent = () => {
    setRecords(prev => prev.map(rec => ({ ...rec, status: 'absent', multiplier: 0.0 })));
  };

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredRecords(records);
    } else {
      const q = searchQuery.toLowerCase();
      setFilteredRecords(records.filter(rec => rec.full_name.toLowerCase().includes(q)));
    }
  }, [records, searchQuery]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated.');

      const promises = records.map((rec) =>
        supabase.rpc('save_attendance_with_wage', {
          p_employee_id: rec.employee_id,
          p_date: selectedDate,
          p_status: rec.status,
          p_multiplier: rec.multiplier,
          p_note: rec.note || null,
          p_payment_amount: parseFloat(rec.payment_amount) || 0,
          p_user_id: user.id
        })
      );

      const results = await Promise.all(promises);
      const firstError = results.find(r => r.error);
      if (firstError) throw firstError.error;

      setSuccess(`Saved for ${records.length} employees.`);

      const { data: atts } = await supabase
        .from('attendance')
        .select('id, employee_id, status, wage_multiplier, note, wage_transactions ( amount, transaction_type )')
        .eq('attendance_date', selectedDate);

      const newLogs = atts || [];
      setRecords(prev => prev.map(rec => {
        const log = newLogs.find((l: any) => l.employee_id === rec.employee_id);
        let paymentAmount = '';
        if (log) {
          const txs = log.wage_transactions;
          if (txs && Array.isArray(txs)) {
            const payTx = txs.find((t: any) => t.transaction_type === 'payment');
            paymentAmount = payTx?.amount !== undefined && payTx?.amount !== null ? String(payTx.amount) : '';
          } else if (txs && (txs as any).transaction_type === 'payment') {
            paymentAmount = String((txs as any).amount);
          }
        }
        return { ...rec, payment_amount: paymentAmount || rec.payment_amount, existingId: log ? log.id : undefined };
      }));

    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to submit attendance logs.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* Controls Bar */}
      <div className="filter-bar animate-fade-in" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '160px' }}>
            <Calendar size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', pointerEvents: 'none' }} />
            <input
              type="date"
              className="form-control"
              style={{ paddingLeft: '36px' }}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
          <div style={{ position: 'relative', flex: 2, minWidth: '180px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="form-control"
              style={{ paddingLeft: '36px' }}
              placeholder="Search employee..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={markAllPresent} className="btn btn-secondary" style={{ fontSize: '13px', flex: 1, minWidth: '120px' }}>
            ✓ All Present
          </button>
          <button onClick={markAllAbsent} className="btn btn-secondary" style={{ fontSize: '13px', color: 'var(--danger)', flex: 1, minWidth: '120px' }}>
            ✗ All Absent
          </button>
          <button
            onClick={handleSave}
            className="btn btn-primary"
            disabled={saving || loading || records.length === 0}
            style={{ flex: 2, minWidth: '140px' }}
          >
            {saving ? <RefreshCw size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={16} />}
            <span>{saving ? 'Saving...' : 'Save Attendance'}</span>
          </button>
        </div>
      </div>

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

      {/* Attendance Cards */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-sub)' }}>
          <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 14px', display: 'block', color: 'var(--primary)' }} />
          <span>Fetching roster...</span>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="card animate-fade-in" style={{ textAlign: 'center', padding: '40px' }}>
          <p style={{ color: 'var(--text-sub)', marginBottom: '8px' }}>No active employees found.</p>
          <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Add employees and mark them active first.</span>
        </div>
      ) : (
        <div className="mobile-card-list animate-fade-in">
          {filteredRecords.map((rec) => (
            <div
              key={rec.employee_id}
              className="attendance-employee-card"
              style={{
                borderColor: rec.status === 'present' ? 'var(--success-border)' :
                  rec.status === 'absent' ? 'var(--danger-border)' :
                  rec.status === 'half_day' ? 'var(--warning-border)' : 'var(--info-border)'
              }}
            >
              {/* Employee Header */}
              <div className="mobile-card-row">
                <div>
                  <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-main)' }}>{rec.full_name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '2px' }}>
                    ₹{Number(rec.daily_wage_rate).toLocaleString('en-IN')}/day
                  </div>
                </div>
                <span className={`badge ${
                  rec.status === 'present' ? 'badge-success' :
                  rec.status === 'half_day' ? 'badge-warning' :
                  rec.status === 'absent' ? 'badge-danger' : 'badge-info'
                }`}>
                  {rec.status === 'half_day' ? 'Half Day' : rec.status === 'paid_leave' ? 'Leave' : rec.status.charAt(0).toUpperCase() + rec.status.slice(1)}
                </span>
              </div>

              {/* Status Toggle Buttons */}
              <div className="attendance-status-bar">
                <button
                  type="button"
                  className={`status-btn present ${rec.status === 'present' ? 'active' : ''}`}
                  onClick={() => handleStatusChange(rec.employee_id, 'present')}
                >
                  Present
                </button>
                <button
                  type="button"
                  className={`status-btn half ${rec.status === 'half_day' ? 'active' : ''}`}
                  onClick={() => handleStatusChange(rec.employee_id, 'half_day')}
                >
                  Half
                </button>
                <button
                  type="button"
                  className={`status-btn absent ${rec.status === 'absent' ? 'active' : ''}`}
                  onClick={() => handleStatusChange(rec.employee_id, 'absent')}
                >
                  Absent
                </button>
                <button
                  type="button"
                  className={`status-btn leave ${rec.status === 'paid_leave' ? 'active' : ''}`}
                  onClick={() => handleStatusChange(rec.employee_id, 'paid_leave')}
                >
                  Leave
                </button>
              </div>

              {/* Amount Paid + Note */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600, display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Amount Paid (₹)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    inputMode="numeric"
                    className="form-control"
                    value={rec.payment_amount}
                    onChange={(e) => handlePaymentAmountChange(rec.employee_id, e.target.value)}
                    placeholder="0"
                    style={{ textAlign: 'right' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600, display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Note
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Optional..."
                    value={rec.note}
                    onChange={(e) => handleNoteChange(rec.employee_id, e.target.value)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
