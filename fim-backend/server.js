// // server.js inside your fim-backend folder
// import express from "express";
// import cors from "cors";
// import fs from "fs";

// const app = express();
// const PORT = 8000;

// app.use(cors({ origin: "http://localhost:5173" }));

// app.get("/api/logs", (req, res) => {
//   const fs = require("fs");
//   const path = require("path");
//   const logPath = path.join(__dirname, "monitor.log");

//   if (!fs.existsSync(logPath)) {
//     return res.json({ status: "success", data: [] });
//   }

//   const rawData = fs.readFileSync(logPath, "utf8");
//   // Splits by new line into a clean list of text sentences
//   const lines = rawData.trim().split("\n").filter(Boolean);
//   res.json({ status: "success", data: lines });
// });

// app.listen(PORT, () => {
//   console.log(`Backend server running safely at http://localhost:${PORT}`);
// });
import express from "express";
import fs from "fs";
import path from "path";
import cors from "cors";
import { fileURLToPath } from "url";

const app = express();
const PORT = 8000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json());

app.get("/api/logs", (req, res) => {
  const logPath = path.join(__dirname, "monitor.log");

  if (!fs.existsSync(logPath)) {
    return res.json({ status: "success", data: [] });
  }

  try {
    const rawData = fs.readFileSync(logPath, "utf8");
    // Split the log file into a clean list of text sentences
    const lines = rawData.trim().split("\n").filter(Boolean);
    res.json({ status: "success", data: lines });
  } catch (error) {
    console.error("Error reading log file:", error);
    res.status(500).json({ status: "error", message: "Failed to read logs" });
  }
});
import { exec } from "child_process";

// Pathway to trigger a fresh baseline scan from the UI button
app.post("/api/scan", (req, res) => {
  console.log("Triggering live baseline scan via Python...");

  // This physically runs the command in your system background
  exec("python baseline.py", (error, stdout, stderr) => {
    if (error) {
      console.error(`Error executing baseline: ${error.message}`);
      return res.status(500).json({ status: "error", message: error.message });
    }

    console.log(`Scan output: ${stdout}`);
    res.json({ status: "success", message: "Baseline updated successfully!" });
  });
});

app.listen(PORT, () => {
  console.log(`Backend server running safely at http://localhost:${PORT}`);
});
