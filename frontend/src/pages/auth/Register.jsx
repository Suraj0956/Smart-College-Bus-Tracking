import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import Spinner from '../../components/Spinner';
import { ROLE_HOME, useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../services/api';

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    enrollmentNo: '',
    department: '',
    year: '',
    phone: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) return setError('Password must be at least 8 characters');
    setBusy(true);
    try {
      const body = { ...form, email: form.email.trim(), name: form.name.trim(), enrollmentNo: form.enrollmentNo.trim() };
      if (!body.year) delete body.year;
      if (!body.department) delete body.department;
      if (!body.phone) delete body.phone;
      const user = await register(body);
      toast.success('Account created', 'Ask your transport office to assign your bus and pickup stop.');
      navigate(ROLE_HOME[user.role], { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Registration failed'));
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Create student account" subtitle="Your bus and pickup stop are assigned by the transport office.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="name" className="label">Full name</label>
          <input id="name" className="input" value={form.name} onChange={set('name')} required />
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" autoComplete="email" className="input" value={form.email} onChange={set('email')} required />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" autoComplete="new-password" className="input" placeholder="At least 8 characters" value={form.password} onChange={set('password')} required />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="enrollmentNo" className="label">Enrollment no.</label>
            <input id="enrollmentNo" className="input" value={form.enrollmentNo} onChange={set('enrollmentNo')} required />
          </div>
          <div>
            <label htmlFor="year" className="label">Year</label>
            <select id="year" className="input" value={form.year} onChange={set('year')}>
              <option value="">Select</option>
              {[1, 2, 3, 4].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="department" className="label">Department</label>
            <input id="department" className="input" value={form.department} onChange={set('department')} />
          </div>
          <div>
            <label htmlFor="phone" className="label">Phone</label>
            <input id="phone" type="tel" className="input" value={form.phone} onChange={set('phone')} />
          </div>
        </div>
        <button
          type="submit"
          className="btn-primary w-full"
          disabled={busy || !form.name || !form.email || !form.password || !form.enrollmentNo}
        >
          {busy && <Spinner className="h-4 w-4" />}
          {busy ? 'Creating account...' : 'Create account'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}