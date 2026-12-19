export default function ProgressBar({ value = 0, color = "blue", label = "" }) {
  const colors = {
    green: "bg-green-600",
    red: "bg-red-600",
    blue: "bg-blue-600",
    yellow: "bg-yellow-600",
    purple: "bg-purple-600",
  };

  const safeValue = Math.min(100, Math.max(0, Number(value) || 0));

  return (
    <div className="grid gap-1">
      {label ? <div className="text-xs font-semibold text-white/80">{label}</div> : null}
      <div
        role="progressbar"
        aria-label={label || "Progress"}
        aria-valuenow={Math.round(safeValue)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-3 w-full rounded-full bg-white/50 overflow-hidden border border-white/50"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            colors[color] || colors.blue
          }`}
          style={{ width: `${safeValue}%` }}
        />
      </div>
    </div>
  );
}
