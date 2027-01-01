import Link from "next/link";
import PageShell from "./PageShell";
import css from "./guide.module.css";
import type {ReactNode} from "react";
export default function Guide({title,intro,children,effectiveDate}:{title:string;intro:string;children:ReactNode;effectiveDate?:string}){
 return <PageShell title={title}><article className={css.guide}>
   {effectiveDate&&<small>Effective {effectiveDate}</small>}
   <p className={css.lead}>{intro}</p>
   {children}
   <div className={css.return}><Link href="/vault">Return to the Vault</Link></div>
 </article></PageShell>;
}
