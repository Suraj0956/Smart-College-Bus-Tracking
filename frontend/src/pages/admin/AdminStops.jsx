import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import DataTable from '../../components/DataTable';
import EmptyState from '../../components/EmptyState';
import Modal from '../../components/Modal';
import ConfirmDialog from '../../components/ConfirmDialog';
import RowActions from '../../components/RowActions';
import Spinner, { FullPageSpinner } from '../../components/Spinner';
import { useToast } from '../../context/ToastContext';

const EMPTY = { name: '', latitude: '', longitude: '', radiusM: 100 };

export default function AdminStops({ readOnly = false }) {
  const toast = useToast();
  const [stops, setStops] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/stops');
      setStops(data.stops);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isNew = editing === 'new';
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const openNew = () => {
    setForm(EMPTY);
    setFormError('');
    setEditing('new');
  };
  const openEdit = (s) => {
    setForm({ name: s.name, latitude: s.latitude, longitude: s.longitude, radiusM: s.radiusM });
    setFormError('');
    setEditing(s);
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    const body = {
      name: form.name.trim(),
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      radiusM: Number(form.radiusM),
    };
    try {
      if (isNew) await api.post('/stops', body);
      else await api.patch(`/stops/${editing.id}`, body);
      toast.success(isNew ? 'Stop added' : 'Stop updated');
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
      await api.delete(`/stops/${toDelete.id}`);
      toast.success('Stop deleted');
      load();
    } catch (err) {
      toast.error('Could not delete', errorMessage(err));
    } finally {
      setToDelete(null);
      setBusy(false);
    }
  };

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!stops) return <FullPageSpinner />;

  const columns = [
    { key: 'name', header: 'Stop', render: (s) => <span className="font-semibold">{s.name}</span> },
    { key: 'latitude', header: 'Latitude', render: (s) => s.latitude.toFixed(5) },
    { key: 'longitude', header: 'Longitude', render: (s) => s.longitude.toFixed(5) },
    { key: 'radiusM', header: 'Geofence', render: (s) => `${s.radiusM} m` },
  ];
  if (!readOnly) {
    columns.push({ key: 'actions', header: '', render: (s) => <RowActions onEdit={() => openEdit(s)} onDelete={() => setToDelete(s)} /> });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Stops</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Pickup points. Add them to routes on the Routes page.</p>
        </div>
        {!readOnly && <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add stop</button>}
      </div>

      <DataTable
        columns={columns}
        rows={stops}
        empty={<EmptyState icon={MapPin} title="No stops yet" message="Add a stop with its coordinates." />}
      />

      <Modal open={!!editing} title={isNew ? 'Add stop' : 'Edit stop'} onClose={() => !busy && setEditing(null)}>
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{formError}</div>
          )}
          <div>
            <label className="label">Stop name</label>
            <input className="input" value={form.name} onChange={set('name')} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Latitude</label>
              <input type="number" step="any" min="-90" max="90" className="input" value={form.latitude} onChange={set('latitude')} required />
            </div>
            <div>
              <label className="label">Longitude</label>
              <input type="number" step="any" min="-180" max="180" className="input" value={form.longitude} onChange={set('longitude')} required />
            </div>
          </div>
          <div>
            <label className="label">Geofence radius (metres)</label>
            <input type="number" min="20" max="1000" className="input" value={form.radiusM} onChange={set('radiusM')} required />
            <p className="mt-1 text-xs text-slate-500">Students are told the bus has arrived when it enters this circle (20 to 1000 m).</p>
          </div>
          <p className="text-xs text-slate-500">
            Tip: right-click a place on openstreetmap.org and choose "Show address" to read its coordinates.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete stop?"
        message={toDelete ? `${toDelete.name} will be removed from every route that uses it, and students using it as pickup lose that stop.` : ''}
        busy={busy}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}