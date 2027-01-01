import { test, expect, type Page } from "@playwright/test";
import { PAGE_CONTENT_DEFAULTS } from "../../lib/content/defaults";
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@example.test",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
};
const token = [
  Buffer.from('{"alg":"HS256"}').toString("base64url"),
  Buffer.from(
    JSON.stringify({
      sub: user.id,
      exp: Math.floor(Date.now() / 1000) + 3600,
      role: "authenticated",
    }),
  ).toString("base64url"),
  "fixture",
].join(".");
const session = {
  access_token: token,
  refresh_token: "fixture-refresh",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  expires_in: 3600,
  token_type: "bearer",
  user,
};
async function fixture(page: Page, role = "admin") {
  await page.addInitScript(
    (s) => localStorage.setItem("sb-127-auth-token", JSON.stringify(s)),
    session,
  );
  await page.route("http://127.0.0.1:54321/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname,
      headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      };
    if (req.method() === "OPTIONS") return route.fulfill({ headers, body: "" });
    if (path === "/auth/v1/user") return route.fulfill({ headers, json: user });
    if (path === "/rest/v1/profiles")
      return route.fulfill({
        headers,
        json: { id: user.id, role, username: "Admin" },
      });
    return route.fulfill({ headers, json: [] });
  });
}
test("existing users can join and leave beta without an invitation",async({page})=>{
  await fixture(page);
  const now=new Date().toISOString();
  const person={username:"ExistingCollector",id:"22222222-2222-4222-8222-222222222222",joined:null as string|null,seen:now,cards:0,saved:145,scans:0,feedback:2,bugs:1};
  const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*"};
  await page.route("**/api/admin/users?**",r=>r.fulfill({json:{users:[],total:0,stats:{totalUsers:2,totalCards:145,totalValue:0}}}));
  await page.route("**/api/health",r=>r.fulfill({body:"VAULT_OK"}));
  await page.route("**/rest/v1/rpc/beta_command",r=>r.fulfill({headers,json:{
    checked:now,mode:"invite",sent:0,accepted:0,started:person.joined,pending:0,available:10,failed:0,
    bugs:0,feedback:0,dbBytes:52428800,backup:now,people:[{...person,welcome_status:person.joined?"seen":null,welcome_seen_at:now}],roster:person.joined?[{...person,welcome_status:"seen",welcome_seen_at:now}]:[]
  }}));
  let writes=0;
  await page.route("**/rest/v1/rpc/beta_participation",r=>{
    if(r.request().method()==="OPTIONS")return r.fulfill({headers,body:""});
    expect(r.request().postDataJSON()).toEqual({target:person.id,include_tester:!person.joined,previous_joined:person.joined});
    person.joined=person.joined?null:now;writes++;
    return r.fulfill({headers,status:204});
  });
  await page.setViewportSize({width:320,height:780});
  await page.goto("/admin");
  const panel=page.getByRole("region",{name:"Beta Command Centre"});
  await panel.getByText("Existing Users (1)").click();
  await expect(panel).toContainText("145 saved cards");
  await expect(panel).toContainText("Feedback 2");
  if(process.env.BETA_SCREENSHOT){
    await page.setViewportSize({width:1280,height:1050});
    await panel.screenshot({path:"../existing-preview.png"});
    await page.setViewportSize({width:320,height:780});
  }
  await panel.getByRole("button",{name:/Include ExistingCollector/}).click();
  await expect(panel).toContainText("1 of 5 testers joined");
  await expect(panel.getByText("Seen by 1 of 1")).toBeVisible();
  await expect(panel.getByText("Welcome · Seen").first()).toBeVisible();
  await panel.getByText("Tester activity (1)").click();
  await expect(panel.getByText("Welcome · Seen").last()).toBeVisible();
  await expect(panel).toContainText("0 accepted");
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await panel.getByRole("button",{name:/Exclude ExistingCollector/}).click();
  await expect(panel).toContainText("0 of 5 testers joined");
  await expect(panel).toContainText("145 saved cards");
  expect(writes).toBe(2);
});

test("beta command shows verified activity, works on mobile and refreshes",async({page})=>{
  await fixture(page);
  let cold=true;
  const now=Date.now();
  const recent=new Date(now-3600000).toISOString();
  const old=new Date(now-9*86400000).toISOString();
  const roster=[{username:"Collector A",seen:recent,joined:old,cards:12,scans:7},{username:"Collector B",seen:old,joined:old,cards:2,scans:1}];
  await page.route("**/api/admin/users?**",r=>r.fulfill({json:{users:[],total:0,stats:{totalUsers:4,totalCards:14,totalValue:0}}}));
  await page.route("**/api/health",r=>r.fulfill({body:cold?"VAULT_OK":"VAULT_ATTENTION"}));
  await page.route("**/rest/v1/rpc/beta_command",r=>r.fulfill({
    headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},
    json:{checked:new Date(now).toISOString(),mode:"invite",readiness:{visitors:2,returning:1,tims:1,reported:3,resolved:2,openBugs:1,alerts:1},sent:4,accepted:cold?0:2,started:cold?null:old,pending:2,available:6,failed:0,bugs:1,feedback:3,dbBytes:52428800,backup:recent,roster:cold?[]:roster}
  }));
  await page.goto("/admin");
  const panel=page.getByRole("region",{name:"Beta Command Centre"});
  await expect(panel).toContainText("0 of 5 testers joined");
  await expect(panel).toContainText("Healthy");
  cold=false;
  await page.getByRole("button",{name:"Refresh",exact:true}).first().click();
  await expect(panel).toContainText("Day 10 of 14");
  const launch=panel.getByRole("region",{name:"Launch readiness"});
  await expect(launch).toContainText("Needs attention");
  await expect(launch).toContainText("2 / 3");
  await expect(launch).toContainText("5d 0h left");
  await launch.getByText("View checks and recommended actions").click();
  await expect(launch).toContainText("Resolve open tester bugs");
  await expect(panel).toContainText("Needs attention");
  await expect(panel).toContainText("8 completed scans");
  await expect(panel.getByRole("link",{name:/Open reports/})).toHaveAttribute("href","/admin/beta#inbox");
  await expect(panel.getByText("Manage invitations")).toHaveAttribute("href","/admin/beta");
  await panel.getByText("1 active",{exact:true}).click();
  await expect(panel.getByText("Collector A")).toBeVisible();
  await panel.getByLabel("Show testers").selectOption("Inactive");
  await expect(panel.getByText("Collector A")).toHaveCount(0);
  await expect(panel.getByText("Collector B")).toBeVisible();
  for(const width of [1280,384,320]){
    await page.setViewportSize({width,height:820});
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth)).toBe(true);
    if(process.env.BETA_SCREENSHOT)await panel.screenshot({path:"../beta-"+width+".png"});
  }
});

test("admin tools navigation exposes content, catalogue and service status on phones", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/admin/users?**", (route) =>
    route.fulfill({
      json: {
        users: [
          {
            ...user,
            role: "admin",
            username: "Admin",
            created_at: new Date().toISOString(),
          },
        ],
        total: 1,
        stats: { totalUsers: 1, totalCards: 9, totalValue: 75 },
      },
    }),
  );
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Admin Dashboard" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Admin tools" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Site content", exact: true }),
  ).toBeVisible();
  await page.route("**/api/admin/system", (route) =>
    route.fulfill({
      json: {
        checkedAt: new Date().toISOString(),
        counts: [{ label: "Card entries", count: 9, ok: true }],
        storage: { ok: true, public: true },
        services: [
          {
            name: "AI card identification",
            configured: true,
            detail: "OpenRouter",
          },
          {
            name: "eBay API credentials",
            configured: false,
            detail: "Credential configuration only",
          },
        ],
      },
    }),
  );
  await page.getByRole("link", { name: "System status", exact: true }).click();
  await expect(
    page.getByText("Card image bucket available", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Missing configuration", { exact: true }),
  ).toBeVisible();
  let refreshes = 0;
  await page.route("**/api/admin/catalog?**", (route) => {
    if (route.request().method() === "POST") refreshes++;
    return route.fulfill({
      json: {
        players: 500,
        teams: 32,
        sets: [
          {
            sport: "Hockey",
            year: "2025-26",
            brand: "Upper Deck",
            set: "Series 1",
            url: "https://upperdeck.com/checklist/2025-26-ud-series-1-checklist/",
          },
        ],
        sources: [
          {
            name: "Upper Deck NHL checklists",
            url: "https://upperdeck.com/checklists/",
            checkedAt: new Date().toISOString(),
            status: "live",
          },
        ],
      },
    });
  });
  await page
    .getByRole("link", { name: "Catalogue tools", exact: true })
    .click();
  await page.getByLabel("Year or season").fill("2025-26");
  await page
    .getByRole("button", { name: "Refresh reference data", exact: true })
    .click();
  await expect(
    page.getByText("2025-26 · Upper Deck · Series 1", { exact: true }),
  ).toBeVisible();
  expect(refreshes).toBe(1);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
test("public landing page fields save through the protected content editor", async ({
  page,
}) => {
  await fixture(page);
  let saved: any = null;
  await page.route("**/api/admin/content/*", (route) => {
    const key = new URL(route.request().url()).pathname
      .split("/")
      .at(-1) as keyof typeof PAGE_CONTENT_DEFAULTS;
    if (route.request().method() === "PATCH") {
      saved = route.request().postDataJSON();
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ json: { content: PAGE_CONTENT_DEFAULTS[key] } });
  });
  await page.goto("/admin/content");
  await page
    .getByRole("button", { name: "Public landing page", exact: true })
    .click();
  await expect(page.getByLabel("hero Title", { exact: true })).toHaveValue(
    "Find your next favorite card.",
  );
  await page
    .getByLabel("hero Title", { exact: true })
    .fill("A new card for your collection");
  await page.getByRole("button", { name: "Save Content", exact: true }).click();
  await expect
    .poll(() => saved?.content.heroTitle)
    .toBe("A new card for your collection");
  expect(saved.content.ebayUrl).toBe(
    "https://www.ebay.ca/usr/shadowfoxsportscards",
  );
});
test("regular users cannot render admin tools and unsigned admin APIs reject requests", async ({
  page,
  request,
}) => {
  await fixture(page, "user");
  expect((await request.post("/api/admin/beta-email")).status()).toBe(401);
  await page.goto("/admin/tools");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "Catalogue tools", exact: true }),
  ).toHaveCount(0);
  for (const path of [
    "/api/admin/system",
    "/api/admin/catalog?sport=Hockey&year=2026",
    "/api/admin/beta-email",
  ])
    expect((await request.get(path)).status()).toBe(401);
  expect(
    (await request.post("/api/admin/catalog?sport=Hockey&year=2026")).status(),
  ).toBe(401);
});
test("admin card editor saves set, variant and quantity, and displays request failures", async ({
  page,
}) => {
  await fixture(page);
  const card = {
    id: "22222222-2222-4222-8222-222222222222",
    sport: "Hockey",
    player: "Nick Suzuki",
    year: "2021-22",
    brand: "Upper Deck",
    set_name: "MVP",
    subset: "",
    parallel: "",
    serial_number: "",
    grading_company: "",
    grade: "",
    quantity: 1,
    rookie: false,
    autograph: false,
    relic_patch: false,
    card_number: "87",
    team: "Montreal Canadiens",
    estimated_value_cad: 0,
    notes: "",
  };
  let saved: any = null;
  await page.route("**/api/admin/users?**", (route) =>
    route.fulfill({
      json: new URL(route.request().url()).searchParams.has("includeCards")
        ? { cards: [card] }
        : {
            users: [
              {
                ...user,
                role: "admin",
                username: "Admin",
                created_at: new Date().toISOString(),
              },
            ],
            total: 1,
            stats: { totalUsers: 1, totalCards: 1, totalValue: 0 },
          },
    }),
  );
  await page.route("**/api/admin/cards/*", (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({ json: { card: { ...card, ...saved } } });
  });
  await page.goto("/admin");
  await expect(
    page.getByRole("button", { name: "Demote", exact: true }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  const view = page.getByRole("button", { name: "View Cards", exact: true });
  await expect(view).toBeVisible();
  const bounds = await view.boundingBox();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await view.click();
  await page.getByLabel("Search this collection").fill("unknown player");
  await expect(page.getByText("No cards match your search.")).toBeVisible();
  await page.getByLabel("Search this collection").fill("87");

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Set", { exact: true }).fill("MVP Hockey");
  await page.getByLabel("Parallel", { exact: true }).fill("Silver");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByText("Card updated.", { exact: true })).toBeVisible();
  expect(saved).toMatchObject({
    set_name: "MVP Hockey",
    parallel: "Silver",
    quantity: 2,
  });
  expect(saved.user_id).toBeUndefined();
  let deleted = false;
  await page.route("**/api/admin/cards/*", (route) => {
    deleted = route.request().method() === "DELETE";
    return route.fulfill({ json: { success: true } });
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Card deleted.", { exact: true })).toBeVisible();
  expect(deleted).toBe(true);
  await expect(page.getByText("No cards found for this user.")).toBeVisible();
  await page.route("**/api/admin/users?**", (route) =>
    route.fulfill({
      status: 500,
      json: { error: "Could not load users right now." },
    }),
  );
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(
    page.getByText("Could not load users right now.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Loading users...", { exact: true })).toHaveCount(
    0,
  );
});
test("admin history filters, paginates and exports only the displayed page", async ({
  page,
  request,
}) => {
  await fixture(page);
  const events = Array.from({ length: 26 }, (_, i) => ({
    id: String(i),
    created_at: "2026-10-03T01:00:00Z",
    actor_id: user.id,
    actor_label: "Admin",
    action: "card.updated",
    subject_type: "card",
    subject_id: "card-" + i,
    summary: i === 0 ? '=HYPERLINK("unsafe")' : "Card " + i,
    details: { fields: ["quantity", "parallel"] },
  }));
  await page.route("**/api/admin/activity?**", (route) => {
    const p = new URL(route.request().url()).searchParams,
      kind = p.get("kind"),
      n = Number(p.get("page"));
    return route.fulfill({
      json:
        kind === "user"
          ? {
              events: [
                {
                  ...events[0],
                  action: "user.role_changed",
                  summary: "Collector",
                  details: { from: "user", to: "admin" },
                },
              ],
              total: 1,
              page: 1,
              pageSize: 25,
            }
          : kind === "page"
            ? { events: [], total: 0, page: 1, pageSize: 25 }
            : {
                events: events.slice((n - 1) * 25, n * 25),
                total: 26,
                page: n,
                pageSize: 25,
              },
    });
  });
  await page.goto("/admin/activity");
  await expect(page.locator(".adminActivityList li")).toHaveCount(25);
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export this page", exact: true })
    .click();
  const file = await pending;
  const fs = await import("node:fs/promises");
  const csv = await fs.readFile((await file.path())!, "utf8");
  expect(csv.split("\r\n")).toHaveLength(26);
  expect(csv).toContain('"\'=HYPERLINK(""unsafe"")"');
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator(".adminActivityList li")).toHaveCount(1);
  await expect(page.getByText("Card 25", { exact: true })).toBeVisible();
  await page.getByLabel("Activity type").selectOption("user");
  await expect(page.getByText("user → admin", { exact: true })).toBeVisible();
  await page.getByLabel("Activity type").selectOption("page");
  await expect(
    page.getByRole("heading", { name: "No activity yet", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Export this page", exact: true }),
  ).toBeDisabled();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect((await request.get("/api/admin/activity")).status()).toBe(401);
});

test("account tools filter inactive users, generate private recovery links and confirm deletion on phones", async ({ page, request }) => {
  await fixture(page);
  const collector = { id: "33333333-3333-4333-8333-333333333333", username: "Inactive collector", email: "collector@example.test", role: "user", created_at: "2026-01-01T00:00:00Z", last_sign_in_at: "2026-02-01T00:00:00Z", email_confirmed_at: "2026-01-01T00:00:00Z", card_count: 5 };
  let filtered = false, deleted = false;
  const actions: string[] = [];
  await page.route("**/api/admin/users?**", route => {
    filtered ||= new URL(route.request().url()).searchParams.get("activity") === "inactive";
    return route.fulfill({ json: { users: deleted ? [] : [collector, { ...collector, id: user.id, email: user.email, role: "admin" }], total: deleted ? 0 : 2, stats: { totalUsers: 2, totalCards: 5, totalValue: 10 } } });
  });
  await page.route("**/api/admin/users/*/account", route => {
    const input = route.request().postDataJSON(); actions.push(input.action);
    if (input.action === "delete") { expect(input.confirmEmail).toBe(collector.email); deleted = true; }
    return route.fulfill({ json: { success: true, ...(input.action === "recovery_link" ? { recoveryLink: "https://example.test/private-recovery-token" } : {}) } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  await page.getByLabel("Account activity").selectOption("inactive");
  await expect.poll(() => filtered).toBe(true);
  const tools = page.getByRole("button", { name: "Account tools", exact: true });
  await expect(tools.nth(1)).toBeDisabled();
  await tools.first().click();
  const dialog = page.getByRole("dialog", { name: "Account tools" });
  await expect(dialog).toBeVisible();
  const remove = dialog.getByRole("button", { name: "Delete account permanently" });
  await expect(remove).toBeDisabled();
  await dialog.getByRole("button", { name: "Send password reset email" }).click();
  await expect(dialog.getByText(/Password reset email requested/)).toBeVisible();
  await dialog.getByRole("button", { name: "Generate recovery link" }).click();
  await expect(dialog.getByLabel("Private recovery link")).toHaveValue("https://example.test/private-recovery-token");
  await dialog.getByRole("button", { name: "Close account tools" }).click();
  await tools.first().click();
  await expect(dialog.getByLabel("Private recovery link")).toHaveCount(0);
  await dialog.getByLabel("Type email to confirm deletion").fill("wrong@example.test");
  await expect(remove).toBeDisabled();
  await dialog.getByLabel("Type email to confirm deletion").fill(collector.email);
  page.once("dialog", d => d.dismiss());
  await remove.click();
  expect(deleted).toBe(false);
  page.once("dialog", d => d.accept());
  await remove.click();
  await expect(page.getByText("Account and collection deleted.")).toBeVisible();
  expect(actions).toEqual(["reset_email", "recovery_link", "delete"]);
  expect((await request.post(`/api/admin/users/${collector.id}/account`, { data: { action: "delete", confirmEmail: collector.email } })).status()).toBe(401);
});

test("administrator alerts group, acknowledge and restrict access",async({page,request})=>{
  expect((await request.get("/api/admin/alerts")).status()).toBe(401);
  expect((await request.post("/api/admin/alerts")).status()).toBe(401);
  expect((await request.post("/api/incidents")).status()).toBe(401);
  await fixture(page);
  await page.setViewportSize({width:375,height:812});
  let open=false;
  await page.route("**/api/admin/alerts",route=>{
    if(route.request().method()==="POST")open=route.request().postDataJSON().action==="test";
    const now=new Date().toISOString();
    return route.fulfill({json:{checked:now,problems:[],incidents:open?[{code:"test",last_seen:now,occurrences:1}]:[]}});
  });
  await page.route("**/api/admin/system",route=>route.fulfill({json:{counts:[],services:[],storage:{ok:true,public:false}}}));
  await page.goto("/admin/system");
  await page.getByRole("button",{name:"Create test alert"}).click();
  await expect(page.getByText("Test alert",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Acknowledge",exact:true}).click();
  await expect(page.getByText(/No open alerts/)).toBeVisible();
});
test("client error reporting strips raw errors and suppresses repeats",async({page})=>{
  await fixture(page,"user");
  let reports=0;
  await page.route("**/api/incidents",route=>{
    reports++;
    expect(route.request().headers()["x-vault-event"]).toBe("browser");
    expect(route.request().postData()).toBeNull();
    return route.fulfill({status:204});
  });
  await page.goto("/collection");
  await expect(page.getByRole("button",{name:"Account menu"})).toBeVisible();
  await page.evaluate(()=>{for(let i=0;i<3;i++)window.dispatchEvent(new ErrorEvent("error",{message:"private fixture message"}));});
  await expect.poll(()=>reports).toBe(1);
  await expect(page.getByText("Administrator alerts")).toHaveCount(0);
});

test("beta auto refresh preserves filters, pauses in background and catches up online",async({page})=>{
  await fixture(page);
  await page.clock.install();
  let reads=0;
  const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*"};
  await page.route("**/api/admin/users?**",r=>r.fulfill({json:{users:[],total:0,stats:{totalUsers:1,totalCards:0,totalValue:0}}}));
  await page.route("**/api/health",r=>r.fulfill({body:"VAULT_OK"}));
  await page.route("**/rest/v1/rpc/beta_command",r=>{
    if(r.request().method()==="OPTIONS")return r.fallback();
    reads++;
    const now=new Date().toISOString();
    const tester={id:"1",username:"Tester",joined:now,seen:now,cards:0,scans:0,checklist:reads===1?{}:{scan:"blocked",add:"done"},welcome_status:reads===1?"pending":"seen"};
    return r.fulfill({headers,json:{checked:now,mode:"invite",sent:0,accepted:0,started:now,pending:0,available:0,failed:0,bugs:0,feedback:0,dbBytes:1000,backup:now,people:[],roster:[tester]}});
  });
  await page.goto("/admin");
  const panel=page.getByRole("region",{name:"Beta Command Centre"});
  await expect(panel).toContainText("Seen by 0 of 1");
  await panel.getByText("Tester activity (1)").click();
  const filter=panel.getByLabel("Show testers");
  await filter.selectOption("Active");
  await panel.getByText("Checklist · 0 of 6 done").click();
  const start=reads;
  await page.clock.fastForward(62000);
  await expect(panel).toContainText("Seen by 1 of 1");
  await expect(panel.getByText("Checklist · 1 of 6 done · 1 blocked")).toBeVisible();
  await expect(panel.getByText("Blocked",{exact:true})).toBeVisible();
  await expect(filter).toHaveValue("Active");
  await expect(filter).toBeVisible();
  expect(reads).toBe(start+1);
  const hide=(hidden:boolean)=>page.evaluate(value=>{
    Object.defineProperty(document,"hidden",{configurable:true,value});
    document.dispatchEvent(new Event("visibilitychange"));
  },hidden);
  await hide(true);
  await page.clock.fastForward(125000);
  expect(reads).toBe(start+1);
  await hide(false);
  await expect.poll(()=>reads).toBe(start+2);
  await page.context().setOffline(true);
  await expect(panel).toContainText("Updates paused");
  await page.clock.fastForward(125000);
  expect(reads).toBe(start+2);
  await page.context().setOffline(false);
  await expect.poll(()=>reads).toBe(start+3);
});
