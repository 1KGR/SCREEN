import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./styles/cinemaTokens.css";
import "./styles/tokens.css";
import { App } from "./App";
import { PetReactionProvider } from "./components/DrScreenplayPetDock";
import { StudioErrorBoundary } from "./components/StudioErrorBoundary";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StudioErrorBoundary>
      <PetReactionProvider>
        <App />
      </PetReactionProvider>
    </StudioErrorBoundary>
  </StrictMode>,
);
