import Guide from "@/components/Guide";
import Link from "next/link";
export const metadata={title:"Terms of Service | ShadowFox Card Vault"};
export default function Terms(){
 return <Guide effectiveDate="December 26, 2026" title="Terms of Service" intro="These terms govern use of the ShadowFox Card Vault web app operated by ShadowFox Cards. By creating an account or using the Vault, you agree to these terms. If you do not agree, do not use the service.">
  <h2>Your account</h2>
  <p>Use an email address you control. Keep your sign-in details confidential, use a trusted device and tell us if you suspect unauthorized access. If you need permission from a parent or guardian to use the service, obtain it first.</p>
  <h2>Your content</h2>
  <p>You keep the rights you have in your uploads. You give ShadowFox Cards and its service providers permission to store, copy, process, display and transmit that content as needed to run the features you use, including scanning, synchronization, support and recovery. Upload only material you have permission to use. Do not include sensitive information in card photos or notes.</p>
  <h2>Acceptable use</h2>
  <p>Use the Vault to manage collections lawfully. Do not access another person’s account without permission, bypass access controls, submit abusive or misleading requests, disrupt the service or use automation that places an unreasonable load on it. We may limit or suspend access to protect users, investigate misuse or comply with law.</p>
  <h2>Check results before relying on them</h2>
  <p>Scans, checklist entries, grades, completion figures and pricing tools can contain errors or become outdated. Verify the physical card and comparable sales. Estimates are informational and do not certify authenticity, establish an appraisal or guarantee a sale price.</p>
  <h2>External services and brands</h2>
  <p>Purchases and checkout from the ShadowFox Cards shop take place on eBay. The Vault records transactions you enter and does not process those purchases. External services have their own terms. Team, league, manufacturer and Tim Hortons names and marks belong to their respective owners. Their appearance identifies cards and sets and does not imply endorsement.</p>
  <h2>Availability and backups</h2>
  <p>Features may change or be unavailable during maintenance or outages. A card saved offline can be lost if the device is lost or its storage is cleared before sync. Keep independent copies of important records. We cannot guarantee uninterrupted access or recovery of every item.</p>
  <h2>Responsibility and your rights</h2>
  <p>To the extent permitted by applicable law, the service is provided as available without warranties of accuracy or fitness for a particular purpose. Nothing in these terms removes mandatory consumer rights or limits liability where the law does not allow it.</p>
  <h2>Closing an account or asking for help</h2>
  <p>You can stop using the Vault at any time. Download your records before requesting account deletion through <Link href="/help/contact">Contact support</Link>. We verify account ownership before making sensitive changes. The <Link href="/privacy">Privacy Policy</Link> describes data use and retention.</p>
  <p>We will post revised terms here with an updated effective date. If you have questions, contact us through the <Link href="/help">Help Centre</Link>.</p>
 </Guide>;
}
