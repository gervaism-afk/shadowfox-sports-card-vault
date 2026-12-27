import Link from "next/link";
import Guide from "@/components/Guide";
import VaultIcon from "@/components/VaultIcon";
import css from "@/components/guide.module.css";
export const metadata={title:"Help Centre | ShadowFox Card Vault"};
const links=[
 ["plus","Add a card","Start with a player or team. Review the card before you save it.","/faq#first-card"],
 ["scan","Scan a card","Get a clearer photo or correct an identification.","/faq#scanning"],
 ["cup","Tim Horton Collections","Track albums, hide subsets and print a checklist.","/faq#albums"],
 ["shield","Sync and recovery","Check devices, find missing cards and restore changes.","/faq#sync"],
 ["stack","Install Card Vault","Add the Vault to your home screen, taskbar or Dock.","/install"],
 ["grid","Frequently asked questions","Search all answers, including sign-in and account help.","/faq"],
 ["arrow","Feedback & bugs","Suggest a change, report a problem or check your reports.","/beta"],
 ["arrow","Contact support","Send a private question or request access, correction or deletion.","/help/contact"]
];
export default function Help(){
 return <Guide title="Help Centre" intro="Choose a topic to find instructions for your phone or computer. You can read the guides and contact support without signing in.">
   <div className={css.tiles}>{links.map(([icon,title,text,href])=><Link key={href} href={href}><VaultIcon name={icon} size={23}/><strong>{title}</strong><span>{text}</span></Link>)}</div>
   <h2>Can’t get into your account?</h2>
   <p>Open <Link href="/login">Sign in</Link>, choose <strong>Forgot Password</strong> and enter your account email. Check your spam folder for the reset link. If you no longer have access to that email, <Link href="/help/contact">contact support</Link>.</p>
 </Guide>;
}
