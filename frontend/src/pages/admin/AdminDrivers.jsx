import { useCallback, useEffect, useState } from 'react';
import { Plus, UserSquare2 } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import DataTable from '../../components/DataTable';
import EmptyState from '../../components/EmptyState';
import Modal from '../../components/Modal';
import ConfirmDialog from '../../components/ConfirmDialog';
import RowActions from '../../components/RowActions';
import StatusBadge from '../../components/StatusBadge';
import Spinner, { FullPageSpinner } from '../../components/Spinner';
import { useToast } from '../../context/ToastContext';

const EMPTY = { name: '', email: '', password: '', phone: '', licenseNo: '', isActive: true };

export default function AdminDrivers({ readOnly = false }) {
  const toast = useToast();
  const [drivers, setDrivers] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/drivers');
      setDrivers(data.drivers);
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
  const openEdit = (d) => {
    setForm({ name: d.user.name, email: d.user.email, password: '', phone: d.user.phone || '', licenseNo: d.licenseNo, isActive: d.user.isActive });
    setFormError('');
    setEditing(d);
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const isNew = editing === 'new';

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      if (isNew) {
        await api.post('/drivers', {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone || null,
          licenseNo: form.licenseNo.trim(),
        });
      } else {
        const body = { name: form.name.trim(), phone: form.phone || null, licenseNo: form.licenseNo.trim(), isActive: form.isActive };
        if (form.password) body.password = form.password;
        await api.patch(`/drivers/${editing.id}`, body);
      }
      toast.success(isNew ? 'Driver added' : 'Driver updated');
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
      await api.delete(`/drivers/${toDelete.id}`);
      toast.success('Driver deleted');
      load();
    } catch (err) {
      toast.error('Could not delete', errorMessage(err) + ' Deactivate the driver instead.');
    } finally {
      setToDelete(null);
      setBusy(false);
    }
  };

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!drivers) return <FullPageSpinner />;

  const columns = [
    { key: 'name', header: 'Name', render: (d) => <span className="font-semibold">{d.user.name}</span> },
    { key: 'email', header: 'Email', render: (d) => d.user.email },
    { key: 'phone', header: 'Phone', render: (d) => d.user.phone || '-' },
    { key: 'licenseNo', header: 'Licence' },
    { key: 'bus', header: 'Bus', render: (d) => (d.bus ? d.bus.busNumber : <span className="text-slate-400">Unassigned</span>) },
    { key: 'status', header: 'Status', render: (d) => <StatusBadge tone={d.user.isActive ? 'green' : 'gray'}>{d.user.isActive ? 'Active' : 'Inactive'}</StatusBadge> },
  ];
  if (!readOnly) {
    columns.push({ key: 'actions', header: '', render: (d) => <RowActions onEdit={() => openEdit(d)} onDelete={() => setToDelete(d)} /> });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Drivers</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Driver accounts. Assign them to buses on the Buses page.</p>
        </div>
        {!readOnly && <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add driver</button>}
      </div>

      <DataTable
        columns={columns}
        rows={drivers}
        empty={<EmptyState icon={UserSquare2} title="No drivers yet" message="Add a driver account to get started." />}
      />

      <Modal open={!!editing} title={isNew ? 'Add driver' : 'Edit driver'} onClose={() => !busy && setEditing(null)}>
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{formError}</div>
          )}
          <div>
            <label className="label">Full name</label>
            <input className="input" value={form.name} onChange={set('name')} required />
          </div>
          <div>
            <label className="label">Email</label>
            <input type="email" className="input" value={form.email} onChange={set('email')} disabled={!isNew} required />
          </div>
          <div>
            <label className="label">{isNew ? 'Password' : 'New password (leave blank to keep)'}</label>
            <input type="password" className="input" value={form.password} onChange={set('password')} placeholder="At least 8 characters" required={isNew} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Phone</label>
              <input type="tel" className="input" value={form.phone} onChange={set('phone')} />
            </div>
            <div>
              <label className="label">Licence number</label>
              <input className="input" value={form.licenseNo} onChange={set('licenseNo')} required />
            </div>
          </div>
          {!isNew && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Account active (inactive drivers cannot sign in)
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
        title="Delete driver?"
        message={toDelete ? `${toDelete.user.name} and their account will be removed. Drivers with trip history cannot be deleted; deactivate them instead.` : ''}
        busy={busy}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}