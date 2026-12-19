export default function Button({ className = "", variant = "primary", ...props }) {
  const base =
    "inline-flex items-center justify-center rounded-lg px-5 py-3 text-sm lg:text-base font-semibold shadow-sm transition active:scale-[0.98] focus:outline-none focus:ring-4 focus:ring-white/40 cursor-pointer";

  const variants = {
    primary: "px-10 py-4 rounded-full font-black text-white uppercase tracking-wider text-2xl bg-sky-400 shadow-[inset_4px_4px_8px_rgba(255,255,255,0.6),inset_-4px_-4px_8px_rgba(0,0,0,0.1)] relative before:content-[''] before:absolute before:top-2 before:left-2 before:w-5 before:h-5 before:bg-white/40 before:rounded-full before:blur-xs",
    candy: "px-10 py-4 rounded-full font-black text-white uppercase tracking-wider text-2xl bg-amber-500 shadow-[inset_4px_4px_8px_rgba(255,255,255,0.6),inset_-4px_-4px_8px_rgba(0,0,0,0.1)] relative before:content-[''] before:absolute before:top-2 before:left-2 before:w-5 before:h-5 before:bg-white/40 before:rounded-full before:blur-xs",
    dark: "bg-slate-900 text-white hover:bg-slate-800 border border-white/10",
    ghost: "bg-white/20 text-white hover:bg-white/30 border border-white/20",
    danger: "px-10 py-4 rounded-full font-black text-white bg-red-500 shadow-[inset_4px_4px_8px_rgba(255,255,255,0.6),inset_-4px_-4px_8px_rgba(0,0,0,0.1)] relative before:content-[''] before:absolute before:top-2 before:left-2 before:w-5 before:h-5 before:bg-white/40 before:rounded-full before:blur-xs",
  };

  return (
    <button
      className={`${base} ${variants[variant] || variants.primary} ${className}`}
      {...props}
    />
  );
}

