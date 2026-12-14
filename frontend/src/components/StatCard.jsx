const TONES = {
  brand: 'from-brand-400 to-brand-600 shadow-brand-500/30',
  green: 'from-emerald-400 to-emerald-600 shadow-emerald-500/30',
  amber: 'from-amber-400 to-orange-500 shadow-amber-500/30',
  red: 'from-rose-400 to-red-600 shadow-red-500/30',
};

export default function StatCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  return (
    <div className="card card-hover flex items-center gap-4 p-5">
      <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${TONES[tone]}`}>
        <Icon className="h-7 w-7" />
      </span>
      <div className="min-w-0">
        <p className="text-3xl font-extrabold leading-tight tracking-tight">{value}</p>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
        {hint && <p className="text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}