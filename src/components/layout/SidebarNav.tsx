'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { 
  LayoutDashboard, 
  Users, 
  CalendarCheck, 
  IndianRupee, 
  FileSpreadsheet, 
  LogOut,
  UserCheck,
  Shield,
  X
} from 'lucide-react';
import { useEffect, useState } from 'react';

interface UserProfile {
  email: string;
  role: 'admin' | 'supervisor';
  full_name?: string;
}

interface SidebarNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SidebarNav({ isOpen, onClose }: SidebarNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const supabase = createClient();

  useEffect(() => {
    async function fetchUser() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('email, role, full_name')
          .eq('id', user.id)
          .single();

        if (profileData) {
          setProfile(profileData as UserProfile);
        } else {
          setProfile({ email: user.email || '', role: 'supervisor', full_name: 'User' });
        }
      }
    }
    fetchUser();
  }, [supabase]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.refresh();
    router.push('/login');
  };

  const navLinks = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, shortLabel: 'Home' },
    { href: '/dashboard/employees', label: 'Employees', icon: Users, shortLabel: 'Staff' },
    { href: '/dashboard/attendance', label: 'Attendance', icon: CalendarCheck, shortLabel: 'Attend' },
    { href: '/dashboard/wages', label: 'Wages', icon: IndianRupee, shortLabel: 'Wages' },
    { href: '/dashboard/reports', label: 'Reports', icon: FileSpreadsheet, shortLabel: 'Reports' },
  ];

  const isActive = (href: string) =>
    href === '/dashboard'
      ? pathname === '/dashboard'
      : pathname.startsWith(href);

  // Close sidebar on nav (mobile)
  const handleNavClick = () => {
    onClose();
  };

  return (
    <>
      {/* ── DESKTOP SIDEBAR ── */}
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        {/* Close button (mobile only) */}
        <button
          onClick={onClose}
          aria-label="Close menu"
          style={{
            display: 'flex',
            alignSelf: 'flex-end',
            marginBottom: '8px',
            marginTop: '-8px',
            background: 'none',
            border: 'none',
            color: 'var(--text-sub)',
            cursor: 'pointer',
            padding: '6px',
          }}
          className="topbar-hamburger"
        >
          <X size={20} />
        </button>

        {/* Brand */}
        <div className="sidebar-logo">
          <IndianRupee size={22} style={{ color: 'var(--primary)' }} />
          <span>WageFlow Pro</span>
        </div>

        {/* Nav Links */}
        <nav className="sidebar-nav">
          {navLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={handleNavClick}
                className={`sidebar-link ${isActive(link.href) ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="sidebar-footer">
          {profile && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: '10px', padding: '8px',
              backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-muted)'
            }}>
              <div style={{
                width: '34px', height: '34px', borderRadius: '50%', flexShrink: 0,
                backgroundColor: profile.role === 'admin' ? 'rgba(99,102,241,0.15)' : 'rgba(16,185,129,0.15)',
                color: profile.role === 'admin' ? 'var(--primary)' : 'var(--success)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                {profile.role === 'admin' ? <Shield size={15} /> : <UserCheck size={15} />}
              </div>
              <div style={{ overflow: 'hidden', flex: 1 }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {profile.full_name || 'User'}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--text-sub)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.5px' }}>
                  {profile.role}
                </div>
              </div>
            </div>
          )}
          <button
            onClick={handleSignOut}
            className="sidebar-link"
            style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--danger)' }}
          >
            <LogOut size={17} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ── BOTTOM NAV BAR (mobile only) ── */}
      <nav className="bottom-nav" role="navigation" aria-label="Main navigation">
        {navLinks.map((link) => {
          const Icon = link.icon;
          const active = isActive(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`bottom-nav-item ${active ? 'active' : ''}`}
            >
              <Icon size={22} strokeWidth={active ? 2.5 : 1.8} />
              <span>{link.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
