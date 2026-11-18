import { useState, useEffect, useCallback } from "react";
import Sidebar, { type NavTab } from "@/components/Sidebar";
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
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [monitoring, setMonitoring] = useState(true);
  const [events, setEvents] = useState<FileEvent[]>([]);
  const [trackedFilesCount, setTrackedFilesCount] = useState(0);
  const [targetCount, setTargetCount] = useState(0);
  const [lastScanTime, setLastScanTime] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [logsRes, statsRes] = await Promise.all([
        fetch("http://localhost:8000/api/logs").then((r) => r.json()),
        fetch("http://localhost:8000/api/stats").then((r) => r.json()),
      ]);

      if (statsRes?.status === "success") {
        setTrackedFilesCount(statsRes.trackedFiles ?? 0);
        setTargetCount(statsRes.targetCount ?? 0);
        setLastScanTime(statsRes.lastScan ?? null);
        if (typeof statsRes.monitoring === "boolean") {
          setMonitoring(statsRes.monitoring);
        }
      }

      const rawList: string[] = Array.isArray(logsRes?.data)
        ? logsRes.data
        : [];

      const formattedList: FileEvent[] = rawList.map((logLine, index) => {
        let timestamp = "";
        let pathName = "System File";
        let actionType: FileEvent["type"] = "modified";
        let fileHash = "SHA-256 Calculated";

        if (logLine.includes(" - ")) {
          const parts = logLine.split(" - ");
          const timeMatch = parts[0]?.match(/\d{2}:\d{2}:\d{2}/);
          if (timeMatch) timestamp = timeMatch[0];

          if (timeMatch) timestamp = timeMatch;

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

      setEvents(formattedList.reverse());
    } catch (error) {
      console.error("Error syncing dashboard data:", error);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 2000);
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  const handleToggleMonitoring = async () => {
    const nextState = !monitoring;
    try {
      const res = await fetch("http://localhost:8000/api/monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextState }),
      });
      const json = await res.json();
      if (json.status === "success") {
        setMonitoring(nextState);
        showToast(nextState ? "Monitoring resumed." : "Monitoring paused.");
      }
    } catch {
      showToast("Failed to update monitoring state.");
    }
  };

  const dismissEvent = useCallback(
    async (id: number) => {
      // Optimistically remove from UI immediately
      setEvents((prev) => prev.filter((e) => e.id !== id));

      try {
        await fetch(`http://localhost:8000/api/logs/${id - 1}`, {
          method: "DELETE",
        });
        await fetchDashboardData();
      } catch {
        showToast("Failed to delete event from server log.");
      }
    },
    [fetchDashboardData, showToast],
  );

  const clearAllEvents = useCallback(async () => {
    try {
      await fetch("http://localhost:8000/api/logs", { method: "DELETE" });
      setEvents([]);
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
        await fetchDashboardData();
        showToast("Integrity baseline snapshot updated!");
      } else {
        showToast("Scan error: " + result.message);
      }
    } catch {
      showToast("Connection error: Ensure Node.js backend is running.");
    }
  };

  const handleExportReport = () => {
    const report = {
      exportedAt: new Date().toISOString(),
      trackedFilesCount,
      targetCount,
      totalEvents: events.length,
      events,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fim-audit-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Audit report downloaded!");
  };

  const searchedEvents = events.filter((e) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      e.path.toLowerCase().includes(q) ||
      e.hash.toLowerCase().includes(q) ||
      e.title.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-fim-bg flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportReport={handleExportReport}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          alertCount={events.length}
          onBellClick={() => setActiveTab("events")}
        />
        <main className="flex-1 p-6 space-y-6 overflow-x-hidden">
          <StatusBanner monitoring={monitoring} />
          <MetricsRow
            events={events}
            trackedFilesCount={trackedFilesCount}
            targetCount={targetCount}
            lastScanTime={lastScanTime}
          />

          {activeTab === "dashboard" && (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
              <div className="space-y-6 min-w-0">
                <TargetManager onNotify={showToast} />
                <ActivityStream
                  events={searchedEvents}
                  onDismiss={dismissEvent}
                  onClearAll={clearAllEvents}
                />
              </div>
              <ConfigPanel
                monitoring={monitoring}
                onToggleMonitoring={handleToggleMonitoring}
                onUpdateBaseline={handleScanNow}
                onNotify={showToast}
              />
            </div>
          )}

          {activeTab === "events" && (
            <ActivityStream
              events={searchedEvents}
              onDismiss={dismissEvent}
              onClearAll={clearAllEvents}
            />
          )}

          {activeTab === "directories" && (
            <TargetManager onNotify={showToast} />
          )}

          {activeTab === "exclusions" && (
            <div className="max-w-xl">
              <ConfigPanel
                monitoring={monitoring}
                onToggleMonitoring={handleToggleMonitoring}
                onUpdateBaseline={handleScanNow}
                onNotify={showToast}
              />
            </div>
          )}
        </main>
      </div>

      <Toast message={toast} />
    </div>
  );
}
