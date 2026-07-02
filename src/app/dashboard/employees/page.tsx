'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Search, UserPlus } from 'lucide-react';

interface EmployeeBalanceRow {
  employee_id: string;
  full_name: string;
  daily_wage_rate: number;
  status: 'active' | 'inactive';
  total_earned: number;
  total_paid: number;
  remaining_balance: number;
}

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeBalanceRow[]>([]);
  const [filteredEmployees, setFilteredEmployees] = useState<EmployeeBalanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'all'>('active');
  const [isAdmin, setIsAdmin] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    async function initData() {
      try {
        setLoading(true);
        const [userRes, balancesRes] = await Promise.all([
          supabase.auth.getUser(),
          supabase.from('v_employee_balances').select('*').order('full_name', { ascending: true })
        ]);

        const user = userRes.data?.user;
        if (user) {
          const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
          setIsAdmin(profile?.role === 'admin' || profile?.role === 'supervisor');
        }

        if (balancesRes.error) throw balancesRes.error;
        setEmployees(balancesRes.data as EmployeeBalanceRow[] || []);
      } catch (err) {
        console.error('Error fetching employees:', err);
      } finally {
        setLoading(false);
      }
    }
    initData();
  }, [supabase]);

  useEffect(() => {
    let result = [...employees];
    if (statusFilter !== 'all') result = result.filter(emp => emp.status === statusFilter);
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      result = result.filter(emp => emp.full_name.toLowerCase().includes(q));
    }
    setFilteredEmployees(result);
  }, [employees, searchQuery, statusFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* Controls */}
      <div className="filter-bar animate-fade-in" style={{ gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '10px', flex: 1, minWidth: '220px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="form-control"
              placeholder="Search by name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '36px' }}
            />
          </div>
          <select
            className="form-control"
            value={statusFilter}
            onChange={(e: any) => setStatusFilter(e.target.value)}
            style={{ width: '110px', flexShrink: 0 }}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All</option>
          </select>
        </div>
        {isAdmin && (
          <Link href="/dashboard/employees/new" className="btn btn-primary" style={{ flexShrink: 0 }}>
            <UserPlus size={16} />
            <span>Add</span>
          </Link>
        )}
      </div>

      {/* List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-sub)' }}>
          <div style={{ width: '28px', height: '28px', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 14px' }} />
          <span>Loading...</span>
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <p style={{ color: 'var(--text-sub)', marginBottom: '8px' }}>No employees found.</p>
          <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Use "Add" to register new employees.</span>
        </div>
      ) : (
        <div className="mobile-card-list animate-fade-in">
          {filteredEmployees.map((emp) => {
            const balance = Number(emp.remaining_balance || 0);
            const isOwed = balance > 0;
            const isAdvance = balance < 0;

            return (
              <div key={emp.employee_id} className="mobile-card-item">
                {/* Header */}
                <div className="mobile-card-row">
                  <div>
                    <Link
                      href={`/dashboard/employees/${emp.employee_id}`}
                      style={{ textDecoration: 'none', fontWeight: 700, fontSize: '15px', color: 'var(--primary)' }}
                    >
                      {emp.full_name}
                    </Link>
                    <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '2px' }}>
                      ₹{Number(emp.daily_wage_rate).toLocaleString('en-IN')}/day
                    </div>
                  </div>
                  <span className={`badge ${emp.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                    {emp.status}
                  </span>
                </div>

                {/* Balance Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-muted)' }}>
                  {[
                    { label: 'Earned', value: Number(emp.total_earned), color: 'var(--success)' },
                    { label: 'Paid', value: Number(emp.total_paid), color: 'var(--danger)' },
                    { label: 'Balance', value: balance, color: isOwed ? 'var(--success)' : isAdvance ? 'var(--danger)' : 'var(--text-sub)' }
                  ].map(({ label, value, color }) => (
                    <div key={label} style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '3px' }}>{label}</div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color }}>
                        {value < 0 ? '-' : ''}₹{Math.abs(value).toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>

                {/* CTA */}
                <Link
                  href={`/dashboard/employees/${emp.employee_id}`}
                  className="btn btn-secondary"
                  style={{ width: '100%', justifyContent: 'center', fontSize: '13px' }}
                >
                  View Profile →
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
