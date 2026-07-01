const homePage = document.querySelector("#homePage");
const printPage = document.querySelector("#printPage");
const routeLinks = document.querySelectorAll("[data-route]");
const refreshButton = document.querySelector("#refreshPrinters");
const scanAgainButton = document.querySelector("#scanAgainButton");
const toUploadButton = document.querySelector("#toUploadButton");
const toPrintButton = document.querySelector("#toPrintButton");
const backToPrintersButton = document.querySelector("#backToPrintersButton");
const backToUploadButton = document.querySelector("#backToUploadButton");
const printerSelect = document.querySelector("#printerSelect");
const printerCards = document.querySelector("#printerCards");
const printForm = document.querySelector("#printForm");
const printButton = document.querySelector("#printButton");
const statusBox = document.querySelector("#status");
const dockState = document.querySelector("#dockState");
const pdfFile = document.querySelector("#pdfFile");
const fileName = document.querySelector("#fileName");
const scanner = document.querySelector("#scanner");
const selectedPrinterSummary = document.querySelector("#selectedPrinterSummary");
const printSummary = document.querySelector("#printSummary");
const stepPanels = Array.from(document.querySelectorAll("[data-step-panel]"));
const stepIndicators = Array.from(document.querySelectorAll("[data-step-indicator]"));

let printers = [];
let selectedPrinter = null;
let currentStep = "scan";

for (const link of routeLinks) {
  link.addEventListener("click", (event) => {
    const url = new URL(link.href);

    if (url.origin !== window.location.origin) return;

    event.preventDefault();
    navigate(url.pathname);
  });
}

window.addEventListener("popstate", () => {
  renderRoute(window.location.pathname);
});

refreshButton.addEventListener("click", loadPrinters);
scanAgainButton.addEventListener("click", loadPrinters);
toUploadButton.addEventListener("click", () => {
  if (!selectedPrinter) {
    setStatus("Select a printer first.", "error");
    return;
  }

  selectedPrinterSummary.textContent = `Selected printer: ${selectedPrinter.name}`;
  showStep("upload");
  setStatus("Choose a PDF or image to print.");
});
backToPrintersButton.addEventListener("click", () => showStep("select"));
backToUploadButton.addEventListener("click", () => showStep("upload"));
toPrintButton.addEventListener("click", () => {
  const file = pdfFile.files?.[0];

  if (!file) {
    setStatus("Upload a PDF or image before continuing.", "error");
    return;
  }

  printSummary.textContent = `${file.name} will print on ${selectedPrinter.name}.`;
  showStep("print");
  setStatus("Ready to print.");
});
printForm.addEventListener("submit", submitPrintJob);
pdfFile.addEventListener("change", () => {
  const file = pdfFile.files?.[0];
  fileName.textContent = file ? file.name : "Choose PDF or image";
  toPrintButton.disabled = !file;
  if (file && selectedPrinter) {
    printSummary.textContent = `${file.name} will print on ${selectedPrinter.name}.`;
  }
});

renderRoute(window.location.pathname);
resetWizard();

function navigate(path) {
  window.history.pushState({}, "", path);
  renderRoute(path);
}

function renderRoute(path) {
  const isPrintPage = path === "/print";
  homePage.hidden = isPrintPage;
  printPage.hidden = !isPrintPage;
}

async function loadPrinters() {
  setStatus("Scanning for printers...");
  setScanning(true);
  dockState.textContent = "Scanning";
  refreshButton.disabled = true;
  scanAgainButton.disabled = true;

  try {
    const response = await fetch("/api/printers");
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || "Unable to load printers.");
    }

    printers = payload.printers || [];
    selectedPrinter = null;
    printerSelect.value = "";
    renderPrinters();
    showStep("select");
    setStatus(
      printers.length
        ? `Found ${printers.length} printer${printers.length === 1 ? "" : "s"}. Select one to continue.`
        : "No printers found. Try scanning again.",
    );
  } catch (error) {
    setStatus(error.message, "error");
    dockState.textContent = "Error";
  } finally {
    refreshButton.disabled = false;
    scanAgainButton.disabled = false;
    setScanning(false);
  }
}

async function submitPrintJob(event) {
  event.preventDefault();

  printButton.disabled = true;
  setStatus("Sending file to printer...");

  try {
    const response = await fetch("/api/print", {
      method: "POST",
      body: new FormData(printForm),
    });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || "Print job failed.");
    }

    setStatus(payload.job?.message || "Print job submitted.", "success");
    resetWizardAfterPrint();
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    printButton.disabled = false;
  }
}

function renderPrinters() {
  printerCards.innerHTML = "";
  dockState.textContent = printers.length ? "Ready" : "Empty";

  if (!printers.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No installed or discoverable printers are available.";
    printerCards.append(empty);
    toUploadButton.disabled = true;
    return;
  }

  for (const printer of printers) {
    const card = document.createElement("article");
    card.className = "card";
    card.dataset.printerId = printer.id;
    card.tabIndex = printer.printable ? 0 : -1;
    card.setAttribute("role", "button");
    card.setAttribute("aria-disabled", String(!printer.printable));
    card.addEventListener("click", () => selectPrinter(printer.id));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectPrinter(printer.id);
      }
    });

    const title = document.createElement("strong");
    title.textContent = printer.name;

    const host = document.createElement("span");
    host.textContent = printer.host || printer.uri || "No address available";

    const source = document.createElement("span");
    source.textContent = printer.source === "cups" ? "Installed printer" : "Network discovery";

    const badge = document.createElement("div");
    badge.className = "badge";
    badge.textContent = printer.printable ? "Ready to print" : "Add locally to print";

    card.append(title, host, source, badge);
    printerCards.append(card);
  }

  toUploadButton.disabled = true;
}

function resetWizard() {
  printers = [];
  selectedPrinter = null;
  printerSelect.value = "";
  printerCards.innerHTML = "";
  dockState.textContent = "Idle";
  fileName.textContent = "Choose PDF or image";
  toUploadButton.disabled = true;
  toPrintButton.disabled = true;
  showStep("scan");
}

function resetWizardAfterPrint() {
  printForm.reset();
  selectedPrinter = null;
  printerSelect.value = "";
  fileName.textContent = "Choose PDF or image";
  toUploadButton.disabled = true;
  toPrintButton.disabled = true;

  for (const card of printerCards.querySelectorAll(".card")) {
    card.classList.remove("is-selected");
  }

  showStep("scan");
}

function selectPrinter(printerId) {
  const printer = printers.find((item) => item.id === printerId);

  if (!printer?.printable) return;

  selectedPrinter = printer;
  printerSelect.value = printerId;
  toUploadButton.disabled = false;

  for (const card of printerCards.querySelectorAll(".card")) {
    card.classList.toggle("is-selected", card.dataset.printerId === printerId);
  }

  setStatus(`${printer.name} selected. Continue to upload a file.`);
}

function showStep(stepName) {
  currentStep = stepName;

  for (const panel of stepPanels) {
    panel.hidden = panel.dataset.stepPanel !== stepName;
  }

  const currentIndex = stepIndicators.findIndex((indicator) => indicator.dataset.stepIndicator === stepName);

  for (const [index, indicator] of stepIndicators.entries()) {
    indicator.classList.toggle("is-active", index === currentIndex);
    indicator.classList.toggle("is-complete", index < currentIndex);
  }
}

function setStatus(message, type = "") {
  statusBox.className = `status ${type}`.trim();
  statusBox.textContent = message;
}

function setScanning(isScanning) {
  scanner.classList.toggle("is-scanning", isScanning);
}
