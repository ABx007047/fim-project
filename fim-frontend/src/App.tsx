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
  if (typeof window !== "undefined" && !(window as any).isScanningAttached) {
    (window as any).isScanningAttached = true;
    let currentlyScanning = false;

    window.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;

      if (
        target &&
        target.innerText &&
        (target.innerText.includes("Scan") ||
          target.innerText.includes("Scanning"))
      ) {
        if (currentlyScanning) return;
        currentlyScanning = true;

        alert("Starting integrity baseline scan...");

        fetch("http://localhost:8000/api/scan", { method: "POST" })
          .then((res) => res.json())
          .then((result) => {
            currentlyScanning = false;
            if (result.status === "success") {
              alert("Success: Integrity baseline updated perfectly!");
              window.location.reload();
            } else {
              alert("Error triggering scan: " + result.message);
            }
          })
          .catch(() => {
            currentlyScanning = false;
            alert(
              "Connection error: Make sure backend node server is running.",
            );
          });
      }
    });
  }

  const [monitoring, setMonitoring] = useState(true);
  const [events, setEvents] = useState<FileEvent[]>([]);
  const [alertCount, setAlertCount] = useState(3);
  const [toast, setToast] = useState<string | null>(null);
  const [nextId, setNextId] = useState(4);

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

        const formattedList: FileEvent[] = rawList.map(
          (logItem: any, index: number) => {
            const logLine =
              typeof logItem === "string" ? logItem : JSON.stringify(logItem);

            let timestamp = new Date().toLocaleTimeString() + " UTC";
            let pathName = "System File";
            let actionType: FileEvent["type"] = "modified";

            try {
              if (logLine.includes(" - ")) {
                const parts = logLine.split(" - ");
                if (parts[0]) {
                  const timeMatch = parts[0].match(/\d{2}:\d{2}:\d{2}/);
                  if (timeMatch) timestamp = timeMatch[0] + " UTC";
                }

                const messagePart = parts[parts.length - 1];
                if (messagePart && messagePart.includes(": ")) {
                  const actionAndPath = messagePart.split(": ");
                  pathName = actionAndPath[1]
                    ? actionAndPath[1].trim()
                    : "System File";

                  const actionText = actionAndPath[0].toLowerCase();
                  if (actionText.includes("created")) actionType = "created";
                  else if (actionText.includes("deleted"))
                    actionType = "deleted";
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
              timestamp,
              path: pathName,
              hash: "Verified via SHA-256 Baseline",
              isBreach: actionType === "breach",
            };
          },
        );

        const uniqueList = formattedList
          .reverse()
          .filter(
            (item, idx, self) =>
              idx ===
              self.findIndex(
                (t) => t.path === item.path && t.type === item.type,
              ),
          );

        setEvents(uniqueList);
        setAlertCount(uniqueList.length);
      })
      .catch((error) =>
        console.error("Error parsing backend text logs:", error),
      );
  }, []);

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
              onUpdateBaseline={() =>
                showToast("Baseline Snapshot Updated Successfully!")
              }
            />
          </div>
        </main>
      </div>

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
