import process from "node:process";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const SERVICE_ID = process.env.EMAILJS_SERVICE_ID || "service_8bky9aa";
const TEMPLATE_ID = process.env.EMAILJS_TEMPLATE_ID || "template_cx8pvu5";
const PUBLIC_KEY = process.env.EMAILJS_PUBLIC_KEY || "rKj8NctkuGp0PFtZj";
const PRIVATE_KEY = process.env.EMAILJS_PRIVATE_KEY || "";

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Missing FIREBASE_SERVICE_ACCOUNT secret in GitHub Actions.");
  process.exit(1);
}

let serviceAccount;
try {
  serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
} catch (err) {
  console.error("FIREBASE_SERVICE_ACCOUNT is not valid JSON:", err.message);
  process.exit(1);
}

initializeApp({
  credential: cert(serviceAccount)
});

const auth = getAuth();
const db = getFirestore();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const formatPeso = (num) => {
  const sign = Number(num || 0) < 0 ? "-" : "";
  return (
    sign +
    "₱" +
    Math.abs(Number(num || 0)).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })
  );
};

function parseMaybeJson(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  if (typeof val === "object") return val;
  return fallback;
}

async function getCandidateCollections() {
  const names = new Set(["users"]);
  try {
    const cols = await db.listCollections();
    cols.forEach((c) => names.add(c.id));
  } catch {
    // Fallback to "users" if collection listing is restricted
  }
  return Array.from(names);
}

async function loadUserCloudDoc(uid, collections) {
  for (const colName of collections) {
    const snap = await db.collection(colName).doc(uid).get();
    if (snap.exists) {
      return snap.data() || {};
    }
  }
  return {};
}

async function listAllAuthUsers() {
  const users = [];
  let pageToken = undefined;
  do {
    const res = await auth.listUsers(1000, pageToken);
    users.push(...res.users);
    pageToken = res.pageToken;
  } while (pageToken);
  return users;
}

function buildAlerts(dash, wallet, settings) {
  const alerts = [];
  const budgets = (wallet && wallet.budgets) || {};
  const categories = (dash && dash.categories) || {};

  if (!settings || settings.budgetAlerts !== false) {
    for (const cat of Object.keys(budgets)) {
      const limit = Number(budgets[cat] || 0);
      const spent = Number(categories[cat] || 0);
      if (limit <= 0) continue;

      const pct = Math.round((spent / limit) * 100);
      if (spent > limit) {
        alerts.push(`• ${cat} Over Budget (${pct}%): ${formatPeso(spent)} / ${formatPeso(limit)}`);
      } else if (pct >= 85) {
        alerts.push(`• ${cat} Near Limit (${pct}%): ${formatPeso(spent)} / ${formatPeso(limit)}`);
      }
    }
  }

  const balance = Number(dash.income || 0) - Number(dash.expenses || 0);
  if (balance < 0) {
    alerts.push(`• Negative Net Balance: Expenses exceed income by ${formatPeso(Math.abs(balance))}`);
  }

  return alerts;
}

function buildWeeklyMessage(dash, wallet, settings) {
  const income = Number(dash.income || 0);
  const expenses = Number(dash.expenses || 0);
  const txCount = Array.isArray(dash.transactions) ? dash.transactions.length : 0;
  const categories = dash.categories || {};

  const topEntry = Object.entries(categories)
    .map(([name, amt]) => [name, Number(amt || 0)])
    .sort((a, b) => b[1] - a[1])[0];

  const topCategoryLine =
    topEntry && topEntry[1] > 0
      ? `Top Spending Category: ${topEntry[0]} (${formatPeso(topEntry[1])})`
      : "Top Spending Category: None logged yet";

  const alerts = buildAlerts(dash, wallet, settings);
  const alertBlock = alerts.length
    ? "Active Budget Alerts:\n" + alerts.join("\n")
    : "Budget Status: All category budgets are currently on track.";

  return [
    `Here is your weekly Money Tracker recap (${txCount} recorded ${txCount === 1 ? "transaction" : "transactions"}):`,
    "",
    `Total Income: ${formatPeso(income)}`,
    `Total Expenses: ${formatPeso(expenses)}`,
    topCategoryLine,
    "",
    alertBlock
  ].join("\n");
}

async function sendWeeklyEmail({ email, name, subject, message, balance, expenses }) {
  const payload = {
    service_id: SERVICE_ID,
    template_id: TEMPLATE_ID,
    user_id: PUBLIC_KEY,
    template_params: {
      to_email: email,
      to_name: name,
      subject,
      message,
      balance: formatPeso(balance),
      expenses: formatPeso(expenses)
    }
  };

  if (PRIVATE_KEY) {
    payload.accessToken = PRIVATE_KEY;
  }

  const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errText}`);
  }
}

async function main() {
  const collections = await getCandidateCollections();
  const authUsers = await listAllAuthUsers();
  console.log(`Found ${authUsers.length} registered Firebase Auth user(s).`);

  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const userRecord of authUsers) {
    const email = (userRecord.email || "").trim();
    if (!email || !email.includes("@") || userRecord.disabled) {
      skippedCount++;
      continue;
    }

    const rawDoc = await loadUserCloudDoc(userRecord.uid, collections);
    const container =
      (rawDoc && typeof rawDoc === "object" && (rawDoc.state || rawDoc.data || rawDoc.storage)) ||
      rawDoc;

    const dash = parseMaybeJson(
      container.mt_dashboard_state ?? rawDoc.mt_dashboard_state ?? container.dashboard ?? container.dashboardState,
      { income: 0, expenses: 0, categories: {}, transactions: [] }
    );
    const wallet = parseMaybeJson(
      container.mt_wallet_state ?? rawDoc.mt_wallet_state ?? container.wallet ?? container.walletState,
      { budgets: {} }
    );
    const settings = parseMaybeJson(
      container.mt_settings ?? rawDoc.mt_settings ?? container.settings,
      { budgetAlerts: true, weeklySummary: true }
    );
    const savedUser = parseMaybeJson(
      container.mt_current_user ?? rawDoc.mt_current_user ?? container.currentUser ?? container.user,
      {}
    );

    if (settings && settings.weeklySummary === false) {
      console.log(`Skipping ${email} (weekly summary disabled in Preferences).`);
      skippedCount++;
      continue;
    }

    const name =
      (savedUser && savedUser.name && savedUser.name.trim()) ||
      (userRecord.displayName && userRecord.displayName.trim()) ||
      email.split("@")[0];

    const income = Number(dash.income || 0);
    const expenses = Number(dash.expenses || 0);
    const balance = income - expenses;
    const message = buildWeeklyMessage(dash, wallet, settings);

    try {
      await sendWeeklyEmail({
        email,
        name,
        subject: "Your Weekly Money Tracker Recap",
        message,
        balance,
        expenses
      });
      sentCount++;
      console.log(`Sent weekly summary to ${email}`);
      await sleep(1200);
    } catch (err) {
      failedCount++;
      console.error(`Failed to email ${email}:`, err.message);
    }
  }

  console.log(
    `Weekly run finished — Sent: ${sentCount}, Skipped: ${skippedCount}, Failed: ${failedCount}`
  );

  if (failedCount > 0 && sentCount === 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal error in weekly summary job:", err);
  process.exit(1);
});
