import Link from "next/link";
import PageShell from "./PageShell";
import css from "./guide.module.css";
import type {ReactNode} from "react";
export default function Guide({title,intro,children,effectiveDate}:{title:string;intro:string;children:ReactNode;effectiveDate?:string}){
 return <PageShell><article className={css.guide}>
   <div className="vaultEyebrow">ShadowFox Card Vault</div>
   <h1 className="pageTitle">{title}</h1>
   {effectiveDate&&<small>Effective {effectiveDate}</small>}
   <p className={css.lead}>{intro}</p>
   {children}
   <div className={css.return}><Link href="/vault">Return to the Vault</Link></div>
 </article></PageShell>;
}
