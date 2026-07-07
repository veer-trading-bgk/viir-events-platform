export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="border border-dashed border-slate-300 rounded-lg py-12 text-center">
      <p className="text-sm font-medium text-slate-900">{title}</p>
      {description && <p className="text-sm text-slate-500 mt-1">{description}</p>}
    </div>
  );
}
