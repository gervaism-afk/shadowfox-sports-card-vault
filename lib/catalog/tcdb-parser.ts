import { documentFrom, nodeText, links, attr, ancestor, elements } from "./html";
import type { CatalogSet } from "./types";
import type { PublishedGroup } from "./checklist-parser";
import type { ChecklistEntry } from "../set-completion";
export function tcdbProduct(title: string): Omit<CatalogSet, "url"> | null {
  const match = /^((?:19|20)\d{2})(?:[-–](\d{2}|(?:19|20)\d{2}))?\s+(.+)$/.exec(title.trim());
  if (!match || / - /.test(match[3])) return null;
  const manufacturer = /^(Upper Deck|O-Pee-Chee|Topps|Bowman|Panini|Donruss|Fleer|Leaf|Score|Pinnacle|Pacific)\b/i.exec(match[3]);
  if (!manufacturer) return null;
  const name = manufacturer[1];
  const brand = /^O-Pee-Chee$/i.test(name) ? "Upper Deck" : name;
  const body = match[3].slice(name.length).trim();
  let set = /^O-Pee-Chee$/i.test(name) ? [name, body].filter(Boolean).join(" ") : body || (/^Topps$/i.test(name) ? "Base" : name);
  if (/^tim horton['’]?s$/i.test(set)) set = "Tim Hortons";
  return { year: match[2] ? `${match[1]}-${match[2].slice(-2)}` : match[1], brand, set };
}
export function parseTcdbSets(html: string): CatalogSet[] {
  const doc = documentFrom(html), sets = new Map<string, CatalogSet>();
  links(doc, "/ViewSet.cfm/sid/").forEach(element => {
    const href = attr(element, "href") || "";
    if (!/^\/ViewSet\.cfm\/sid\/\d+\/[A-Za-z0-9%_.-]+$/.test(href)) return;
    const product = tcdbProduct(nodeText(element));
    if (!product) return;
    const url = "https://www.tcdb.com" + href.replace("/ViewSet.cfm/", "/Checklist.cfm/");
    sets.set(url, { ...product, url });
  });
  return [...sets.values()];
}
export function parseTcdbChecklist(html: string, sid: string) {
  const doc = documentFrom(html), entries = new Map<string, ChecklistEntry>();
  links(doc, "/ViewCard.cfm/sid/" + sid + "/cid/").forEach(element => {
    const number = nodeText(element).trim();
    if (!number || number.length > 40 || !/^[A-Za-z0-9][A-Za-z0-9.\/-]*$/.test(number)) return;
    const row = ancestor(element, "tr");
    if (!row) return;
    const names = [...new Set(links(row, "/Person.cfm/").map(e => nodeText(e).trim()))];
    if (!names.length) {
      const description = nodeText(elements(row, "td").find(e => ["45%", "50%"].includes(attr(e, "width") || ""))).replace(/\s+/g, " ").trim();
      if (description) names.push(description.replace(/\s+(RC|AU|MEM)\b.*$/, ""));
    }
    const teams = [...new Set(links(row, "/Team.cfm/").map(e => nodeText(e).trim()))];
    if (!names.length || names.join(" / ").length > 150 || teams.join(" / ").length > 150) return;
    const flags = elements(row, "td").map(cell => nodeText(cell)).join(" ");
    entries.set(number.toUpperCase(), { number, player: names.join(" / "), team: teams.join(" / "), subset: "", parallel: "", rookie: /\bRC\b/.test(flags), autograph: /\bAU\b/.test(flags), relicPatch: /\bMEM\b/.test(flags) });
  });
  let pages = 1;
  for (const a of links(doc, "?PageIndex=")) {
    const value = attr(a, "href")!.slice(11);
    if (/^\d+$/.test(value)) pages = Math.max(pages, Number(value));
  }
  return { entries: [...entries.values()], pages };
}
export function tcdbGroups(entries: ChecklistEntry[]): PublishedGroup[] {
  const numbers = new Set(entries.map(entry => entry.number.toUpperCase()));
  // TCDB appends a/b/c to distinguish versions of the same printed number.
  // Some releases list the primary card as "1a", without a plain "1" row.
  // Use that primary version once under its printed number; omit the other
  // image variants rather than treating them as extra base cards.
  const base = entries.flatMap(entry => {
    const alternate = /^(\d+)([a-z]+)$/i.exec(entry.number);
    if (!alternate) return [entry];
    if (numbers.has(alternate[1]) || alternate[2].toLowerCase() !== "a") return [];
    return [{ ...entry, number: alternate[1] }];
  });
  return base.length ? [{ id: "base-complete", label: "Complete published set", subset: "", parallel: "", entries: base }] : [];
}
