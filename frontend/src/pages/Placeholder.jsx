import { LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ThemeToggle from '../components/ThemeToggle';

export default function Placeholder({ title }) {
  const { user, logout } = useAuth();
  const toast = useToast();
  return (
    <div className="mx-auto max-w-2xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{title}</h1>
        <div className="flex gap-2">
          <ThemeToggle />
          <button
            className="btn-secondary"
            onClick={() => {
              logout();
              toast.info('Signed out');
            }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </div>
      <div className="card p-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">Signed in as</p>
        <p className="mt-1 text-lg font-semibold">{user.name}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {user.email} · {user.role}
        </p>
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
          This dashboard is built in a later stage. Authentication and role protection are working.
        </p>
      </div>
    </div>
  );
}