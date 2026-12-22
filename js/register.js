import {
  createUserWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  auth,
  clearLocalAppData,
  syncUserOnLogin
} from "./firebase-config.js";

const authCard = document.getElementById("authCard");
const registerForm = document.getElementById("registerForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const confirmPasswordInput = document.getElementById("confirmPassword");
const statusMsg = document.getElementById("statusMsg");
const registerBtn = document.getElementById("registerBtn");

function showMessage(text, isSuccess = false) {
  statusMsg.textContent = text;
  statusMsg.classList.toggle("success", isSuccess);
}

function triggerShake() {
  authCard.classList.remove("shake");
  void authCard.offsetWidth;
  authCard.classList.add("shake");
}

function getFriendlyRegisterError(code) {
  switch (code) {
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/operation-not-allowed":
      return "Enable Email/Password in Firebase Console → Authentication.";
    default:
      return "Could not create account. Check your connection and try again.";
  }
}

[emailInput, passwordInput, confirmPasswordInput].forEach((input) => {
  input.addEventListener("input", () => {
    input.classList.remove("input-error");
    if (statusMsg.textContent && !statusMsg.classList.contains("success")) {
      showMessage("");
    }
  });
});

document.querySelectorAll(".toggle-password").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetInput = document.getElementById(btn.dataset.target);
    const eyeOpen = btn.querySelector(".eye-open");
    const eyeClosed = btn.querySelector(".eye-closed");
    const isHidden = targetInput.type === "password";

    targetInput.type = isHidden ? "text" : "password";
    eyeOpen.classList.toggle("hidden", isHidden);
    eyeClosed.classList.toggle("hidden", !isHidden);
    btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
  });
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  const confirmPassword = confirmPasswordInput.value;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email || !password || !confirmPassword) {
    if (!email) emailInput.classList.add("input-error");
    if (!password) passwordInput.classList.add("input-error");
    if (!confirmPassword) confirmPasswordInput.classList.add("input-error");
    showMessage("Please fill in all fields.");
    triggerShake();
    return;
  }

  if (!emailPattern.test(email)) {
    emailInput.classList.add("input-error");
    showMessage("Please enter a valid email address.");
    triggerShake();
    return;
  }

  if (password.length < 6) {
    passwordInput.classList.add("input-error");
    showMessage("Password must be at least 6 characters.");
    triggerShake();
    return;
  }

  if (password !== confirmPassword) {
    confirmPasswordInput.classList.add("input-error");
    showMessage("Passwords do not match. Please re-enter.");
    triggerShake();
    return;
  }

  registerBtn.disabled = true;
  registerBtn.textContent = "Creating account...";

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await syncUserOnLogin(cred.user);

    // Sign out cleanly so you can sign in on the Login screen
    await signOut(auth);
    localStorage.removeItem("mt_current_user");
    clearLocalAppData();

    showMessage("Account created! Redirecting to Sign in...", true);
    setTimeout(() => {
      window.location.href = "index.html";
    }, 800);
  } catch (err) {
    registerBtn.disabled = false;
    registerBtn.textContent = "Create Account";
    if (err.code === "auth/email-already-in-use") {
      emailInput.classList.add("input-error");
    }
    showMessage(getFriendlyRegisterError(err.code));
    triggerShake();
  }
});
