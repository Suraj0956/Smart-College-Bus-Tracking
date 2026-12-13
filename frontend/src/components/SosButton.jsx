import { useState } from 'react';
import { Siren } from 'lucide-react';
import Spinner from './Spinner';
import { useToast } from '../context/ToastContext';

// Two-step SOS: press, then confirm. Prevents accidental alerts.
export default function SosButton({ onSend }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    const res = await onSend(message.trim());
    setBusy(false);
    if (res.ok) {
      toast.error(
        res.deduped ? 'SOS already sent' : 'SOS sent',
        'Transport staff have been alerted with your location.'
      );
      setOpen(false);
      setMessage('');
    } else {
      toast.error('SOS failed', res.message || 'Try again, or call the transport office.');
    }
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-danger w-full !py-3">
        <Siren className="h-5 w-5" /> Emergency SOS
      </button>
      {open && (
        <div className="fixed inset-0 z-[1600] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => !busy && setOpen(false)} />
          <div className="card relative w-full max-w-md p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/50">
                <Siren className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-lg font-bold">Send emergency alert?</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Admins and managers are notified with your last location.
                </p>
              </div>
            </div>
            <label htmlFor="sosmsg" className="label mt-5">What is happening? (optional)</label>
            <textarea
              id="sosmsg"
              rows={3}
              maxLength={300}
              className="input"
              placeholder="Breakdown, accident, medical emergency..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <div className="mt-5 flex justify-end gap-3">
              <button className="btn-secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
              <button className="btn-danger" onClick={send} disabled={busy}>
                {busy && <Spinner className="h-4 w-4" />} Send SOS
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}