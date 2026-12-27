import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  browserPopupRedirectResolver,
  inMemoryPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from "firebase/auth";
const state = location.hash.slice(1);
history.replaceState(null, "", location.pathname);
const button = document.querySelector("button"),
  status = document.querySelector("#status");
async function init() {
  if (!state || window.top !== window.self) throw Error();
  const config = await (await fetch("/firebase-config.json")).json();
  const auth = initializeAuth(initializeApp(config), {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  button.disabled = false;
  button.onclick = async () => {
    button.disabled = true;
    status.textContent = "Choose your Google account in the popup.";
    try {
      const result = await signInWithPopup(auth, provider);
      const idToken = GoogleAuthProvider.credentialFromResult(result)?.idToken;
      if (!idToken) throw Error();
      const r = await fetch("/google/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state, idToken }),
      });
      if (!r.ok) throw Error();
      button.hidden = true;
      status.textContent =
        "Return to ChessLab to finish signing in. You can close this tab.";
    } catch (e) {
      status.textContent =
        e.code === "auth/popup-blocked"
          ? "Allow popups for this page and try again."
          : "Sign-in did not finish. Retry here or restart from Friends in ChessLab.";
      button.disabled = false;
    } finally {
      await signOut(auth).catch(() => {});
    }
  };
}
init().catch(() => {
  status.textContent = "Start Google sign-in from Friends in ChessLab.";
});
