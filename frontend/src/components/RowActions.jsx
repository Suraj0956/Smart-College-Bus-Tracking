import { Pencil, Trash2 } from 'lucide-react';

export default function RowActions({ onEdit, onDelete }) {
  return (
    <div className="flex justify-end gap-1">
      {onEdit && (
        <button onClick={onEdit} aria-label="Edit" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-slate-800">
          <Pencil className="h-4 w-4" />
        </button>
      )}
      {onDelete && (
        <button onClick={onDelete} aria-label="Delete" className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30">
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}