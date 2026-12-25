import { createRoot } from "react-dom/client";
import { getSettings } from "../shared/storage";
import OptionsApp from "./OptionsApp";

async function bootstrap(): Promise<void> {
  const settings = await getSettings();
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.style.colorScheme = settings.theme === "dark" ? "dark" : "light";
  const container = document.getElementById("root");
  if (!container) return;
  createRoot(container).render(<OptionsApp />);
}

void bootstrap();
