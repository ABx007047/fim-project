import { useState, useEffect } from "react";
import {
  FolderPlus,
  FilePlus,
  Plus,
  Folder,
  FileText,
  Trash2,
  ShieldCheck,
} from "lucide-react";

interface TargetItem {
  path: string;
  exists: boolean;
  type: "file" | "folder";
}

interface Props {
  onNotify: (msg: string) => void;
}

export default function TargetManager({ onNotify }: Props) {
  const [targets, setTargets] = useState<TargetItem[]>([]);
  const [inputPath, setInputPath] = useState("");
  const [loading, setLoading] = useState(false);
  const [picking, setPicking] = useState<"file" | "folder" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchTargets = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/targets");
      const json = await res.json();
      if (json.status === "success" && Array.isArray(json.data)) {
        setTargets(json.data);
      }
    } catch (err) {
      console.error("Failed to fetch monitored targets:", err);
    }
  };

  useEffect(() => {
    fetchTargets();
  }, []);

  const addTargetPath = async (targetPath: string) => {
    if (!targetPath.trim()) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("http://localhost:8000/api/targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: targetPath.trim() }),
      });
      const json = await res.json();

      if (json.status === "success") {
        setInputPath("");
        await fetchTargets();
        onNotify(
          `Now monitoring: ${targetPath.split("\\").pop() || targetPath}`,
        );
      } else {
        setErrorMsg(json.message || "Could not add target.");
      }
    } catch {
      setErrorMsg("Connection error: Ensure Node.js backend is running.");
    } finally {
      setLoading(false);
    }
  };

  const handleBrowse = async (mode: "file" | "folder") => {
    setPicking(mode);
    setErrorMsg(null);
    try {
      const res = await fetch("http://localhost:8000/api/pick-path", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const json = await res.json();
      if (json.status === "success" && json.path) {
        await addTargetPath(json.path);
      }
    } catch {
      setErrorMsg("Unable to open system picker. Verify backend is running.");
    } finally {
      setPicking(null);
    }
  };

  const handleRemove = async (targetPath: string) => {
    try {
      const res = await fetch("http://localhost:8000/api/targets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: targetPath }),
      });
      const json = await res.json();
      if (json.status === "success") {
        await fetchTargets();
        onNotify("Removed target from active monitoring.");
      }
    } catch {
      setErrorMsg("Failed to remove target.");
    }
  };

  return (
    <div className="bg-fim-card border border-fim-border rounded-xl p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              Monitored Targets
            </h3>
            <p className="text-xs text-slate-500">
              Choose any local file or folder to watch in real time
            </p>
          </div>
        </div>

        {/* Native Choose File / Choose Folder Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={picking !== null || loading}
            onClick={() => handleBrowse("file")}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-200 bg-fim-card2 border border-fim-border hover:border-emerald-500/40 hover:text-emerald-400 rounded-lg px-3 py-2 transition-colors disabled:opacity-50"
          >
            <FilePlus className="w-3.5 h-3.5 text-emerald-400" />
            {picking === "file" ? "Selecting..." : "Choose File"}
          </button>

          <button
            type="button"
            disabled={picking !== null || loading}
            onClick={() => handleBrowse("folder")}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-200 bg-fim-card2 border border-fim-border hover:border-blue-500/40 hover:text-blue-400 rounded-lg px-3 py-2 transition-colors disabled:opacity-50"
          >
            <FolderPlus className="w-3.5 h-3.5 text-blue-400" />
            {picking === "folder" ? "Selecting..." : "Choose Folder"}
          </button>
        </div>
      </div>

      {/* Manual Path Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          addTargetPath(inputPath);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={inputPath}
          onChange={(e) => setInputPath(e.target.value)}
          placeholder="Or paste an exact Windows path (e.g. C:\Users\HP\Documents\secret.txt)..."
          className="flex-1 bg-fim-card2 border border-fim-border focus:border-blue-500/50 rounded-lg px-3.5 py-2 text-xs font-mono text-slate-200 placeholder:text-slate-600 outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={loading || !inputPath.trim()}
          className="flex items-center gap-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-40 rounded-lg px-4 py-2 transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {loading ? "Adding..." : "Track Path"}
        </button>
      </form>

      {errorMsg && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}

      {/* Active Watched Targets List */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Active Watchlist ({targets.length})
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {targets.map((item) => (
            <div
              key={item.path}
              className="group flex items-center gap-2 bg-fim-card2 border border-fim-border hover:border-fim-border2 rounded-lg px-3 py-1.5 max-w-full"
            >
              {item.type === "folder" ? (
                <Folder className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <span
                className="text-xs font-mono text-slate-300 truncate max-w-[360px]"
                title={item.path}
              >
                {item.path}
              </span>
              <button
                type="button"
                onClick={() => handleRemove(item.path)}
                title="Stop monitoring this target"
                className="text-slate-500 hover:text-red-400 transition-colors ml-1 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
