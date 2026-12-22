import {
  onAuthStateChanged,
  signOut,
  updateProfile,
  updatePassword
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  auth,
  clearLocalAppData,
  pullCloudState,
  pushCloudState
} from "./firebase-config.js";

const SYNCED_KEYS = new Set([
  "mt_dashboard_state",
  "mt_wallet_state",
  "mt_settings",
  "mt_current_user"
]);

const rawSetItem = Storage.prototype.setItem;
const rawRemoveItem = Storage.prototype.removeItem;

let isApplyingCloud = false;
let pushTimer = null;

function notifyToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 2500);
}

function scheduleCloudPush() {
  if (!auth.currentUser) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    if (auth.currentUser) {
      pushCloudState(auth.currentUser.uid).catch((err) =>
        console.error("Firestore sync error:", err)
      );
    }
  }, 150);
}

// Intercept localStorage writes from all 4 screens and sync them to Firestore
Storage.prototype.setItem = function (key, value) {
  if (this === window.localStorage && !isApplyingCloud && key === "mt_current_user") {
    try {
      const parsed = JSON.parse(value);

      // Handle password changes triggered from profile.html securely via Firebase Auth
      if (parsed && parsed.password) {
        const newPass = parsed.password;
        delete parsed.password;
        rawSetItem.call(this, key, JSON.stringify(parsed));

        if (auth.currentUser) {
          updatePassword(auth.currentUser, newPass).catch((err) => {
            if (err.code === "auth/requires-recent-login") {
              notifyToast("Please sign out and sign in again before changing password.");
            } else {
              notifyToast("Could not update password in Firebase.");
            }
          });
        }
        return;
      }

      if (parsed && parsed.name && auth.currentUser) {
        updateProfile(auth.currentUser, { displayName: parsed.name }).catch(() => {});
      }
    } catch {
      // Fall through to standard setItem
    }
  }

  rawSetItem.call(this, key, value);

  if (this === window.localStorage && !isApplyingCloud && SYNCED_KEYS.has(key)) {
    scheduleCloudPush();
  }
};

Storage.prototype.removeItem = function (key) {
  rawRemoveItem.call(this, key);

  if (this !== window.localStorage || isApplyingCloud) return;

  // Handle Sign Out triggered from Profile or Dashboard
  if (key === "mt_current_user") {
    sessionStorage.setItem("mt_pending_signout", "1");
    clearLocalAppData((k) => rawRemoveItem.call(window.localStorage, k));
    signOut(auth).catch(() => {});
    return;
  }

  if (SYNCED_KEYS.has(key)) {
    scheduleCloudPush();
  }
};

// Verify login session and pull fresh cloud data when opening any app screen
onAuthStateChanged(auth, async (user) => {
  if (sessionStorage.getItem("mt_pending_signout") === "1") {
    sessionStorage.removeItem("mt_pending_signout");
    await signOut(auth).catch(() => {});
    window.location.href = "index.html";
    return;
  }

  if (!user) {
    window.location.href = "index.html";
    return;
  }

  try {
    isApplyingCloud = true;
    await pullCloudState(
      user,
      (k, v) => rawSetItem.call(window.localStorage, k, v),
      (k) => rawRemoveItem.call(window.localStorage, k)
    );
  } catch (err) {
    console.error("Failed to load cloud state:", err);
  } finally {
    isApplyingCloud = false;
  }

  // Trigger each screen's existing pageshow listener to re-render fresh cloud data
  window.dispatchEvent(new Event("pageshow"));
});
