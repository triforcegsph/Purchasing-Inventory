import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Lock,
  LogIn,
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
    allowedModules: ['boq', 'pqto', 'pr', 'po', 'items', 'receiving', 'withdrawal', 'transfers', 'tracking', 'workflow', 'logs', 'users'],
  },
];

interface LoginPageProps {
  accounts?: UserAccount[];
  onLogin: (account: UserAccount) => void;
}

/**
 * Sign-in panel photos (public/brand/). Free-licensed; sources and licences are listed in
 * public/brand/PHOTO_CREDITS.md. Missing files fall back to the plain navy panel.
 */
const SIGNIN_PHOTOS = ['/brand/signin-1.jpg', '/brand/signin-2.jpg'];
const PHOTO_INTERVAL_MS = 7000;

/** Index of the photo to show; advances slowly unless the person prefers reduced motion. */
function usePhotoRotation(count: number) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (count < 2) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), PHOTO_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [count]);
  return index;
}

export function LoginPage({ accounts = SYSTEM_ACCOUNTS, onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const photoIndex = usePhotoRotation(SIGNIN_PHOTOS.length);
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
    <div className="min-h-screen flex flex-col lg:flex-row bg-white text-ink">
      {/* Brand panel: full-bleed site photo under a dark scrim so the text stays readable */}
      <aside className="hidden lg:flex relative overflow-hidden lg:w-[44%] xl:w-[46%] flex-col justify-between bg-brand-strong text-white px-12 xl:px-16 py-12">
        {/* Photos crossfade slowly; each layer is a background so a missing file just shows navy */}
        {SIGNIN_PHOTOS.map((src, i) => (
          <div
            key={src}
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center transition-opacity duration-[1500ms] ease-in-out motion-reduce:transition-none"
            style={{ backgroundImage: `url(${src})`, opacity: i === photoIndex ? 1 : 0 }}
          />
        ))}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(16,24,40,0.68) 0%, rgba(16,24,40,0.22) 38%, rgba(16,24,40,0.90) 100%)',
          }}
        />
        <div className="relative z-10">
          <BrandLogo size={34} tone="light" />
        </div>

        <div className="relative z-10 max-w-md">
          <h2 className="text-[34px] leading-[42px] font-semibold tracking-tight">
            Procurement and inventory for project sites.
          </h2>
          <p className="mt-3 text-sm text-white/90 leading-6">
            Requisitions, purchase orders and warehouse stock in one place.
          </p>
        </div>
      </aside>

      {/* Sign-in form */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-10">
            <BrandLogo size={32} />
          </div>

          <h1 className="text-[28px] leading-9 font-semibold tracking-tight text-ink">Sign in</h1>
          <p className="mt-1.5 text-sm text-ink-muted">Use your company email and password.</p>

          {error && (
            <div role="alert" className="mt-6 bg-danger-soft border border-danger-line text-danger px-3 py-2.5 rounded-md text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="signin-email" className="block text-sm font-medium text-ink mb-1.5">
                Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="signin-email"
                  type="email"
                  inputMode="email"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="username"
                  className="w-full h-11 pl-10 pr-3 text-sm border border-line rounded-md bg-white focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signin-password" className="block text-sm font-medium text-ink mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="signin-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full h-11 pl-10 pr-3 text-sm border border-line rounded-md bg-white focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-11 bg-brand hover:bg-brand-strong text-white text-sm font-semibold rounded-md inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              Sign in
            </button>
          </form>

        </div>
      </main>
    </div>
  );
}
