(() => {
  const EMAILJS_CONFIG = {
    serviceId: "service_8bky9aa",
    templateId: "template_d8cgqfw",
    publicKey: "rKj8NctkuGp0PFtZj"
  };

  const formatPeso = (num) => {
    const sign = num < 0 ? "-" : "";
    return (
      sign +
      "₱" +
      Math.abs(Number(num || 0)).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
  };

  function isConfigured() {
    return (
      Boolean(EMAILJS_CONFIG.serviceId) &&
      Boolean(EMAILJS_CONFIG.templateId) &&
      Boolean(EMAILJS_CONFIG.publicKey)
    );
  }

  function getContext() {
    const user = JSON.parse(localStorage.getItem("mt_current_user") || "null");
    const dash = JSON.parse(localStorage.getItem("mt_dashboard_state") || "null") || {
      income: 0,
      expenses: 0,
      categories: {},
      transactions: []
    };
    const wallet = JSON.parse(localStorage.getItem("mt_wallet_state") || "null") || {
      budgets: {}
    };
    const settings = JSON.parse(localStorage.getItem("mt_settings") || "null") || {
      budgetAlerts: true,
      dailyReminder: false
    };
    return { user, dash, wallet, settings };
  }

  function getRecipient(user) {
    const email = user && user.email ? user.email.trim() : "";
    if (!email || email === "user@moneytracker.app" || !email.includes("@")) {
      return null;
    }
    const name =
      user.name && user.name.trim() && user.name !== "Google User"
        ? user.name.trim()
        : email.split("@")[0];
    return { email, name };
  }

  async function sendEmail({ subject, message }) {
    const { user, dash } = getContext();
    const recipient = getRecipient(user);

    if (!recipient) {
      return { ok: false, reason: "Sign in with a valid email address first." };
    }
    if (!isConfigured()) {
      return { ok: false, reason: "EmailJS keys are missing in js/notifications.js." };
    }

    const balance = (dash.income || 0) - (dash.expenses || 0);

    try {
      const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: EMAILJS_CONFIG.serviceId,
          template_id: EMAILJS_CONFIG.templateId,
          user_id: EMAILJS_CONFIG.publicKey,
          template_params: {
            to_email: recipient.email,
            to_name: recipient.name,
            subject,
            message,
            balance: formatPeso(balance),
            expenses: formatPeso(dash.expenses || 0)
          }
        })
      });

      if (!res.ok) {
        const errText = await res.text();
        return { ok: false, reason: errText || "Email service returned an error." };
      }
      return { ok: true, email: recipient.email };
    } catch {
      return { ok: false, reason: "Network error while sending email." };
    }
  }

  function getActiveAlerts() {
    const { dash, wallet, settings } = getContext();
    const alerts = [];
    const budgets = wallet.budgets || {};
    const categories = dash.categories || {};

    if (settings.budgetAlerts !== false) {
      Object.keys(budgets).forEach((cat) => {
        const limit = Number(budgets[cat] || 0);
        const spent = Number(categories[cat] || 0);
        if (limit <= 0) return;

        const pct = Math.round((spent / limit) * 100);
        if (spent > limit) {
          alerts.push({
            key: `${cat}_over`,
            level: "over",
            title: `${cat} Over Budget (${pct}%)`,
            body: `You spent ${formatPeso(spent)} out of your ${formatPeso(limit)} ${cat} limit.`
          });
        } else if (pct >= 85) {
          alerts.push({
            key: `${cat}_warn`,
            level: "warn",
            title: `${cat} Near Budget Limit (${pct}%)`,
            body: `You used ${formatPeso(spent)} of your ${formatPeso(limit)} ${cat} budget.`
          });
        }
      });
    }

    const balance = (dash.income || 0) - (dash.expenses || 0);
    if (balance < 0) {
      alerts.push({
        key: "negative_balance",
        level: "over",
        title: "Negative Net Balance",
        body: `Your expenses exceed your income by ${formatPeso(Math.abs(balance))}.`
      });
    }

    return alerts;
  }

  async function checkBudgetAlerts(onNotify) {
    const { dash, settings } = getContext();
    updateBellBadge();

    // Clear sent alert history if the user wiped their expenses back to ₱0
    if ((dash.expenses || 0) === 0) {
      localStorage.removeItem("mt_sent_alerts");
      return;
    }

    if (settings.budgetAlerts === false) return;

    const alerts = getActiveAlerts().filter((a) => a.key !== "negative_balance");
    if (!alerts.length) return;

    const monthKey = new Date().toISOString().slice(0, 7);
    const sentMap = JSON.parse(localStorage.getItem("mt_sent_alerts") || "{}");

    for (const alert of alerts) {
      const dedupeKey = `${monthKey}_${alert.key}`;
      if (sentMap[dedupeKey]) continue;

      const result = await sendEmail({
        subject: `Money Tracker Alert: ${alert.title}`,
        message: `${alert.body}\n\nYou can review or adjust your monthly limits anytime in the Wallet tab.`
      });

      if (result.ok) {
        sentMap[dedupeKey] = new Date().toISOString();
        localStorage.setItem("mt_sent_alerts", JSON.stringify(sentMap));
        if (typeof onNotify === "function") {
          onNotify(`Alert email sent to ${result.email}`);
        }
      }
    }
  }

  async function sendSummaryEmail() {
    const { dash } = getContext();
    const alerts = getActiveAlerts();
    const txCount = Array.isArray(dash.transactions) ? dash.transactions.length : 0;

    const alertSummary = alerts.length
      ? "Active Alerts:\n" + alerts.map((a) => `• ${a.title}: ${a.body}`).join("\n")
      : "All budgets are currently on track.";

    return sendEmail({
      subject: "Your Money Tracker Summary",
      message: `Here is your latest snapshot (${txCount} recorded ${txCount === 1 ? "transaction" : "transactions"}).\n\nTotal Income: ${formatPeso(dash.income || 0)}\nTotal Expenses: ${formatPeso(dash.expenses || 0)}\n\n${alertSummary}`
    });
  }

  function updateBellBadge() {
    const dot = document.querySelector(".notif-dot");
    if (!dot) return;
    const alerts = getActiveAlerts();
    const seenSig = localStorage.getItem("mt_seen_alerts_sig") || "";
    const currentSig = alerts.map((a) => a.key).join("|");
    dot.classList.toggle("hidden", !alerts.length || currentSig === seenSig);
  }

  function markAlertsSeen() {
    const alerts = getActiveAlerts();
    const currentSig = alerts.map((a) => a.key).join("|");
    localStorage.setItem("mt_seen_alerts_sig", currentSig);
    updateBellBadge();
  }

  window.MTNotifications = {
    getActiveAlerts,
    checkBudgetAlerts,
    sendSummaryEmail,
    updateBellBadge,
    markAlertsSeen
  };
})();
