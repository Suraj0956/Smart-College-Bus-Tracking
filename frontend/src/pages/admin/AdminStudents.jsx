import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Users } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import DataTable from '../../components/DataTable';
import EmptyState from '../../components/EmptyState';
import Modal from '../../components/Modal';
import ConfirmDialog from '../../components/ConfirmDialog';
import RowActions from '../../components/RowActions';
import StatusBadge from '../../components/StatusBadge';
import Spinner, { FullPageSpinner } from '../../components/Spinner';
import { useToast } from '../../context/ToastContext';

const EMPTY = {
  name: '', email: '', password: '', phone: '', enrollmentNo: '',
  department: '', year: '', busId: '', pickupStopId: '', isActive: true,
};

export default function AdminStudents({ readOnly = false }) {
  const toast = useToast();
  const [students, setStudents] = useState(null);
  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [busFilter, setBusFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, b, r] = await Promise.all([api.get('/students'), api.get('/buses'), api.get('/routes')]);
      setStudents(s.data.students);
      setBuses(b.data.buses);
      setRoutes(r.data.routes);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isNew = editing === 'new';

  // Pickup stops offered are the stops of the selected bus's route.
  const stopOptions = useMemo(() => {
    const bus = buses.find((b) => String(b.id) === String(form.busId));
    if (!bus || !bus.route) return [];
    const route = routes.find((r) => r.id === bus.route.id);
    return route ? route.routeStops.map((rs) => rs.stop) : [];
  }, [form.busId, buses, routes]);

  const openNew = () => {
    setForm(EMPTY);
    setFormError('');
    setEditing('new');
  };
  const openEdit = (s) => {
    setForm({
      name: s.user.name, email: s.user.email, password: '', phone: s.user.phone || '',
      enrollmentNo: s.enrollmentNo, department: s.department || '', year: s.year || '',
      busId: s.busId || '', pickupStopId: s.pickupStopId || '', isActive: s.user.isActive,
    });
    setFormError('');
    setEditing(s);
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const changeBus = (e) => setForm({ ...form, busId: e.target.value, pickupStopId: '' });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    const common = {
      name: form.name.trim(),
      phone: form.phone || null,
      enrollmentNo: form.enrollmentNo.trim(),
      department: form.department || null,
      year: form.year ? Number(form.year) : null,
      busId: form.busId ? Number(form.busId) : null,
      pickupStopId: form.pickupStopId ? Number(form.pickupStopId) : null,
    };
    try {
      if (isNew) {
        await api.post('/students', { ...common, email: form.email.trim(), password: form.password });
      } else {
        const body = { ...common, isActive: form.isActive };
        if (form.password) body.password = form.password;
        await api.patch(`/students/${editing.id}`, body);
      }
      toast.success(isNew ? 'Student added' : 'Student updated');
      setEditing(null);
      load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/students/${toDelete.id}`);
      toast.success('Student deleted');
      load();
    } catch (err) {
      toast.error('Could not delete', errorMessage(err));
    } finally {
      setToDelete(null);
      setBusy(false);
    }
  };

  const rows = useMemo(() => {
    if (!students) return [];
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (busFilter === 'none' && s.busId) return false;
      if (busFilter && busFilter !== 'none' && String(s.busId) !== busFilter) return false;
      if (!q) return true;
      return (
        s.user.name.toLowerCase().includes(q) ||
        s.user.email.toLowerCase().includes(q) ||
        s.enrollmentNo.toLowerCase().includes(q)
      );
    });
  }, [students, search, busFilter]);

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!students) return <FullPageSpinner />;

  const columns = [
    { key: 'name', header: 'Name', render: (s) => <span className="font-semibold">{s.user.name}</span> },
    { key: 'enrollmentNo', header: 'Enrollment' },
    { key: 'email', header: 'Email', render: (s) => s.user.email },
    { key: 'bus', header: 'Bus', render: (s) => (s.bus ? s.bus.busNumber : <span className="text-slate-400">Unassigned</span>) },
    { key: 'stop', header: 'Pickup stop', render: (s) => (s.pickupStop ? s.pickupStop.name : <span className="text-slate-400">-</span>) },
    { key: 'status', header: 'Status', render: (s) => <StatusBadge tone={s.user.isActive ? 'green' : 'gray'}>{s.user.isActive ? 'Active' : 'Inactive'}</StatusBadge> },
  ];
  if (!readOnly) {
    columns.push({ key: 'actions', header: '', render: (s) => <RowActions onEdit={() => openEdit(s)} onDelete={() => setToDelete(s)} /> });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Students</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Accounts, bus and pickup stop assignments.</p>
        </div>
        {!readOnly && <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add student</button>}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Search name, email or enrollment" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input !w-auto" value={busFilter} onChange={(e) => setBusFilter(e.target.value)}>
          <option value="">All buses</option>
          <option value="none">Unassigned</option>
          {buses.map((b) => <option key={b.id} value={b.id}>{b.busNumber}</option>)}
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        empty={<EmptyState icon={Users} title="No students found" message="Add a student or change the filters." />}
      />

      <Modal open={!!editing} wide title={isNew ? 'Add student' : 'Edit student'} onClose={() => !busy && setEditing(null)}>
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{formError}</div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Full name</label>
              <input className="input" value={form.name} onChange={set('name')} required />
            </div>
            <div>
              <label className="label">Enrollment no.</label>
              <input className="input" value={form.enrollmentNo} onChange={set('enrollmentNo')} required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" value={form.email} onChange={set('email')} disabled={!isNew} required />
            </div>
            <div>
              <label className="label">{isNew ? 'Password' : 'New password (blank to keep)'}</label>
              <input type="password" className="input" value={form.password} onChange={set('password')} placeholder="At least 8 characters" required={isNew} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Department</label>
              <input className="input" value={form.department} onChange={set('department')} />
            </div>
            <div>
              <label className="label">Year</label>
              <select className="input" value={form.year} onChange={set('year')}>
                <option value="">Select</option>
                {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Phone</label>
              <input type="tel" className="input" value={form.phone} onChange={set('phone')} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Bus</label>
              <select className="input" value={form.busId} onChange={changeBus}>
                <option value="">No bus</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>{b.busNumber} ({b._count.students}/{b.capacity})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Pickup stop</label>
              <select className="input" value={form.pickupStopId} onChange={set('pickupStopId')} disabled={!form.busId}>
                <option value="">{form.busId ? 'No stop' : 'Choose a bus first'}</option>
                {stopOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {form.busId && stopOptions.length === 0 && (
                <p className="mt-1 text-xs text-amber-600">This bus has no route, so it has no stops.</p>
              )}
            </div>
          </div>
          {!isNew && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Account active
            </label>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete student?"
        message={toDelete ? `${toDelete.user.name} and their account will be removed.` : ''}
        busy={busy}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}