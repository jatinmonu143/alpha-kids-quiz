export default function Card({ className = "", children }) {
  return (
    <div
      className={`rounded-xl bg-white/20 text-white hover:bg-white/30 border border-white/20 backdrop-blur shadow-lg ${className}`}
    >
      {children}
    </div>
  );
}

