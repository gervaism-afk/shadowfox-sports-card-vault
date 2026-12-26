import Link from "next/link";
import css from "./guide.module.css";
export default function SupportLinks(){
 return <nav className={css.footer} aria-label="Support and policies">
  <Link href="/help">Help Centre</Link><Link href="/install">Install Card Vault</Link><Link href="/faq">FAQs</Link><Link href="/help/contact">Contact support</Link>
  <Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Service</Link>
 </nav>;
}
