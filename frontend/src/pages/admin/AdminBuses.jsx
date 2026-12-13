import { useCallback, useEffect, useState } from 'react';
import { Bus, Plus } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import DataTable from '../../components/DataTable';
import EmptyState from '../../components/EmptyState';
import Modal from '../../components/Modal';
import ConfirmDialog from '../../components/ConfirmDialog';
import RowActions from '../../components/RowActions';
import StatusBadge from '../../components/StatusBadge';
import Spinner, { FullPageSpinner } from '../../components/Spinner';
import { useToast } from '../../context/ToastContext';

const STATUS_TONE = { ACTIVE: 'green', MAINTENANCE: 'amber', INACTIVE: 'gray' };
const EMPTY = { busNumber: '', registrationNo: '', capacity: 40, status: 'ACTIVE', routeId: '', driverId: '' };

export default function AdminBuses({ readOnly = false }) {
  const toast = useToast();
  const [buses, setBuses] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | bus
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const [b, r, d] = await Promise.all([api.get('/buses'), api.get('/routes'), api.get('/drivers')]);
      setBuses(b.data.buses);
      setRoutes(r.data.routes);
      setDrivers(d.data.drivers);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setForm(EMPTY);
    setFormError('');
    setEditing('new');
  };
  const openEdit = (b) => {
    setForm({
      busNumber: b.busNumber,
      registrationNo: b.registrationNo,
      capacity: b.capacity,
      status: b.status,
      routeId: b.routeId || '',
      driverId: b.driverId || '',
    });
    setFormError('');
    setEditing(b);
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    const body = {
      busNumber: form.busNumber.trim(),
      registrationNo: form.registrationNo.trim(),
      capacity: Number(form.capacity),
      status: form.status,
      routeId: form.routeId ? Number(form.routeId) : null,
      driverId: form.driverId ? Number(form.driverId) : null,
    };
    try {
      if (editing === 'new') await api.post('/buses', body);
      else await api.patch(`/buses/${editing.id}`, body);
      toast.success(editing === 'new' ? 'Bus added' : 'Bus updated');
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
      await api.delete(`/buses/${toDelete.id}`);
      toast.success('Bus deleted');
      setToDelete(null);
      load();
    } catch (err) {
      toast.error('Could not delete', errorMessage(err));
      setToDelete(null);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!buses) return <FullPageSpinner />;

  const columns = [
    { key: 'busNumber', header: 'Bus', render: (b) => <span className="font-semibold">{b.busNumber}</span> },
    { key: 'registrationNo', header: 'Registration' },
    { key: 'route', header: 'Route', render: (b) => (b.route ? b.route.name : <span className="text-slate-400">None</span>) },
    { key: 'driver', header: 'Driver', render: (b) => (b.driver ? b.driver.user.name : <span className="text-slate-400">None</span>) },
    { key: 'students', header: 'Students', render: (b) => `${b._count.students} / ${b.capacity}` },
    { key: 'status', header: 'Status', render: (b) => <StatusBadge tone={STATUS_TONE[b.status]}>{b.status}</StatusBadge> },
  ];
  if (!readOnly) {
    columns.push({
      key: 'actions',
      header: '',
      render: (b) => <RowActions onEdit={() => openEdit(b)} onDelete={() => setToDelete(b)} />,
    });
  }

  // A driver can already be assigned to another bus; the server rejects duplicates.
  const driverOptions = drivers;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Buses</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Fleet, routes and driver assignments.</p>
        </div>
        {!readOnly && (
          <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add bus</button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={buses}
        empty={<EmptyState icon={Bus} title="No buses yet" message="Add your first bus to get started." />}
      />

      <Modal open={!!editing} title={editing === 'new' ? 'Add bus' : 'Edit bus'} onClose={() => !busy && setEditing(null)}>
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{formError}</div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Bus number</label>
              <input className="input" value={form.busNumber} onChange={set('busNumber')} required />
            </div>
            <div>
              <label className="label">Registration</label>
              <input className="input" value={form.registrationNo} onChange={set('registrationNo')} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Capacity</label>
              <input type="number" min="1" max="100" className="input" value={form.capacity} onChange={set('capacity')} required />
            </div>
            <div>
              <label className="label">Status</label>
              <select className="input" value={form.status} onChange={set('status')}>
                <option value="ACTIVE">Active</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Route</label>
            <select className="input" value={form.routeId} onChange={set('routeId')}>
              <option value="">No route</option>
              {routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Driver</label>
            <select className="input" value={form.driverId} onChange={set('driverId')}>
              <option value="">No driver</option>
              {driverOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.user.name}{d.bus && (!editing || editing === 'new' || d.bus.id !== editing.id) ? ` (on ${d.bus.busNumber})` : ''}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">A driver can drive only one bus. Unassign them from the other bus first.</p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete bus?"
        message={toDelete ? `${toDelete.busNumber} will be removed. Buses with trip history cannot be deleted; set them to Inactive instead.` : ''}
        busy={busy}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}