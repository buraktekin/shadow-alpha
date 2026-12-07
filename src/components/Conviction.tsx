/** Conviction as a short filled bar; colour follows direction. */
export function Conviction({ value, bearish = false, wide = false }: { value: number; bearish?: boolean; wide?: boolean }) {
  return (
    <div className="flex items-center gap-2" aria-label={`Conviction ${value} out of 100`}>
      <div className={`h-1.5 rounded-full bg-line overflow-hidden ${wide ? "w-40" : "w-20"}`}>
        <div className={`h-full rounded-full ${bearish ? "bg-down" : "bg-ink"}`} style={{ width: `${value}%` }} />
      </div>
      <span className="num text-sm font-semibold w-7">{value}</span>
    </div>
  );
}
