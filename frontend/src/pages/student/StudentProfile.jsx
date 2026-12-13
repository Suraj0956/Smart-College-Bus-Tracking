import { useState } from 'react';
import api, { errorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function StudentProfile() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const s = user.student || {};
  const [form, setForm] = useState({
    name: user.name || '',
    phone: user.phone || '',
    department: s.department || '',
    year: s.year || '',
  });
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch('/students/me', {
        name: form.name.trim(),
        phone: form.phone || null,
        department: form.department || null,
        year: form.year ? Number(form.year) : null,
      });
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error('Could not save', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">My profile</h1>
      <form onSubmit={save} className="card space-y-4 p-6">
        <div>
          <label className="label">Email</label>
          <input className="input" value={user.email} disabled />
        </div>
        <div>
          <label className="label">Enrollment number</label>
          <input className="input" value={s.enrollmentNo || ''} disabled />
        </div>
        <div>
          <label htmlFor="pname" className="label">Full name</label>
          <input id="pname" className="input" value={form.name} onChange={set('name')} required />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="pdept" className="label">Department</label>
            <input id="pdept" className="input" value={form.department} onChange={set('department')} />
          </div>
          <div>
            <label htmlFor="pyear" className="label">Year</label>
            <select id="pyear" className="input" value={form.year} onChange={set('year')}>
              <option value="">Select</option>
              {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="pphone" className="label">Phone</label>
          <input id="pphone" type="tel" className="input" value={form.phone} onChange={set('phone')} />
        </div>
        <button className="btn-primary" disabled={busy || !form.name.trim()}>
          {busy && <Spinner className="h-4 w-4" />} Save changes
        </button>
      </form>
    </div>
  );
}