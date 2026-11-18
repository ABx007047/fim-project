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

app.get("/api/logs", (req, res) => {
  if (!fs.existsSync(LOG_PATH)) {
    return res.json({ status: "success", data: [] });
  }

  try {
    const rawData = fs.readFileSync(LOG_PATH, "utf8");
    const lines = rawData.trim().split("\n").filter(Boolean);
    res.json({ status: "success", data: lines });
  } catch (error) {
    console.error("Error reading log file:", error);
    res.status(500).json({ status: "error", message: "Failed to read logs" });
  }
});

app.delete("/api/logs", (req, res) => {
  try {
    fs.writeFileSync(LOG_PATH, "", "utf8");
    res.json({ status: "success", message: "Logs cleared permanently." });
  } catch (error) {
    res.status(500).json({ status: "error", message: "Failed to clear logs." });
  }
});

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
  });
});

app.post("/api/scan", (req, res) => {
  console.log("Triggering live baseline scan via Python...");
  exec("python baseline.py", { cwd: __dirname }, (error, stdout) => {
    if (error) {
      console.error(`Error executing baseline: ${error.message}`);
      return res.status(500).json({ status: "error", message: error.message });
    }
    console.log(`Scan output: ${stdout}`);
    res.json({ status: "success", message: "Baseline updated successfully!" });
  });
});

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
        "Path does not exist on this system. Check the spelling and try again.",
    });
  }

  const targets = readTargets();
  const alreadyExists = targets.some(
    (t) => path.resolve(t).toLowerCase() === resolvedPath.toLowerCase(),
  );

  if (alreadyExists) {
    return res
      .status(400)
      .json({
        status: "error",
        message: "This file or folder is already being tracked.",
      });
  }

  targets.push(resolvedPath);
  writeTargets(targets);

  exec("python baseline.py", { cwd: __dirname }, (error) => {
    if (error) {
      console.error("Baseline update warning:", error);
    }
    res.json({
      status: "success",
      message: "Target added and baseline updated!",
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
    res.json({ status: "success", message: "Target removed from monitoring." });
  });
});

app.listen(PORT, () => {
  console.log(`Backend server running safely at http://localhost:${PORT}`);
});
