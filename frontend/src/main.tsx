import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./styles/cinemaTokens.css";
import "./styles/tokens.css";
import { App } from "./App";
import { PetReactionProvider } from "./components/DrScreenplayPetDock";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PetReactionProvider>
      <App />
    </PetReactionProvider>
  </StrictMode>,
);
