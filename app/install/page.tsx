import Link from "next/link";
import Guide from "@/components/Guide";
import { InstallAction } from "@/components/AppInstall";

export const metadata = { title: "Install Card Vault | ShadowFox" };

export default function InstallPage() {
  return <Guide title="Install Card Vault" intro="Open your collection from the ShadowFox Sports Cards icon. Install once on each device, then sign in with the same account to keep your cards in sync.">
    <InstallAction />
    <h2>Installation steps</h2>
    <details>
      <summary>iPhone or iPad · Safari</summary>
      <ol>
        <li>Open <a href="/vault">your Vault</a> in Safari. Tap Share, sometimes under More.</li>
        <li>Choose <strong>Add to Home Screen</strong>. If it’s missing, scroll to Edit Actions and add it.</li>
        <li>Leave <strong>Open as Web App</strong> on if shown, then tap Add.</li>
      </ol>
    </details>
    <details>
      <summary>Android · Chrome</summary>
      <ol>
        <li>Open <a href="/vault">your Vault</a> in Chrome and tap the three dots.</li>
        <li>Choose <strong>Add to Home screen</strong>, then Install app or Install. Confirm the prompt.</li>
      </ol>
      <p>The separate <Link href="/android">Android download</Link> is optional. You only need one version.</p>
    </details>
    <details>
      <summary>Windows, Mac or Chromebook · Chrome or Edge</summary>
      <ol>
        <li>Look for the install icon in the address bar or open the three-dot menu.</li>
        <li>In Chrome, choose <strong>Cast, save and share</strong>, then Install page as app. In Edge, look under Apps for <strong>Install this site as an app</strong>.</li>
        <li>Confirm Install. On Windows, right-click the running app on your taskbar to pin it.</li>
      </ol>
    </details>
    <details>
      <summary>Mac · Safari</summary>
      <p>On macOS Sonoma or later, open <a href="/vault">your Vault</a> in Safari. Choose File, then <strong>Add to Dock</strong>. Name it Card Vault and click Add.</p>
    </details>
    <h2>Can’t find the install option?</h2>
    <p>Check your apps for Card Vault or ShadowFox first. Open this site in a regular browser window outside any email or social app. If needed, update your browser and try again.</p>
    <p>Open the app online the first time. Before switching devices, check the <Link href="/backup">Sync &amp; Backup Centre</Link> for unsent changes.</p>
  </Guide>;
}
