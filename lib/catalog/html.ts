import { parse, type DefaultTreeAdapterTypes as Tree } from "parse5";

type Root = Tree.Element | Tree.Document;
export function documentFrom(html: string) {
  const doc = parse(html);
  // Bound repeated subtree lookups on externally supplied checklists.
  const stack: [Root, number][] = [[doc, 0]];
  while (stack.length) {
    const [parent, depth] = stack.pop()!;
    if (depth > 256) throw new Error("Checklist markup is too deeply nested.");
    for (const child of parent.childNodes) {
      if ("tagName" in child) stack.push([child, depth + 1]);
    }
  }
  return doc;
}

export function attr(node: Tree.Element, key: string) {
  return node.attrs.find(a => a.name === key)?.value;
}
export function hasClass(node: Tree.Element, name: string) {
  return attr(node, "class")?.split(/\s+/).includes(name) ?? false;
}
export function children(root: Root) {
  return root.childNodes.filter((n): n is Tree.Element => "tagName" in n);
}
export function elements(root: Root, ...tags: string[]) {
  const result: Tree.Element[] = [];
  function visit(parent: Root) {
    for (const child of children(parent)) {
      if (tags.includes(child.tagName)) result.push(child);
      visit(child);
    }
  }
  visit(root);
  return result;
}
export function nodeText(node?: Tree.Element, omitClass?: string): string {
  if (!node || (omitClass && hasClass(node, omitClass))) return "";
  return node.childNodes.map(child => "value" in child ? child.value :
    "tagName" in child ? nodeText(child, omitClass) : "").join("");
}
export function ancestor(node: Tree.Element, tag: string) {
  for (let p = node.parentNode; p && "tagName" in p; p = p.parentNode) {
    if (p.tagName === tag) return p;
  }
}
export function links(root: Root, prefix: string) {
  return elements(root, "a").filter(a => attr(a, "href")?.startsWith(prefix));
}
