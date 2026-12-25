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

const CATEGORY_META = {
  Food: {
    iconClass: "food",
    fillClass: "fill-food",
    svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v7a3 3 0 0 0 6 0V3"></path><line x1="7" y1="3" x2="7" y2="21"></line><path d="M18 3v18"></path><path d="M18 3c-2.5 0-4 2.5-4 6h4"></path></svg>`
  },
  Transport: {
    iconClass: "transport",
    fillClass: "fill-transport",
    svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"></path><circle cx="7.5" cy="17.5" r="1.5"></circle><circle cx="16.5" cy="17.5" r="1.5"></circle></svg>`
  },
  Bills: {
    iconClass: "bills",
    fillClass: "fill-bills",
    svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`
  },
  Shopping: {
    iconClass: "shopping",
    fillClass: "fill-shopping",
    svg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>`
  }
};

const cloneDefaultState = () => JSON.parse(JSON.stringify(DEFAULT_STATE));

let state =
  JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") ||
  cloneDefaultState();
let activePeriod = "month";
let selectedBarIndex = null;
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

function formatCsvDate(entry) {
  const ts = getEntryTimestamp(entry);
  if (!ts) return (entry && entry.date) || "";
  return new Date(ts).toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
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
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 2300);
}

// Build period dataset synced strictly with live state.income and state.expenses
function getPeriodDataset(period) {
  const inc = state.income;
  const exp = state.expenses;

  if (period === "week") {
    const weekInc = Math.round(inc * 0.25);
    const weekExp = Math.round(exp * 0.28);
    const series = [
      { label: "Mon", income: 0, expense: Math.round(weekExp * 0.14) },
      { label: "Tue", income: Math.round(weekInc * 0.35), expense: Math.round(weekExp * 0.12) },
      { label: "Wed", income: 0, expense: Math.round(weekExp * 0.18) },
      { label: "Thu", income: 0, expense: Math.round(weekExp * 0.11) },
      { label: "Fri", income: Math.round(weekInc * 0.65), expense: Math.round(weekExp * 0.16) },
      { label: "Sat", income: 0, expense: Math.round(weekExp * 0.13) },
      { label: "Sun", income: 0, expense: Math.max(0, weekExp - Math.round(weekExp * 0.84)) }
    ];
    return {
      heroLabel: "WEEKLY NET SAVINGS",
      days: 7,
      totalIncome: series.reduce((s, d) => s + d.income, 0),
      totalExpense: series.reduce((s, d) => s + d.expense, 0),
      series
    };
  }

  if (period === "sixMonths") {
    const now = new Date();
    const series = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleDateString("en-US", { month: "short" });
      series.push({
        label,
        income: i === 0 ? inc : 0,
        expense: i === 0 ? exp : 0
      });
    }
    return {
      heroLabel: "6-MONTH NET SAVINGS",
      days: 180,
      totalIncome: series.reduce((s, d) => s + d.income, 0),
      totalExpense: series.reduce((s, d) => s + d.expense, 0),
      series
    };
  }

  // Default: "month" (matches Dashboard totals 1-to-1)
  const i1 = Math.round(inc * 0.44);
  const i2 = Math.round(inc * 0.09);
  const i3 = Math.round(inc * 0.34);
  const i4 = Math.max(0, inc - i1 - i2 - i3);

  const e1 = Math.round(exp * 0.24);
  const e2 = Math.round(exp * 0.36);
  const e3 = Math.round(exp * 0.22);
  const e4 = Math.max(0, exp - e1 - e2 - e3);

  return {
    heroLabel: "MONTHLY NET SAVINGS",
    days: 30,
    totalIncome: inc,
    totalExpense: exp,
    series: [
      { label: "Wk 1", income: i1, expense: e1 },
      { label: "Wk 2", income: i2, expense: e2 },
      { label: "Wk 3", income: i3, expense: e3 },
      { label: "Wk 4", income: i4, expense: e4 }
    ]
  };
}

function getRankedCategories() {
  const counts = {};
  state.transactions.forEach((tx) => {
    if (tx.type === "expense") {
      counts[tx.category] = (counts[tx.category] || 0) + 1;
    }
  });

  return Object.keys(CATEGORY_META)
    .map((name) => ({
      name,
      amount: state.categories[name] || 0,
      count: counts[name] || 0
    }))
    .sort((a, b) => b.amount - a.amount);
}

function renderHeroAndInsights(dataset, rankedCategories) {
  const net = dataset.totalIncome - dataset.totalExpense;
  const savingsRate =
    dataset.totalIncome > 0
      ? ((net / dataset.totalIncome) * 100).toFixed(1)
      : "0.0";
  const spentPctRaw =
    dataset.totalIncome > 0
      ? (dataset.totalExpense / dataset.totalIncome) * 100
      : dataset.totalExpense > 0
        ? 100
        : 0;
  const spentPctClamped = Math.min(100, Math.max(0, spentPctRaw));

  document.getElementById("netSavingsLabel").textContent = dataset.heroLabel;
  document.getElementById("netSavingsAmount").textContent = formatPeso(net);
  document.getElementById("savingsRateBadge").textContent =
    net >= 0 ? `${savingsRate}% Saved` : "Over Budget";

  document.getElementById("spendRatioText").textContent =
    `${spentPctRaw.toFixed(1)}% of income spent`;
  document.getElementById("periodIncomeLabel").textContent =
    `${formatPeso(dataset.totalIncome)} income`;
  document.getElementById("spendRatioFill").style.width = `${spentPctClamped}%`;

  const dailyAvg = dataset.totalExpense / dataset.days;
  document.getElementById("avgDailySpend").textContent = formatPeso(dailyAvg);

  const topCategory = rankedCategories[0];
  const hasTopSpend = Boolean(topCategory && topCategory.amount > 0);
  document.getElementById("topCategoryName").textContent = hasTopSpend
    ? topCategory.name
    : "None";

  // Smart Financial Insight text
  const insightEl = document.getElementById("insightText");
  const totalCatSpend = rankedCategories.reduce((s, c) => s + c.amount, 0) || 1;
  const topShare = hasTopSpend
    ? Math.round((topCategory.amount / totalCatSpend) * 100)
    : 0;

  if (dataset.totalIncome === 0 && dataset.totalExpense === 0) {
    insightEl.textContent =
      "No transactions recorded yet. Tap + to log your first income or expense and unlock personalized insights.";
  } else if (net < 0) {
    insightEl.textContent = hasTopSpend
      ? `Heads up: expenses exceed income by ${formatPeso(Math.abs(net))}. Trimming ${topCategory.name} (${topShare}% of spending) is the fastest way back to positive savings.`
      : `Heads up: expenses exceed income by ${formatPeso(Math.abs(net))}. Logging income or reducing expenses will bring your balance back into positive territory.`;
  } else if (dataset.totalExpense === 0) {
    insightEl.textContent = `Great start! You've saved 100.0% of your ${formatPeso(dataset.totalIncome)} income with no expenses logged yet.`;
  } else if (Number(savingsRate) >= 50 && hasTopSpend) {
    insightEl.textContent = `Strong pace! You're saving ${savingsRate}% of your income, while ${topCategory.name} accounts for your largest expense share at ${topShare}% (${formatPeso(topCategory.amount)}).`;
  } else {
    insightEl.textContent = `You're saving ${savingsRate}% of your income. Keeping daily spending near ${formatPeso(dailyAvg)} will help protect your monthly savings goal.`;
  }
}

function renderBarChart(dataset) {
  const grid = document.getElementById("barChartGrid");
  const callout = document.getElementById("chartCallout");
  const maxVal = Math.max(
    1,
    ...dataset.series.flatMap((item) => [item.income, item.expense])
  );

  if (selectedBarIndex === null || selectedBarIndex >= dataset.series.length) {
    selectedBarIndex = dataset.series.length - 1;
  }

  const activePoint = dataset.series[selectedBarIndex];
  callout.innerHTML = `
    <span class="callout-period">${activePoint.label} Summary</span>
    <div class="callout-values">
      <span class="callout-inc">+${formatPeso(activePoint.income)}</span>
      <span class="callout-exp">-${formatPeso(activePoint.expense)}</span>
    </div>
  `;

  grid.innerHTML = dataset.series
    .map((item, idx) => {
      const incHeight = Math.max(6, Math.round((item.income / maxVal) * 112));
      const expHeight = Math.max(6, Math.round((item.expense / maxVal) * 112));
      const isSelected = idx === selectedBarIndex ? "selected" : "";

      return `
        <button type="button" class="bar-col ${isSelected}" data-index="${idx}" aria-label="${item.label}: Income ${formatPeso(item.income)}, Expense ${formatPeso(item.expense)}">
          <div class="bar-pair">
            <span class="bar-stick income-bar" style="height: ${item.income > 0 ? incHeight : 5}px"></span>
            <span class="bar-stick expense-bar" style="height: ${item.expense > 0 ? expHeight : 5}px"></span>
          </div>
          <span class="bar-label">${item.label}</span>
        </button>
      `;
    })
    .join("");

  grid.querySelectorAll(".bar-col").forEach((col) => {
    col.addEventListener("click", () => {
      selectedBarIndex = Number(col.dataset.index);
      renderBarChart(dataset);
    });
  });
}

function renderCategoryBreakdown(rankedCategories) {
  const container = document.getElementById("categoryBreakdownList");
  const totalExpenses =
    rankedCategories.reduce((sum, item) => sum + item.amount, 0) || 0;

  document.getElementById("breakdownTotalLabel").textContent =
    `${formatPeso(totalExpenses)} total`;

  container.innerHTML = rankedCategories
    .map((cat) => {
      const meta = CATEGORY_META[cat.name];
      const pct = totalExpenses > 0 ? Math.round((cat.amount / totalExpenses) * 100) : 0;
      const txLabel =
        cat.count === 1
          ? "1 logged item"
          : cat.count > 1
            ? `${cat.count} logged items`
            : cat.amount > 0
              ? "Monthly budget item"
              : "No spend yet";

      return `
        <div class="breakdown-row">
          <div class="breakdown-top">
            <div class="breakdown-left">
              <span class="tx-icon ${meta.iconClass}" aria-hidden="true">${meta.svg}</span>
              <div>
                <p class="cat-title">${cat.name}</p>
                <p class="cat-count">${txLabel}</p>
              </div>
            </div>
            <div class="breakdown-right">
              <strong class="cat-amount">${formatPeso(cat.amount)}</strong>
              <span class="cat-pct">${pct}% of spend</span>
            </div>
          </div>
          <div class="cat-progress-track">
            <div class="cat-progress-fill ${meta.fillClass}" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderAll() {
  const dataset = getPeriodDataset(activePeriod);
  const rankedCategories = getRankedCategories();
  renderHeroAndInsights(dataset, rankedCategories);
  renderBarChart(dataset);
  renderCategoryBreakdown(rankedCategories);
}

// Timeframe Tab Switching
document.querySelectorAll(".period-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".period-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activePeriod = btn.dataset.period;
    selectedBarIndex = null;
    renderAll();
  });
});

// Export CSV Report
document.getElementById("exportBtn").addEventListener("click", () => {
  if (!state.transactions.length) {
    showToast("No transactions to export yet.");
    return;
  }

  const rows = [
    ["Title", "Category", "Type", "Amount (PHP)", "Date"],
    ...state.transactions.map((t) => [
      `"${t.title.replace(/"/g, '""')}"`,
      t.category,
      t.type,
      t.amount.toFixed(2),
      `"${formatCsvDate(t).replace(/"/g, '""')}"`
    ])
  ];
  const csvContent = rows.map((r) => r.join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = "money-tracker-analytics.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  showToast("Analytics CSV exported!");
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
  renderAll();
  resetTxModal();
  addModal.classList.add("hidden");
  showToast("Transaction added & charts updated!");
  window.MTNotifications?.checkBudgetAlerts(showToast);
});

// Bottom Navigation Bar Links
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.nav;
    if (target === "home") {
      window.location.href = "dashboard.html";
    } else if (target === "wallet") {
      window.location.href = "wallet.html";
    } else if (target === "profile") {
      window.location.href = "profile.html";
    }
  });
});

// Keep data synced when returning from Dashboard, Wallet, or Profile via Back
window.addEventListener("pageshow", () => {
  state =
    JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") ||
    cloneDefaultState();
  renderAll();
});

renderAll();
