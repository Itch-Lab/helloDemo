import { getDomain } from "tldts";
import { danger } from "./words.js";
import type { Data } from "../schemas/index.js";
export type Actor = "reverse" | "finder" | "replay";
export type Info = {
  role?: string;
  name?: string;
  text?: string;
  href?: string;
  expand?: boolean;
  card?: boolean;
  password?: boolean;
  submit?: boolean;
  file?: boolean;
  secret?: boolean;
};
export function inside(base: string, url: string, perm: Data<"permissions">) {
  try {
    const u = new URL(url),
      domain = (x: URL) =>
        getDomain(x.hostname, { allowPrivateDomains: true }) ?? x.hostname;
    return (
      /^https?:$/.test(u.protocol) &&
      !u.password &&
      !u.username &&
      (domain(new URL(base)) === domain(u) ||
        perm.allowed_origins.includes(u.origin))
    );
  } catch {
    return false;
  }
}
export function guard(
  actor: Actor,
  action: string,
  el: Info,
  url: string,
  base: string,
  perm: Data<"permissions">,
  permission?: string,
) {
  const label = [el.name, el.text, el.href].join(" ");
  if (
    !inside(base, url, perm) ||
    (el.href !== undefined && !inside(base, el.href, perm))
  )
    return "deny";
  const allow = perm.allow.find(
    (x) =>
      (!permission || x.id === permission) &&
      x.actions.includes(action) &&
      (!x.name_pattern ||
        [el.name, el.text].some(
          (s) => s !== undefined && new RegExp(x.name_pattern!).test(s),
        )) &&
      (!x.url_pattern || new RegExp(x.url_pattern).test(url)),
  );
  if (permission && !allow) return "deny";
  if (["observe", "scroll", "hover", "wait"].includes(action)) return "allow";
  if (
    actor === "reverse" &&
    action !== "open" &&
    !(
      action === "click" &&
      !el.submit &&
      ((el.role === "link" && el.href) ||
        el.role === "tab" ||
        el.role === "menu" ||
        el.expand)
    )
  )
    return "deny";
  if (
    el.file ||
    action === "upload" ||
    action === "download" ||
    el.card ||
    (el.password && el.submit) ||
    danger.test(label)
  )
    return allow?.id ?? "permission";
  return "allow";
}
