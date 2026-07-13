// Shared helpers, plain JS, no frameworks.

const STORAGE_STUDENTS = "scanin_students";     // student_id -> {name}
const STORAGE_ATTENDANCE = "scanin_attendance"; // [{date,time,student_id,name}]

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function timeStr() {
  return new Date().toTimeString().slice(0, 8);
}

// Barcode formats commonly found on ID cards, plus QR just in case.
// BarcodeDetector supports all of these natively.
const ID_CARD_BARCODE_FORMATS = [
  "qr_code",
  "code_128",
  "code_39",
  "code_93",
  "ean_13",
  "ean_8",
  "pdf417",
  "data_matrix",
  "itf",
];
