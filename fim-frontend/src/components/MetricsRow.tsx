import { FileText, Clock, Bell, ShieldCheck } from "lucide-react";
import type { FileEvent } from "@/App";

interface Props {
  events: FileEvent[];
  trackedFilesCount: number;
  targetCount: number;
  lastScanTime: string | null;
}

export default function MetricsRow({
  events,
  trackedFilesCount,
  targetCount,
  lastScanTime,
}: Props) {
  const createdCount = events.filter((e) => e.type === "created").length;
  const modifiedCount = events.filter(
    (e) => e.type === "modified" || e.type === "breach",
  ).length;
  const deletedCount = events.filter((e) => e.type === "deleted").length;

  const formattedLastScan = lastScanTime
    ? new Date(lastScanTime).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "Not scanned yet";

  const formattedLastScanDate = lastScanTime
    ? new Date(lastScanTime).toLocaleDateString()
    : "Click Update Baseline to scan";

  const metrics = [
    {
      icon: FileText,
      label: "Total Files Tracked",
      value: trackedFilesCount.toLocaleString(),
      sub: `Across ${targetCount} active ${targetCount === 1 ? "target" : "targets"}`,
      subColor: "text-emerald-400",
      iconBg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    {
      icon: Clock,
      label: "Last Baseline Scan",
      value: formattedLastScan,
      sub: formattedLastScanDate,
      subColor: "text-slate-500",
      iconBg: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    {
      icon: Bell,
      label: "Logged Security Events",
      value: `${events.length} ${events.length === 1 ? "event" : "events"}`,
      sub: `${createdCount} created · ${modifiedCount} modified · ${deletedCount} deleted`,
      subColor: "text-slate-500",
      iconBg: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {metrics.map((m) => (
        <div
          key={m.label}
          className="bg-fim-card border border-fim-border rounded-xl p-5 hover:border-fim-border2 transition-colors"
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${m.iconBg}`}
            >
              <m.icon className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-400">{m.label}</p>
              <p className="text-2xl font-bold text-white mt-0.5 tracking-tight transition-all duration-300">
                {m.value}
              </p>
              <p
                className={`text-xs font-medium mt-1 flex items-center gap-1 ${m.subColor}`}
              >
                {m.label === "Total Files Tracked" && (
                  <ShieldCheck className="w-3 h-3" />
                )}
                {m.sub}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
