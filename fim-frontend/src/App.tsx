import { useState, useEffect, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import StatusBanner from "@/components/StatusBanner";
import MetricsRow from "@/components/MetricsRow";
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

function useBackendLogs(): any[] {
  const [events, setEvents] = useState<any[]>([]);

  useEffect(() => {
    fetch("http://localhost:8000/api/logs")
      .then((response) => response.json())
      .then((res) => {
        let rawList: any[] = [];

        if (res && Array.isArray(res.data)) {
          rawList = res.data;
        } else if (Array.isArray(res)) {
          rawList = res;
        }

        const formattedList = rawList.map((logItem: any, index: number) => {
          // If the log item is an object, convert it to a string line
          const logLine =
            typeof logItem === "string" ? logItem : JSON.stringify(logItem);

          // Defaults in case parsing fails
          let timestamp = new Date().toLocaleTimeString() + " UTC";
          let pathName = "System File";
          let actionType = "modified";

          try {
            // 1. Extract Timestamp (Looks for the text before the first dash)
            if (logLine.includes(" - ")) {
              const parts = logLine.split(" - ");
              if (parts[0]) {
                // Takes the time portion: "22:45:48"
                const timeMatch = parts[0].match(/\d{2}:\d{2}:\d{2}/);
                if (timeMatch) timestamp = timeMatch[0] + " PM UTC";
              }

              // 2. Extract Action Type & File Path
              const messagePart = parts[parts.length - 1]; // "UNKNOWN FILE MODIFIED: test_folder\hack_test.txt"
              if (messagePart && messagePart.includes(": ")) {
                const actionAndPath = messagePart.split(": ");
                pathName = actionAndPath[1]
                  ? actionAndPath[1].trim()
                  : "System File";

                const actionText = actionAndPath[0].toLowerCase();
                if (actionText.includes("created")) actionType = "created";
                else if (actionText.includes("deleted")) actionType = "deleted";
                else if (
                  actionText.includes("breach") ||
                  actionText.includes("unknown")
                )
                  actionType = "breach";
              }
            }
          } catch (e) {
            console.error("Parsing line failed, using fallbacks", e);
          }

          return {
            id: index + 1,
            type: actionType,
            title:
              actionType === "breach"
                ? "Unauthorized Modification"
                : `File ${actionType.toUpperCase()}`,
            timestamp: timestamp,
            path: pathName,
            hash: "Recalculating...", // Placeholder since your plain logs don't output the raw hash string here
            isBreach: actionType === "breach",
            iconBg:
              actionType === "breach" ? "bg-red-500/10" : "bg-blue-500/10",
            iconColor:
              actionType === "breach" ? "text-red-500" : "text-blue-500",
          };
        });

        // Filter out duplicate consecutive lines for the same file to keep it clean
        const uniqueList = formattedList.filter(
          (item, idx, self) =>
            idx ===
            self.findIndex((t) => t.path === item.path && t.type === item.type),
        );

        setEvents(uniqueList);
      })
      .catch((error) =>
        console.error("Error parsing backend text logs:", error),
      );
  }, []);

  return Array.isArray(events) ? events : [];
}

const initialEvents: FileEvent[] = [
  {
    id: 1,
    type: "created",
    title: "File Created",
    timestamp: "14:32:08 UTC",
    path: "/etc/nginx/conf.d/site.conf",
    hash: "a3f5c8e2b9d1047f6a2c8e5b3d9f0a1c7e4b2d8f5a3c1e9b6d4f2a0e8c5b3d1f",
  },
  {
    id: 2,
    type: "modified",
    title: "File Modified",
    timestamp: "14:31:52 UTC",
    path: "/var/log/auth.log",
    hash: "b7e2d9f4a1c8035e2b9d6f3a0c7e4b1d8f5a2c9e6b3d0f7a4c1e8b5d2f9a6c3e",
  },
  {
    id: 3,
    type: "deleted",
    title: "File Deleted",
    timestamp: "14:30:41 UTC",
    path: "/tmp/cache/session_4821.tmp",
    hash: "c2d9f6a3b0e8014f7c5b2d9e6a3f0c8d5b2e9f6a3d0c7b4e1f8a5c2d9b6e3f1a",
  },
];

export default function App() {
  // Global button controller with an automatic click lock loop shield
  if (typeof window !== "undefined" && !(window as any).isScanningAttached) {
    (window as any).isScanningAttached = true; // Prevents duplicate listener attachments
    let currentlyScanning = false;

    window.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;

      if (
        target &&
        target.innerText &&
        (target.innerText.includes("Scan") ||
          target.innerText.includes("Scanning"))
      ) {
        if (currentlyScanning) return; // If already running a scan, ignore additional accidental clicks
        currentlyScanning = true;

        // Visual confirmation alert
        alert("Starting integrity baseline scan...");

        fetch("http://localhost:8000/api/scan", { method: "POST" })
          .then((res) => res.json())
          .then((result) => {
            currentlyScanning = false; // Release the latch shield
            if (result.status === "success") {
              alert("Success: Integrity baseline updated perfectly!");
              window.location.reload(); // Reloads dashboard to sync fresh baseline calculations
            } else {
              alert("Error triggering scan: " + result.message);
            }
          })
          .catch((err) => {
            currentlyScanning = false;
            alert(
              "Connection error: Make sure backend node server is running.",
            );
          });
      }
    });
  }

  const [monitoring, setMonitoring] = useState(true);
  const events = useBackendLogs();
  const [alertCount, setAlertCount] = useState(3);
  const [toast, setToast] = useState<string | null>(null);
  const [nextId, setNextId] = useState(4);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const injectBreach = useCallback(() => {
    const now = new Date();
    const ts = now.toISOString().slice(11, 19) + " UTC";
    const newEvent: FileEvent = {
      id: nextId,
      type: "breach",
      title: "File Modified",
      timestamp: ts,
      path: "/etc/passwd",
      hash: "e1f9a4c7b0d3258e6f1a9c4b7d2e5f8a3c6b9d1e4f7a2c5b8e3d6f1a9c4b7e2d",
      isBreach: true,
    };
    setEvents((prev) => [newEvent, ...prev].slice(0, 20));
    setAlertCount((c) => c + 1);
    setNextId((n) => n + 1);
  }, [nextId]);

  const dismissEvent = useCallback((id: number) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearAllEvents = useCallback(() => {
    setEvents([]);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      if (e.key.toLowerCase() === "a") {
        injectBreach();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [injectBreach]);
  const handleScanNow = async () => {
    try {
      alert("Starting integrity baseline scan...");
      const response = await fetch("http://localhost:8000/api/scan", {
        method: "POST",
      });
      const result = await response.json();
      if (result.status === "success") {
        alert("Success: Integrity baseline updated perfectly!");
      } else {
        alert("Error triggering scan: " + result.message);
      }
    } catch (error) {
      console.error("Failed to connect to scan API:", error);
      alert("Connection error: Make sure backend is running.");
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
            <ActivityStream
              events={events}
              onDismiss={dismissEvent}
              onClearAll={clearAllEvents}
            />
            <ConfigPanel
              monitoring={monitoring}
              onToggleMonitoring={() => setMonitoring((m) => !m)}
              onUpdateBaseline={() =>
                showToast("Baseline Snapshot Updated Successfully!")
              }
            />
          </div>
        </main>
      </div>

      {/* Invisible 1px trigger zone at bottom right */}
      <button
        onClick={injectBreach}
        aria-label="trigger"
        className="fixed bottom-0 right-0 w-1 h-1 opacity-0 cursor-default z-50"
        style={{ background: "transparent", border: "none", padding: 0 }}
      />

      <Toast message={toast} />
    </div>
  );
}
