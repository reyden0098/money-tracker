import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  auth,
  googleProvider,
  clearLocalAppData,
  syncUserOnLogin
} from "./firebase-config.js";

const authCard = document.getElementById("authCard");
const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const togglePasswordBtn = document.getElementById("togglePassword");
const eyeOpen = document.getElementById("eyeOpen");
const eyeClosed = document.getElementById("eyeClosed");
const statusMsg = document.getElementById("statusMsg");
const loginBtn = document.getElementById("loginBtn");
const googleBtn = document.getElementById("googleBtn");
const googleBtnText = document.getElementById("googleBtnText");

let isHandlingAuthAction = false;

function showMessage(text, isSuccess = false) {
  statusMsg.textContent = text;
  statusMsg.classList.toggle("success", isSuccess);
}

function triggerShake() {
  authCard.classList.remove("shake");
  void authCard.offsetWidth;
  authCard.classList.add("shake");
}

function setButtonsDisabled(disabled) {
  loginBtn.disabled = disabled;
  googleBtn.disabled = disabled;
}

function getFriendlyAuthError(code) {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password. Tap 'Create Account' if you're new.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/operation-not-allowed":
      return "Enable Email/Password or Google in Firebase Console → Authentication.";
    case "auth/unauthorized-domain":
      return "Add this domain in Firebase Console → Authentication → Settings → Authorized domains.";
    default:
      return "Sign-in failed. Check your connection and try again.";
  }
}

// Complete any pending sign-out or mobile Google redirect
async function initAuthPage() {
  if (sessionStorage.getItem("mt_pending_signout") === "1") {
    sessionStorage.removeItem("mt_pending_signout");
    clearLocalAppData();
    await signOut(auth).catch(() => {});
  }

  try {
    const redirectCred = await getRedirectResult(auth);
    if (redirectCred && redirectCred.user) {
      isHandlingAuthAction = true;
      setButtonsDisabled(true);
      showMessage("Syncing your Google account...", true);
      await syncUserOnLogin(redirectCred.user);
      window.location.href = "dashboard.html";
      return;
    }
  } catch (err) {
    showMessage(getFriendlyAuthError(err.code));
  }

  onAuthStateChanged(auth, async (user) => {
    if (user && !isHandlingAuthAction && !sessionStorage.getItem("mt_pending_signout")) {
      isHandlingAuthAction = true;
      setButtonsDisabled(true);
      showMessage("Restoring your session...", true);
      try {
        await syncUserOnLogin(user);
        window.location.href = "dashboard.html";
      } catch {
        isHandlingAuthAction = false;
        setButtonsDisabled(false);
      }
    }
  });
}

[emailInput, passwordInput].forEach((input) => {
  input.addEventListener("input", () => {
    input.classList.remove("input-error");
    if (statusMsg.textContent && !statusMsg.classList.contains("success")) {
      showMessage("");
    }
  });
});

togglePasswordBtn.addEventListener("click", () => {
  const isHidden = passwordInput.type === "password";
  passwordInput.type = isHidden ? "text" : "password";
  eyeOpen.classList.toggle("hidden", isHidden);
  eyeClosed.classList.toggle("hidden", !isHidden);
  togglePasswordBtn.setAttribute(
    "aria-label",
    isHidden ? "Hide password" : "Show password"
  );
});

// Email & Password Sign-In
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email || !password) {
    if (!email) emailInput.classList.add("input-error");
    if (!password) passwordInput.classList.add("input-error");
    showMessage("Please enter both your email and password.");
    triggerShake();
    return;
  }

  if (!emailPattern.test(email)) {
    emailInput.classList.add("input-error");
    showMessage("Please enter a valid email address.");
    triggerShake();
    return;
  }

  isHandlingAuthAction = true;
  setButtonsDisabled(true);
  loginBtn.textContent = "Signing in...";

  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    showMessage("Login successful! Syncing data...", true);
    await syncUserOnLogin(cred.user);
    window.location.href = "dashboard.html";
  } catch (err) {
    isHandlingAuthAction = false;
    setButtonsDisabled(false);
    loginBtn.textContent = "Login";
    showMessage(getFriendlyAuthError(err.code));
    triggerShake();
  }
});

// Google Sign-In
googleBtn.addEventListener("click", async () => {
  isHandlingAuthAction = true;
  setButtonsDisabled(true);
  googleBtnText.textContent = "Connecting to Google...";

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    showMessage("Signed in with Google! Syncing...", true);
    await syncUserOnLogin(cred.user);
    window.location.href = "dashboard.html";
  } catch (err) {
    if (
      err.code === "auth/popup-blocked" ||
      err.code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, googleProvider);
      return;
    }

    isHandlingAuthAction = false;
    setButtonsDisabled(false);
    googleBtnText.textContent = "Continue with Google";

    if (err.code !== "auth/popup-closed-by-user") {
      showMessage(getFriendlyAuthError(err.code));
      triggerShake();
    }
  }
});

initAuthPage();
