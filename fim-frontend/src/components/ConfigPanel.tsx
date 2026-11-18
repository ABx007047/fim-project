import { useState, useEffect } from "react";
import { Play, Square, RefreshCw, Plus, Loader2, X } from "lucide-react";

const initialSettings = [
  { label: "Monitor subdirectories", checked: true },
  { label: "Detect file content changes", checked: true },
  { label: "Desktop pop-up notifications", checked: true },
  { label: "Ignore temporary files", checked: true },
];

interface Props {
  monitoring: boolean;
  onToggleMonitoring: () => void;
  onUpdateBaseline: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export default function ConfigPanel({
  monitoring,
  onToggleMonitoring,
  onUpdateBaseline,
  onNotify,
}: Props) {
  const [exclusions, setExclusions] = useState<string[]>([]);
  const [newRule, setNewRule] = useState("");
  const [addingRule, setAddingRule] = useState(false);
  const [checkboxes, setCheckboxes] = useState(initialSettings);
  const [baselineLoading, setBaselineLoading] = useState(false);

  const fetchExclusions = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/exclusions");
      const json = await res.json();
      if (json.status === "success" && Array.isArray(json.data)) {
        setExclusions(json.data);
      }
    } catch {
      console.error("Failed to load exclusions");
    }
  };

  useEffect(() => {
    fetchExclusions();
  }, []);

  const handleAddExclusion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRule.trim()) return;
    try {
      const res = await fetch("http://localhost:8000/api/exclusions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rule: newRule.trim() }),
      });
      const json = await res.json();
      if (json.status === "success") {
        setExclusions(json.data);
        setNewRule("");
        setAddingRule(false);
        onNotify(`Added exclusion rule: ${newRule.trim()}`);
      }
    } catch {
      onNotify("Failed to save exclusion rule.");
    }
  };

  const handleRemoveExclusion = async (rule: string) => {
    try {
      const res = await fetch("http://localhost:8000/api/exclusions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rule }),
      });
      const json = await res.json();
      if (json.status === "success") {
        setExclusions(json.data);
        onNotify(`Removed exclusion: ${rule}`);
      }
    } catch {
      onNotify("Failed to remove exclusion.");
    }
  };

  const handleBaseline = async () => {
    setBaselineLoading(true);
    await onUpdateBaseline();
    setBaselineLoading(false);
  };

  return (
    <div className="space-y-4">
      {/* Control buttons */}
      <div className="space-y-2.5">
        <button
          onClick={onToggleMonitoring}
          className={`w-full flex items-center justify-center gap-2 font-semibold text-sm rounded-lg py-3 transition-all ${
            monitoring
              ? "bg-red-500/15 border border-red-500/40 hover:bg-red-500/25 text-red-300"
              : "bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/20"
          }`}
        >
          {monitoring ? (
            <>
              <Square className="w-4 h-4" fill="currentColor" />
              Pause Monitoring
            </>
          ) : (
            <>
              <Play className="w-4 h-4" fill="currentColor" />
              Resume Monitoring
            </>
          )}
        </button>

        <button
          onClick={handleBaseline}
          disabled={baselineLoading}
          className="w-full flex items-center justify-center gap-2 bg-fim-card2 border border-fim-border hover:border-fim-border2 text-slate-200 font-semibold text-sm rounded-lg py-3 transition-colors disabled:opacity-60"
        >
          {baselineLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Updating Baseline...
            </>
          ) : (
            <>
              <RefreshCw className="w-4 h-4" />
              Update Baseline
            </>
          )}
        </button>
      </div>

      {/* Exclusion Rules */}
      <div className="bg-fim-card border border-fim-border rounded-xl p-4">
        <h3 className="text-sm font-semibold text-white mb-1">
          Exclusion Rules
        </h3>
        <p className="text-[11px] text-slate-500 mb-3">
          Extensions or filename patterns ignored by watcher
        </p>

        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
          {exclusions.map((rule) => (
            <div
              key={rule}
              className="flex items-center justify-between bg-fim-card2 border border-fim-border rounded-lg px-3 py-2"
            >
              <span className="text-xs text-slate-300 font-mono">{rule}</span>
              <button
                type="button"
                onClick={() => handleRemoveExclusion(rule)}
                className="text-slate-500 hover:text-red-400 text-xs transition-colors"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        {addingRule ? (
          <form onSubmit={handleAddExclusion} className="mt-3 flex gap-1.5">
            <input
              type="text"
              value={newRule}
              onChange={(e) => setNewRule(e.target.value)}
              placeholder="e.g. .bak or ~$"
              autoFocus
              className="flex-1 bg-fim-card2 border border-fim-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-emerald-500/50"
            />
            <button
              type="submit"
              className="bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setAddingRule(false)}
              className="text-slate-400 hover:text-white px-2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingRule(true)}
            className="w-full mt-3 flex items-center justify-center gap-1.5 text-sm font-medium text-emerald-400 bg-emerald-500/5 border border-dashed border-emerald-500/20 rounded-lg py-2 hover:bg-emerald-500/10 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Exclusion
          </button>
        )}
      </div>

      {/* Additional Settings */}
      <div className="bg-fim-card border border-fim-border rounded-xl p-4">
        <h3 className="text-sm font-semibold text-white mb-3">
          Engine Preferences
        </h3>
        <div className="space-y-3">
          {checkboxes.map((s, i) => (
            <label
              key={s.label}
              className="flex items-center gap-3 cursor-pointer group"
            >
              <button
                type="button"
                onClick={() =>
                  setCheckboxes((prev) =>
                    prev.map((c, idx) =>
                      idx === i ? { ...c, checked: !c.checked } : c,
                    ),
                  )
                }
                className={`w-4 h-4 rounded border flex items-center justify-center transition-all shrink-0 ${
                  s.checked
                    ? "bg-emerald-500 border-emerald-500"
                    : "bg-fim-card2 border-fim-border2 group-hover:border-slate-500"
                }`}
              >
                {s.checked && (
                  <svg
                    className="w-3 h-3 text-white"
                    viewBox="0 0 12 12"
                    fill="none"
                  >
                    <path
                      d="M2 6L5 9L10 3"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
              <span
                className={`text-xs font-medium transition-colors ${s.checked ? "text-slate-200" : "text-slate-400"}`}
              >
                {s.label}
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
