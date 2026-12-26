import type { Page, Locator } from "playwright";
import { openProfile } from "./profile.js";
import { guard, inside, type Actor, type Info } from "../guard/index.js";
import { Pause, type Run } from "../orchestrator/index.js";
import { authorize, requestInput } from "../tools/input.js";
import { condition, type Target, type Data } from "../schemas/index.js";
import { setTimeout as delay } from "node:timers/promises";
export type Step = Data<"scenario">["steps"][number];
export function find(root: Page | Locator, t: Target): Locator {
  for (const ancestor of t.scope) root = find(root, ancestor);
  if (t.role === "generic")
    return root.locator("[data-acetate-generic]").nth(t.nth);
  if (
    t.use_name &&
    t.name?.includes("\n") &&
    (t.role === "button" || t.role === "link")
  ) {
    // A badge can occupy its own line or be excluded from the accessible name.
    const label = t.name.trim().replace(/\s+/g, " ");
    const pattern = label
      .split(" ")
      .map((word) => word.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&"))
      .join("\\s*");
    // innerText includes CSS text-transform, while textContent can retain
    // the source casing. Keep both matches anchored to the complete label.
    const fullName = new RegExp("^\\s*" + pattern + "\\s*$", "i");
    const byText = root.getByRole(t.role).filter({ hasText: fullName });
    return root.getByRole(t.role, { name: fullName }).or(byText).nth(t.nth);
  }
  return root
    .getByRole(
      t.role as Parameters<Page["getByRole"]>[0],
      t.use_name ? { name: t.name, exact: true } : {},
    )
    .nth(t.nth);
}
// A generated index may count all elements of a role before filtering by name.
export function findMask(page: Page, t: Target) {
  const requested = find(page, t);
  return t.use_name && t.name && t.nth > 0
    ? requested.or(find(page, { ...t, nth: 0 }))
    : requested;
}
export async function waitFor(page: Page, input: unknown) {
  const c = condition.parse(input),
    end = Date.now() + c.timeout_ms;
  let last = "",
    since = Date.now();
  while (Date.now() < end) {
    if (c.kind === "url") {
      if (new RegExp(c.pattern).test(page.url())) return;
    } else if (c.kind === "idle" || c.kind === "text_stable") {
      const value =
        c.kind === "idle"
          ? await page.evaluate(
              () =>
                document.body.innerText +
                performance.getEntriesByType("resource").length,
            )
          : await find(page, c.target).evaluateAll(
              (xs) => xs[0]?.textContent ?? "",
            );
      if (!value || last !== value) {
        last = value;
        since = Date.now();
      } else if (Date.now() - since >= c.quiet_ms) return;
    } else if (
      (await find(page, c.target).isVisible()) ===
      (c.kind === "visible")
    )
      return;
    await delay(60);
  }
  throw Error("대기 시간 초과");
}
export class Session {
  refs: Target[] = [];
  dialogs: string[] = [];
  external = false;
  private popups = new Set<Page>();
  masks: Locator[] = [];
  maskedText = new Set<string>();
  constructor(
    public p: Run,
    public actor: Actor,
    public page: Page,
  ) {
    const ctx = page.context();
    this.watch(page);
    ctx.on("page", (tab) => {
      this.popups.add(tab);
      this.watch(tab);
    });
  }
  watch(page: Page) {
    page.on("dialog", async (d) => {
      this.dialogs.push(this.p.redact(d.message()));
      await d.dismiss();
    });
    page.on("download", async (d) => {
      await d.cancel();
      this.p.log("guard", { action: "download", decision: "permission" });
      this.external = true;
    });
  }
  static async start(p: Run, actor: Actor) {
    const ctx = await openProfile(p.state.url, p.cfg.headless).catch((e) => {
      if (/exitCode=21|profile.*in use/i.test(String(e)))
        throw new Pause(
          "login",
          "전용 프로필 사용 중",
          "전용 Chrome 창을 닫은 뒤 acetate run",
        );
      throw e;
    });
    const s = new Session(p, actor, ctx.pages()[0] ?? (await ctx.newPage()));
    await ctx.route("**/*", async (r) => {
      const req = r.request();
      // Chromium may send a popup request before creating its frame.
      if (req.isNavigationRequest() && !s.allowed(req.url())) {
        let child = false;
        try {
          child = !!req.frame().parentFrame();
        } catch {
          /* unknown frame: fail closed */
        }
        if (child) {
          await r.continue();
          return;
        }
        s.external = true;
        await r.abort();
      } else await r.continue();
    });
    return s;
  }
  allowed(url: string) {
    return inside(this.p.state.url, url, this.p.read("permissions"));
  }
  close() {
    return this.page.context().close();
  }
  async verify() {
    const prev = this.page;
    for (const tab of this.popups) {
      this.popups.delete(tab);
      if (tab === prev || tab.isClosed()) continue;
      if (!this.allowed(tab.url())) {
        await tab.close();
        this.external = true;
      } else {
        this.page = tab;
        await tab.waitForLoadState("domcontentloaded", { timeout: 20000 });
      }
    }
    if (!this.allowed(this.page.url())) {
      await this.page.goBack({ timeout: 3000 }).catch(() => {});
      this.external = true;
    }
    if (this.external) {
      this.external = false;
      this.p.log("guard", { decision: "deny" });
      if (this.actor === "finder")
        throw new Pause("permission", "외부 이동 또는 다운로드가 차단됐습니다");
      throw Error("외부 이동 또는 다운로드");
    }
    const body = await this.page.locator("body").innerText({ timeout: 5000 });
    if (
      /captcha|verify you are human|checking your browser|just a moment\.\.\.|로봇이 아닙니다|사람인지 확인/i.test(
        body.slice(0, 1000),
      ) ||
      (await this.page.locator('iframe[src*="captcha"]').first().isVisible())
    )
      throw new Pause("blocked", "봇 차단 또는 캡차");
    if (
      /\/(login|signin|sign-in)(\/|\?|$)/i.test(this.page.url()) ||
      ((await this.page.locator("input[type=password]").first().isVisible()) &&
        /로그인|sign in|log in/i.test(body))
    )
      throw new Pause(
        "login",
        "로그인 필요",
        "acetate login " + this.p.state.url + " 후 acetate run",
      );
  }
  async check(action: string, info: Info = {}, permission?: string) {
    const url = action === "open" ? this.p.state.url : this.page.url();
    const decision = guard(
      this.actor,
      action,
      info,
      url,
      this.p.state.url,
      this.p.read("permissions"),
      permission,
    );
    this.p.log("guard", { action, decision, actor: this.actor });
    if (decision === "deny") {
      if (this.actor === "finder" && info.href && !this.allowed(info.href))
        throw new Pause(
          "permission",
          "대상 사이트 외부로 이동하려는 조작을 차단했습니다",
          "외부 출처에 대한 별도 허가를 확인하세요",
        );
      throw Error("거부");
    }
    if (decision === "permission") return authorize(this.p, action, info, url);
    return decision === "allow" ? undefined : decision;
  }
  async observe() {
    await this.verify();
    await this.check("observe");
    const rows = await this.page.evaluate(() => {
      const roles: Record<string, string> = {
        A: "link",
        BUTTON: "button",
        TEXTAREA: "textbox",
        SELECT: "combobox",
        UL: "list",
        OL: "list",
        LI: "listitem",
        NAV: "navigation",
        MAIN: "main",
        ARTICLE: "article",
        IMG: "img",
        P: "paragraph",
        SUMMARY: "button",
      };
      const count: Record<string, number> = {};
      const out = [];
      for (const e of document.querySelectorAll<HTMLElement>("body *")) {
        const { x, y, width: w, height: h } = e.getBoundingClientRect();
        if (
          !w ||
          !h ||
          getComputedStyle(e).visibility === "hidden" ||
          e.closest("[aria-hidden=true]")
        )
          continue;
        const input = e instanceof HTMLInputElement ? e : undefined;
        const role =
          e.getAttribute("role") ||
          roles[e.tagName] ||
          (/^H[1-6]$/.test(e.tagName)
            ? "heading"
            : input
              ? (
                  {
                    checkbox: "checkbox",
                    radio: "radio",
                    submit: "button",
                    search: "searchbox",
                    number: "spinbutton",
                  } as Record<string, string>
                )[input.type] || "textbox"
              : e.isContentEditable
                ? "textbox"
                : "");
        if (!role) continue;
        const nth = count[role] ?? 0;
        count[role] = nth + 1;
        const text = (e.innerText || "").trim().slice(0, 1500);
        const name =
          e.getAttribute("aria-label") ||
          input?.labels?.[0]?.innerText ||
          e.getAttribute("alt") ||
          text.slice(0, 160);
        out.push({
          id: out.length,
          role,
          name,
          text,
          nth,
          state: {
            disabled: e.matches(":disabled"),
            expanded: e.getAttribute("aria-expanded"),
            checked: input?.checked,
          },
          box: { x, y, w, h },
        });
      }
      return { out, text: document.body.innerText.slice(0, 16000) };
    });

    const inputs =
      this.actor !== "reverse" && this.p.has("inputs")
        ? this.p.read("inputs")
        : undefined;
    const masks = [
      ...this.masks,
      ...(!inputs
        ? []
        : this.p
            .read("requirements")
            .mask_candidates.filter((m) => inputs.mask_ids.includes(m.id))
            .map((m) => findMask(this.page, m.target))),
      ...Array.from(this.p.secrets.values(), (v) => this.page.getByText(v)),
    ];
    const screenshot = await this.page.screenshot({
      mask: masks,
      maskColor: "#222",
    });
    for (const el of masks) {
      for (const value of await el
        .evaluateAll((xs) =>
          xs.flatMap((x) => [
            (x as HTMLElement).innerText,
            x.getAttribute("aria-label"),
            x.getAttribute("alt"),
          ]),
        )
        .catch(() => []))
        if (value?.trim()) this.maskedText.add(value.trim());
      const b = await el
        .first()
        .boundingBox({ timeout: 100 })
        .catch(() => null);
      for (const row of rows.out) {
        if (
          b &&
          row.box.x >= b.x &&
          row.box.y >= b.y &&
          row.box.x + row.box.w <= b.x + b.width &&
          row.box.y + row.box.h <= b.y + b.height
        )
          row.text = row.name = "[masked]";
      }
    }
    const clean = (s: string) => {
      let text = this.p.redact(s);
      for (const v of this.maskedText) text = text.replaceAll(v, "[masked]");
      return text;
    };
    this.refs = rows.out.map(({ role, name, nth }) => ({
      role,
      name: clean(name),
      nth,
      scope: [],
      use_name: false,
    }));
    const structure = JSON.stringify(
      { ...rows, url: this.page.url(), dialogs: this.dialogs.splice(0) },
      (_, v) => (typeof v === "string" ? clean(v) : v),
    );
    return { structure, screenshot };
  }
  async perform(x: Partial<Step> & Pick<Step, "action">, before?: () => void) {
    const { action, target } = x;
    const loc = target
      ? find(this.page, target)
      : action === "press" && (await this.page.locator(":focus").count())
        ? this.page.locator(":focus")
        : undefined;
    const info: Info = loc
      ? await loc.evaluate(
          (el, a) => {
            const form = el.closest("form"),
              link = el.closest("a");
            const submit =
              !!form &&
              (a === "press" ||
                (a === "click" &&
                  el.matches("button:not([type=button]),input[type=submit]")));
            return {
              secret: el.matches("input[type=password]"),
              role: el.getAttribute("role") || (link ? "link" : ""),
              href: link?.href,
              name:
                el.getAttribute("aria-label") || el.getAttribute("title") || "",
              text: (el as HTMLElement).innerText || "",
              expand: el.matches("[aria-expanded],[aria-haspopup],summary"),
              file:
                el.matches("input[type=file]") ||
                !!link?.hasAttribute("download"),
              card: !!form?.querySelector(
                "[autocomplete^=cc-],input[name*=card i]",
              ),
              password: !!form?.querySelector("input[type=password]"),
              submit,
            };
          },
          action,
          { timeout: 3500 },
        )
      : { href: x.url };
    if (action === "open" && !x.url) throw Error();
    if (action === "press" && !loc && x.key === "Enter")
      info.submit = info.password = true;
    const permission_id = await this.check(action, info, x.permission_id);
    if (
      info.secret &&
      action === "fill" &&
      (!x.value_ref ||
        !this.p
          .read("requirements")
          .inputs.some((i) => i.name === x.value_ref && i.sensitive))
    )
      throw Error("민감한 값 참조 필요");
    if (loc && ["click", "fill", "hover", "select"].includes(action))
      await loc.scrollIntoViewIfNeeded({ timeout: 3500 });
    const box = await loc?.boundingBox();
    if (x.value_ref) {
      if (
        !this.p.read("requirements").inputs.some((i) => i.name === x.value_ref)
      )
        throw Error();
      await requestInput(this.p, x.value_ref);
      if (this.p.secrets.has(x.value_ref) && loc) this.masks.push(loc);
    }
    const value = x.value_ref
      ? (this.p.secrets.get(x.value_ref) ??
        this.p.read("inputs").values[x.value_ref])
      : x.value;
    this.page.setDefaultTimeout(5000);
    before?.();
    switch (action) {
      case "open":
        await this.page.goto(x.url!, {
          waitUntil: "domcontentloaded",
          timeout: 30000,
        });
        break;
      case "click":
        const newTab = await loc!.evaluate(
          (e) => e.closest("a")?.target === "_blank",
        );
        const popup = newTab
          ? this.page
              .context()
              .waitForEvent("page", { timeout: 4000 })
              .catch(() => null)
          : null;
        await loc!.click();
        if (popup) await popup;
        break;
      case "fill":
        if (value === undefined) throw Error();
        if (
          this.actor === "replay" &&
          !(x.value_ref && this.p.secrets.has(x.value_ref)) &&
          this.p.cfg.pacing.type_ms_per_char
        ) {
          await loc!.fill("");
          await loc!.pressSequentially(value, {
            delay: this.p.cfg.pacing.type_ms_per_char,
            timeout:
              10000 + value.length * (this.p.cfg.pacing.type_ms_per_char + 50),
          });
        } else await loc!.fill(value);
        break;
      case "hover":
        await loc!.hover();
        break;
      case "select":
        await loc!.selectOption(value!);
        break;
      case "scroll":
        await loc!.scrollIntoViewIfNeeded();
        break;
      case "press":
        if (loc) await loc.press(x.key!);
        else await this.page.keyboard.press(x.key!);
        break;
      case "wait":
        await waitFor(this.page, x.until);
        break;
    }
    await delay(120);
    await this.verify();
    return { permission_id, box };
  }
}
