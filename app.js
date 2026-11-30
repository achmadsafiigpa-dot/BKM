import { db } from "./firebase-config.js";
import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  orderBy,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const COLLECTION_NAME = "records";
const form = document.getElementById("data-form");
const tbody = document.getElementById("records-tbody");
const refreshBtn = document.getElementById("refresh-btn");
const statusBadge = document.getElementById("connection-status");

function setStatus(connected, message) {
  statusBadge.textContent = message;
  statusBadge.className = connected ? "badge badge-success" : "badge badge-warning";
}

async function loadRecords() {
  try {
    const q = query(collection(db, COLLECTION_NAME), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    setStatus(true, "Firebase Terhubung");

    if (snapshot.empty) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-state">Belum ada catatan tersimpan.</td></tr>`;
      return;
    }

    tbody.innerHTML = "";
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const dateStr = data.createdAt?.toDate
        ? data.createdAt.toDate().toLocaleString("id-ID")
        : "-";

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${escapeHtml(data.docNumber || "-")}</strong></td>
        <td>${escapeHtml(data.category || "-")}</td>
        <td>${escapeHtml(data.notes || "-")}</td>
        <td>${dateStr}</td>
        <td><button type="button" class="btn-danger" data-id="${docSnap.id}">Hapus</button></td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("Gagal memuat data:", err);
    setStatus(false, "Periksa firebase-config.js");
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const docNumber = document.getElementById("doc-number").value.trim();
  const category = document.getElementById("category").value;
  const notes = document.getElementById("notes").value.trim();

  try {
    await addDoc(collection(db, COLLECTION_NAME), {
      docNumber,
      category,
      notes,
      createdAt: serverTimestamp()
    });
    form.reset();
    await loadRecords();
  } catch (err) {
    alert("Gagal menyimpan data. Pastikan konfigurasi Firebase sudah benar.");
    console.error(err);
  }
});

tbody.addEventListener("click", async (e) => {
  if (e.target.matches(".btn-danger")) {
    const id = e.target.getAttribute("data-id");
    if (confirm("Hapus catatan ini?")) {
      try {
        await deleteDoc(doc(db, COLLECTION_NAME, id));
        await loadRecords();
      } catch (err) {
        console.error("Gagal menghapus:", err);
      }
    }
  }
});

refreshBtn.addEventListener("click", loadRecords);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

loadRecords();
