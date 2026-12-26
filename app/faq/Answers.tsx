"use client";
import Link from "next/link";
import {useEffect,useState} from "react";

const answers=[
 ["first-card","How do I add my first card?","Sign in, choose Guided card entry, pick Hockey or Baseball and enter a player or team name. Add the season, set, number and quantity if you know them. Review the details and select Save card. You can add photos and a grade later.","/manual?guide=1","Guided card entry"],
 ["scanning","What if the scanner gets a card wrong?","Lay the card flat in even light. Include all four corners and avoid glare. Add the back if available, then select Identify Card. This sends the images for AI processing. Review the player, year, set and number. Correct any field before saving or use manual entry without AI.","/scan?guide=1","Scan with tips"],
 ["duplicates","How do I record duplicates or different versions?","For another identical copy, increase the quantity on the existing card. For a parallel, variation or different grade, enter the distinguishing details and save a separate entry. Total cards counts copies. Unique cards counts saved entries.","/collection","All cards"],
 ["albums","Where do I track Tim Hortons cards?","Open Tim Horton Collections and choose the album and subset. Mark your cards there. These album counts are separate from All Cards. Adding a regular card does not mark a checklist entry. Use the same Vault account on both devices for automatic album sync.","/tim-hortons","Tim Horton Collections"],
 ["hidden","Do hidden albums or subsets affect completion and printing?","Hidden subsets are excluded from set completion. Hidden collections are excluded from overall completion and all-years printing. Hiding keeps your counts. Use Hide All and show only what you collect. Check visibility before printing your list.","/tim-hortons","Manage albums"],
 ["sync","Why do my phone and PC show different cards?","Check that both devices use the same Vault account and are online. Open the Vault on the device where you made the change and let pending uploads finish. Refresh the other device and check the last sync time. For Tim Hortons, open the album tracker inside the Vault on both devices. Its standalone private key is separate.","/backup","Sync & Backup Centre"],
 ["offline","Can I add cards offline?","Open the Vault online first on that device. When offline, add cards manually. Saved on this device means the entry is waiting to upload. Reconnect with the Vault open and signed in. Don’t clear site data or switch devices until the upload finishes.","/manual","Enter manually"],
 ["undo","How can I recover a deleted card or undo an edit?","Open Recently deleted & edit history in the Sync & Backup Centre. Review the change and use the available restore or undo action. History is kept for 30 days. If you see a conflict, check the newer version before making another change.","/backup#history","Review history"],
 ["backup","How do I download or restore a backup?","Choose Download backup and select Include card photos if needed. File backups support up to 2,000 entries and have a size limit. For larger collections, use Print & export in All Cards for a JSON export. A card export is not a full backup. To restore a backup file, choose Restore from file and review the proposed changes first.","/backup","File backups"],
 ["print","How do I print or export my collection?","Open All Cards, set your filters and choose Print & export. Check whether you’re exporting matches or all entries. Exports cover the selected results across pages. For album checklists use the print options inside Tim Horton Collections.","/collection","All cards"],
 ["pricing","Are the prices guaranteed?","No. Estimates are in Canadian dollars. Verify the exact printing, parallel, condition and grade against recent sales. Saved estimates and purchase or sale records are separate. The Vault does not complete trades or guarantee a sale price.","/market","Market pricing"],
 ["password","How do I reset my password or stay signed in?","Choose Forgot Password on the sign-in page and use your account email. New passwords need at least 12 characters. Use Remember me on this device only on a trusted phone or computer. On a shared device, sign out when finished.","/login","Sign in"],
 ["privacy","How do I request my data or delete my account?","Download a backup first if you need a copy. Choose Privacy, access or deletion on the contact form. Say what you want to access, correct or delete. The administrator must verify ownership before acting. Never include a password or reset link.","/help/contact","Contact support"]
];
export default function Answers(){
 const [q,setQ]=useState("");
 const term=q.trim().toLowerCase();
 const matches=answers.filter(([id,title,text])=>[id,title,text].join(" ").toLowerCase().includes(term));
 useEffect(()=>{
   function show(){
     const selected=answers.find(([id])=>"#"+id===window.location.hash);
     if(!selected)return;
     setQ("");
     requestAnimationFrame(()=>{
       const item=document.getElementById(selected[0]);
       if(item instanceof HTMLDetailsElement){item.open=true;item.scrollIntoView({block:"start"});}
     });
   }
   show();window.addEventListener("hashchange",show);return()=>window.removeEventListener("hashchange",show);
 },[]);
 return <>
   <label>Search FAQs<input type="search" className="input" placeholder="Try sync, photos or backup" value={q} onChange={e=>setQ(e.target.value)}/></label>
   <p role="status">{matches.length?matches.length+(matches.length===1?" answer":" answers"):"No matches. Try a different keyword."}</p>
   {matches.map(([id,title,text,url,label])=><details key={id} id={id} style={{scrollMarginTop:100}}>
    <summary>{title}</summary><p>{text}</p><p><Link href={url}>{label}</Link></p>
   </details>)}
   <h2>Still need help?</h2><Link href="/help/contact">Send a support request</Link>
 </>;
}
