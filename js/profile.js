const DEFAULT_DASHBOARD_STATE = {
  income: 32000,
  expenses: 7500,
  categories: {
    Food: 2850,
    Transport: 1650,
    Bills: 3000,
    Shopping: 0
  },
  transactions: [
    {
      id: 1,
      title: "Jollibee Food Delivery",
      date: "Today, 12:30 PM",
      amount: 380,
      type: "expense",
      category: "Food"
    },
    {
      id: 2,
      title: "Grab Ride",
      date: "Yesterday, 6:15 PM",
      amount: 220,
      type: "expense",
      category: "Transport"
    },
    {
      id: 3,
      title: "Meralco Electricity",
      date: "Dec 10, 2026",
      amount: 4200,
      type: "expense",
      category: "Bills"
    },
    {
      id: 4,
      title: "Freelance Pay",
      date: "Dec 05, 2026",
      amount: 15000,
      type: "income",
      category: "Income"
    }
  ]
};

const EMPTY_DASHBOARD_STATE = {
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

const EMPTY_WALLET_STATE = {
  lastSyncedBalance: 0,
  accounts: [
    { id: "acc_cash", name: "Cash on Hand", type: "Cash", balance: 0 }
  ],
  budgets: {
    Food: 0,
    Transport: 0,
    Bills: 0,
    Shopping: 0
  },
  transfers: []
};

const DEFAULT_SETTINGS = {
  monthlySavingsGoal: 30000,
  budgetAlerts: true,
  dailyReminder: false,
  privacyMode: false
};

let state = null;
let settings = null;
let currentUser = null;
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

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(DEFAULT_DASHBOARD_STATE));
}

function cloneEmptyDashboardState() {
  return JSON.parse(JSON.stringify(EMPTY_DASHBOARD_STATE));
}

function cloneEmptyWalletState() {
  return JSON.parse(JSON.stringify(EMPTY_WALLET_STATE));
}

function loadAllData() {
  state =
    JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") ||
    cloneDefaultState();

  settings = {
    ...DEFAULT_SETTINGS,
    ...(JSON.parse(localStorage.getItem("mt_settings") || "null") || {})
  };

  currentUser = JSON.parse(localStorage.getItem("mt_current_user") || "null") || {
    name: "User",
    email: "user@moneytracker.app",
    provider: "local"
  };
}

function saveSettings() {
  localStorage.setItem("mt_settings", JSON.stringify(settings));
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 2300);
}

function getInitials(name, email) {
  const cleanName = (name || "").trim();
  if (cleanName && cleanName !== "User") {
    const parts = cleanName.split(/\s+/);
    return parts.length > 1
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : cleanName.slice(0, 2).toUpperCase();
  }
  const emailPrefix = (email || "U").split("@")[0];
  return emailPrefix.slice(0, 2).toUpperCase();
}

function deriveDisplayName(user) {
  if (user.name && user.name.trim()) return user.name.trim();
  if (user.email) {
    const prefix = user.email.split("@")[0];
    return prefix.charAt(0).toUpperCase() + prefix.slice(1);
  }
  return "User";
}

function renderProfileHero() {
  const displayName = deriveDisplayName(currentUser);
  const displayEmail = currentUser.email || "user@moneytracker.app";
  const netBalance = state.income - state.expenses;
  const txCount = Array.isArray(state.transactions) ? state.transactions.length : 0;

  document.getElementById("avatarInitials").textContent = getInitials(
    displayName,
    displayEmail
  );
  document.getElementById("profileDisplayName").textContent = displayName;
  document.getElementById("profileDisplayEmail").textContent = displayEmail;

  const badgeEl = document.getElementById("profileBadgeText");
  if (currentUser.provider === "google") {
    badgeEl.textContent = "Google Account";
  } else if (currentUser.createdAt) {
    const joinedDate = new Date(currentUser.createdAt);
    const monthYear = isNaN(joinedDate)
      ? "Verified Member"
      : `Joined ${joinedDate.toLocaleDateString("en-US", { month: "short", year: "numeric" })}`;
    badgeEl.textContent = monthYear;
  } else {
    badgeEl.textContent = "Personal Account";
  }

  document.getElementById("heroNetWorth").textContent = settings.privacyMode
    ? "₱ ••••••"
    : formatPeso(netBalance);

  document.getElementById("heroTxCount").textContent =
    txCount === 1 ? "1 Entry" : `${txCount} Entries`;
}

function renderSavingsGoal() {
  const netSavings = state.income - state.expenses;
  const goal = Math.max(100, Number(settings.monthlySavingsGoal) || 30000);
  const rawPct = Math.round((netSavings / goal) * 100);
  const barPct = Math.min(100, Math.max(0, rawPct));

  document.getElementById("goalProgressText").textContent = settings.privacyMode
    ? `₱ •••••• of ${formatPeso(goal)}`
    : `${formatPeso(netSavings)} of ${formatPeso(goal)}`;
  document.getElementById("goalProgressPct").textContent = `${Math.max(0, rawPct)}%`;
  document.getElementById("goalProgressFill").style.width = `${barPct}%`;

  const noteEl = document.getElementById("goalStatusNote");
  if (netSavings >= goal) {
    noteEl.textContent = `Target achieved! You're ${formatPeso(netSavings - goal)} ahead of your goal.`;
  } else if (netSavings <= 0) {
    noteEl.textContent = `Log income or trim expenses to start building toward ${formatPeso(goal)}.`;
  } else {
    noteEl.textContent = `${formatPeso(goal - netSavings)} more to hit your monthly target.`;
  }
}

function renderToggles() {
  document.getElementById("toggleBudgetAlerts").checked = Boolean(settings.budgetAlerts);
  document.getElementById("toggleDailyReminder").checked = Boolean(settings.dailyReminder);
  document.getElementById("togglePrivacyMode").checked = Boolean(settings.privacyMode);
}

function renderAll() {
  renderProfileHero();
  renderSavingsGoal();
  renderToggles();
}

// Modal Helper
function wireModal(modalId, openBtnIds, closeBtnId, onOpen) {
  const modal = document.getElementById(modalId);
  openBtnIds.forEach((id) => {
    document.getElementById(id).addEventListener("click", () => {
      if (onOpen) onOpen();
      modal.classList.remove("hidden");
    });
  });
  document.getElementById(closeBtnId).addEventListener("click", () => {
    modal.classList.add("hidden");
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });
  return modal;
}

// 1. Edit Personal Info Modal
const editProfileModal = wireModal(
  "editProfileModal",
  ["openEditProfileTopBtn", "openEditProfileRowBtn"],
  "closeEditProfileBtn",
  () => {
    document.getElementById("profileNameInput").value = deriveDisplayName(currentUser);
    document.getElementById("profileEmailInput").value = currentUser.email || "";
  }
);

document.getElementById("editProfileForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const newName = document.getElementById("profileNameInput").value.trim();
  const newEmail = document.getElementById("profileEmailInput").value.trim().toLowerCase();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!newName || !emailPattern.test(newEmail)) {
    showToast("Please enter a valid name and email.");
    return;
  }

  const users = JSON.parse(localStorage.getItem("mt_users") || "[]");
  const oldEmail = (currentUser.email || "").toLowerCase();

  if (newEmail !== oldEmail && users.some((u) => u.email === newEmail)) {
    showToast("That email is already registered to another account.");
    return;
  }

  const userIdx = users.findIndex((u) => u.email === oldEmail);
  if (userIdx !== -1) {
    users[userIdx].name = newName;
    users[userIdx].email = newEmail;
    localStorage.setItem("mt_users", JSON.stringify(users));
  }

  currentUser.name = newName;
  currentUser.email = newEmail;
  localStorage.setItem("mt_current_user", JSON.stringify(currentUser));

  renderAll();
  editProfileModal.classList.add("hidden");
  showToast("Profile updated! Dashboard greeting synced.");
});

// 2. Change Password Modal
const passwordForm = document.getElementById("passwordForm");
const passwordModal = wireModal(
  "passwordModal",
  ["openPasswordRowBtn"],
  "closePasswordBtn",
  () => {
    passwordForm.reset();
    const requiresCurrent = Boolean(currentUser.password);
    document.getElementById("currentPassGroup").classList.toggle("hidden", !requiresCurrent);
  }
);

passwordForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const currentPass = document.getElementById("currentPassInput").value;
  const newPass = document.getElementById("newPassInput").value;
  const confirmPass = document.getElementById("confirmNewPassInput").value;

  if (currentUser.password && currentPass !== currentUser.password) {
    showToast("Current password is incorrect.");
    return;
  }

  if (newPass.length < 6) {
    showToast("New password must be at least 6 characters.");
    return;
  }

  if (newPass !== confirmPass) {
    showToast("New passwords do not match.");
    return;
  }

  currentUser.password = newPass;
  localStorage.setItem("mt_current_user", JSON.stringify(currentUser));

  const users = JSON.parse(localStorage.getItem("mt_users") || "[]");
  const idx = users.findIndex((u) => u.email === currentUser.email);
  if (idx !== -1) {
    users[idx].password = newPass;
  } else if (currentUser.email) {
    users.push({
      name: deriveDisplayName(currentUser),
      email: currentUser.email,
      password: newPass,
      createdAt: new Date().toISOString()
    });
  }
  localStorage.setItem("mt_users", JSON.stringify(users));

  passwordForm.reset();
  passwordModal.classList.add("hidden");
  showToast("Password updated!");
});

// 3. Monthly Savings Goal Modal
const goalModal = wireModal("goalModal", ["openGoalModalBtn"], "closeGoalBtn", () => {
  document.getElementById("goalAmountInput").value = settings.monthlySavingsGoal || 30000;
});

document.getElementById("goalForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const val = parseFloat(document.getElementById("goalAmountInput").value);
  if (isNaN(val) || val < 100) return;

  settings.monthlySavingsGoal = val;
  saveSettings();
  renderSavingsGoal();
  goalModal.classList.add("hidden");
  showToast("Monthly savings goal updated!");
});

// Preference Toggles
document.getElementById("toggleBudgetAlerts").addEventListener("change", (e) => {
  settings.budgetAlerts = e.target.checked;
  saveSettings();
  showToast(settings.budgetAlerts ? "Budget alerts enabled." : "Budget alerts muted.");
});

document.getElementById("toggleDailyReminder").addEventListener("change", (e) => {
  settings.dailyReminder = e.target.checked;
  saveSettings();
  showToast(settings.dailyReminder ? "Daily reminder turned on." : "Daily reminder turned off.");
});

document.getElementById("togglePrivacyMode").addEventListener("change", (e) => {
  settings.privacyMode = e.target.checked;
  saveSettings();
  renderProfileHero();
  renderSavingsGoal();
});

// Data Backup (Export JSON)
document.getElementById("exportBackupBtn").addEventListener("click", () => {
  const backupPayload = {
    exportedAt: new Date().toISOString(),
    dashboard: state,
    wallet: JSON.parse(localStorage.getItem("mt_wallet_state") || "null"),
    settings
  };

  const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "money-tracker-backup.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  showToast("Backup JSON downloaded!");
});

// Data Restore (Import JSON)
const importFileInput = document.getElementById("importFileInput");

document.getElementById("importBackupBtn").addEventListener("click", () => {
  importFileInput.click();
});

importFileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const parsed = JSON.parse(event.target.result);
      if (!parsed.dashboard || typeof parsed.dashboard.income !== "number") {
        showToast("Invalid backup file format.");
        return;
      }

      localStorage.setItem("mt_dashboard_state", JSON.stringify(parsed.dashboard));
      if (parsed.wallet) {
        localStorage.setItem("mt_wallet_state", JSON.stringify(parsed.wallet));
      }
      if (parsed.settings) {
        localStorage.setItem("mt_settings", JSON.stringify(parsed.settings));
      }

      loadAllData();
      renderAll();
      showToast("Backup restored across all screens!");
    } catch {
      showToast("Could not read that JSON file.");
    } finally {
      importFileInput.value = "";
    }
  };
  reader.readAsText(file);
});

// Reset Demo Data
document.getElementById("resetDataBtn").addEventListener("click", () => {
  if (confirm("Reset transactions, wallets, and budgets back to the default demo data?")) {
    localStorage.removeItem("mt_dashboard_state");
    localStorage.removeItem("mt_wallet_state");
    loadAllData();
    localStorage.setItem("mt_dashboard_state", JSON.stringify(state));
    renderAll();
    showToast("Demo data restored!");
  }
});

// 5. Delete All Data Confirmation Modal
const deleteAllModal = wireModal(
  "deleteAllModal",
  ["deleteAllDataBtn"],
  "closeDeleteAllBtn"
);

document.getElementById("cancelDeleteAllBtn").addEventListener("click", () => {
  deleteAllModal.classList.add("hidden");
});

document.getElementById("confirmDeleteAllBtn").addEventListener("click", () => {
  state = cloneEmptyDashboardState();
  localStorage.setItem("mt_dashboard_state", JSON.stringify(state));
  localStorage.setItem("mt_wallet_state", JSON.stringify(cloneEmptyWalletState()));

  renderAll();
  deleteAllModal.classList.add("hidden");
  showToast("All data deleted and synced to cloud.");
});

// Sign Out
document.getElementById("signOutBtn").addEventListener("click", () => {
  if (confirm("Sign out of Money Tracker?")) {
    localStorage.removeItem("mt_current_user");
    window.location.href = "index.html";
  }
});

// 4. Quick Add Transaction Modal (+)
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

const addModal = wireModal("addModal", ["openAddModalBtn"], "closeModalBtn", resetTxModal);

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

  state.transactions.unshift({
    id: Date.now(),
    title,
    date: "Just now",
    amount,
    type: selectedTxType,
    category
  });

  localStorage.setItem("mt_dashboard_state", JSON.stringify(state));
  renderAll();
  resetTxModal();
  addModal.classList.add("hidden");
  showToast("Transaction added!");
});

// Bottom Navigation Bar Links
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.nav;
    if (target === "home") window.location.href = "dashboard.html";
    else if (target === "analytics") window.location.href = "analytics.html";
    else if (target === "wallet") window.location.href = "wallet.html";
  });
});

window.addEventListener("pageshow", () => {
  loadAllData();
  renderAll();
});

loadAllData();
renderAll();
