import "@fontsource-variable/red-hat-display";
import "@fontsource-variable/red-hat-text";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Admin from "./Admin";
import Home from "./Home";
import "./styles.css";

const isAdmin = location.pathname.replace(/\/$/, "") === "/admin";
createRoot(document.getElementById("root")!).render(<StrictMode>{isAdmin ? <Admin /> : <Home />}</StrictMode>);
