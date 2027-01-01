import type { Metadata } from "next";
import Image from "next/image";

import CollectorGreeting from "@/components/CollectorGreeting";
import VaultAccountLink from "./VaultAccountLink";
import "./storefront.css";
import { readPageContent } from "@/lib/content/server";
import { PAGE_CONTENT_DEFAULTS } from "@/lib/content/defaults";
export const dynamic = "force-dynamic";

const vaultUrl = "/vault";

export const metadata: Metadata = {
  title: "ShadowFox Cards | Hockey & Baseball Cards",
  description:
    "Find your next hockey or baseball card in the ShadowFox Cards eBay shop, or open the ShadowFox Sports Card Vault to track your collection.",
  alternates: { canonical: "https://www.shadowfoxcards.ca/" },
  openGraph: {
    title: "ShadowFox Cards",
    description:
      "Shop our hockey and baseball cards on eBay, or open the ShadowFox Sports Card Vault.",
    url: "https://www.shadowfoxcards.ca/",
    siteName: "ShadowFox Cards",
    type: "website",
  },
};

export default async function ShopLandingPage() {
  const content = await readPageContent("shop").catch(
    () => PAGE_CONTENT_DEFAULTS.shop,
  );

  // Curated seller photos. Keep inventory separate from private Vault records.
  const featured = [
    {id:"257831164934", photo:"/store/wayne.webp", title:"1990–91 Upper Deck Wayne Gretzky hologram"},
    {id:"257882584324", photo:"/store/baseball.webp", title:"2019 Topps Gypsy Queen Vladimir Guerrero Jr. autographed rookie, PSA 8"}
  ].map(card=>({...card,url:"https://www.ebay.ca/itm/"+card.id}));
  return <div className="sfShop">
    <a className="skipLink" href="#storefront">Skip to content</a>
    <div className="shopTop">
    <header><div className="wrap">
<a className="logo" href="/" aria-label="ShadowFox Sports Cards home"><Image src="/icons/shadowfox-192.png" width={63} height={63} priority alt="" /><span>Shadow<b>Fox</b><small>Sports Cards</small></span></a>
<nav className="links" id="links"><a className="active" href="/">Home</a><a href={vaultUrl}>Sports Card Vault</a><a href="/help">Help Centre</a><a href="/faq">FAQ</a></nav>
<VaultAccountLink vaultUrl={vaultUrl}>
<svg aria-hidden="true"
  className="lucide lucide-user-round"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <circle cx="12" cy="8" r="5" />
  <path d="M20 21a8 8 0 0 0-16 0" />
</svg>
</VaultAccountLink>
</div></header>
<CollectorGreeting className="overviewGreeting shopGreeting" />
</div>
<main id="storefront">
<section className="hero"><div className="stripe"></div><div className="wrap">
<div className="copy"><div className="eyebrow guestEyebrow">{content.heroEyebrow}</div>
<h1>{content.heroTitle === PAGE_CONTENT_DEFAULTS.shop.heroTitle ? <>Find your next<span>favorite card.</span></> : content.heroTitle}</h1>
<p>{content.heroSubtitle}</p>
<div className="actions"><a className="btn primary" href={content.ebayUrl} target="_blank" rel="noopener">{content.shopLabel}
<svg aria-hidden="true"
  className="lucide lucide-arrow-up-right"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <path d="M7 7h10v10" />
  <path d="M7 17 17 7" />
</svg>
</a><a className="btn line" href={vaultUrl}>
<svg aria-hidden="true"
  className="lucide lucide-vault"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <rect width="18" height="18" x="3" y="3" rx="2" />
  <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
  <path d="m7.9 7.9 2.7 2.7" />
  <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
  <path d="m13.4 10.6 2.7-2.7" />
  <circle cx="7.5" cy="16.5" r=".5" fill="currentColor" />
  <path d="m7.9 16.1 2.7-2.7" />
  <circle cx="16.5" cy="16.5" r=".5" fill="currentColor" />
  <path d="m13.4 13.4 2.7 2.7" />
  <circle cx="12" cy="12" r="2" />
</svg>
 {content.vaultLabel}</a></div>
<div className="note">
<svg aria-hidden="true"
  className="lucide lucide-shield-check"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
  <path d="m9 12 2 2 4-4" />
</svg>
 {content.purchaseNote}</div></div>
<div className="stage">
  {featured.map(item=><a className="photo" key={item.id} href={item.url} target="_blank" rel="noopener noreferrer" aria-label={item.title + " on eBay"}>
    <Image src={item.photo} alt={item.title} width={440} height={650} priority />
  </a>)}
</div>
</div></section>
<section className="features"><div className="wrap">
<a className="feature" href={featured[0].url}><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24"><path d="M17.68 4H14.3L12.56 8C12.53 8.04 12.45 8.22 12.31 8.5S12.06 9.04 12 9.19L9.7 4H6.32L10.41 12.84C10.5 13.06 10.73 13.59 11.11 14.43C11.5 15.28 11.78 15.91 12 16.35L13.41 19.44C13.6 19.78 13.89 19.95 14.3 19.95L19 20V16H15L13.6 12.84L17.68 4M20.03 16V20H22V17C22 16.73 21.91 16.5 21.72 16.28C21.53 16.08 21.3 16 21 16H20.03M5 16V20L9.7 19.95C10.11 19.95 10.4 19.78 10.59 19.44L11.44 17.5L9.84 14.06L9 16H5M2 20H3.97V16H3C2.7 16 2.47 16.08 2.28 16.28C2.09 16.5 2 16.73 2 17V20Z" /></svg><div><h2>{content.hockeyTitle}
<svg aria-hidden="true"
  className="lucide lucide-arrow-right"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <path d="M5 12h14" />
  <path d="m12 5 7 7-7 7" />
</svg>
</h2><p>{content.hockeyText}</p></div></a>
<a className="feature" href={featured[1].url}><svg aria-hidden="true"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
  className="icon icon-tabler icons-tabler-outline icon-tabler-ball-baseball"
>
  <path stroke="none" d="M0 0h24v24H0z" fill="none"/>
  <path d="M5.636 18.364a9 9 0 1 0 12.728 -12.728a9 9 0 0 0 -12.728 12.728z" />
  <path d="M12.495 3.02a9 9 0 0 1 -9.475 9.475" />
  <path d="M20.98 11.505a9 9 0 0 0 -9.475 9.475" />
  <path d="M9 9l2 2" />
  <path d="M13 13l2 2" />
  <path d="M11 7l2 1" />
  <path d="M7 11l1 2" />
  <path d="M16 11l1 2" />
  <path d="M11 16l2 1" />
</svg><div><h2>{content.baseballTitle}
<svg aria-hidden="true"
  className="lucide lucide-arrow-right"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <path d="M5 12h14" />
  <path d="m12 5 7 7-7 7" />
</svg>
</h2><p>{content.baseballText}</p></div></a>
<a className="feature" href={vaultUrl}>
<svg aria-hidden="true"
  className="lucide lucide-vault"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <rect width="18" height="18" x="3" y="3" rx="2" />
  <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
  <path d="m7.9 7.9 2.7 2.7" />
  <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
  <path d="m13.4 10.6 2.7-2.7" />
  <circle cx="7.5" cy="16.5" r=".5" fill="currentColor" />
  <path d="m7.9 16.1 2.7-2.7" />
  <circle cx="16.5" cy="16.5" r=".5" fill="currentColor" />
  <path d="m13.4 13.4 2.7 2.7" />
  <circle cx="12" cy="12" r="2" />
</svg>
<div><h2>{content.vaultTitle}
<svg aria-hidden="true"
  className="lucide lucide-arrow-right"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
>
  <path d="M5 12h14" />
  <path d="m12 5 7 7-7 7" />
</svg>
</h2><p>{content.vaultText}</p></div></a>
</div></section></main>
<footer><div className="wrap"><span>© {new Date().getFullYear()} ShadowFox Cards · {content.footerText}</span><nav aria-label="Support and policies"><a href="/android">Android app</a><a href="/install">Install Sports Card Vault</a><a href="/help/contact">Contact support</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></div></footer>
  </div>
}
