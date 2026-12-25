const DEFAULT_STATE = {
  income: 0,
  expenses: 0,
  categories: {
    Food: 0,
    Transport: 0,
    Bills: 0,
    Shopping: 0
  },
  transactions: []
};

const ICONS = {
  Food: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v7a3 3 0 0 0 6 0V3"></path><line x1="7" y1="3" x2="7" y2="21"></line><path d="M18 3v18"></path><path d="M18 3c-2.5 0-4 2.5-4 6h4"></path></svg>`,
  Transport: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"></path><circle cx="7.5" cy="17.5" r="1.5"></circle><circle cx="16.5" cy="17.5" r="1.5"></circle></svg>`,
  Bills: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
  Shopping: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>`,
  Income: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2.5"></circle></svg>`
};

const cloneDefaultState = () => JSON.parse(JSON.stringify(DEFAULT_STATE));

let state =
  JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") ||
  cloneDefaultState();
let activeCategory = "All";
let balanceHidden = false;
let showAllTransactions = false;
let selectedTxType = "expense";
let pendingDeleteTxId = null;

const formatPeso = (num) => {
  const sign = num < 0 ? "-" : "";
  return (
    sign +
    "₱" +
    Math.abs(Number(num)).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })
  );
};

const escapeHtml = (str) =>
  String(str).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));

function getEntryTimestamp(entry) {
  if (!entry || typeof entry !== "object") return null;
  if (typeof entry.createdAt === "number" && Number.isFinite(entry.createdAt)) {
    return entry.createdAt;
  }
  if (typeof entry.createdAt === "string" && entry.createdAt.trim()) {
    const parsedCreated = Date.parse(entry.createdAt);
    if (!Number.isNaN(parsedCreated)) return parsedCreated;
  }
  const numId = Number(entry.id);
  if (Number.isFinite(numId) && numId >= 1000000000000 && numId <= 4102444800000) {
    return numId;
  }
  if (typeof entry.date === "string" && entry.date !== "Just now") {
    const parsedDate = Date.parse(entry.date);
    if (!Number.isNaN(parsedDate)) return parsedDate;
  }
  return null;
}

function formatRelativeDate(entry) {
  const ts = getEntryTimestamp(entry);
  if (!ts) return (entry && entry.date) || "Just now";

  const nowMs = Date.now();
  const diffMs = Math.max(0, nowMs - ts);
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) {
    return diffMins === 1 ? "1 min ago" : `${diffMins} mins ago`;
  }

  const now = new Date(nowMs);
  const txDate = new Date(ts);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTxDay = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate());
  const dayDiff = Math.round((startOfToday - startOfTxDay) / 86400000);

  const timeStr = txDate.toLocaleTimeString("en-PH", {
    hour: "numeric",
    minute: "2-digit"
  });
  const shortDate = txDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric"
  });

  if (dayDiff < 0) return `${shortDate}, ${timeStr}`;

  if (dayDiff === 0) {
    const diffHrs = Math.floor(diffMins / 60);
    return diffHrs === 1 ? "1 hr ago" : `${diffHrs} hrs ago`;
  }

  if (dayDiff === 1) {
    return `Yesterday, ${timeStr}`;
  }

  if (dayDiff < 7) {
    return `${dayDiff} days ago, ${shortDate}`;
  }

  if (txDate.getFullYear() === now.getFullYear()) {
    return `${shortDate}, ${timeStr}`;
  }

  return txDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function saveState() {
  localStorage.setItem("mt_dashboard_state", JSON.stringify(state));
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 2400);
}

function loadGreeting() {
  const user = JSON.parse(localStorage.getItem("mt_current_user") || "null");
  const userNameEl = document.getElementById("userName");
  if (user && user.name && user.name !== "Google User") {
    userNameEl.textContent = user.name;
  } else if (user && user.email) {
    const prefix = user.email.split("@")[0];
    userNameEl.textContent = prefix.charAt(0).toUpperCase() + prefix.slice(1);
  } else {
    userNameEl.textContent = "User";
  }
}

function updateSummaryAndChart() {
  const balance = state.income - state.expenses;
  document.getElementById("totalBalance").textContent = balanceHidden
    ? "₱ ••••••"
    : formatPeso(balance);
  document.getElementById("totalIncome").textContent = formatPeso(state.income);
  document.getElementById("totalExpenses").textContent = formatPeso(state.expenses);
  document.getElementById("spendingTotalLabel").textContent = `${formatPeso(state.expenses)} total`;
  document.getElementById("donutSpentAmount").textContent = formatPeso(state.expenses);

  const food = state.categories.Food || 0;
  const transport = state.categories.Transport || 0;
  const bills = (state.categories.Bills || 0) + (state.categories.Shopping || 0);
  const totalCat = food + transport + bills || 1;

  const pctBills = bills / totalCat;
  const pctTransport = transport / totalCat;
  const pctFood = food / totalCat;

  document.getElementById("legendFood").textContent =
    `${Math.round(pctFood * 100)}% • ${formatPeso(food)}`;
  document.getElementById("legendTransport").textContent =
    `${Math.round(pctTransport * 100)}% • ${formatPeso(transport)}`;
  document.getElementById("legendBills").textContent =
    `${Math.round(pctBills * 100)}% • ${formatPeso(bills)}`;

  // SVG Donut Ring Math (r = 52 -> circumference = 326.73)
  const r = 52;
  const C = 2 * Math.PI * r;
  const gap = 3.5;

  function setSegment(id, fraction, startFraction) {
    const el = document.getElementById(id);
    const len = Math.max(0, fraction * C - gap);
    el.style.strokeDasharray = `${len} ${C - len}`;
    el.style.strokeDashoffset = `${C * (0.25 - startFraction)}`;
  }

  setSegment("segBills", pctBills, 0);
  setSegment("segTransport", pctTransport, pctBills);
  setSegment("segFood", pctFood, pctBills + pctTransport);
}

// Delete Transaction Modal & Logic
const deleteTxModal = document.getElementById("deleteTxModal");
const deleteTxSummary = document.getElementById("deleteTxSummary");

function closeDeleteTxModal() {
  pendingDeleteTxId = null;
  if (deleteTxModal) deleteTxModal.classList.add("hidden");
}

function openDeleteTxModal(txId) {
  const tx = state.transactions.find((item) => String(item.id) === String(txId));
  if (!tx) return;

  pendingDeleteTxId = tx.id;

  if (!deleteTxModal || !deleteTxSummary) {
    executeDeleteTransaction(tx.id);
    return;
  }

  const sign = tx.type === "income" ? "+" : "-";
  const color = tx.type === "income" ? "#169c53" : "#d93848";
  deleteTxSummary.innerHTML = `Remove <strong>${escapeHtml(tx.title)}</strong> (<strong style="color: ${color};">${sign}${formatPeso(tx.amount)}</strong>)? Your balance and charts will update automatically.`;
  deleteTxModal.classList.remove("hidden");
}

function executeDeleteTransaction(txId) {
  const idx = state.transactions.findIndex((tx) => String(tx.id) === String(txId));
  if (idx === -1) return;

  const tx = state.transactions[idx];
  const amt = Number(tx.amount) || 0;

  if (tx.type === "income") {
    state.income = Math.max(0, Number((state.income - amt).toFixed(2)));
  } else {
    state.expenses = Math.max(0, Number((state.expenses - amt).toFixed(2)));
    if (tx.category && typeof state.categories[tx.category] === "number") {
      state.categories[tx.category] = Math.max(
        0,
        Number((state.categories[tx.category] - amt).toFixed(2))
      );
    }
  }

  state.transactions.splice(idx, 1);
  saveState();
  updateSummaryAndChart();
  renderTransactions();
  closeDeleteTxModal();
  showToast("Transaction deleted.");
  window.MTNotifications?.updateBellBadge();
}

document.getElementById("closeDeleteTxBtn")?.addEventListener("click", closeDeleteTxModal);
document.getElementById("cancelDeleteTxBtn")?.addEventListener("click", closeDeleteTxModal);
document.getElementById("confirmDeleteTxBtn")?.addEventListener("click", () => {
  if (pendingDeleteTxId !== null) {
    executeDeleteTransaction(pendingDeleteTxId);
  }
});

deleteTxModal?.addEventListener("click", (e) => {
  if (e.target === deleteTxModal) closeDeleteTxModal();
});

function renderTransactions() {
  const list = document.getElementById("transactionList");
  const filtered = state.transactions.filter((tx) => {
    if (activeCategory === "All") return true;
    return tx.category === activeCategory;
  });

  const visible = showAllTransactions ? filtered : filtered.slice(0, 4);

  if (visible.length === 0) {
    list.innerHTML =
      activeCategory === "All"
        ? `<li class="empty-state">No transactions yet. Tap + to add your first record.</li>`
        : `<li class="empty-state">No transactions in ${activeCategory} yet.</li>`;
    return;
  }

  list.innerHTML = visible
    .map((tx) => {
      const isIncome = tx.type === "income";
      const iconClass = isIncome ? "income" : tx.category.toLowerCase();
      const iconSvg = ICONS[isIncome ? "Income" : tx.category] || ICONS.Food;
      const amountPrefix = isIncome ? "+" : "-";

      return `
        <li class="tx-item">
          <div class="tx-left">
            <span class="tx-icon ${iconClass}" aria-hidden="true">${iconSvg}</span>
            <div class="tx-details">
              <p class="tx-title">${escapeHtml(tx.title)}</p>
              <p class="tx-date">${escapeHtml(formatRelativeDate(tx))}</p>
            </div>
          </div>
          <div class="tx-right">
            <span class="tx-amount ${isIncome ? "positive" : ""}">
              ${amountPrefix}${formatPeso(tx.amount)}
            </span>
            <button
              type="button"
              class="tx-delete-btn"
              data-id="${escapeHtml(tx.id)}"
              aria-label="Delete ${escapeHtml(tx.title)}"
              title="Delete transaction"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                <path d="M10 11v6"></path>
                <path d="M14 11v6"></path>
              </svg>
            </button>
          </div>
        </li>
      `;
    })
    .join("");

  list.querySelectorAll(".tx-delete-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      openDeleteTxModal(btn.dataset.id);
    });
  });
}

// Balance Eye Toggle
document.getElementById("toggleBalanceBtn").addEventListener("click", () => {
  balanceHidden = !balanceHidden;
  document.getElementById("balanceEyeOpen").classList.toggle("hidden", balanceHidden);
  document.getElementById("balanceEyeClosed").classList.toggle("hidden", !balanceHidden);
  updateSummaryAndChart();
});

// Category Filter Chips
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    activeCategory = chip.dataset.category;
    renderTransactions();
  });
});

// See All Toggle
document.getElementById("seeAllBtn").addEventListener("click", (e) => {
  showAllTransactions = !showAllTransactions;
  e.currentTarget.textContent = showAllTransactions ? "Show Less" : "See All";
  renderTransactions();
});

// Quick Add Modal Controls
const addModal = document.getElementById("addModal");
const txForm = document.getElementById("txForm");
const txCategory = document.getElementById("txCategory");

function resetTxModal() {
  txForm.reset();
  selectedTxType = "expense";
  document.querySelectorAll(".type-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.type === "expense");
  });
  txCategory.classList.remove("hidden");
}

document.getElementById("openAddModalBtn").addEventListener("click", () => {
  addModal.classList.remove("hidden");
});

document.getElementById("closeModalBtn").addEventListener("click", () => {
  addModal.classList.add("hidden");
  resetTxModal();
});

addModal.addEventListener("click", (e) => {
  if (e.target === addModal) {
    addModal.classList.add("hidden");
    resetTxModal();
  }
});

document.querySelectorAll(".type-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".type-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedTxType = btn.dataset.type;
    txCategory.classList.toggle("hidden", selectedTxType === "income");
  });
});

txForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = document.getElementById("txTitle").value.trim();
  const amount = parseFloat(document.getElementById("txAmount").value);
  const category = selectedTxType === "income" ? "Income" : txCategory.value;

  if (!title || isNaN(amount) || amount <= 0) return;

  if (selectedTxType === "income") {
    state.income += amount;
  } else {
    state.expenses += amount;
    state.categories[category] = (state.categories[category] || 0) + amount;
  }

  const now = Date.now();
  state.transactions.unshift({
    id: now,
    createdAt: now,
    title,
    date: new Date(now).toISOString(),
    amount,
    type: selectedTxType,
    category
  });

  saveState();
  updateSummaryAndChart();
  renderTransactions();
  resetTxModal();
  addModal.classList.add("hidden");
  showToast("Transaction added!");
  window.MTNotifications?.checkBudgetAlerts(showToast);
});

// Notifications Modal & Email Trigger
const notifModal = document.getElementById("notifModal");
const notifList = document.getElementById("notifList");
const sendEmailSummaryBtn = document.getElementById("sendEmailSummaryBtn");

function renderNotifModal() {
  const alerts = window.MTNotifications ? window.MTNotifications.getActiveAlerts() : [];
  if (!alerts.length) {
    notifList.innerHTML = `<li class="empty-state">You're all caught up! Set category limits in Wallet to get 85% budget alert emails.</li>`;
    return;
  }

  notifList.innerHTML = alerts
    .map(
      (a) => `
        <li style="padding: 12px 14px; border-radius: 14px; background: ${a.level === "over" ? "#fff1f2" : "#fff7ed"}; border: 1px solid ${a.level === "over" ? "#fecdd3" : "#fed7aa"};">
          <strong style="display: block; font-size: 0.86rem; color: ${a.level === "over" ? "#be123c" : "#c2410c"};">${a.title}</strong>
          <span style="display: block; font-size: 0.78rem; color: #475569; margin-top: 3px;">${a.body}</span>
        </li>
      `
    )
    .join("");
}

document.getElementById("notifBtn").addEventListener("click", () => {
  renderNotifModal();
  notifModal.classList.remove("hidden");
  window.MTNotifications?.markAlertsSeen();
});

document.getElementById("closeNotifBtn").addEventListener("click", () => {
  notifModal.classList.add("hidden");
});

notifModal.addEventListener("click", (e) => {
  if (e.target === notifModal) notifModal.classList.add("hidden");
});

sendEmailSummaryBtn.addEventListener("click", async () => {
  const originalText = sendEmailSummaryBtn.textContent;
  sendEmailSummaryBtn.disabled = true;
  sendEmailSummaryBtn.textContent = "Sending...";

  const result = await window.MTNotifications.sendSummaryEmail();
  sendEmailSummaryBtn.disabled = false;
  sendEmailSummaryBtn.textContent = originalText;

  if (result.ok) {
    notifModal.classList.add("hidden");
    showToast(`Summary emailed to ${result.email}!`);
  } else {
    showToast(result.reason);
  }
});

document.getElementById("avatarBtn").addEventListener("click", () => {
  window.location.href = "profile.html";
});

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.nav;
    if (target === "analytics") {
      window.location.href = "analytics.html";
    } else if (target === "wallet") {
      window.location.href = "wallet.html";
    } else if (target === "profile") {
      window.location.href = "profile.html";
    }
  });
});

// Keep data synced when returning from Analytics, Wallet, or Profile via Back
window.addEventListener("pageshow", () => {
  state =
    JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") ||
    cloneDefaultState();
  loadGreeting();
  updateSummaryAndChart();
  renderTransactions();
  window.MTNotifications?.updateBellBadge();
});

setInterval(renderTransactions, 60000);

loadGreeting();
updateSummaryAndChart();
renderTransactions();
window.MTNotifications?.updateBellBadge();
