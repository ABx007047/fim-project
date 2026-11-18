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

app.use(cors());
app.use(express.json());

// Helper: Ensure targets.json exists with default test_folder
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

// 1. Read monitor.log
app.get("/api/logs", (req, res) => {
  const logPath = path.join(__dirname, "monitor.log");

  if (!fs.existsSync(logPath)) {
    return res.json({ status: "success", data: [] });
  }

  try {
    const rawData = fs.readFileSync(logPath, "utf8");
    const lines = rawData.trim().split("\n").filter(Boolean);
    res.json({ status: "success", data: lines });
  } catch (error) {
    console.error("Error reading log file:", error);
    res.status(500).json({ status: "error", message: "Failed to read logs" });
  }
});

// 2. Trigger baseline scan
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

// 3. Get all active monitored targets
app.get("/api/targets", (req, res) => {
  const targets = readTargets().map((t) => ({
    path: t,
    exists: fs.existsSync(t),
    type: fs.existsSync(t) && fs.lstatSync(t).isDirectory() ? "folder" : "file",
  }));
  res.json({ status: "success", data: targets });
});

// 4. Open native Windows File/Folder Explorer dialog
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

// 5. Add a new file or folder path and update baseline immediately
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

  // Immediately update baseline.json so monitor.py picks it up automatically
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

// 6. Remove a watched file or folder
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
