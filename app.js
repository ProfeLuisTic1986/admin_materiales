import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  query,
  orderBy,
  deleteDoc,
  doc
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDO5NXqQF7lcBmA5vREi6o-EsQN7vYr6wI",
  authDomain: "materiales-2c561.firebaseapp.com",
  projectId: "materiales-2c561",
  storageBucket: "materiales-2c561.firebasestorage.app",
  messagingSenderId: "18978488844",
  appId: "1:18978488844:web:9c55115b561d9db219a429"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();
const ALLOWED_DELETE_EMAILS = new Set([
  "lmartinez@isb.edu.mx",
  "salejandre@isb.edu.mx"
]);

const rowsEl = document.getElementById("rows");
const tableCountEl = document.getElementById("table-count");
const alertsListEl = document.getElementById("alerts-list");
const statTotalEl = document.getElementById("stat-total");
const statPrimariaEl = document.getElementById("stat-primaria");
const statSecundariaEl = document.getElementById("stat-secundaria");

const filterProfesorEl = document.getElementById("filter-profesor");
const filterEstadoEl = document.getElementById("filter-estado");
const filterTextEl = document.getElementById("filter-text");
const filterResponsableEl = document.getElementById("filter-responsable");
const filterDateEl = document.getElementById("filter-date");
const filterAlertsEl = document.getElementById("filter-alerts");
const filterReportEl = document.getElementById("filter-report");

const alertTemplate = document.getElementById("alert-item");
const rowTemplate = document.getElementById("row-item");
const groupTemplate = document.getElementById("group-item");
const reportTemplate = document.getElementById("report-record");
const authStatusEl = document.getElementById("auth-status");
const btnLoginEl = document.getElementById("btn-login");
const btnLogoutEl = document.getElementById("btn-logout");
const groupSectionEl = document.getElementById("group-section");
const groupRowsEl = document.getElementById("group-rows");
const groupCountEl = document.getElementById("group-count");
const groupTitleEl = document.getElementById("group-title");
const recordsSectionEl = document.getElementById("records-section");
const reportPanelEl = document.getElementById("report-panel");
const reportTitleEl = document.getElementById("report-title");
const reportRowsEl = document.getElementById("report-rows");
const btnPrintSelectedEl = document.getElementById("btn-print-selected");
const responsablesListEl = document.getElementById("responsables-list");
const reportMetaEl = document.getElementById("report-meta");
const reportExtraEl = document.getElementById("report-extra");
const collectSoundEl = document.getElementById("collect-sound");
const summaryCountEl = document.getElementById("summary-count");
const summaryDateEl = document.getElementById("summary-date");
const summaryFiltersEl = document.getElementById("summary-filters");
const summaryTotalEl = document.getElementById("summary-total");
const summaryPrimariaEl = document.getElementById("summary-primaria");
const summarySecundariaEl = document.getElementById("summary-secundaria");

const PROF_LEVELS = {
  "luis alfonso martinez alfaro": "Primaria",
  "saul francisco alejandre cuevas": "Secundaria"
};

let records = [];
let recordsById = new Map();
let currentReport = null;
let currentUserEmail = "";

btnPrintSelectedEl.disabled = true;

const playCollectSound = () => {
  if (!collectSoundEl) return;
  collectSoundEl.currentTime = 0;
  const playPromise = collectSoundEl.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => {});
  }
};

const normalizeText = (value) =>
  (value || "")
    .toString()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

const getNivel = (profesor) => {
  const key = normalizeText(profesor);
  return PROF_LEVELS[key] || "-";
};

const getObservaciones = (registro) => {
  const obs = [];
  if (registro?.observacionesFinales) {
    obs.push(registro.observacionesFinales);
  }
  if (registro?.observaciones) {
    obs.push(registro.observaciones);
  }
  if (registro?.estado?.recibirObservaciones) {
    obs.push(`Recibir: ${registro.estado.recibirObservaciones}`);
  }
  if (registro?.estado?.devolverObservaciones) {
    obs.push(`Devolver: ${registro.estado.devolverObservaciones}`);
  }
  return obs.filter(Boolean).join(" | ");
};

const getAlertText = (registro) => {
  const obs = getObservaciones(registro);
  if (obs) return obs;
  const recibir = registro?.estado?.recibir;
  const devolver = registro?.estado?.devolver;
  const alertParts = [];
  if (recibir === "Incompleto") alertParts.push("Recepcion incompleta");
  if (devolver === "Incompleto") alertParts.push("Devolucion incompleta");
  return alertParts.join(" | ");
};

const formatTimestamp = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value.toDate) {
    return value.toDate().toLocaleDateString("es-MX");
  }
  return "";
};

const formatMateriales = (registro) => {
  const base = registro?.materiales?.base || [];
  const extras = registro?.materiales?.extras || [];
  const all = [...base, ...extras];
  if (!all.length) return "-";
  return all
    .map((item) => `${item.material} (${item.cantidad || 0})`)
    .join(", ");
};

const updateStats = (list) => {
  const counts = list.reduce(
    (acc, item) => {
      const nivel = getNivel(item.profesor);
      if (nivel === "Primaria") acc.primaria += 1;
      if (nivel === "Secundaria") acc.secundaria += 1;
      acc.total += 1;
      return acc;
    },
    { total: 0, primaria: 0, secundaria: 0 }
  );

  statTotalEl.textContent = counts.total;
  statPrimariaEl.textContent = counts.primaria;
  statSecundariaEl.textContent = counts.secundaria;
  return counts;
};

const renderAlerts = (list) => {
  alertsListEl.innerHTML = "";
  const withObs = list.filter((item) => getAlertText(item));
  if (!withObs.length) {
    alertsListEl.innerHTML = "<p class=\"alert-meta\">Sin observaciones recientes.</p>";
    return;
  }

  withObs.slice(0, 6).forEach((item) => {
    const node = alertTemplate.content.cloneNode(true);
    const card = node.querySelector(".alert-card");
    card.dataset.id = item.id;
    node.querySelector(".alert-title").textContent = item.proyecto || "Sin proyecto";
    node.querySelector(".alert-meta").textContent = `${getAlertText(item)} • ${item.grupo || "-"} • ${formatTimestamp(item.createdAt)}`;
    alertsListEl.appendChild(node);
  });
};

const renderTable = (list) => {
  rowsEl.innerHTML = "";
  list.forEach((item) => {
    const row = rowTemplate.content.cloneNode(true);
    const observaciones = getObservaciones(item);
    const rowEl = row.querySelector("tr");
    if (observaciones) rowEl.classList.add("row-alert");

    row.querySelector("td[data-field='fecha']").textContent = item.fecha || formatTimestamp(item.createdAt);
    row.querySelector("td[data-field='profesor']").textContent = item.profesor || "-";
    row.querySelector("td[data-field='nivel']").innerHTML = `<span class=\"badge\">${getNivel(item.profesor)}</span>`;
    row.querySelector("td[data-field='grupo']").textContent = item.grupo || "-";
    row.querySelector("td[data-field='proyecto']").textContent = item.proyecto || "-";
    row.querySelector("td[data-field='responsable']").textContent = item?.responsable?.nombre || item?.responsable?.firma || "-";
    row.querySelector("td[data-field='kit']").textContent = item.kitId || "-";

    const recibir = item?.estado?.recibir || "-";
    const devolver = item?.estado?.devolver || "-";

    row.querySelector("td[data-field='recibir']").innerHTML = `<span class=\"badge ${recibir === "Incompleto" ? "warn" : ""}\">${recibir}</span>`;
    row.querySelector("td[data-field='devolver']").innerHTML = `<span class=\"badge ${devolver === "Incompleto" ? "warn" : ""}\">${devolver}</span>`;

    const obsCell = row.querySelector("td[data-field='observaciones']");
    if (observaciones) {
      obsCell.innerHTML = `<button class="obs-button" data-id="${item.id}">${observaciones}</button>`;
    } else {
      obsCell.textContent = "-";
    }
    row.querySelector("td[data-field='materiales']").textContent = formatMateriales(item);
    const actionsCell = row.querySelector("td[data-field='acciones']");
    if (ALLOWED_DELETE_EMAILS.has(currentUserEmail)) {
      actionsCell.innerHTML = `<button class="btn danger" data-action="delete" data-id="${item.id}">Eliminar</button>`;
    } else {
      actionsCell.textContent = "-";
    }

    rowsEl.appendChild(row);
  });

  tableCountEl.textContent = `${list.length} resultados`;
};

const renderReportRecords = (list) => {
  reportRowsEl.innerHTML = "";
  list.forEach((item) => {
    const row = reportTemplate.content.cloneNode(true);
    row.querySelector("td[data-field='fecha']").textContent = item.fecha || formatTimestamp(item.createdAt);
    row.querySelector("td[data-field='profesor']").textContent = item.profesor || "-";
    row.querySelector("td[data-field='grupo']").textContent = item.grupo || "-";
    row.querySelector("td[data-field='asignatura']").textContent = item.asignatura || "-";
    row.querySelector("td[data-field='proyecto']").textContent = item.proyecto || "-";
    row.querySelector("td[data-field='responsable']").textContent = item?.responsable?.nombre || item?.responsable?.firma || "-";
    row.querySelector("td[data-field='kit']").textContent = item.kitId || "-";
    row.querySelector("td[data-field='mesa']").textContent = item.mesa || "-";
    row.querySelector("td[data-field='recibir']").textContent = item?.estado?.recibir || "-";
    row.querySelector("td[data-field='devolver']").textContent = item?.estado?.devolver || "-";
    row.querySelector("span[data-field='materiales']").textContent = formatMateriales(item);
    row.querySelector("span[data-field='observaciones']").textContent = getObservaciones(item) || "Sin observaciones";
    reportRowsEl.appendChild(row);
  });
};

const openRecordReport = (record) => {
  currentReport = { type: "record", records: [record] };
  reportTitleEl.textContent = `Reporte: ${record.proyecto || "Sin proyecto"}`;
  reportMetaEl.textContent = [record.profesor, record.grupo, record.asignatura].filter(Boolean).join(" • ");
  reportExtraEl.textContent = `Kit: ${record.kitId || "-"} • Mesa: ${record.mesa || "-"} • Fecha: ${record.fecha || formatTimestamp(record.createdAt)}`;
  renderReportRecords([record]);
  reportPanelEl.classList.remove("hidden");
  btnPrintSelectedEl.disabled = false;
};

const openGroupReport = (label, list) => {
  currentReport = { type: "group", label, records: list };
  reportTitleEl.textContent = `Reporte ${label} (${list.length} registros)`;
  reportMetaEl.textContent = `Generado: ${new Date().toLocaleDateString("es-MX")}`;
  reportExtraEl.textContent = list.length ? `Primer registro: ${list[0].fecha || formatTimestamp(list[0].createdAt)}` : "";
  renderReportRecords(list);
  reportPanelEl.classList.remove("hidden");
  btnPrintSelectedEl.disabled = false;
};

const setPrintMode = (mode) => {
  document.body.classList.toggle("print-summary", mode === "summary");
  document.body.classList.toggle("print-selected", mode === "selected");
};

const renderGroups = (list, field) => {
  groupRowsEl.innerHTML = "";
  const label = field === "kitId" ? "kit" : field;
  groupTitleEl.textContent = `Reporte por ${label}`;

  const grouped = list.reduce((acc, item) => {
    const key = item[field] || "Sin dato";
    if (!acc[key]) {
      acc[key] = {
        total: 0,
        proyectos: new Set(),
        responsables: new Set(),
        observaciones: 0
      };
    }
    acc[key].total += 1;
    if (item.proyecto) acc[key].proyectos.add(item.proyecto);
    if (item?.responsable?.nombre) acc[key].responsables.add(item.responsable.nombre);
    if (getObservaciones(item)) acc[key].observaciones += 1;
    return acc;
  }, {});

  Object.entries(grouped).forEach(([key, data]) => {
    const row = groupTemplate.content.cloneNode(true);
    const rowEl = row.querySelector("tr");
    rowEl.dataset.group = key;
    rowEl.dataset.field = field;
    row.querySelector("td[data-field='valor']").textContent = key;
    row.querySelector("td[data-field='total']").textContent = data.total;
    row.querySelector("td[data-field='proyectos']").textContent = data.proyectos.size
      ? Array.from(data.proyectos).join(", ")
      : "-";
    row.querySelector("td[data-field='responsables']").textContent = data.responsables.size
      ? Array.from(data.responsables).join(", ")
      : "-";
    row.querySelector("td[data-field='observaciones']").textContent = data.observaciones;
    groupRowsEl.appendChild(row);
  });

  groupCountEl.textContent = `${Object.keys(grouped).length} grupos`;
};

const applyFilters = () => {
  const profesor = filterProfesorEl.value;
  const estado = filterEstadoEl.value;
  const term = normalizeText(filterTextEl.value);
  const responsable = normalizeText(filterResponsableEl.value);
  const date = filterDateEl.value;
  const alertsOnly = filterAlertsEl.value === "solo";
  const reportBy = filterReportEl.value;

  const filtered = records.filter((item) => {
    if (profesor && normalizeText(item.profesor) !== normalizeText(profesor)) return false;
    if (estado && item?.estado?.recibir !== estado && item?.estado?.devolver !== estado) return false;
    if (date && item.fecha !== date) return false;
    if (alertsOnly && !getObservaciones(item)) return false;

    if (term) {
      const haystack = normalizeText(
        [
          item.grupo,
          item.proyecto,
          item.profesor,
          item.asignatura,
          item.integrantes,
          item.kitId,
          item?.responsable?.nombre,
          formatMateriales(item)
        ].join(" ")
      );
      if (!haystack.includes(term)) return false;
    }

    if (responsable) {
      const responsableName = normalizeText(item?.responsable?.nombre || "");
      if (!responsableName.includes(responsable)) return false;
    }

    return true;
  });

  const counts = updateStats(filtered);
  renderAlerts(filtered);
  summaryTotalEl.textContent = counts.total;
  summaryPrimariaEl.textContent = counts.primaria;
  summarySecundariaEl.textContent = counts.secundaria;
  summaryCountEl.textContent = `${filtered.length} registros`;
  summaryDateEl.textContent = `Generado: ${new Date().toLocaleDateString("es-MX")}`;

  const filters = [];
  if (profesor) filters.push(`Profesor: ${profesor}`);
  if (estado) filters.push(`Estado: ${estado}`);
  if (date) filters.push(`Fecha: ${date}`);
  if (responsable) filters.push(`Responsable: ${filterResponsableEl.value}`);
  if (alertsOnly) filters.push("Solo con observaciones");
  if (reportBy) filters.push(`Reporte por: ${reportBy}`);
  summaryFiltersEl.textContent = filters.length ? filters.join(" | ") : "Sin filtros";

  if (reportBy) {
    groupSectionEl.classList.remove("hidden");
    recordsSectionEl.classList.add("hidden");
    renderGroups(filtered, reportBy);
  } else {
    groupSectionEl.classList.add("hidden");
    recordsSectionEl.classList.remove("hidden");
    renderTable(filtered);
  }
};

const loadData = async () => {
  const q = query(collection(db, "prestamos"), orderBy("createdAt", "desc"));
  const snapshot = await getDocs(q);
  records = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  recordsById = new Map(records.map((item) => [item.id, item]));
  const responsables = Array.from(
    new Set(
      records
        .map((item) => item?.responsable?.nombre)
        .filter(Boolean)
        .map((name) => name.trim())
    )
  ).sort((a, b) => a.localeCompare(b, "es"));
  responsablesListEl.innerHTML = responsables.map((name) => `<option value="${name}"></option>`).join("");
  applyFilters();
};

const bindEvents = () => {
  [filterProfesorEl, filterEstadoEl, filterTextEl, filterResponsableEl, filterDateEl, filterAlertsEl, filterReportEl]
    .forEach((input) => input.addEventListener("input", applyFilters));

  document.getElementById("btn-refresh").addEventListener("click", loadData);
  document.getElementById("btn-print").addEventListener("click", () => {
    setPrintMode("summary");
    window.print();
  });

  btnPrintSelectedEl.addEventListener("click", () => {
    if (!currentReport) return;
    setPrintMode("selected");
    window.print();
  });

  alertsListEl.addEventListener("click", (event) => {
    const card = event.target.closest(".alert-card");
    if (!card) return;
    const record = recordsById.get(card.dataset.id);
    if (record) {
      playCollectSound();
      openRecordReport(record);
    }
  });

  rowsEl.addEventListener("click", (event) => {
    const button = event.target.closest(".obs-button");
    if (button) {
      const record = recordsById.get(button.dataset.id);
      if (record) {
        playCollectSound();
        openRecordReport(record);
      }
      return;
    }

    const deleteButton = event.target.closest("button[data-action='delete']");
    if (!deleteButton) return;
    const id = deleteButton.dataset.id;
    const record = recordsById.get(id);
    if (!record) return;
    if (!ALLOWED_DELETE_EMAILS.has(currentUserEmail)) return;
    const ok = window.confirm(`Eliminar el registro del proyecto "${record.proyecto || "Sin proyecto"}"?`);
    if (!ok) return;
    deleteDoc(doc(db, "prestamos", id))
      .then(loadData)
      .catch(() => {});
  });

  groupRowsEl.addEventListener("click", (event) => {
    const row = event.target.closest("tr");
    if (!row) return;
    const field = row.dataset.field;
    const key = row.dataset.group;
    if (!field || !key) return;
    const groupRecords = records.filter((item) => (item[field] || "Sin dato") === key);
    openGroupReport(`${field}: ${key}`, groupRecords);
  });
};

const setPrintDate = () => {
  const printDateEl = document.getElementById("print-date");
  if (printDateEl) {
    printDateEl.textContent = new Date().toLocaleDateString("es-MX", {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }
};

const setAuthUI = (user) => {
  if (user) {
    authStatusEl.textContent = user.email || "Sesion activa";
    btnLoginEl.classList.add("hidden");
    btnLogoutEl.classList.remove("hidden");
  } else {
    authStatusEl.textContent = "Sin iniciar";
    btnLoginEl.classList.remove("hidden");
    btnLogoutEl.classList.add("hidden");
  }
};

btnLoginEl.addEventListener("click", async () => {
  await signInWithPopup(auth, provider);
});

btnLogoutEl.addEventListener("click", async () => {
  await signOut(auth);
});

onAuthStateChanged(auth, (user) => {
  setAuthUI(user);
  currentUserEmail = user?.email || "";
  if (user) {
    loadData();
  } else {
    records = [];
    applyFilters();
  }
});

bindEvents();
setPrintDate();

window.addEventListener("afterprint", () => {
  setPrintMode("");
});
