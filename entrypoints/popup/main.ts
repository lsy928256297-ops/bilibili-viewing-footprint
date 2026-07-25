import {
  CircleAlert,
  Footprints,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  VideoOff,
  createIcons
} from "lucide";
import { browser } from "wxt/browser";
import { PopupApp, type PopupMessenger } from "../../src/popup/popup-app";
import "./style.css";

const root = document.querySelector<HTMLElement>("#app");

const messenger: PopupMessenger = {
  async getActiveTab() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab ? { id: tab.id, url: tab.url } : null;
  },
  send(tabId, command) {
    return browser.tabs.sendMessage(tabId, command);
  }
};

if (root) {
  const app = new PopupApp(root, messenger, (iconRoot) => {
    createIcons({
      root: iconRoot,
      icons: {
        CircleAlert,
        Footprints,
        LoaderCircle,
        RefreshCw,
        ShieldCheck,
        Trash2,
        VideoOff
      },
      attrs: {
        width: 18,
        height: 18,
        "stroke-width": 2
      }
    });
  });

  void app.start();
}
