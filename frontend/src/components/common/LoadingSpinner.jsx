import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-slate-500">
      <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}
