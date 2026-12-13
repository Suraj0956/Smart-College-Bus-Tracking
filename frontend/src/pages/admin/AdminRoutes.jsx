import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Route as RouteIcon, X } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import EmptyState from '../../components/EmptyState';
import Modal from '../../components/Modal';
import ConfirmDialog from '../../components/ConfirmDialog';
import RowActions from '../../components/RowActions';
import Spinner, { FullPageSpinner } from '../../components/Spinner';
import { useToast } from '../../context/ToastContext';

const EMPTY = { name: '', description: '', stopIds: [] };

export default function AdminRoutes({ readOnly = false }) {
  const toast = useToast();
  const [routes, setRoutes] = useState(null);
  const [stops, setStops] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([api.get('/routes'), api.get('/stops')]);
      setRoutes(r.data.routes);
      setStops(s.data.stops);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isNew = editing === 'new';
  const stopById = (id) => stops.find((s) => s.id === id);
  const available = stops.filter((s) => !form.stopIds.includes(s.id));

  const openNew = () => {
    setForm(EMPTY);
    setPick('');
    setFormError('');
    setEditing('new');
  };
  const openEdit = (r) => {
    setForm({ name: r.name, description: r.description || '', stopIds: r.routeStops.map((rs) => rs.stopId) });
    setPick('');
    setFormError('');
    setEditing(r);
  };

  const addStop = () => {
    if (!pick) return;
    setForm({ ...form, stopIds: [...form.stopIds, Number(pick)] });
    setPick('');
  };
  const removeAt = (i) => setForm({ ...form, stopIds: form.stopIds.filter((_, x) => x !== i) });
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= form.stopIds.length) return;
    const next = [...form.stopIds];
    [next[i], next[j]] = [next[j], next[i]];
    setForm({ ...form, stopIds: next });
  };

  const save = async (e) => {
    e.preventDefault();
    if (form.stopIds.length < 2) return setFormError('A route needs at least two stops.');
    setBusy(true);
    setFormError('');
    const body = { name: form.name.trim(), description: form.description.trim() || null, stopIds: form.stopIds };
    try {
      if (isNew) await api.post('/routes', body);
      else await api.patch(`/routes/${editing.id}`, body);
      toast.success(isNew ? 'Route created' : 'Route updated');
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
      await api.delete(`/routes/${toDelete.id}`);
      toast.success('Route deleted');
      load();
    } catch (err) {
      toast.error('Could not delete', errorMessage(err));
    } finally {
      setToDelete(null);
      setBusy(false);
    }
  };

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!routes) return <FullPageSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Routes</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Ordered stops. The order is the direction of travel.</p>
        </div>
        {!readOnly && <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add route</button>}
      </div>

      {routes.length === 0 ? (
        <div className="card"><EmptyState icon={RouteIcon} title="No routes yet" message="Create a route from your stops." /></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {routes.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold">{r.name}</p>
                  <p className="text-sm text-slate-500">{r.description || 'No description'}</p>
                  <p className="mt-1 text-xs text-slate-400">{r._count.buses} bus(es) use this route</p>
                </div>
                {!readOnly && <RowActions onEdit={() => openEdit(r)} onDelete={() => setToDelete(r)} />}
              </div>
              <ol className="mt-4 space-y-2">
                {r.routeStops.map((rs) => (
                  <li key={rs.id} className="flex items-center gap-3 text-sm">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{rs.sequence}</span>
                    <span className="font-medium">{rs.stop.name}</span>
                    {rs.scheduledOffsetMin != null && <span className="ml-auto text-xs text-slate-500">+{rs.scheduledOffsetMin} min</span>}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!editing} wide title={isNew ? 'Add route' : 'Edit route'} onClose={() => !busy && setEditing(null)}>
        <form onSubmit={save} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{formError}</div>
          )}
          <div>
            <label className="label">Route name</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="label">Stops in order (first to last)</label>
            {form.stopIds.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 dark:border-slate-700">No stops added yet.</p>
            ) : (
              <ol className="space-y-2">
                {form.stopIds.map((id, i) => (
                  <li key={id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 dark:border-slate-700">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>
                    <span className="flex-1 text-sm font-medium">{stopById(id) ? stopById(id).name : `Stop ${id}`}</span>
                    <button type="button" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === form.stopIds.length - 1} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" aria-label="Remove" onClick={() => removeAt(i)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-3 flex gap-2">
              <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Add a stop...</option>
                {available.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <button type="button" className="btn-secondary" onClick={addStop} disabled={!pick}>Add</button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Changing stops clears the pickup stop of students whose stop is no longer on the route. It is blocked while a trip is active on this route.
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete route?"
        message={toDelete ? `${toDelete.name} will be removed. Routes with trip history cannot be deleted.` : ''}
        busy={busy}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}