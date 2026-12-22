import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDxIu1LAQ0-Hz-g1Hev7H2GDMwHfd85HaY",
  authDomain: "money-tracker-81e54.firebaseapp.com",
  projectId: "money-tracker-81e54",
  storageBucket: "money-tracker-81e54.firebasestorage.app",
  messagingSenderId: "20601580456",
  appId: "1:20601580456:web:7d782c34ecebf56da38b9d"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);

export function clearLocalAppData(removeFn = (k) => localStorage.removeItem(k)) {
  removeFn("mt_dashboard_state");
  removeFn("mt_wallet_state");
  removeFn("mt_settings");
}

export function buildUserObject(firebaseUser, savedProfile = null) {
  const isGoogle = firebaseUser.providerData.some(
    (p) => p.providerId === "google.com"
  );
  const fallbackName = firebaseUser.email
    ? firebaseUser.email.split("@")[0]
    : "User";
  const cleanFallback =
    fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1);

  return {
    uid: firebaseUser.uid,
    name:
      (savedProfile && savedProfile.name) ||
      firebaseUser.displayName ||
      cleanFallback,
    email: (savedProfile && savedProfile.email) || firebaseUser.email || "",
    provider: isGoogle ? "google" : "password",
    createdAt:
      (savedProfile && savedProfile.createdAt) ||
      firebaseUser.metadata.creationTime ||
      new Date().toISOString()
  };
}

// Runs right after Login or Registration to load or initialize the user's cloud document
export async function syncUserOnLogin(firebaseUser) {
  clearLocalAppData();

  const userRef = doc(db, "users", firebaseUser.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const data = snap.data();
    if (data.dashboard) {
      localStorage.setItem("mt_dashboard_state", JSON.stringify(data.dashboard));
    }
    if (data.wallet) {
      localStorage.setItem("mt_wallet_state", JSON.stringify(data.wallet));
    }
    if (data.settings) {
      localStorage.setItem("mt_settings", JSON.stringify(data.settings));
    }
    const localUser = buildUserObject(firebaseUser, data.profile || null);
    localStorage.setItem("mt_current_user", JSON.stringify(localUser));
    return localUser;
  }

  const newUser = buildUserObject(firebaseUser);
  localStorage.setItem("mt_current_user", JSON.stringify(newUser));
  await setDoc(
    userRef,
    {
      profile: {
        name: newUser.name,
        email: newUser.email,
        createdAt: newUser.createdAt
      },
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
  return newUser;
}

// Pulls latest Firestore data without triggering write loops
export async function pullCloudState(
  firebaseUser,
  setFn = (k, v) => localStorage.setItem(k, v),
  removeFn = (k) => localStorage.removeItem(k)
) {
  const snap = await getDoc(doc(db, "users", firebaseUser.uid));
  if (!snap.exists()) return null;

  const data = snap.data();
  if ("dashboard" in data) {
    if (data.dashboard) setFn("mt_dashboard_state", JSON.stringify(data.dashboard));
    else removeFn("mt_dashboard_state");
  }
  if ("wallet" in data) {
    if (data.wallet) setFn("mt_wallet_state", JSON.stringify(data.wallet));
    else removeFn("mt_wallet_state");
  }
  if ("settings" in data) {
    if (data.settings) setFn("mt_settings", JSON.stringify(data.settings));
    else removeFn("mt_settings");
  }

  const syncedUser = buildUserObject(firebaseUser, data.profile || null);
  setFn("mt_current_user", JSON.stringify(syncedUser));
  return data;
}

// Pushes current localStorage state to Cloud Firestore
export async function pushCloudState(uid) {
  if (!uid) return;
  const currentUser = JSON.parse(localStorage.getItem("mt_current_user") || "null");

  await setDoc(
    doc(db, "users", uid),
    {
      dashboard: JSON.parse(localStorage.getItem("mt_dashboard_state") || "null"),
      wallet: JSON.parse(localStorage.getItem("mt_wallet_state") || "null"),
      settings: JSON.parse(localStorage.getItem("mt_settings") || "null"),
      profile: currentUser
        ? {
            name: currentUser.name || "User",
            email: currentUser.email || "",
            createdAt: currentUser.createdAt || new Date().toISOString()
          }
        : null,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
}
