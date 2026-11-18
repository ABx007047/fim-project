import { useState, useEffect, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import StatusBanner from "@/components/StatusBanner";
import MetricsRow from "@/components/MetricsRow";
import TargetManager from "@/components/TargetManager";
import ActivityStream from "@/components/ActivityStream";
import ConfigPanel from "@/components/ConfigPanel";
import Toast from "@/components/Toast";

export interface FileEvent {
  id: number;
  type: "created" | "modified" | "deleted" | "breach";
  title: string;
  timestamp: string;
  path: string;
  hash: string;
  isBreach?: boolean;
}

export default function App() {
  const [monitoring, setMonitoring] = useState(true);
  const [events, setEvents] = useState<FileEvent[]>([]);
  const [alertCount, setAlertCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      const response = await fetch("http://localhost:8000/api/logs");
      const res = await response.json();
      const rawList: string[] = Array.isArray(res?.data) ? res.data : [];

      const formattedList: FileEvent[] = rawList.map((logLine, index) => {
        let timestamp = "";
        let pathName = "System File";
        let actionType: FileEvent["type"] = "modified";
        let fileHash = "SHA-256 Calculated";

        if (logLine.includes(" - ")) {
          const parts = logLine.split(" - ");
          const timeMatch = parts[0]?.match(/\d{2}:\d{2}:\d{2}/);
          if (timeMatch) timestamp = timeMatch[0];

          const messagePart = parts[parts.length - 1] || "";
          const [mainPart, hashPart] = messagePart.split(" | HASH: ");
          if (hashPart) fileHash = hashPart.trim();

          if (mainPart && mainPart.includes(": ")) {
            const colonIdx = mainPart.indexOf(": ");
            const actionText = mainPart.slice(0, colonIdx).toLowerCase();
            pathName = mainPart.slice(colonIdx + 2).trim();

            if (actionText.includes("created")) actionType = "created";
            else if (actionText.includes("deleted")) actionType = "deleted";
            else if (
              actionText.includes("breach") ||
              actionText.includes("unknown")
            ) {
              actionType = "breach";
            }
          }
        }

        return {
          id: index + 1,
          type: actionType,
          title:
            actionType === "breach"
              ? "Unauthorized Modification"
              : `File ${actionType.toUpperCase()}`,
          timestamp,
          path: pathName,
          hash: fileHash,
          isBreach: actionType === "breach",
        };
      });

      const newestFirst = formattedList.reverse();
      setEvents(newestFirst);
      setAlertCount(newestFirst.length);
    } catch (error) {
      console.error("Error fetching backend logs:", error);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 2000);
    return () => clearInterval(interval);
  }, [fetchLogs]);

  const dismissEvent = useCallback((id: number) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearAllEvents = useCallback(async () => {
    try {
      await fetch("http://localhost:8000/api/logs", { method: "DELETE" });
      setEvents([]);
      setAlertCount(0);
      showToast("All event logs cleared permanently.");
    } catch {
      showToast("Failed to clear server logs.");
    }
  }, [showToast]);

  const handleScanNow = async () => {
    try {
      showToast("Running baseline integrity scan...");
      const response = await fetch("http://localhost:8000/api/scan", {
        method: "POST",
      });
      const result = await response.json();
      if (result.status === "success") {
        showToast("Integrity baseline snapshot updated!");
      } else {
        showToast("Scan error: " + result.message);
      }
    } catch {
      showToast("Connection error: Ensure Node.js backend is running.");
    }
  };

  return (
    <div className="min-h-screen bg-fim-bg flex">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main className="flex-1 p-6 space-y-6 overflow-x-hidden">
          <StatusBanner onScan={handleScanNow} />
          <MetricsRow alertCount={alertCount} />
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
            <div className="space-y-6 min-w-0">
              <TargetManager onNotify={showToast} />
              <ActivityStream
                events={events}
                onDismiss={dismissEvent}
                onClearAll={clearAllEvents}
              />
            </div>
            <ConfigPanel
              monitoring={monitoring}
              onToggleMonitoring={() => setMonitoring((m) => !m)}
              onUpdateBaseline={handleScanNow}
            />
          </div>
        </main>
      </div>

      <Toast message={toast} />
    </div>
  );
}
