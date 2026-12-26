interface InfoRowProps {
  items: Array<{ label: string; value: string | number }>;
}

export function InfoRow({ items }: InfoRowProps) {
  return (
    <div className="space-y-3 text-sm">
      {items.map((item) => (
        <div key={item.label} className="flex justify-between items-center py-0.5">
          <span className="text-slate-600 dark:text-[#CBD5E1] font-medium">{item.label}</span>
          <span className="font-bold text-slate-900 dark:text-white tabular-nums">{item.value}</span>
        </div>
      ))}
    </div>
  );
}
