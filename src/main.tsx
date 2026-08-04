import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import VinGenerator from "../app/vin-generator";
import "../app/globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <VinGenerator />
  </StrictMode>,
);
