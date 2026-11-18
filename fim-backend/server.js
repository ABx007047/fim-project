import express from "express";
import fs from "fs";
import path from "path";
import cors from "cors";
import { fileURLToPath } from "url";
import { exec } from "child_process";

const app = express();
const PORT = 8000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TARGETS_PATH = path.join(__dirname, "targets.json");
const EXCLUSIONS_PATH = path.join(__dirname, "exclusions.json");
const STATE_PATH = path.join(__dirname, "monitor_state.json");
const LOG_PATH = path.join(__dirname, "monitor.log");
const BASELINE_PATH = path.join(__dirname, "baseline.json");

app.use(cors());
app.use(express.json());

function readTargets() {
  if (!fs.existsSync(TARGETS_PATH)) {
    const defaultList = [path.resolve(__dirname, "test_folder")];
    fs.writeFileSync(TARGETS_PATH, JSON.stringify(defaultList, null, 4));
    return defaultList;
  }
  try {
    const data = JSON.parse(fs.readFileSync(TARGETS_PATH, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeTargets(list) {
  fs.writeFileSync(TARGETS_PATH, JSON.stringify(list, null, 4));
}

function readExclusions() {
  if (!fs.existsSync(EXCLUSIONS_PATH)) {
    const defaultExclusions = [".tmp", ".log", ".swp", "~$"];
    fs.writeFileSync(
      EXCLUSIONS_PATH,
      JSON.stringify(defaultExclusions, null, 4),
    );
    return defaultExclusions;
  }
  try {
    const data = JSON.parse(fs.readFileSync(EXCLUSIONS_PATH, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeExclusions(list) {
  fs.writeFileSync(EXCLUSIONS_PATH, JSON.stringify(list, null, 4));
}

function readMonitorState() {
  if (!fs.existsSync(STATE_PATH)) {
    const initial = { active: true };
    fs.writeFileSync(STATE_PATH, JSON.stringify(initial, null, 4));
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  } catch {
    return { active: true };
  }
}

// 1. Logs endpoints
app.get("/api/logs", (req, res) => {
  if (!fs.existsSync(LOG_PATH)) {
    return res.json({ status: "success", data: [] });
  }
  try {
    const rawData = fs.readFileSync(LOG_PATH, "utf8");
    const lines = rawData.trim().split("\n").filter(Boolean);
    res.json({ status: "success", data: lines });
  } catch {
    res.status(500).json({ status: "error", message: "Failed to read logs" });
  }
});

app.delete("/api/logs", (req, res) => {
  try {
    fs.writeFileSync(LOG_PATH, "", "utf8");
    res.json({ status: "success", message: "Logs cleared permanently." });
  } catch {
    res.status(500).json({ status: "error", message: "Failed to clear logs." });
  }
});
// Delete a single log line by its original 0-based line index in monitor.log
app.delete("/api/logs/:lineIndex", (req, res) => {
  const lineIndex = parseInt(req.params.lineIndex, 10);
  if (isNaN(lineIndex) || lineIndex < 0) {
    return res
      .status(400)
      .json({ status: "error", message: "Invalid log index." });
  }

  if (!fs.existsSync(LOG_PATH)) {
    return res.json({ status: "success", message: "Log file empty." });
  }

  try {
    const rawData = fs.readFileSync(LOG_PATH, "utf8");
    const lines = rawData.trim().split("\n").filter(Boolean);

    if (lineIndex >= lines.length) {
      return res
        .status(404)
        .json({ status: "error", message: "Log entry not found." });
    }

    lines.splice(lineIndex, 1);
    const updatedContent = lines.length > 0 ? lines.join("\n") + "\n" : "";
    fs.writeFileSync(LOG_PATH, updatedContent, "utf8");

    res.json({ status: "success", message: "Event removed permanently." });
  } catch (error) {
    console.error("Error deleting single log entry:", error);
    res
      .status(500)
      .json({ status: "error", message: "Failed to remove event." });
  }
});

// 2. Real System Stats
app.get("/api/stats", (req, res) => {
  let trackedFiles = 0;
  let lastScan = null;

  if (fs.existsSync(BASELINE_PATH)) {
    try {
      const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
      trackedFiles = Object.keys(baseline).length;
      const stats = fs.statSync(BASELINE_PATH);
      lastScan = stats.mtime.toISOString();
    } catch {
      trackedFiles = 0;
    }
  }

  res.json({
    status: "success",
    trackedFiles,
    targetCount: readTargets().length,
    lastScan,
    monitoring: readMonitorState().active,
  });
});

// 3. Toggle Active / Paused Monitoring State
app.post("/api/monitoring", (req, res) => {
  const active = Boolean(req.body?.active);
  fs.writeFileSync(STATE_PATH, JSON.stringify({ active }, null, 4));
  res.json({ status: "success", active });
});

// 4. Trigger Baseline Scan
app.post("/api/scan", (req, res) => {
  exec("python baseline.py", { cwd: __dirname }, (error) => {
    if (error) {
      return res.status(500).json({ status: "error", message: error.message });
    }
    res.json({ status: "success", message: "Baseline updated successfully!" });
  });
});

// 5. Monitored Targets
app.get("/api/targets", (req, res) => {
  const targets = readTargets().map((t) => ({
    path: t,
    exists: fs.existsSync(t),
    type: fs.existsSync(t) && fs.lstatSync(t).isDirectory() ? "folder" : "file",
  }));
  res.json({ status: "success", data: targets });
});

app.post("/api/pick-path", (req, res) => {
  const mode = req.body?.mode === "file" ? "file" : "folder";
  exec(`python pick_path.py ${mode}`, { cwd: __dirname }, (error, stdout) => {
    if (error) {
      return res.status(500).json({ status: "error", message: error.message });
    }
    const selectedPath = stdout.trim();
    if (!selectedPath) {
      return res.json({ status: "cancelled", path: "" });
    }
    res.json({ status: "success", path: selectedPath });
  });
});

app.post("/api/targets", (req, res) => {
  const rawPath = req.body?.path?.trim();
  if (!rawPath) {
    return res
      .status(400)
      .json({ status: "error", message: "Path cannot be empty." });
  }

  const resolvedPath = path.resolve(rawPath);
  if (!fs.existsSync(resolvedPath)) {
    return res.status(400).json({
      status: "error",
      message:
        "Path does not exist on this system. Check spelling and try again.",
    });
  }

  const targets = readTargets();
  const alreadyExists = targets.some(
    (t) => path.resolve(t).toLowerCase() === resolvedPath.toLowerCase(),
  );

  if (alreadyExists) {
    return res
      .status(400)
      .json({ status: "error", message: "Already being tracked." });
  }

  targets.push(resolvedPath);
  writeTargets(targets);

  exec("python baseline.py", { cwd: __dirname }, () => {
    res.json({
      status: "success",
      message: "Target added!",
      path: resolvedPath,
    });
  });
});

app.delete("/api/targets", (req, res) => {
  const targetToRemove = req.body?.path;
  if (!targetToRemove) {
    return res
      .status(400)
      .json({ status: "error", message: "Target path required." });
  }
  const resolvedRemove = path.resolve(targetToRemove).toLowerCase();
  const updated = readTargets().filter(
    (t) => path.resolve(t).toLowerCase() !== resolvedRemove,
  );
  writeTargets(updated);

  exec("python baseline.py", { cwd: __dirname }, () => {
    res.json({ status: "success", message: "Target removed." });
  });
});

// 6. Exclusion Rules Endpoints
app.get("/api/exclusions", (req, res) => {
  res.json({ status: "success", data: readExclusions() });
});

app.post("/api/exclusions", (req, res) => {
  const rule = req.body?.rule?.trim();
  if (!rule) {
    return res
      .status(400)
      .json({ status: "error", message: "Rule cannot be empty." });
  }
  const list = readExclusions();
  if (!list.includes(rule)) {
    list.push(rule);
    writeExclusions(list);
  }
  res.json({ status: "success", data: list });
});

app.delete("/api/exclusions", (req, res) => {
  const rule = req.body?.rule;
  const updated = readExclusions().filter((r) => r !== rule);
  writeExclusions(updated);
  res.json({ status: "success", data: updated });
});

app.listen(PORT, () => {
  console.log(`Backend server running safely at http://localhost:${PORT}`);
});
