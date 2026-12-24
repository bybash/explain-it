import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { applyKeptTheme } from "./theme.ts";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
applyKeptTheme();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
