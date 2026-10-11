import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter } from "react-router-dom";
import "bootstrap/dist/css/bootstrap.min.css";
import { Provider } from "react-redux";
import { store } from "./redux/store";
import { ThemeProvider } from "./context/ThemeContext.tsx";
import { SessionProvider } from "./context/SessionContext";
import { SiteSettingsProvider } from "./context/SiteSettingsContext";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider store={store}>
      <ThemeProvider>
        <SessionProvider>
          <SiteSettingsProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </SiteSettingsProvider>
        </SessionProvider>
      </ThemeProvider>
    </Provider>
  </StrictMode>,
);
