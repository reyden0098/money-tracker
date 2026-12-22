import process from "node:process";
import nodemailer from "nodemailer";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const GMAIL_USER = (process.env.GMAIL_USER || "").trim();
const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Missing FIREBASE_SERVICE_ACCOUNT secret in GitHub Actions.");
  process.exit(1);
}
if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
  console.error("Missing GMAIL_USER or GMAIL_APP_PASSWORD secret in GitHub Actions.");
  process.exit(1);
}

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
initializeApp({ credential: cert(serviceAccount) });

const auth = getAuth();
const db = getFirestore();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: GMAIL_USER,
    pass: GMAIL_APP_PASSWORD
  }
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const escapeHtml = (str) =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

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
  return typeof val === "object" ? val : fallback;
}

async function getCandidateCollections() {
  const names = new Set(["users"]);
  try {
    const cols = await db.listCollections();
    cols.forEach((c) => names.add(c.id));
  } catch {
    // Fallback to "users"
  }
  return Array.from(names);
}

async function loadUserCloudDoc(uid, collections) {
  for (const colName of collections) {
    const snap = await db.collection(colName).doc(uid).get();
    if (snap.exists) return snap.data() || {};
  }
  return {};
}

async function listAllAuthUsers() {
  const users = [];
  let pageToken;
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
        alerts.push(`${cat} Over Budget (${pct}%): ${formatPeso(spent)} / ${formatPeso(limit)}`);
      } else if (pct >= 85) {
        alerts.push(`${cat} Near Limit (${pct}%): ${formatPeso(spent)} / ${formatPeso(limit)}`);
      }
    }
  }

  const balance = Number(dash.income || 0) - Number(dash.expenses || 0);
  if (balance < 0) {
    alerts.push(`Negative Net Balance: Expenses exceed income by ${formatPeso(Math.abs(balance))}`);
  }
  return alerts;
}

function buildEmailContent({ name, balance, income, expenses, dash, wallet, settings }) {
  const txCount = Array.isArray(dash.transactions) ? dash.transactions.length : 0;
  const topEntry = Object.entries(dash.categories || {})
    .map(([k, v]) => [k, Number(v || 0)])
    .sort((a, b) => b[1] - a[1])[0];

  const topCategory =
    topEntry && topEntry[1] > 0
      ? `${topEntry[0]} (${formatPeso(topEntry[1])})`
      : "None logged yet";

  const alerts = buildAlerts(dash, wallet, settings);
  const alertText = alerts.length
    ? "Active Budget Alerts:\n" + alerts.map((a) => `• ${a}`).join("\n")
    : "Budget Status: All category budgets are currently on track.";

  const text = [
    `Hi ${name},`,
    "",
    `Here is your weekly Money Tracker recap (${txCount} recorded ${txCount === 1 ? "transaction" : "transactions"}):`,
    "",
    `Net Balance: ${formatPeso(balance)}`,
    `Total Income: ${formatPeso(income)}`,
    `Total Expenses: ${formatPeso(expenses)}`,
    `Top Spending Category: ${topCategory}`,
    "",
    alertText
  ].join("\n");

  const alertHtml = alerts.length
    ? `<ul style="margin:8px 0 0;padding-left:18px;color:#b91c1c;">${alerts
        .map((a) => `<li style="margin-bottom:4px;">${escapeHtml(a)}</li>`)
        .join("")}</ul>`
    : `<p style="margin:8px 0 0;color:#15803d;">All category budgets are currently on track.</p>`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:14px;">
      <div style="background:linear-gradient(135deg,#4b6bfb,#9333ea);color:#ffffff;padding:20px;border-radius:12px;">
        <p style="margin:0;font-size:12px;opacity:0.85;letter-spacing:0.5px;text-transform:uppercase;">Money Tracker Weekly Recap</p>
        <h2 style="margin:6px 0 12px;font-size:22px;">Hi, ${escapeHtml(name)}</h2>
        <p style="margin:0;font-size:13px;opacity:0.9;">Net Balance</p>
        <p style="margin:4px 0 0;font-size:28px;font-weight:700;">${escapeHtml(formatPeso(balance))}</p>
      </div>
      <div style="background:#ffffff;margin-top:14px;padding:16px;border-radius:12px;border:1px solid #e2e8f0;">
        <p style="margin:0 0 8px;color:#475569;font-size:14px;">Recorded Transactions: <strong>${txCount}</strong></p>
        <p style="margin:0 0 8px;color:#475569;font-size:14px;">Total Income: <strong style="color:#15803d;">${escapeHtml(formatPeso(income))}</strong></p>
        <p style="margin:0 0 8px;color:#475569;font-size:14px;">Total Expenses: <strong style="color:#dc2626;">${escapeHtml(formatPeso(expenses))}</strong></p>
        <p style="margin:0;color:#475569;font-size:14px;">Top Category: <strong>${escapeHtml(topCategory)}</strong></p>
      </div>
      <div style="background:#ffffff;margin-top:12px;padding:16px;border-radius:12px;border:1px solid #e2e8f0;font-size:14px;">
        <strong style="color:#1e293b;">Budget Status</strong>
        ${alertHtml}
      </div>
      <p style="margin:14px 0 0;font-size:12px;color:#64748b;text-align:center;">
        Manage weekly emails anytime in Profile &rarr; Preferences.
      </p>
    </div>
  `;

  return { text, html };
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
      container.mt_dashboard_state ?? rawDoc.mt_dashboard_state ?? container.dashboard,
      { income: 0, expenses: 0, categories: {}, transactions: [] }
    );
    const wallet = parseMaybeJson(
      container.mt_wallet_state ?? rawDoc.mt_wallet_state ?? container.wallet,
      { budgets: {} }
    );
    const settings = parseMaybeJson(
      container.mt_settings ?? rawDoc.mt_settings ?? container.settings,
      { budgetAlerts: true, weeklySummary: true }
    );
    const savedUser = parseMaybeJson(
      container.mt_current_user ?? rawDoc.mt_current_user ?? container.user,
      {}
    );

    if (settings && settings.weeklySummary === false) {
      console.log(`Skipping ${email} (weekly summary disabled).`);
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
    const { text, html } = buildEmailContent({
      name,
      balance,
      income,
      expenses,
      dash,
      wallet,
      settings
    });

    try {
      await transporter.sendMail({
        from: `"Money Tracker" <${GMAIL_USER}>`,
        to: email,
        subject: "Your Weekly Money Tracker Recap",
        text,
        html
      });
      sentCount++;
      console.log(`Sent weekly summary to ${email}`);
      await sleep(800);
    } catch (err) {
      failedCount++;
      console.error(`Failed to email ${email}:`, err.message);
    }
  }

  console.log(
    `Weekly run finished — Sent: ${sentCount}, Skipped: ${skippedCount}, Failed: ${failedCount}`
  );
  if (failedCount > 0 && sentCount === 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
