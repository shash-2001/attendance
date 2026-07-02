'use client';

import { usePathname } from 'next/navigation';
import { Calendar, Menu } from 'lucide-react';
import { useEffect, useState } from 'react';

interface TopbarHeaderProps {
  onMenuToggle: () => void;
}

export default function TopbarHeader({ onMenuToggle }: TopbarHeaderProps) {
  const pathname = usePathname();
  const [currentDate, setCurrentDate] = useState('');

  useEffect(() => {
    const options: Intl.DateTimeFormatOptions = {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    };
    setCurrentDate(new Date().toLocaleDateString('en-IN', options));
  }, []);

  const getPageTitle = () => {
    if (pathname === '/dashboard') return 'Dashboard';
    if (pathname.includes('/employees/new')) return 'Add Employee';
    if (/\/employees\/[a-f0-9-]+/.test(pathname)) return 'Employee Profile';
    if (pathname.startsWith('/dashboard/employees')) return 'Employees';
    if (pathname.startsWith('/dashboard/attendance')) return 'Attendance';
    if (pathname.startsWith('/dashboard/wages')) return 'Wages';
    if (pathname.startsWith('/dashboard/reports')) return 'Reports';
    return 'WageFlow';
  };

  return (
    <header className="topbar">
      {/* Hamburger — mobile only */}
      <button
        className="topbar-hamburger"
        onClick={onMenuToggle}
        aria-label="Open menu"
      >
        <Menu size={20} />
      </button>

      <h1 className="page-title">{getPageTitle()}</h1>

      {/* Date pill — hidden on small screens via CSS */}
      <div className="topbar-date" style={{
        alignItems: 'center',
        gap: '6px',
        fontSize: '12px',
        color: 'var(--text-sub)',
        backgroundColor: 'rgba(255,255,255,0.02)',
        padding: '6px 12px',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-muted)',
        fontWeight: 500,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}>
        <Calendar size={13} style={{ color: 'var(--primary)' }} />
        <span>{currentDate || '...'}</span>
      </div>
    </header>
  );
}
