// Reads the barcode ALREADY printed on a student's real college ID card
// (via the ZXing scanning library, loaded from a CDN in index.html) and
// matches it against a roster registered on this device. Attendance lives
// in localStorage. No backend -- everything else is plain JS.

const $ = (id) => document.getElementById(id);

let students = loadJSON(STORAGE_STUDENTS, {}); // student_id -> {name}
let attendance = loadJSON(STORAGE_ATTENDANCE, []);
let threshold = 75;

/* ---------------------------------------------------------------- tabs */
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    $("tab-" + btn.dataset.tab).classList.remove("hidden");
    if (btn.dataset.tab === "records") renderRecords();
    if (btn.dataset.tab === "scan") checkRosterWarning();
  });
});

function checkRosterWarning() {
  $("noRosterWarning").classList.toggle("hidden", Object.keys(students).length > 0);
}

/* =========================================================== SCAN TAB */
let mainScanControls = null;
let lastScanned = null;
let lastScannedAt = 0;
const SCAN_COOLDOWN_MS = 4000;

function setScanStatus(kind, title, sub) {
  const box = $("scanStatus");
  box.className = "scan-status scan-status-" + kind;
  box.querySelector(".scan-status-title").textContent = title;
  box.querySelector(".scan-status-sub").textContent = sub || "";
}
function flashScanFrame(kind) {
  const wrap = document.querySelector("#tab-scan .scan-frame-wrap");
  wrap.classList.remove("hit", "miss");
  void wrap.offsetWidth;
  wrap.classList.add(kind === "success" ? "hit" : "miss");
}
function logScan(text, level) {
  const li = document.createElement("li");
  if (level === "warn") li.classList.add("log-warn");
  if (level === "err") li.classList.add("log-err");
  li.innerHTML = `<span>${text}</span><span class="log-time">${new Date().toLocaleTimeString()}</span>`;
  $("scanLogList").prepend(li);
}

$("startBtn").addEventListener("click", async () => {
  mainScanControls = await startCamera("video", "startBtn", handleAttendanceScan);
});

// Map our format names to ZXing's format enum. ZXing is a pure-JS scanner
// (no dependency on a browser/OS barcode component that might not be
// installed/downloaded) so it works reliably across phones and browsers,
// including ones where the native BarcodeDetector API silently detects
// nothing at all.
const ZXING_FORMAT_MAP = {
  qr_code: "QR_CODE",
  code_128: "CODE_128",
  code_39: "CODE_39",
  code_93: "CODE_93",
  ean_13: "EAN_13",
  ean_8: "EAN_8",
  pdf417: "PDF_417",
  data_matrix: "DATA_MATRIX",
  itf: "ITF",
};

function buildZxingHints() {
  const hints = new Map();
  if (window.ZXing) {
    const formats = ID_CARD_BARCODE_FORMATS
      .map((f) => ZXing.BarcodeFormat[ZXING_FORMAT_MAP[f]])
      .filter((f) => f !== undefined);
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, formats);
    hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
  }
  return hints;
}

async function startCamera(videoId, btnId, onDetect) {
  if (!window.isSecureContext) {
    $("secureWarning").classList.remove("hidden");
    return null;
  }
  if (!window.ZXing) {
    setScanStatus(
      "danger",
      "Scanner library didn't load",
      "Check your internet connection, then reload the page and try again."
    );
    return null;
  }

  const codeReader = new ZXing.BrowserMultiFormatReader(buildZxingHints());
  const constraints = {
    video: {
      facingMode: { ideal: "environment" },
      // Ask for a decent-sized frame so there's actual detail left to
      // zoom into -- small barcodes need real pixels, not just a wide shot.
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  };

  try {
    const controls = await codeReader.decodeFromConstraints(constraints, videoId, (result, err) => {
      // ZXing calls this on every frame -- err is a routine "nothing found
      // this frame" (NotFoundException) almost every time. Only a result
      // means something was actually decoded.
      if (result) onDetect(result.getText());
    });
    if (btnId) $(btnId).classList.add("hidden");
    const video = $(videoId);
    if (videoId === "video" && video.srcObject) setupZoom(video.srcObject);
    return controls;
  } catch (err) {
    setScanStatus("danger", "Camera error", "Couldn't access the camera: " + err.message);
    return null;
  }
}

/* -- zoom control, for reading small barcodes tucked on a card -- */
function setupZoom(stream) {
  const track = stream.getVideoTracks()[0];
  const slider = $("zoomSlider");
  const control = $("zoomControl");
  if (!track || !track.getCapabilities) {
    control.classList.add("hidden");
    return;
  }
  const caps = track.getCapabilities();
  if (!caps.zoom) {
    // No native camera zoom exposed -- fall back to CSS zoom (crops +
    // scales the video element). Not as sharp as optical/sensor zoom, but
    // still helps a lot for a small barcode filling only part of the frame.
    slider.min = "1";
    slider.max = "4";
    slider.step = "0.1";
    slider.value = "1";
    control.classList.remove("hidden");
    slider.oninput = () => {
      $("video").style.transform = `scale(${slider.value})`;
    };
    return;
  }
  slider.min = caps.zoom.min;
  slider.max = caps.zoom.max;
  slider.step = caps.zoom.step || 0.1;
  slider.value = track.getSettings().zoom || caps.zoom.min;
  control.classList.remove("hidden");
  slider.oninput = () => {
    track.applyConstraints({ advanced: [{ zoom: Number(slider.value) }] }).catch(() => {});
  };
}

function handleAttendanceScan(rawValue) {
  const id = rawValue.trim();
  const now = Date.now();
  if (id === lastScanned && now - lastScannedAt < SCAN_COOLDOWN_MS) return;
  lastScanned = id;
  lastScannedAt = now;

  const student = students[id];
  if (!student) {
    flashScanFrame("miss");
    setScanStatus("danger", "Unrecognized ID", `"${id}" isn't a registered student. Add them on the Students tab first.`);
    logScan(`Unknown ID: ${id}`, "err");
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
    return;
  }

  const today = todayStr();
  attendance = loadJSON(STORAGE_ATTENDANCE, []);
  const already = attendance.find((r) => r.student_id === id && r.date === today);

  if (already) {
    flashScanFrame("miss");
    setScanStatus("warning", "Already marked", `${student.name} was already marked present today at ${already.time}.`);
    logScan(`${student.name} — already marked (${already.time})`, "warn");
    return;
  }

  const time = timeStr();
  attendance.push({ date: today, time, student_id: id, name: student.name });
  saveJSON(STORAGE_ATTENDANCE, attendance);

  flashScanFrame("success");
  setScanStatus("success", "Marked present ✓", `${student.name} (${id}) at ${time}.`);
  logScan(`${student.name} (${id})`);
  if (navigator.vibrate) navigator.vibrate(80);
}

/* ======================================================= STUDENTS TAB */
function renderRoster() {
  const query = $("rosterSearch").value.trim().toLowerCase();
  const rows = Object.entries(students)
    .filter(([id, s]) => !query || id.toLowerCase().includes(query) || s.name.toLowerCase().includes(query))
    .sort((a, b) => a[1].name.localeCompare(b[1].name));

  $("rosterTableBody").innerHTML = rows.length
    ? rows
        .map(
          ([id, s]) => `
        <tr>
          <td class="mono">${id}</td>
          <td>${s.name}</td>
          <td><button class="btn btn-danger btn-sm" data-remove="${id}">Remove</button></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="3" class="empty-cell">No students registered yet.</td></tr>`;

  $("rosterTableBody").querySelectorAll("[data-remove]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.remove;
      if (!confirm(`Remove ${students[id].name} and their attendance history?`)) return;
      delete students[id];
      saveJSON(STORAGE_STUDENTS, students);
      attendance = attendance.filter((r) => r.student_id !== id);
      saveJSON(STORAGE_ATTENDANCE, attendance);
      renderRoster();
      checkRosterWarning();
    });
  });
}

$("addForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("nameInput").value.trim();
  const id = $("idInput").value.trim();
  const statusEl = $("addStatus");

  if (!name || !id) {
    statusEl.textContent = "Name and student ID are both required.";
    statusEl.className = "load-status error";
    return;
  }
  if (students[id]) {
    statusEl.textContent = `"${id}" is already registered (to ${students[id].name}).`;
    statusEl.className = "load-status error";
    return;
  }

  students[id] = { name };
  saveJSON(STORAGE_STUDENTS, students);
  statusEl.textContent = `Registered ${name}.`;
  statusEl.className = "load-status";
  $("addForm").reset();
  stopRegisterScan();
  renderRoster();
  checkRosterWarning();
});

/* -- camera-assisted "scan the card once to fill in the ID field" -- */
let registerScanControls = null;

$("registerScanBtn").addEventListener("click", async () => {
  if (registerScanControls) {
    stopRegisterScan();
    return;
  }
  $("registerScanFrame").classList.remove("hidden");
  $("registerScanStatus").textContent = "Point the camera at the ID card's barcode…";
  registerScanControls = await startCamera("registerVideo", null, (rawValue) => {
    $("idInput").value = rawValue.trim();
    $("registerScanStatus").textContent = "Captured — you can edit it above if needed.";
    stopRegisterScan();
  });
  if (registerScanControls) {
    $("registerScanBtn").textContent = "Stop scanning";
  } else {
    $("registerScanFrame").classList.add("hidden");
  }
});

function stopRegisterScan() {
  if (registerScanControls) {
    registerScanControls.stop();
    registerScanControls = null;
  }
  $("registerScanFrame").classList.add("hidden");
  $("registerScanBtn").textContent = "📷 Scan ID card to fill this in";
}

$("rosterSearch").addEventListener("input", renderRoster);

/* ========================================================= RECORDS TAB */
$("thresholdInput").addEventListener("input", (e) => {
  threshold = Number(e.target.value) || 0;
  $("thresholdLabel").textContent = threshold;
  renderRecords();
});
$("dateSelect").addEventListener("change", renderRecords);
$("searchBox").addEventListener("input", renderRecords);

function renderRecords() {
  attendance = loadJSON(STORAGE_ATTENDANCE, []);

  const dates = [...new Set(attendance.map((r) => r.date))].sort().reverse();
  const select = $("dateSelect");
  const prevValue = select.value;
  select.innerHTML = dates.map((d) => `<option value="${d}">${d}</option>`).join("");
  if (dates.includes(prevValue)) select.value = prevValue;
  else if (dates.length) select.value = dates[0];

  const selectedDate = select.value;
  const query = $("searchBox").value.trim().toLowerCase();
  const totalDays = dates.length;
  const presentOnDate = new Set(attendance.filter((r) => r.date === selectedDate).map((r) => r.student_id));

  $("statStudents").textContent = Object.keys(students).length;
  $("statDays").textContent = totalDays;
  $("statPresentToday").textContent = `${presentOnDate.size} / ${Object.keys(students).length}`;

  const rows = Object.entries(students)
    .map(([id, s]) => {
      const records = attendance.filter((r) => r.student_id === id);
      const present = records.length;
      const pct = totalDays ? Math.round((present / totalDays) * 1000) / 10 : 0;
      const todays = records.find((r) => r.date === selectedDate);
      return { id, name: s.name, pct, todays };
    })
    .filter((r) => !query || r.id.toLowerCase().includes(query) || r.name.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name));

  $("recordsTableBody").innerHTML = rows.length
    ? rows
        .map(
          (r) => `
        <tr>
          <td class="mono">${r.id}</td>
          <td>${r.name}</td>
          <td>${r.todays ? '<span class="pill pill-yes">Present</span>' : '<span class="pill pill-no">Absent</span>'}</td>
          <td class="mono">${r.todays ? r.todays.time : "—"}</td>
          <td class="${r.pct < threshold ? "pct-low" : ""}">${r.pct}%</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="empty-cell">No students registered yet.</td></tr>`;

  const low = rows.filter((r) => totalDays && r.pct < threshold);
  if (low.length) {
    $("alertBlock").classList.remove("hidden");
    $("alertList").innerHTML = low
      .map((r) => `<li><span class="mono">${r.id}</span> ${r.name} — <strong>${r.pct}%</strong></li>`)
      .join("");
  } else {
    $("alertBlock").classList.add("hidden");
  }
}

$("exportBtn").addEventListener("click", () => {
  attendance = loadJSON(STORAGE_ATTENDANCE, []);
  const header = "date,time,student_id,name\n";
  const body = attendance.map((r) => `${r.date},${r.time},${r.student_id},${r.name}`).join("\n");
  const blob = new Blob([header + body], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "attendance.csv";
  a.click();
  URL.revokeObjectURL(url);
});

$("clearBtn").addEventListener("click", () => {
  if (!confirm("Delete all locally stored attendance records? This can't be undone.")) return;
  attendance = [];
  saveJSON(STORAGE_ATTENDANCE, attendance);
  renderRecords();
});

/* ------------------------------------------------------------------ init */
renderRoster();
renderRecords();
checkRosterWarning();