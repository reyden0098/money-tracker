(function () {
  const PROTECTED_PAGES = [
    "dashboard.html",
    "wallet.html",
    "analytics.html",
    "profile.html"
  ];

  function getCurrentPage() {
    const cleanPath = window.location.pathname.replace(/\/+$/, "");
    let slug = (cleanPath.split("/").pop() || "").toLowerCase();
    if (!slug) return "index.html";
    if (!slug.endsWith(".html")) slug += ".html";
    return slug;
  }

  function getValidUser() {
    try {
      const raw = localStorage.getItem("mt_current_user");
      if (!raw) return null;
      const user = JSON.parse(raw);
      if (!user || typeof user !== "object") return null;

      const hasEmail =
        typeof user.email === "string" &&
        user.email.trim() !== "" &&
        user.email.trim() !== "user@moneytracker.app";
      const hasUid =
        typeof user.uid === "string" && user.uid.trim() !== "";
      const hasCustomName =
        typeof user.name === "string" &&
        user.name.trim() !== "" &&
        user.name.trim() !== "User";

      if (!hasEmail && !hasUid && !hasCustomName) return null;
      return user;
    } catch {
      return null;
    }
  }

  function lockLocalStorageWrites() {
    try {
      const origSetItem = Storage.prototype.setItem;
      const origRemoveItem = Storage.prototype.removeItem;
      const origClear = Storage.prototype.clear;

      Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage) return;
        return origSetItem.call(this, key, value);
      };
      Storage.prototype.removeItem = function (key) {
        if (this === window.localStorage) return;
        return origRemoveItem.call(this, key);
      };
      Storage.prototype.clear = function () {
        if (this === window.localStorage) return;
        return origClear.call(this);
      };
    } catch {
      // Ignore if browser restricts Storage prototype overrides
    }
  }

  function deriveCleanName(user) {
    if (!user) return "";
    const rawName = typeof user.name === "string" ? user.name.trim() : "";
    if (rawName && rawName !== "Google User" && rawName !== "User") {
      return rawName;
    }
    if (typeof user.email === "string" && user.email.includes("@")) {
      const prefix = user.email.trim().split("@")[0];
      if (prefix) {
        return prefix.charAt(0).toUpperCase() + prefix.slice(1);
      }
    }
    return "";
  }

  function applyGreetingFallback() {
    const user = getValidUser();
    const cleanName = deriveCleanName(user);
    if (!cleanName) return;

    const userNameEl = document.getElementById("userName");
    if (
      userNameEl &&
      (userNameEl.textContent === "User" ||
        userNameEl.textContent === "Google User")
    ) {
      userNameEl.textContent = cleanName;
    }

    const profileNameEl = document.getElementById("profileDisplayName");
    if (
      profileNameEl &&
      (profileNameEl.textContent === "User" ||
        profileNameEl.textContent === "Google User")
    ) {
      profileNameEl.textContent = cleanName;
    }
  }

  function enforceAuth() {
    const currentPage = getCurrentPage();
    if (!PROTECTED_PAGES.includes(currentPage)) {
      return true;
    }

    const user = getValidUser();

    if (!user) {
      document.documentElement.style.visibility = "hidden";
      if (currentPage !== "dashboard.html") {
        sessionStorage.setItem("mt_redirect_after_login", currentPage);
      } else {
        sessionStorage.removeItem("mt_redirect_after_login");
      }
      lockLocalStorageWrites();
      window.location.replace("index.html");
      return false;
    }

    const pendingPage = sessionStorage.getItem("mt_redirect_after_login");
    if (pendingPage) {
      sessionStorage.removeItem("mt_redirect_after_login");
      if (
        PROTECTED_PAGES.includes(pendingPage) &&
        pendingPage !== currentPage
      ) {
        document.documentElement.style.visibility = "hidden";
        window.location.replace(pendingPage);
        return false;
      }
    }

    document.documentElement.style.visibility = "";
    return true;
  }

  if (enforceAuth()) {
    window.addEventListener("DOMContentLoaded", function () {
      setTimeout(applyGreetingFallback, 0);
    });
  }

  window.addEventListener("pageshow", function () {
    if (enforceAuth()) {
      setTimeout(applyGreetingFallback, 0);
    }
  });
})();
