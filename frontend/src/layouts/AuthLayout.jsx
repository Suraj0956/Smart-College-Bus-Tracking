import { Bus, MapPin, ShieldCheck, Zap } from 'lucide-react';
import ThemeToggle from '../components/ThemeToggle';

const POINTS = [
  { icon: MapPin, text: 'Live bus location on an interactive map' },
  { icon: Zap, text: 'Arrival estimates and approaching alerts' },
  { icon: ShieldCheck, text: 'Role-based access for every user' },
];

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-slate-900 via-brand-900 to-brand-700 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        {/* dotted pattern */}
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.35) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />
        {/* decorative route line */}
        <svg className="absolute inset-0 h-full w-full opacity-40" viewBox="0 0 400 600" preserveAspectRatio="none" aria-hidden="true">
          <path d="M-20 520 C 80 420, 120 560, 200 420 S 330 300, 430 120" fill="none" stroke="#5eead4" strokeWidth="3" strokeDasharray="8 10" />
          <circle cx="200" cy="420" r="9" fill="#fbbf24" />
          <circle cx="330" cy="290" r="9" fill="#34d399" />
        </svg>
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-amber-300/15 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-emerald-500 shadow-lg shadow-brand-500/40">
            <Bus className="h-6 w-6" />
          </div>
          <span className="text-lg font-bold">Smart College Bus</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight">
            Know exactly where your <span className="text-brand-300">bus</span> is.
          </h2>
          <p className="mt-4 text-brand-100/80">
            Real-time tracking for students, drivers and transport staff, built for your campus.
          </p>
          <ul className="mt-10 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-brand-50">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <Icon className="h-5 w-5 text-brand-300" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-brand-200/70">B.Tech CSE Major Project</p>
      </div>

      <div className="flex flex-col">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <div className="flex items-center gap-2 lg:invisible">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-emerald-500 text-white">
              <Bus className="h-5 w-5" />
            </div>
            <span className="font-semibold">Smart College Bus</span>
          </div>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-4 pb-10 sm:px-6">
          <div className="card w-full max-w-md animate-fade-up p-6 sm:p-8">
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}