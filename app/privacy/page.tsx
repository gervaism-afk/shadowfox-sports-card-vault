import Link from "next/link";
import Guide from "@/components/Guide";
export const metadata={title:"Privacy Policy | ShadowFox Card Vault"};
export default function Privacy(){
 return <Guide policy title="Privacy Policy" intro="ShadowFox Cards operates Card Vault. This policy covers the Vault web app, its embedded album tracker and the support form. You can read these pages and ask for help without an account.">
  <h2>Accounts and collections</h2>
  <p>We use your email address, username, account ID and sign-in information to authenticate you, recover access, apply permissions and keep your collection separate from other accounts. Supabase handles password authentication.</p>
  <p>Resend processes the email address and private link needed to deliver a password reset. To limit repeated requests, Card Vault records the request time and keyed hashes of the email and network address. Each new request clears entries older than an hour.</p>
  <p>We store the information you choose to save, including card photos, notes, grades, prices, binders, wish lists, checklists, purchase and sale records, album quantities and visibility settings. We use it to display, organize, sync, export and recover your collection. Collection records and uploaded photos are private to your account under normal use. Authorized administrators can access information needed for support, security, backups and service operation.</p>
  <h2>Beta testing</h2>
  <p>For invitations sent through Card Vault, administrators record your name, email address, invitation and sending status. Our email provider processes the message to send your link. When you join with an invitation, we record its use and link it to your account. Feedback, bug descriptions and any device details you provide are visible to you and Vault administrators. We use them to investigate problems and improve the app. Reports are removed when your account is deleted. Do not include passwords or private codes.</p>
  <h2>Devices and local storage</h2>
  <p>Your browser stores session information, display preferences, cached app files and pending offline entries. Remember me keeps your sign-in across browser sessions. We use device identifiers, labels, last-seen times and sync status to show you which devices have connected. A shared or unlocked device may expose local data.</p>
  <p>The embedded Tim Hortons tracker uses a separate browser storage area linked to your Vault account. Quantities and hidden settings sync with the Vault. Tracker-specific photos, sales and custom lists stay in that browser. Export anything you need and finish pending uploads before clearing site data.</p>
  <h2>Optional scans and pricing</h2>
  <p>When you select Identify Card, we send the selected front and optional back photos to an AI service through OpenRouter and its model provider, or directly to OpenAI. This happens before you save the card. Crop out personal information. You can type the details instead. The text recognition fallback runs on your device.</p>
  <p>Sold-price searches may send card details such as player, set, number, year and grade to Apify to look up eBay listings. We cache lookup results. Requests for external checklists, reference images and listings can also disclose technical information such as your IP address to those sites.</p>
  <h2>Support, service providers and monitoring</h2>
  <p>We use Vercel for hosting and private recovery storage, and Supabase for accounts, database records and photo storage. Service providers may process data outside your province or country, where different laws may apply. Network and service logs may include IP addresses, browser details, timestamps and requested paths.</p>
  <p>To troubleshoot failures we group reports by error category, time and frequency. The alert records exclude raw error messages, card contents and email addresses. Our external health check receives a general status. The public status endpoint indicates whether the service needs attention without showing request details.</p>
  <p>When you contact us we collect your reply email, topic and message for support. We use a keyed code derived from the network address to limit repeated submissions. An administrator may reply by email. Avoid sending passwords, payment information or unrelated personal information.</p>
  <h2>Retention and recovery</h2>
  <p>We keep account and collection data while needed to provide the service. Card change history and daily recovery points normally cover 30 days. Private disaster recovery copies use a 30-day window and keep at least seven successful copies when available, so older copies may remain longer. Deleting an item does not immediately remove it from every backup.</p>
  <p>Support requests are scheduled for daily removal after 90 days. Email correspondence, administrative records and provider logs may have separate retention periods. We may retain records to address disputes, protect the service or meet legal obligations. Copies you export remain under your control.</p>
  <h2>Your choices and privacy questions</h2>
  <p>Use <Link href="/account">Account settings</Link> to update your username or sign out, and the <Link href="/backup">Sync &amp; Backup Centre</Link> to download your data. You can skip optional tools. To request access, correction, withdrawal of consent or deletion, or raise a complaint, <Link href="/help/contact">contact the ShadowFox Cards administrator</Link> and select Privacy, access or deletion. We may need to verify ownership first. Removing data needed for a feature may prevent its use.</p>
  <p>We will post changes here with a new effective date. See the <Link href="/terms">Terms of Service</Link> for rules about using the Vault.</p>
 </Guide>;
}
