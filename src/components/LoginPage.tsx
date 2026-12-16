import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { UserAccount } from '../types/erp';
import { verifyPassword } from '../utils/passwords';

export const SYSTEM_ACCOUNTS: UserAccount[] = [
  {
    id: 'usr-applicant',
    username: 'applicant@triforcegs.com.ph',
    passwordHash: 'df66a73d608e6354fa23f09d0919be98288a2d71de8e8e3239a303b7df7a4c33',
    fullName: 'Engr. John Doe',
    role: 'Applicant/Requestor',
    department: 'Site Engineering & Operations',
  },
  {
    id: 'usr-applicant-2',
    username: 'applicant2@triforcegs.com.ph',
    passwordHash: '7d13eb5b0140081714002cae8b3b8bb5023d44747af6db19370e25767dc1ffaa',
    fullName: 'Engr. Maria Santos',
    role: 'Applicant/Requestor',
    department: 'Civil & Structural Engineering',
  },
  {
    id: 'usr-applicant-3',
    username: 'applicant3@triforcegs.com.ph',
    passwordHash: '7d94c7427ee4b6662bcb9463f6c01c61ac9726ff68a10bfb7ae4d82c71f43621',
    fullName: 'Engr. Carlos Reyes',
    role: 'Applicant/Requestor',
    department: 'Electrical & MEPF Operations',
  },
  {
    id: 'usr-req-approver',
    username: 'req.approver@triforcegs.com.ph',
    passwordHash: '67d71c1ebcbe94928bbdc1205bd3b89f03b945d6061da46e79477623118c56cd',
    fullName: 'Engr. Alex Smith',
    role: 'REQ Approver',
    department: 'Engineering Cost & Requisition Control',
  },
  {
    id: 'usr-po-approver',
    username: 'po.approver@triforcegs.com.ph',
    passwordHash: '75a100cade68185ef844828201df01a8d23ba3d19ca187175c92ac5c7e6d0cee',
    fullName: 'Dir. Jane Doe',
    role: 'PO Approver',
    department: 'Executive Purchasing Authorization',
  },
  {
    id: 'usr-warehouse',
    username: 'warehouse@triforcegs.com.ph',
    passwordHash: '34b8ced02c3f2212964d3efdb327292fd1c2f7f35fa4e930c1331401d25e2184',
    fullName: 'Warehouse Manager',
    role: 'Warehouse Manager',
    department: 'Central Warehouse & Inventory Control',
  },
  {
    id: 'usr-purchaser',
    username: 'purchaser@triforcegs.com.ph',
    passwordHash: '6cacdbe20628e760bc4ae4fa60f50e60aee434e88ad12786a3a8aab37e64cd86',
    fullName: 'Purchaser',
    role: 'Purchaser',
    department: 'Procurement & Purchasing',
  },
  {
    id: 'usr-admin',
    username: 'admin@triforcegs.com.ph',
    passwordHash: 'd3ddb815d04b6e6c5857be62436ad8bbcf54c7ed543f6e4921489ce7d108776b',
    fullName: 'System Admin',
    role: 'Admin',
    department: 'System Administration & Control',
  },
  {
    id: 'usr-admin-2',
    username: 'admin2@triforcegs.com.ph',
    passwordHash: '77dc70cf5e6e6934b464c6b79da26452032be04a3e4b35bc4200545fe93a7a8a',
    fullName: 'Admin 2',
    role: 'Admin',
    department: 'Workflow & Process Administration',
    allowedModules: ['boq', 'pqto', 'pr', 'po', 'items', 'receiving', 'withdrawal', 'transfers', 'tracking', 'workflow', 'logs', 'users'],
  },
];

interface LoginPageProps {
  accounts?: UserAccount[];
  onLogin: (account: UserAccount) => void;
}

export function LoginPage({ accounts = SYSTEM_ACCOUNTS, onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUser = username.trim().toLowerCase();
    if (!trimmedUser || !password) {
      setError('Enter your account email and password.');
      return;
    }
    const candidate = accounts.find((acc) => acc.username.toLowerCase() === trimmedUser);
    const match = candidate && (await verifyPassword(candidate, password)) ? candidate : undefined;
    if (!match) {
      setError('Invalid credentials. Please check your account email and password.');
      return;
    }
    if (match.status === 'Suspended') {
      setError('This account is currently suspended. Contact System Admin to reactivate.');
      return;
    }
    onLogin(match);
  };

  return (
    <div className="min-h-screen bg-[#f5f7fb] flex flex-col justify-between text-[#1e293b]">
      {/* Clean White Top Navbar + Indigo Accent */}
      <header className="bg-white text-[#1e293b] h-13 px-5 flex items-center justify-between border-b-2 border-[#2c3e96] shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-[#2c3e96] text-white flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#1e293b]">
            Purchasing &amp; Inventory System
          </span>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#eff6ff] text-[#2c3e96] border border-[#bfdbfe]">
          Enterprise Access Portal
        </span>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#dce2ec] rounded-xl shadow-lg p-6 space-y-5">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#005ec4] mb-1">
              Purchasing &amp; Inventory System
            </div>
            <h1 className="text-lg font-bold text-[#1f2328]">
              System Sign In
            </h1>
            <p className="text-xs text-[#5c646d] mt-1">
              Sign in with your assigned account to access Purchasing, Warehouse, and End-to-End Tracking.
            </p>
          </div>

          {error && (
            <div className="bg-[#fce8e6] border border-[#f6aea9] text-[#c5221f] px-3 py-2 rounded-[2px] text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#495057] mb-1">
                Account Email
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your email address"
                  autoComplete="username"
                  className="w-full h-8 pl-8 pr-2.5 text-xs border border-[#b9c0c8] rounded-[2px] bg-white focus:outline-none focus:border-[#0072ed]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#495057] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full h-8 pl-8 pr-2.5 text-xs border border-[#b9c0c8] rounded-[2px] bg-white focus:outline-none focus:border-[#0072ed]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-8 bg-[#0072ed] hover:bg-[#005ec4] text-white text-xs font-semibold rounded-[2px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          </form>

          <div className="pt-3 border-t border-[#e5e8ec] text-[11px] text-[#5c646d] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#137333] shrink-0" />
            <span>Role-based segregation of duties enforced.</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-[#dfe3e8] border-t border-[#cfd5dc] px-4 py-1.5 text-[11px] text-slate-600 flex items-center justify-between">
        <span>Purchasing &amp; Inventory System</span>
        <span className="font-mono">RBAC Enabled</span>
      </footer>
    </div>
  );
}
