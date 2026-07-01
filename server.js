const path = require("path");
const os = require("os");
const { spawn, execFile } = require("child_process");
const express = require("express");
const multer = require("multer");
const { Bonjour } = require("bonjour-service");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const IS_VERCEL = Boolean(process.env.VERCEL);
const LOCAL_PRINTER_RUNTIME_ERROR =
  "Printer discovery and printing must run on a computer in the same local network as the printer. Vercel runs this app in the cloud, so it cannot access your LAN printers or local CUPS/lp setup.";
const ALLOWED_PRINT_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/tiff",
]);
const ALLOWED_PRINT_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".tif", ".tiff"]);
let printQueue = Promise.resolve();
let queuedJobs = 0;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (ALLOWED_PRINT_MIME_TYPES.has(file.mimetype) || ALLOWED_PRINT_EXTENSIONS.has(extension)) {
      cb(null, true);
      return;
    }
    cb(new Error("Only PDF and image files are supported."));
  },
});

app.use(express.static(PUBLIC_DIR));
app.use(express.json());

app.get("/print", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/network", (_req, res) => {
  res.json({
    port: PORT,
    localUrl: `http://localhost:${PORT}`,
    lanUrls: getLanUrls(PORT),
    remoteAccessNote:
      "LAN URLs work only for devices on the same local network. Remote users need a VPN or tunnel to reach this app.",
  });
});

app.get("/api/printers", async (_req, res) => {
  try {
    if (IS_VERCEL) {
      res.status(400).json({ error: LOCAL_PRINTER_RUNTIME_ERROR, printers: [] });
      return;
    }

    const printers = await listPrinters();
    res.json({ printers });
  } catch (error) {
    res.status(500).json({ error: error.message || "Unable to list printers." });
  }
});

app.post("/api/print", upload.single("file"), async (req, res) => {
  const uploadedFile = req.file;

  try {
    if (IS_VERCEL) {
      res.status(400).json({ error: LOCAL_PRINTER_RUNTIME_ERROR });
      return;
    }

    const printerId = String(req.body.printerId || "");

    if (!uploadedFile) {
      res.status(400).json({ error: "Upload a PDF or image file before printing." });
      return;
    }

    if (!printerId) {
      res.status(400).json({ error: "Select a printer before printing." });
      return;
    }

    const printers = await listPrinters();
    const printer = printers.find((item) => item.id === printerId);

    if (!printer) {
      res.status(404).json({ error: "Selected printer is not available." });
      return;
    }

    if (printer.source !== "cups") {
      res.status(400).json({
        error:
          "This printer was discovered on the network but is not installed locally. Add it to macOS/Linux printers first, then try again.",
      });
      return;
    }

    const queuePosition = queuedJobs + 1;
    const job = await enqueuePrintJob(() => printPdf(printer.name, uploadedFile.buffer));
    res.json({ success: true, job: { ...job, queuePosition }, printer });
  } catch (error) {
    res.status(500).json({ error: error.message || "Print job failed." });
  }
});

app.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message || "Request failed." });
});

async function listPrinters() {
  const [cupsPrinters, bonjourPrinters] = await Promise.all([listCupsPrinters(), listBonjourPrinters()]);
  const byId = new Map();

  for (const printer of [...cupsPrinters, ...bonjourPrinters]) {
    byId.set(printer.id, printer);
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function listCupsPrinters() {
  return new Promise((resolve) => {
    execFile("lpstat", ["-v"], { timeout: 3000 }, (error, stdout) => {
      if (error) {
        resolve([]);
        return;
      }

      const printers = stdout
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const match = line.match(/^device for ([^:]+):\s*(.+)$/);
          if (!match) return null;

          const [, name, uri] = match;
          return {
            id: `cups:${name}`,
            name,
            uri,
            host: parseHostFromUri(uri),
            source: "cups",
            printable: true,
          };
        })
        .filter(Boolean);

      resolve(printers);
    });
  });
}

function listBonjourPrinters() {
  return new Promise((resolve) => {
    const bonjour = new Bonjour();
    const found = [];
    const browser = bonjour.find({ type: "ipp" }, (service) => {
      const host = service.referer?.address || service.host || service.addresses?.[0] || "";
      const name = service.name || service.fqdn || host;

      if (!name) return;

      found.push({
        id: `bonjour:${service.fqdn || name}`,
        name,
        uri: service.fqdn || "",
        host,
        source: "bonjour",
        printable: false,
      });
    });

    setTimeout(() => {
      browser.stop();
      bonjour.destroy();
      resolve(found);
    }, 1800);
  });
}

function printPdf(printerName, pdfBuffer) {
  return new Promise((resolve, reject) => {
    const child = spawn("lp", ["-d", printerName, "-"], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || `lp exited with status ${code}.`));
        return;
      }

      resolve({
        status: "submitted",
        message: stdout.trim() || "Print job submitted.",
      });
    });

    child.stdin.end(pdfBuffer);
  });
}

function enqueuePrintJob(task) {
  queuedJobs += 1;

  const queuedTask = printQueue.then(task, task);
  printQueue = queuedTask
    .catch(() => {})
    .finally(() => {
      queuedJobs = Math.max(0, queuedJobs - 1);
    });

  return queuedTask;
}

function parseHostFromUri(uri) {
  try {
    if (uri.includes("://")) {
      return new URL(uri).hostname;
    }
  } catch (_error) {
    return "";
  }

  return "";
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Network printer app running at http://localhost:${PORT}`);

  for (const url of getLanUrls(PORT)) {
    console.log(`LAN access: ${url}`);
  }
});

function getLanUrls(port) {
  return getLanAddresses().map((address) => `http://${address}:${port}`);
}

function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const entries of Object.values(interfaces)) {
    for (const entry of entries || []) {
      if (entry.family === "IPv4" && !entry.internal) {
        addresses.push(entry.address);
      }
    }
  }

  return addresses;
}
