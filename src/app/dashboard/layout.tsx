'use client';

import { useState } from 'react';
import SidebarNav from '@/components/layout/SidebarNav';
import TopbarHeader from '@/components/layout/TopbarHeader';

export const dynamic = 'force-dynamic';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-container">
      {/* Overlay for mobile sidebar */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'show' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
      <SidebarNav isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="main-wrapper">
        <TopbarHeader onMenuToggle={() => setSidebarOpen(prev => !prev)} />
        <main className="content-body animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
