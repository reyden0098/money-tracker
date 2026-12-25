const DEFAULT_DASHBOARD_STATE = {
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

const ACCOUNT_ICONS = {
  Bank: {
    badgeClass: "badge-bank",
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="21" x2="21" y2="21"></line><line x1="3" y1="10" x2="21" y2="10"></line><polygon points="12 3 2 10 22 10 12 3"></polygon><line x1="6" y1="10" x2="6" y2="21"></line><line x1="10" y1="10" x2="10" y2="21"></line><line x1="14" y1="10" x2="14" y2="21"></line><line x1="18" y1="10" x2="18" y2="21"></line></svg>`
  },
  "E-Wallet": {
    badgeClass: "badge-ewallet",
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="3"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>`
  },
  Cash: {
    badgeClass: "badge-cash",
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2.5"></circle><path d="M6 12h.01M18 12h.01"></path></svg>`
  },
  Savings: {
    badgeClass: "badge-savings",
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>`
  }
};

const CATEGORY_META = {
  Food: {
    iconClass: "food",
    fillClass: "fill-food",
    svg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v7a3 3 0 0 0 6 0V3"></path><line x1="7" y1="3" x2="7" y2="21"></line><path d="M18 3v18"></path><path d="M18 3c-2.5 0-4 2.5-4 6h4"></path></svg>`
  },
  Transport: {
    iconClass: "transport",
    fillClass: "fill-transport",
    svg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"></path><circle cx="7.5" cy="17.5" r="1.5"></circle><circle cx="16.5" cy="17.5" r="1.5"></circle></svg>`
  },
  Bills: {
    iconClass: "bills",
    fillClass: "fill-bills",
    svg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`
  },
  Shopping: {
    iconClass: "shopping",
    fillClass: "fill-shopping",
    svg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>`
  }
};

const cloneDefaultDashboardState = () =>
  JSON.parse(JSON.stringify(DEFAULT_DASHBOARD_STATE));

let state =
  JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") ||
  cloneDefaultDashboardState();
let walletState = null;
let balanceHidden = false;
let selectedTxType = "expense";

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

function createInitialWalletState(netBalance) {
  return {
    lastSyncedBalance: netBalance,
    accounts: [
      { id: "acc_cash", name: "Cash on Hand", type: "Cash", balance: netBalance }
    ],
    budgets: {
      Food: 0,
      Transport: 0,
      Bills: 0,
      Shopping: 0
    },
    transfers: []
  };
}

function saveAll() {
  localStorage.setItem("mt_dashboard_state", JSON.stringify(state));
  localStorage.setItem("mt_wallet_state", JSON.stringify(walletState));
}

function syncStates() {
  state =
    JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") ||
    cloneDefaultDashboardState();
  const netBalance = state.income - state.expenses;
  const storedWallet = JSON.parse(localStorage.getItem("mt_wallet_state") || "null");

  if (!storedWallet) {
    walletState = createInitialWalletState(netBalance);
    saveAll();
    return;
  }

  walletState = storedWallet;
  if (typeof walletState.lastSyncedBalance === "number" && walletState.lastSyncedBalance !== netBalance) {
    const diff = netBalance - walletState.lastSyncedBalance;
    if (walletState.accounts.length > 0) {
      walletState.accounts[0].balance += diff;
    }
    walletState.lastSyncedBalance = netBalance;
    saveAll();
  }
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 2300);
}

function populateWalletSelects() {
  const optionsHtml = walletState.accounts
    .map(
      (acc) =>
        `<option value="${acc.id}">${escapeHtml(acc.name)} (${formatPeso(acc.balance)})</option>`
    )
    .join("");

  const txWallet = document.getElementById("txWallet");
  const fromWallet = document.getElementById("fromWallet");
  const toWallet = document.getElementById("toWallet");

  txWallet.innerHTML = optionsHtml;
  fromWallet.innerHTML = optionsHtml;
  toWallet.innerHTML = optionsHtml;

  if (walletState.accounts.length > 1) {
    fromWallet.selectedIndex = 0;
    toWallet.selectedIndex = 1;
  }
}

function renderHeroAndAccounts() {
  const totalFunds = walletState.accounts.reduce((sum, acc) => sum + acc.balance, 0);
  const count = walletState.accounts.length;

  document.getElementById("totalWalletBalance").textContent = balanceHidden
    ? "₱ ••••••"
    : formatPeso(totalFunds);

  document.getElementById("activeWalletsCount").textContent =
    count === 1 ? "1 Account" : `${count} Accounts`;

  const totalBudget = Object.values(walletState.budgets).reduce((s, v) => s + Number(v || 0), 0);
  const totalSpent = Object.keys(CATEGORY_META).reduce(
    (s, cat) => s + (state.categories[cat] || 0),
    0
  );
  const remaining = totalBudget - totalSpent;

  const budgetTitleEl = document.getElementById("budgetRemainingTitle");
  const budgetValEl = document.getElementById("budgetRemainingValue");
  const budgetIconEl = document.getElementById("budgetPillIcon");

  if (remaining >= 0) {
    budgetTitleEl.textContent = "Budget Left";
    budgetValEl.textContent = balanceHidden ? "₱ ••••" : formatPeso(remaining);
    budgetValEl.className = "summary-value income-text";
    budgetIconEl.className = "summary-icon income-icon";
  } else {
    budgetTitleEl.textContent = "Over Budget";
    budgetValEl.textContent = balanceHidden ? "₱ ••••" : formatPeso(Math.abs(remaining));
    budgetValEl.className = "summary-value expense-text";
    budgetIconEl.className = "summary-icon expense-icon";
  }

  const positiveSum = walletState.accounts.reduce(
    (s, acc) => s + Math.max(0, acc.balance),
    0
  );

  document.getElementById("walletAccountsList").innerHTML = walletState.accounts
    .map((acc) => {
      const iconMeta = ACCOUNT_ICONS[acc.type] || ACCOUNT_ICONS["E-Wallet"];
      const share =
        positiveSum > 0 && acc.balance > 0
          ? `${Math.round((acc.balance / positiveSum) * 100)}% of funds`
          : "0% of funds";

      return `
        <li class="account-item">
          <div class="account-left">
            <span class="account-badge ${iconMeta.badgeClass}" aria-hidden="true">${iconMeta.svg}</span>
            <div>
              <p class="account-name">${escapeHtml(acc.name)}</p>
              <p class="account-meta">${escapeHtml(acc.type)} • ${share}</p>
            </div>
          </div>
          <strong class="account-balance">
            ${balanceHidden ? "₱ ••••••" : formatPeso(acc.balance)}
          </strong>
        </li>
      `;
    })
    .join("");
}

function renderBudgets() {
  const categories = Object.keys(CATEGORY_META);
  const totalBudget = categories.reduce((s, c) => s + (walletState.budgets[c] || 0), 0);
  const totalSpent = categories.reduce((s, c) => s + (state.categories[c] || 0), 0);
  const overallPct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;

  const savedSettings = JSON.parse(localStorage.getItem("mt_settings") || "null");
  const budgetAlertsEnabled = savedSettings ? savedSettings.budgetAlerts !== false : true;

  document.getElementById("budgetOverviewText").textContent =
    `${formatPeso(totalSpent)} of ${formatPeso(totalBudget)} used`;
  document.getElementById("budgetOverviewPct").textContent = `${overallPct}%`;
  document.getElementById("budgetOverviewFill").style.width =
    `${Math.min(100, Math.max(0, overallPct))}%`;

  document.getElementById("budgetCategoryList").innerHTML = categories
    .map((cat) => {
      const meta = CATEGORY_META[cat];
      const spent = state.categories[cat] || 0;
      const limit = walletState.budgets[cat] || 0;
      const pct = limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
      const barWidth = Math.min(100, Math.max(0, pct));

      let statusClass = "ok";
      let statusLabel = `${formatPeso(Math.max(0, limit - spent))} left`;
      let fillClass = meta.fillClass;

      if (spent > limit) {
        statusClass = "over";
        statusLabel = `Over by ${formatPeso(spent - limit)}`;
        fillClass = "fill-over";
      } else if (budgetAlertsEnabled && pct >= 85) {
        statusClass = "warn";
      }

      return `
        <div class="budget-row">
          <div class="budget-row-top">
            <div class="budget-cat-left">
              <span class="tx-icon ${meta.iconClass}" aria-hidden="true">${meta.svg}</span>
              <div>
                <p class="budget-cat-name">${cat}</p>
                <p class="budget-cat-nums">${formatPeso(spent)} / ${formatPeso(limit)}</p>
              </div>
            </div>
            <span class="budget-status ${statusClass}">${statusLabel}</span>
          </div>
          <div class="budget-track">
            <div class="budget-fill ${fillClass}" style="width: ${barWidth}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderTransfers() {
  const list = document.getElementById("transferHistoryList");
  if (!walletState.transfers || walletState.transfers.length === 0) {
    list.innerHTML = `<li class="empty-state">No transfers yet. Tap 'Transfer Funds' above.</li>`;
    return;
  }

  list.innerHTML = walletState.transfers
    .slice(0, 4)
    .map(
      (tr) => `
        <li class="transfer-item">
          <div class="transfer-left">
            <span class="transfer-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="17 1 21 5 17 9"></polyline>
                <path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
                <polyline points="7 23 3 19 7 15"></polyline>
                <path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
              </svg>
            </span>
            <div>
              <p class="transfer-route">${escapeHtml(tr.from)} &rarr; ${escapeHtml(tr.to)}</p>
              <p class="transfer-sub">${escapeHtml(tr.note || "Wallet transfer")} • ${escapeHtml(formatRelativeDate(tr))}</p>
            </div>
          </div>
          <span class="transfer-amt">${balanceHidden ? "₱ ••••" : formatPeso(tr.amount)}</span>
        </li>
      `
    )
    .join("");
}

function renderAll() {
  renderHeroAndAccounts();
  renderBudgets();
  renderTransfers();
  populateWalletSelects();
}

// Eye Visibility Toggle
document.getElementById("toggleWalletEyeBtn").addEventListener("click", () => {
  balanceHidden = !balanceHidden;
  document.getElementById("walletEyeOpen").classList.toggle("hidden", balanceHidden);
  document.getElementById("walletEyeClosed").classList.toggle("hidden", !balanceHidden);
  renderAll();
});

// Modal Helper
function wireModal(modalId, openBtnIds, closeBtnId, onOpen, onClose) {
  const modal = document.getElementById(modalId);
  openBtnIds.forEach((id) => {
    document.getElementById(id).addEventListener("click", () => {
      if (onOpen) onOpen();
      modal.classList.remove("hidden");
    });
  });
  document.getElementById(closeBtnId).addEventListener("click", () => {
    modal.classList.add("hidden");
    if (onClose) onClose();
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.classList.add("hidden");
      if (onClose) onClose();
    }
  });
  return modal;
}

// 1. Quick Add Transaction Modal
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

const addModal = wireModal(
  "addModal",
  ["openAddModalBtn"],
  "closeModalBtn",
  () => {
    populateWalletSelects();
  },
  resetTxModal
);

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
  const walletId = document.getElementById("txWallet").value;
  const category = selectedTxType === "income" ? "Income" : txCategory.value;

  if (!title || isNaN(amount) || amount <= 0) return;

  const targetAcc = walletState.accounts.find((a) => a.id === walletId) || walletState.accounts[0];

  if (selectedTxType === "income") {
    state.income += amount;
    if (targetAcc) targetAcc.balance += amount;
  } else {
    state.expenses += amount;
    state.categories[category] = (state.categories[category] || 0) + amount;
    if (targetAcc) targetAcc.balance -= amount;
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

  walletState.lastSyncedBalance = state.income - state.expenses;
  saveAll();
  renderAll();
  resetTxModal();
  addModal.classList.add("hidden");
  showToast(`Saved to ${targetAcc ? targetAcc.name : "Wallet"}!`);
  window.MTNotifications?.checkBudgetAlerts(showToast);
});

// 2. Transfer Funds Modal
const transferForm = document.getElementById("transferForm");
const transferModal = wireModal("transferModal", ["openTransferBtn"], "closeTransferBtn", () => {
  populateWalletSelects();
});

transferForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const fromId = document.getElementById("fromWallet").value;
  const toId = document.getElementById("toWallet").value;
  const amount = parseFloat(document.getElementById("transferAmount").value);
  const note = document.getElementById("transferNote").value.trim();

  if (fromId === toId) {
    showToast("Please choose two different accounts.");
    return;
  }

  if (isNaN(amount) || amount <= 0) return;

  const fromAcc = walletState.accounts.find((a) => a.id === fromId);
  const toAcc = walletState.accounts.find((a) => a.id === toId);

  if (!fromAcc || !toAcc) return;

  if (amount > fromAcc.balance) {
    showToast(`Insufficient funds in ${fromAcc.name}.`);
    return;
  }

  fromAcc.balance -= amount;
  toAcc.balance += amount;

  const now = Date.now();
  walletState.transfers.unshift({
    id: now,
    createdAt: now,
    from: fromAcc.name,
    to: toAcc.name,
    amount,
    note: note || "Wallet transfer",
    date: new Date(now).toISOString()
  });

  saveAll();
  renderAll();
  transferForm.reset();
  transferModal.classList.add("hidden");
  showToast(`Transferred ${formatPeso(amount)} to ${toAcc.name}!`);
});

// 3. Add New Wallet Account Modal
const accountForm = document.getElementById("accountForm");
const accountModal = wireModal(
  "accountModal",
  ["openAccountBtn", "openAccountModalTopBtn"],
  "closeAccountBtn"
);

accountForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("accName").value.trim();
  const type = document.getElementById("accType").value;
  const openingBalance = parseFloat(document.getElementById("accBalance").value);

  if (!name || isNaN(openingBalance) || openingBalance < 0) return;

  const now = Date.now();
  walletState.accounts.push({
    id: "acc_" + now,
    name,
    type,
    balance: openingBalance
  });

  if (openingBalance > 0) {
    state.income += openingBalance;
    state.transactions.unshift({
      id: now,
      createdAt: now,
      title: `${name} Opening Balance`,
      date: new Date(now).toISOString(),
      amount: openingBalance,
      type: "income",
      category: "Income"
    });
    walletState.lastSyncedBalance = state.income - state.expenses;
  }

  saveAll();
  renderAll();
  accountForm.reset();
  accountModal.classList.add("hidden");
  showToast(`${name} added to your wallets!`);
});

// 4. Edit Monthly Budgets Modal
const budgetForm = document.getElementById("budgetForm");
const budgetModal = wireModal("budgetModal", ["openBudgetModalBtn"], "closeBudgetBtn", () => {
  document.getElementById("budgetFood").value = walletState.budgets.Food || 0;
  document.getElementById("budgetTransport").value = walletState.budgets.Transport || 0;
  document.getElementById("budgetBills").value = walletState.budgets.Bills || 0;
  document.getElementById("budgetShopping").value = walletState.budgets.Shopping || 0;
});

budgetForm.addEventListener("submit", (e) => {
  e.preventDefault();
  walletState.budgets = {
    Food: Math.max(0, parseFloat(document.getElementById("budgetFood").value) || 0),
    Transport: Math.max(0, parseFloat(document.getElementById("budgetTransport").value) || 0),
    Bills: Math.max(0, parseFloat(document.getElementById("budgetBills").value) || 0),
    Shopping: Math.max(0, parseFloat(document.getElementById("budgetShopping").value) || 0)
  };

  saveAll();
  renderAll();
  budgetModal.classList.add("hidden");
  showToast("Monthly budget limits updated!");
});

// Bottom Navigation Bar Links
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.nav;
    if (target === "home") {
      window.location.href = "dashboard.html";
    } else if (target === "analytics") {
      window.location.href = "analytics.html";
    } else if (target === "profile") {
      window.location.href = "profile.html";
    }
  });
});

window.addEventListener("pageshow", () => {
  syncStates();
  renderAll();
});

setInterval(renderTransfers, 60000);

syncStates();
renderAll();
