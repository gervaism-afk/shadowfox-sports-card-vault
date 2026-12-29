import { test, expect } from "@playwright/test";

test("signed-out offline startup waits for connectivity before opening login", async ({page}) => {
  await page.addInitScript(()=>Object.defineProperty(navigator,"onLine",{configurable:true,value:false}));
  await page.goto("/manual");
  await expect(page.getByRole("heading",{name:"You’re offline"})).toBeVisible();
  await expect(page.getByText("Save Card",{exact:true})).toHaveCount(0);
  await page.evaluate(()=>{
    Object.defineProperty(navigator,"onLine",{value:true});
    window.dispatchEvent(new Event("online"));
  });
  await expect(page).toHaveURL(/\/login$/);
});

test("install guide works on phones with or without a browser prompt", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/install");
  const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
  const app = await (await page.request.get(manifest!)).json();
  expect(app).toMatchObject({ id: "/login", start_url: "/vault", display: "standalone", short_name: "Card Vault" });
  expect(app.icons.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(true);
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect(apple).toBe("/icons/shadowfox-maskable-512.png");
  expect(app.icons.map((icon: {src: string}) => icon.src)).toEqual([
    "/icons/shadowfox-192.png", "/icons/shadowfox-512.png", "/icons/shadowfox-maskable-512.png"
  ]);
  for (const { src, sizes } of [...app.icons, { src: apple, sizes: "512x512" }]) {
    const png = await (await page.request.get(src)).body();
    expect(png.readUInt32BE(16) + "x" + png.readUInt32BE(20)).toEqual(sizes);
  }
  await page.getByText(/iPhone or iPad/).click();
  await expect(page.getByText("Add to Home Screen", { exact: true }).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => { window.dispatchEvent(new Event("appinstalled")); },
      userChoice: Promise.resolve({ outcome: "accepted" })
    });
    return !window.dispatchEvent(event);
  })).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Install Card Vault" }).click();
  await expect(page.getByText("Card Vault is installed on this device.")).toBeVisible();
});
