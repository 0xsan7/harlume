import { analyze, formatReport, maxBytes } from "./redirects.ts";

const file = document.querySelector<HTMLInputElement>("#capture")!;
const choose = document.querySelector<HTMLButtonElement>("#choose")!;
const drop = document.querySelector<HTMLElement>("#drop")!;
const example = document.querySelector<HTMLSelectElement>("#example")!;
const status = document.querySelector<HTMLElement>("#status")!;
const reportPanel = document.querySelector<HTMLElement>("#report")!;
const empty = document.querySelector<HTMLElement>("#empty")!;
const emptyTitle = document.querySelector<HTMLElement>("#empty-title")!;
const emptyHint = document.querySelector<HTMLElement>("#empty-hint")!;
const result = document.querySelector<HTMLElement>("#result")!;
const finding = document.querySelector<HTMLElement>("#finding")!;
const counts = document.querySelector<HTMLElement>("#counts")!;
const evidence = document.querySelector<HTMLElement>("#evidence")!;
const exampleSource = document.querySelector<HTMLElement>("#example-source")!;
const observations = document.querySelector<HTMLOListElement>("#observations")!;
const observationLabels = document.querySelector<HTMLElement>("#observation-labels")!;
const noObservations = document.querySelector<HTMLElement>("#no-observations")!;
const share = document.querySelector<HTMLDetailsElement>("#share")!;
const preview = document.querySelector<HTMLElement>("#preview")!;
const copy = document.querySelector<HTMLButtonElement>("#copy")!;
const saveText = document.querySelector<HTMLButtonElement>("#save-text")!;
const exportStatus = document.querySelector<HTMLElement>("#export-status")!;
const reset = document.querySelector<HTMLButtonElement>("#reset")!;
let selection = 0;

const theme = document.querySelector<HTMLButtonElement>("#theme")!;
const themeLabel = theme.querySelector<HTMLElement>(".sr-only")!;
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
let manuallySetTheme = false;
function setTheme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  themeLabel.textContent = dark ? "Light mode" : "Dark mode";
}
setTheme(systemTheme.matches);
theme.hidden = false;
theme.addEventListener("click", () => {
  manuallySetTheme = true;
  setTheme(document.documentElement.dataset.theme !== "dark");
});
systemTheme.addEventListener("change", event => {
  if (!manuallySetTheme) setTheme(event.matches);
});
if (location.protocol === "https:" || location.protocol === "http:")
  document.querySelector<HTMLElement>("#offline-download")!.hidden = false;

function announce(message: string, error = false) {
  status.textContent = message;
  status.dataset.state = error ? "error" : "";
}

function setProcessing(processing: boolean) {
  emptyTitle.textContent = processing ? "Reading capture" : "No capture loaded";
  emptyHint.hidden = processing;
  reportPanel.setAttribute("aria-busy", String(processing));
}

function clearReport() {
  file.value = "";
  share.open = false;
  preview.textContent = "";
  finding.textContent = "";
  counts.textContent = "";
  evidence.textContent = "";
  observations.replaceChildren();
  result.hidden = true;
  empty.hidden = false;
  copy.disabled = true;
  saveText.disabled = true;
  exportStatus.textContent = "";
  setProcessing(false);
}

function showReport(input: string, synthetic: boolean) {
  const report = analyze(input);
  const { steps } = report;
  const count = steps.length;
  const candidates = steps.filter(step => step.evidence === "matched").length;

  finding.textContent = report.repeatedInstructionSequence
    ? "Repeated instructions along inferred follow-ups"
    : report.repeatedPair ? "Repeated circular redirect instructions" : "No repeated instruction pattern identified";
  counts.textContent = `${count} recorded redirect ${count === 1 ? "response" : "responses"} · ${candidates} candidate follow-${candidates === 1 ? "up" : "ups"}`;
  exampleSource.hidden = !synthetic;
  evidence.textContent = report.incomplete ? "Some follow-up evidence is incomplete." : "";
  evidence.hidden = !report.incomplete;
  evidence.toggleAttribute("data-incomplete", report.incomplete);

  for (const [index, step] of steps.entries()) {
    const row = document.createElement("li");
    row.className = "observation";
    row.id = `redirect-${index + 1}`;
    row.tabIndex = -1;
    const route = document.createElement("span");
    route.className = "route";
    const number = document.createElement("span");
    number.className = "row-id";
    number.textContent = `#${index + 1} `;
    const target = step.to ? `O${step.to.origin}/R${step.to.route}` : "unknown";
    const httpCode = document.createElement("span");
    httpCode.className = "http-code";
    httpCode.textContent = `HTTP ${step.status}`;
    route.append(number, `O${step.from.origin}/R${step.from.route} · `, httpCode, ` → ${target}`);
    const outcome = step.nextStep === undefined ? document.createElement("span") : document.createElement("a");
    outcome.className = "outcome";
    outcome.toggleAttribute("data-uncertain", step.evidence !== "matched" || step.nextStatus === 0);
    if (outcome instanceof HTMLAnchorElement) {
      const targetId = `redirect-${step.nextStep}`;
      outcome.href = `#${targetId}`;
      outcome.textContent = `Candidate follow-up #${step.nextStep}`;
      outcome.addEventListener("click", event => {
        event.preventDefault();
        document.getElementById(targetId)?.focus();
      });
    } else if (step.nextStatus === 0) outcome.textContent = "Candidate status unavailable";
    else if (step.nextStatus !== undefined) outcome.textContent = `Candidate follow-up HTTP ${step.nextStatus}`;
    else outcome.textContent = step.evidence === "missing" ? "No candidate follow-up" : step.evidence;
    row.append(route, outcome);
    observations.append(row);
  }

  noObservations.hidden = count !== 0;
  observationLabels.hidden = count === 0;
  preview.textContent = formatReport(report);
  empty.hidden = true;
  result.hidden = false;
  copy.disabled = false;
  saveText.disabled = false;
  announce(synthetic ? "Synthetic report ready. Review the preview before copying." : "Report ready. Review the preview before copying.");
}

async function inspect(capture?: File, demo?: string) {
  const current = ++selection;
  clearReport();
  reset.disabled = false;
  if (!capture && !demo) {
    announce("Drop one HAR file at a time, or choose a file.", true);
    return;
  }
  if (capture?.size === 0) {
    announce("This file is empty. Choose a HAR 1.2 capture.", true);
    return;
  }
  if (capture && capture.size > maxBytes) {
    announce("This capture exceeds the 8 MiB limit. Export a shorter recording.", true);
    return;
  }
  setProcessing(true);
  announce(capture ? "Reading locally…" : "Loading the synthetic capture…");
  try {
    let input: string;
    try {
      if (capture) input = await capture.text();
      else {
        const template = document.querySelector<HTMLTemplateElement>("#demo-captures")!;
        const examples: Record<string, string> = JSON.parse(template.content.textContent ?? "");
        input = demo && Object.hasOwn(examples, demo) ? examples[demo] : "";
      }
    } catch {
      if (current === selection) announce("Could not read the capture. Try opening it again.", true);
      return;
    }
    if (current !== selection) return;
    showReport(input, !capture);
  } catch {
    if (current === selection) announce("Cannot analyze this file. Choose a supported HAR 1.2 capture and check the size limits.", true);
  } finally {
    if (current === selection) setProcessing(false);
  }
}

choose.addEventListener("click", () => file.click());
file.addEventListener("change", () => void inspect(file.files?.[0]));
document.querySelector("#demo")!.addEventListener("click", () => void inspect(undefined, example.value));
reset.addEventListener("click", () => {
  selection++;
  clearReport();
  choose.focus();
  reset.disabled = true;
  announce("Choose a capture to begin.");
});
window.addEventListener("dragover", event => {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
});
window.addEventListener("drop", event => {
  event.preventDefault();
  drop.removeAttribute("data-dragging");
});
drop.addEventListener("dragover", event => {
  event.stopPropagation();
  event.preventDefault();
  if (event.dataTransfer?.types.includes("Files")) {
    event.dataTransfer.dropEffect = "copy";
    drop.setAttribute("data-dragging", "");
  }
});
drop.addEventListener("dragleave", event => {
  if (!(event.relatedTarget instanceof Node) || !drop.contains(event.relatedTarget)) drop.removeAttribute("data-dragging");
});
drop.addEventListener("drop", event => {
  event.preventDefault();
  if (event.dataTransfer?.types.includes("Files")) {
    void inspect(event.dataTransfer.files.length === 1 ? event.dataTransfer.files[0] : undefined);
  }
});

copy.addEventListener("click", async () => {
  const current = selection;
  try {
    await navigator.clipboard.writeText(preview.textContent ?? "");
    if (current === selection) exportStatus.textContent = "Report copied.";
  } catch {
    if (current !== selection) return;
    share.open = true;
    preview.focus();
    const range = document.createRange();
    range.selectNodeContents(preview);
    const selected = window.getSelection();
    if (selected) {
      selected.removeAllRanges();
      selected.addRange(range);
      exportStatus.textContent = "Report selected. Use your browser’s Copy command.";
    } else exportStatus.textContent = "Use the shareable text preview to select and copy the report.";
  }
});

saveText.addEventListener("click", () => {
  const text = preview.textContent;
  if (!text) return;
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "harlume-report.txt";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  exportStatus.textContent = "Report download requested.";
});

document.querySelector("#hero-demo")!.addEventListener("click", async () => {
  example.value = "success";
  await inspect(undefined, example.value);
  document.querySelector<HTMLElement>("#report-label")!.focus();
});
// Draw the bundled still once without opening a resource URL.
if (typeof createImageBitmap === "function") {
  const poster = document.querySelector<HTMLCanvasElement>("#silk-poster")!;
  const encoded = document.querySelector<HTMLTemplateElement>("#poster-bytes")!.content.textContent!;
  const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  void createImageBitmap(new Blob([bytes], { type: "image/webp" })).then(bitmap => {
    poster.getContext("2d")?.drawImage(bitmap, 0, 0);
    bitmap.close();
  }).catch(() => { /* The solid violet background remains readable. */ });
}
