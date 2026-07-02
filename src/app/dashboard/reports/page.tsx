'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { 
  FileSpreadsheet, 
  Printer, 
  Search, 
  Calendar, 
  User, 
  Download,
  AlertCircle,
  IndianRupee,
  CheckCircle,
  TrendingUp,
  Wallet,
  Award
} from 'lucide-react';

interface ReportRow {
  id: string;
  employee_name: string;
  transaction_date: string;
  transaction_type: string;
  amount: number;
  category: string;
  description: string;
}

interface Employee {
  id: string;
  full_name: string;
}

export default function ReportsPage() {
  const supabase = createClient();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [reportData, setReportData] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selected Employee Info & Stats
  const [selectedEmpDetails, setSelectedEmpDetails] = useState<any | null>(null);
  const [selectedEmpAttendance, setSelectedEmpAttendance] = useState({ present: 0, absent: 0, half_day: 0, paid_leave: 0 });

  // Filters
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    // Default to start of current month
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [employeeId, setEmployeeId] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  useEffect(() => {
    async function loadDropdowns() {
      const { data } = await supabase
        .from('employees')
        .select('id, full_name')
        .order('full_name', { ascending: true });
      setEmployees(data || []);
    }
    loadDropdowns();
  }, [supabase]);

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // 1. Fetch transactions data
      let query = supabase
        .from('wage_transactions')
        .select(`
          id,
          transaction_date,
          transaction_type,
          amount,
          category,
          description,
          employees ( id, full_name )
        `)
        .gte('transaction_date', startDate)
        .lte('transaction_date', endDate)
        .order('transaction_date', { ascending: true });

      if (employeeId !== 'all') {
        query = query.eq('employee_id', employeeId);
      }
      if (typeFilter !== 'all') {
        query = query.eq('transaction_type', typeFilter);
      }

      const { data, error: queryError } = await query;
      if (queryError) throw queryError;

      const formatted = (data || []).map((t: any) => ({
        id: t.id,
        employee_name: t.employees?.full_name || 'Deleted Employee',
        transaction_date: t.transaction_date,
        transaction_type: t.transaction_type,
        amount: Number(t.amount),
        category: t.category,
        description: t.description || ''
      }));

      setReportData(formatted);

      // 2. Fetch employee details and attendance stats if employeeId is specific
      if (employeeId !== 'all') {
        const [empRes, attRes] = await Promise.all([
          supabase.from('employees').select('*').eq('id', employeeId).single(),
          supabase.from('attendance').select('status').eq('employee_id', employeeId).gte('attendance_date', startDate).lte('attendance_date', endDate)
        ]);

        if (empRes.error) throw empRes.error;
        setSelectedEmpDetails(empRes.data);

        const counts = { present: 0, absent: 0, half_day: 0, paid_leave: 0 };
        if (attRes.data) {
          attRes.data.forEach((att: any) => {
            if (att.status === 'present') counts.present++;
            else if (att.status === 'absent') counts.absent++;
            else if (att.status === 'half_day') counts.half_day++;
            else if (att.status === 'paid_leave') counts.paid_leave++;
          });
        }
        setSelectedEmpAttendance(counts);
      } else {
        setSelectedEmpDetails(null);
      }

    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to compile report.');
    } finally {
      setLoading(false);
    }
  };


  const handleExportCSV = () => {
    if (reportData.length === 0) return;

    const headers = ['Date', 'Employee Name', 'Type', 'Category', 'Amount', 'Description'];
    const rows = reportData.map(r => [
      r.transaction_date,
      r.employee_name,
      r.transaction_type,
      r.category.replace('_', ' ').toUpperCase(),
      r.amount,
      r.description
    ]);

    // Construct CSV text
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    // Trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `payroll_report_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  const periodWages = reportData.reduce((sum, r) => sum + (r.transaction_type === 'wage' || r.transaction_type === 'bonus' ? r.amount : 0), 0);
  const periodPayments = reportData.reduce((sum, r) => sum + (r.transaction_type === 'payment' || r.transaction_type === 'deduction' ? r.amount : 0), 0);
  const periodNetBalance = periodWages - periodPayments;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Print styles override */}
      <style jsx global>{`
        @media print {
          .sidebar, .topbar, .filter-bar, .btn, .no-print {
            display: none !important;
          }
          .main-wrapper {
            margin-left: 0 !important;
          }
          .content-body {
            padding: 0 !important;
            background: #fff !important;
          }
          body {
            background: #fff !important;
            color: #000 !important;
          }
          .card {
            border: none !important;
            box-shadow: none !important;
            background: transparent !important;
            padding: 0 !important;
          }
          .table-container {
            border: none !important;
            overflow: visible !important;
          }
          .data-table {
            color: #000 !important;
            background: #fff !important;
          }
          .data-table th {
            background: #f3f4f6 !important;
            color: #000 !important;
            border-bottom: 2px solid #000 !important;
          }
          .data-table td {
            border-bottom: 1px solid #e5e7eb !important;
            color: #000 !important;
          }
          .badge {
            border: 1px solid #000 !important;
            background: transparent !important;
            color: #000 !important;
          }
        }
      `}</style>

      {/* Filter Parameters Form */}
      <div className="card no-print">
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 600, marginBottom: '20px' }}>
          Select Parameters
        </h3>
        
        <form onSubmit={handleGenerateReport}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Start Date</label>
              <div style={{ position: 'relative' }}>
                <Calendar size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <input
                  type="date"
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">End Date</label>
              <div style={{ position: 'relative' }}>
                <Calendar size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <input
                  type="date"
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          <div className="form-row" style={{ marginBottom: '20px' }}>
            <div className="form-group">
              <label className="form-label">Filter by Employee</label>
              <div style={{ position: 'relative' }}>
                <User size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: 'var(--text-dim)' }} />
                <select
                  className="form-control"
                  style={{ width: '100%', paddingLeft: '36px' }}
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                >
                  <option value="all">All Workforce</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Filter by Type</label>
              <select
                className="form-control"
                style={{ width: '100%' }}
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">All Transactions</option>
                <option value="wage">Wages Only</option>
                <option value="payment">Payments Only</option>
                <option value="bonus">Bonuses Only</option>
                <option value="deduction">Deductions Only</option>
              </select>
            </div>
          </div>

          <button 
            type="submit" 
            className="btn btn-primary" 
            style={{ width: '100%', padding: '12px' }}
            disabled={loading}
          >
            {loading ? 'Compiling entries...' : 'Compile Report'}
          </button>
        </form>
      </div>

      {/* Error display */}
      {error && (
        <div className="badge-danger no-print" style={{ display: 'flex', gap: '8px', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '13px' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Report Preview */}
      {reportData.length > 0 && (
        <div className="card animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Header options */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 600 }}>Report Summary Logs</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                Showing results from {startDate} to {endDate}
              </p>
            </div>
            
            {/* Export buttons */}
            <div className="no-print" style={{ display: 'flex', gap: '10px' }}>
              <button onClick={handleExportCSV} className="btn btn-secondary" style={{ fontSize: '13px' }}>
                <FileSpreadsheet size={14} />
                <span>Export CSV</span>
              </button>
              <button onClick={handlePrint} className="btn btn-secondary" style={{ fontSize: '13px' }}>
                <Printer size={14} />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* Interactive Employee Level Report Summary Dashboard */}
          {employeeId !== 'all' && selectedEmpDetails && (
            <div className="animate-fade-in" style={{
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08), rgba(6, 182, 212, 0.03))',
              border: '1px solid var(--border-glow)',
              borderRadius: 'var(--radius-md)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              boxShadow: 'var(--shadow-sm)'
            }}>
              {/* Profile Block */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h4 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <User size={16} style={{ color: 'var(--primary)' }} />
                    <span>{selectedEmpDetails.full_name}</span>
                  </h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '4px' }}>
                    Daily Wage Rate: <strong>₹{Number(selectedEmpDetails.daily_wage_rate).toLocaleString('en-IN')}</strong> | Status: <span className={`badge ${selectedEmpDetails.status === 'active' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '9px', padding: '2px 6px' }}>{selectedEmpDetails.status}</span>
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Net Period Balance
                  </span>
                  <div style={{
                    fontSize: '18px',
                    fontWeight: 700,
                    color: periodNetBalance > 0 ? 'var(--success)' : periodNetBalance < 0 ? 'var(--danger)' : 'var(--text-main)',
                    marginTop: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '4px'
                  }}>
                    {periodNetBalance > 0 ? <TrendingUp size={16} /> : null}
                    <span>{periodNetBalance < 0 ? '-' : ''}₹{Math.abs(periodNetBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              </div>

              {/* Roster & Attendance Counts */}
              <div style={{ borderTop: '1px solid var(--border-muted)', paddingTop: '12px' }}>
                <h5 style={{ fontSize: '11px', color: 'var(--text-sub)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                  Attendance Summary (Within Filter Dates)
                </h5>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                  <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.05)', border: '1px solid var(--success-border)', padding: '8px', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--success)' }}>{selectedEmpAttendance.present}</div>
                    <div style={{ fontSize: '9px', color: 'var(--text-sub)', marginTop: '2px', textTransform: 'uppercase', fontWeight: 600 }}>Present</div>
                  </div>
                  <div style={{ backgroundColor: 'rgba(245, 158, 11, 0.05)', border: '1px solid var(--warning-border)', padding: '8px', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--warning)' }}>{selectedEmpAttendance.half_day}</div>
                    <div style={{ fontSize: '9px', color: 'var(--text-sub)', marginTop: '2px', textTransform: 'uppercase', fontWeight: 600 }}>Half-Day</div>
                  </div>
                  <div style={{ backgroundColor: 'rgba(244, 63, 94, 0.05)', border: '1px solid var(--danger-border)', padding: '8px', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--danger)' }}>{selectedEmpAttendance.absent}</div>
                    <div style={{ fontSize: '9px', color: 'var(--text-sub)', marginTop: '2px', textTransform: 'uppercase', fontWeight: 600 }}>Absent</div>
                  </div>
                  <div style={{ backgroundColor: 'rgba(6, 182, 212, 0.05)', border: '1px solid var(--info-border)', padding: '8px', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--info)' }}>{selectedEmpAttendance.paid_leave}</div>
                    <div style={{ fontSize: '9px', color: 'var(--text-sub)', marginTop: '2px', textTransform: 'uppercase', fontWeight: 600 }}>Leave</div>
                  </div>
                </div>
              </div>

              {/* Financial Breakdown */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', borderTop: '1px solid var(--border-muted)', paddingTop: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--success-bg)', display: 'flex', alignItems: 'center', color: 'var(--success)', flexShrink: 0, justifyContent: 'center' }}>
                    <Award size={14} />
                  </div>
                  <div>
                    <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Wages Earned</span>
                    <strong style={{ fontSize: '14px', color: 'var(--success)' }}>₹{periodWages.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'rgba(244,63,94,0.08)', display: 'flex', alignItems: 'center', color: 'var(--danger)', flexShrink: 0, justifyContent: 'center' }}>
                    <Wallet size={14} />
                  </div>
                  <div>
                    <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Payments Made</span>
                    <strong style={{ fontSize: '14px', color: 'var(--danger)' }}>₹{periodPayments.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}


          {/* Desktop Table View */}
          <div className="table-container desktop-only">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee Name</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {reportData.map((row) => {
                  const isEarn = row.transaction_type === 'wage' || row.transaction_type === 'bonus';
                  return (
                    <tr key={row.id}>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-sub)' }}>
                        {new Date(row.transaction_date).toLocaleDateString('en-IN', { month: 'short', day: '2-digit', year: 'numeric' })}
                      </td>
                      <td>
                        <strong>{row.employee_name}</strong>
                      </td>
                      <td>
                        <span className={`badge ${isEarn ? 'badge-success' : 'badge-info'}`}>
                          {row.transaction_type}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-sub)' }}>
                          {row.category.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: isEarn ? 'var(--success)' : 'var(--danger)' }}>
                        {isEarn ? '+' : '-'}₹{row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ color: 'var(--text-dim)', fontSize: '13px' }}>
                        {row.description || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List View */}
          <div className="mobile-card-list mobile-only">
            {reportData.map((row) => {
              const isEarn = row.transaction_type === 'wage' || row.transaction_type === 'bonus';
              return (
                <div 
                  key={row.id} 
                  className="mobile-card-item"
                  style={{ borderLeft: `4px solid ${isEarn ? 'var(--success)' : 'var(--danger)'}` }}
                >
                  <div className="mobile-card-row">
                    <div>
                      <strong style={{ fontSize: '14px', color: 'var(--text-main)' }}>{row.employee_name}</strong>
                      <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                        {new Date(row.transaction_date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                    </div>
                    <span className={`badge ${isEarn ? 'badge-success' : 'badge-info'}`}>
                      {row.transaction_type}
                    </span>
                  </div>

                  <div className="mobile-card-row" style={{ paddingTop: '8px', borderTop: '1px dashed var(--border-muted)', marginTop: '2px' }}>
                    <div>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block' }}>CATEGORY</span>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-sub)' }}>
                        {row.category.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', display: 'block' }}>AMOUNT</span>
                      <span style={{ fontWeight: 700, fontSize: '14px', color: isEarn ? 'var(--success)' : 'var(--danger)' }}>
                        {isEarn ? '+' : '-'}₹{row.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {row.description && (
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '4px', backgroundColor: 'rgba(255,255,255,0.01)', padding: '6px 8px', borderRadius: 'var(--radius-sm)' }}>
                      {row.description}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      )}

      {reportData.length === 0 && !loading && (
        <div className="card" style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-dim)' }}>
          Select parameters above and click "Compile Report" to generate ledger history.
        </div>
      )}
    </div>
  );
}

