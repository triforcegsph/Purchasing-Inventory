import React, { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  User,
} from 'lucide-react';
import type { UserAccount } from '../types/erp';
import { verifyPassword } from '../utils/passwords';
import { BrandLogo } from './SharedUI';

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
    allowedModules: ['dashboard', 'boq', 'pqto', 'pr', 'po', 'items', 'receiving', 'withdrawal', 'transfers', 'tracking', 'workflow', 'logs', 'users'],
  },
];

interface LoginPageProps {
  accounts?: UserAccount[];
  onLogin: (account: UserAccount) => void;
}

export function LoginPage({ accounts = SYSTEM_ACCOUNTS, onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div
      className="min-h-screen relative overflow-hidden flex flex-col items-center justify-center px-4 py-10"
      style={{
        background: 'linear-gradient(150deg, #132638 0%, #1E354D 55%, #244A73 100%)',
      }}
    >
      {/* Subtle ProcuSure architectural blueprint gridlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Centered ProcuSure Sign-In Card */}
      <main className="relative z-10 w-full max-w-[410px] bg-white rounded-xl shadow-[0_24px_60px_rgba(10,20,30,0.45)] overflow-hidden">
        <div className="h-1.5 bg-[#244A73]" />
        <div className="p-7 sm:p-8">
          <div className="mb-6">
            <BrandLogo size={32} tone="dark" />
            <h1 className="mt-5 text-xl font-semibold tracking-tight text-[#202B38]">
              Sign in to ProcuSure
            </h1>
            <p className="mt-1 text-[13px] text-[#64748B]">
              Use your company email and password to continue.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 bg-[#FDF1F1] border border-[#ECC8C8] text-[#C34D4D] px-3 py-2.5 rounded-lg text-xs flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signin-email" className="block text-xs font-medium text-[#202B38] mb-1.5">
                Email
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="signin-email"
                  type="email"
                  inputMode="email"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="name@triforcegs.com.ph"
                  autoComplete="username"
                  className="w-full h-10 pl-9 pr-3 text-sm text-[#202B38] placeholder:text-[#94A3B8] border border-[#E2E7ED] rounded-lg bg-white focus:outline-none focus:border-[#244A73] focus:ring-2 focus:ring-[#244A73]/15 transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signin-password" className="block text-xs font-medium text-[#202B38] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full h-10 pl-9 pr-10 text-sm text-[#202B38] placeholder:text-[#94A3B8] border border-[#E2E7ED] rounded-lg bg-white focus:outline-none focus:border-[#244A73] focus:ring-2 focus:ring-[#244A73]/15 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#202B38] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full h-10 bg-[#244A73] hover:bg-[#1E354D] text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Sign in
              </button>
            </div>
          </form>
        </div>
      </main>

      <footer className="relative z-10 mt-6 text-center text-xs text-slate-300/80">
        ProcuSure ERP &nbsp;•&nbsp; Construction Purchasing &amp; Inventory
      </footer>
    </div>
  );
}
