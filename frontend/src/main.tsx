import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./styles/cinemaTokens.css";
import "./styles/tokens.css";
import { App } from "./App";
import { PetReactionProvider } from "./components/DrScreenplayPetDock";
import { StudioErrorBoundary } from "./components/StudioErrorBoundary";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StudioErrorBoundary>
      <PetReactionProvider>
        <App />
      </PetReactionProvider>
    </StudioErrorBoundary>
  </StrictMode>,
);
