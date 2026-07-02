'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { 
  Users, 
  Calendar, 
  Wallet, 
  ArrowUpRight, 
  Clock, 
  TrendingUp, 
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import Link from 'next/link';

interface KPIStats {
  activeEmployees: number;
  attendanceRate: number;
  totalOwed: number;
  totalAdvances: number;
}

interface MonthlySummary {
  year: number;
  month: number;
  total_wages: number;
  total_payments: number;
  month_name: string;
}

interface OutstandingEmp {
  employee_id: string;
  full_name: string;
  remaining_balance: number;
}

interface RecentTx {
  id: string;
  employee_name: string;
  type: string;
  amount: number;
  date: string;
}

export default function DashboardHome() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<KPIStats>({
    activeEmployees: 0,
    attendanceRate: 0,
    totalOwed: 0,
    totalAdvances: 0
  });
  const [monthlyChartData, setMonthlyChartData] = useState<MonthlySummary[]>([]);
  const [topOutstanding, setTopOutstanding] = useState<OutstandingEmp[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<RecentTx[]>([]);

  useEffect(() => {
    async function fetchDashboardData() {
      try {
        setLoading(true);

        const todayStr = new Date().toISOString().split('T')[0];

        // 1. Fetch active employees count
        const { data: activeEmps, error: err1 } = await supabase
          .from('employees')
          .select('id')
          .eq('status', 'active');
        if (err1) throw err1;
        const totalActive = activeEmps?.length || 0;

        // 2. Fetch today's attendance logs to calculate rate
        const { data: todayAttendance, error: err2 } = await supabase
          .from('attendance')
          .select('status, wage_multiplier')
          .eq('attendance_date', todayStr);
        if (err2) throw err2;

        let attendancePercent = 0;
        if (totalActive > 0) {
          const presentLogs = todayAttendance?.filter((a: any) => a.status === 'present' || a.status === 'half_day' || a.status === 'paid_leave') || [];
          attendancePercent = Math.round((presentLogs.length / totalActive) * 100);
        }

        // 3. Fetch balances to calculate KPI owed/advances and list top outstanding
        const { data: balances, error: err3 } = await supabase
          .from('v_employee_balances')
          .select('employee_id, full_name, remaining_balance');
        if (err3) throw err3;

        let sumOwed = 0;
        let sumAdvances = 0;
        const mappedBalances = (balances || []).map((b: any) => {
          const bal = Number(b.remaining_balance || 0);
          if (bal > 0) sumOwed += bal;
          else if (bal < 0) sumAdvances += Math.abs(bal);
          return {
            employee_id: b.employee_id,
            full_name: b.full_name,
            remaining_balance: bal
          };
        });

        // Top 5 employees owed money (sorted descending)
        const sortedOwed = [...mappedBalances]
          .filter(b => b.remaining_balance > 0)
          .sort((a, b) => b.remaining_balance - a.remaining_balance)
          .slice(0, 5);

        // 4. Fetch last 6 months summaries for SVG chart
        const { data: mSummaries, error: err4 } = await supabase
          .from('v_monthly_summaries')
          .select('*')
          .order('year', { ascending: false })
          .order('month', { ascending: false })
          .limit(6);
        if (err4) throw err4;

        const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const formattedChart = (mSummaries || []).map((m: any) => ({
          year: m.year,
          month: m.month,
          total_wages: Number(m.total_wages || 0) + Number(m.total_bonuses || 0),
          total_payments: Number(m.total_payments || 0) + Number(m.total_deductions || 0),
          month_name: `${monthsShort[m.month - 1]} ${m.year}`
        })).reverse(); // Sort chronologically ascending for the chart

        // 5. Fetch recent 5 transactions
        const { data: txs, error: err5 } = await supabase
          .from('wage_transactions')
          .select(`
            id,
            transaction_type,
            amount,
            transaction_date,
            employees ( full_name )
          `)
          .order('created_at', { ascending: false })
          .limit(5);
        if (err5) throw err5;

        const formattedTxs = (txs || []).map((t: any) => ({
          id: t.id,
          employee_name: t.employees?.full_name || 'System user',
          type: t.transaction_type,
          amount: Number(t.amount),
          date: t.transaction_date
        }));

        setStats({
          activeEmployees: totalActive,
          attendanceRate: attendancePercent,
          totalOwed: sumOwed,
          totalAdvances: sumAdvances
        });
        setTopOutstanding(sortedOwed);
        setRecentTransactions(formattedTxs);
        setMonthlyChartData(formattedChart);

      } catch (err) {
        console.error('Error fetching dashboard summary:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchDashboardData();
  }, [supabase]);

  if (loading) {
    return (
      <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-sub)' }}>
        <div style={{ width: '28px', height: '28px', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 14px' }} />
        <span>Loading dashboard...</span>
      </div>
    );
  }

  // Helper variables for chart sizing
  const chartHeight = 160;
  const chartWidth = 500;
  const maxVal = Math.max(...monthlyChartData.map(d => Math.max(d.total_wages, d.total_payments)), 1000);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      
      {/* 1. KPIs row */}
      <div className="kpi-grid">
        {/* Active Workforce */}
        <div className="card" style={{ borderLeft: '4px solid var(--primary)', padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="card-title">Workforce</div>
              <div className="card-value" style={{ fontSize: '22px' }}>{stats.activeEmployees}</div>
              <div className="card-desc">Active profiles</div>
            </div>
            <div className="desktop-only" style={{ color: 'var(--primary)', opacity: 0.8 }}><Users size={20} /></div>
          </div>
        </div>

        {/* Daily Attendance Rate */}
        <div className="card" style={{ borderLeft: '4px solid var(--info)', padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="card-title">Attendance</div>
              <div className="card-value" style={{ fontSize: '22px' }}>{stats.attendanceRate}%</div>
              <div className="card-desc">Today's submission</div>
            </div>
            <div className="desktop-only" style={{ color: 'var(--info)', opacity: 0.8 }}><Calendar size={20} /></div>
          </div>
        </div>

        {/* Total Owed */}
        <div className="card" style={{ borderLeft: '4px solid var(--success)', padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="card-title">Owed</div>
              <div className="card-value" style={{ fontSize: '22px' }}>₹{stats.totalOwed.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
              <div className="card-desc">Salary liabilities</div>
            </div>
            <div className="desktop-only" style={{ color: 'var(--success)', opacity: 0.8 }}><Wallet size={20} /></div>
          </div>
        </div>

        {/* Total Advances */}
        <div className="card" style={{ borderLeft: '4px solid var(--warning)', padding: '12px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="card-title">Advances</div>
              <div className="card-value" style={{ fontSize: '22px' }}>₹{stats.totalAdvances.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
              <div className="card-desc">Prepaid salary</div>
            </div>
            <div className="desktop-only" style={{ color: 'var(--warning)', opacity: 0.8 }}><TrendingUp size={20} /></div>
          </div>
        </div>
      </div>

      {/* 2. Visual Chart and Outstanding Grid */}
      <div className="dashboard-grid">
        
        {/* Left Card: 6-Month Chart */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexDirection: 'column', gap: '8px' }} className="flex-md-row">
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 600 }}>
              Payroll Analysis (Last 6 Months)
            </h3>
            {/* Chart Legend */}
            <div style={{ display: 'flex', gap: '10px', fontSize: '10px', fontWeight: 600, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <div style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: 'var(--primary)' }} />
                <span style={{ color: 'var(--text-sub)' }}>Wages</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <div style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: 'var(--success)' }} />
                <span style={{ color: 'var(--text-sub)' }}>Payments</span>
              </div>
            </div>
          </div>

          {monthlyChartData.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-dim)', fontSize: '13px' }}>
              Insufficient history to generate chart.
            </div>
          ) : (
            <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginTop: '8px' }}>
              <div style={{ minWidth: '460px' }}>
                <svg 
                  viewBox={`0 0 ${chartWidth} ${chartHeight + 40}`} 
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                >
                  {/* Horizontal Guide Lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = chartHeight * (1 - ratio) + 10;
                    return (
                      <line 
                        key={idx} 
                        x1="40" 
                        y1={y} 
                        x2={chartWidth - 10} 
                        y2={y} 
                        stroke="var(--border-muted)" 
                        strokeWidth="1" 
                        strokeDasharray="4 4" 
                      />
                    );
                  })}

                  {/* Bars rendering */}
                  {monthlyChartData.map((d, idx) => {
                    const groupWidth = (chartWidth - 50) / monthlyChartData.length;
                    const xBase = 45 + idx * groupWidth;
                    
                    const wageH = (d.total_wages / maxVal) * chartHeight;
                    const wageY = chartHeight - wageH + 10;
                    
                    const payH = (d.total_payments / maxVal) * chartHeight;
                    const payY = chartHeight - payH + 10;
                    
                    return (
                      <g key={idx}>
                        {/* Wages Bar */}
                        <rect
                          x={xBase + (groupWidth * 0.15)}
                          y={wageY}
                          width={groupWidth * 0.3}
                          height={Math.max(wageH, 2)}
                          fill="var(--primary)"
                          rx="3"
                        />
                        {/* Payments Bar */}
                        <rect
                          x={xBase + (groupWidth * 0.5)}
                          y={payY}
                          width={groupWidth * 0.3}
                          height={Math.max(payH, 2)}
                          fill="var(--success)"
                          rx="3"
                        />
                        
                        {/* X Axis Labels */}
                        <text
                          x={xBase + groupWidth * 0.45}
                          y={chartHeight + 25}
                          fill="var(--text-dim)"
                          fontSize="10"
                          fontWeight="600"
                          textAnchor="middle"
                        >
                          {d.month_name}
                        </text>
                      </g>
                    );
                  })}

                  {/* Y Axis Labels */}
                  {[0, 0.5, 1].map((ratio, idx) => {
                    const val = maxVal * ratio;
                    const y = chartHeight * (1 - ratio) + 14;
                    return (
                      <text 
                        key={idx} 
                        x="32" 
                        y={y} 
                        fill="var(--text-dim)" 
                        fontSize="9" 
                        fontWeight="700" 
                        textAnchor="end"
                      >
                        ₹{val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}
                      </text>
                    );
                  })}
                </svg>
              </div>
            </div>
          )}
        </div>

        {/* Right Card: Outstanding debts */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 600 }}>
            Top Balances Owed
          </h3>
          
          {topOutstanding.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-dim)', fontSize: '13px' }}>
              No outstanding balances due.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {topOutstanding.map((emp) => (
                <div 
                  key={emp.employee_id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    backgroundColor: 'rgba(255,255,255,0.01)',
                    border: '1px solid var(--border-muted)',
                    borderRadius: 'var(--radius-md)'
                  }}
                >
                  <Link 
                    href={`/dashboard/employees/${emp.employee_id}`}
                    style={{ textDecoration: 'none', fontWeight: 600, color: 'var(--text-main)', fontSize: '13px' }}
                  >
                    {emp.full_name}
                  </Link>
                  <strong className="ledger-in" style={{ fontSize: '13px' }}>
                    ₹{emp.remaining_balance.toLocaleString('en-IN')}
                  </strong>
                </div>
              ))}
            </div>
          )}

          <Link href="/dashboard/attendance" className="btn btn-secondary" style={{ width: '100%', marginTop: '8px', fontSize: '13px', justifyContent: 'center' }}>
            Mark Attendance Roster
          </Link>
        </div>
      </div>

      {/* 3. Bottom Row: Recent Transaction Audits */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 600 }}>
          Recent Transactions
        </h3>

        {recentTransactions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-dim)' }}>
            No transaction records found.
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="table-container desktop-only">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Employee Name</th>
                    <th>Type</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTransactions.map((tx) => {
                    const isCredit = tx.type === 'wage' || tx.type === 'bonus';
                    return (
                      <tr key={tx.id}>
                        <td style={{ color: 'var(--text-sub)', fontSize: '13px' }}>
                          {new Date(tx.date).toLocaleDateString('en-IN', { month: 'short', day: '2-digit', year: 'numeric' })}
                        </td>
                        <td>
                          <strong>{tx.employee_name}</strong>
                        </td>
                        <td>
                          <span className={`badge ${isCredit ? 'badge-success' : 'badge-info'}`}>
                            {tx.type}
                          </span>
                        </td>
                        <td style={{ fontWeight: 700, color: isCredit ? 'var(--success)' : 'var(--danger)' }}>
                          {isCredit ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards List */}
            <div className="mobile-card-list mobile-only">
              {recentTransactions.map((tx) => {
                const isCredit = tx.type === 'wage' || tx.type === 'bonus';
                return (
                  <div 
                    key={tx.id} 
                    className="mobile-card-item"
                    style={{ borderLeft: `4px solid ${isCredit ? 'var(--success)' : 'var(--danger)'}`, padding: '10px 12px' }}
                  >
                    <div className="mobile-card-row">
                      <div>
                        <strong style={{ fontSize: '13px', color: 'var(--text-main)' }}>{tx.employee_name}</strong>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                          {new Date(tx.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span className={`badge ${isCredit ? 'badge-success' : 'badge-info'}`} style={{ display: 'inline-block', marginBottom: '4px' }}>
                          {tx.type}
                        </span>
                        <div style={{ fontWeight: 700, fontSize: '13px', color: isCredit ? 'var(--success)' : 'var(--danger)' }}>
                          {isCredit ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Responsive media helper overrides */}
      <style jsx global>{`
        @media (min-width: 576px) {
          .flex-md-row {
            flex-direction: row !important;
            align-items: center !important;
          }
        }
      `}</style>
    </div>
  );
}

