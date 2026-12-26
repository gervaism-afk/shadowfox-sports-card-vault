import {test,expect} from "@playwright/test";
test("public help, FAQ links, legal pages and search work on mobile",async({page})=>{
 await page.setViewportSize({width:320,height:770});
 await page.goto("/help");
 await page.getByRole("link",{name:/Scan a card Get a clearer/}).click();
 await expect(page.getByText(/Lay the card flat/)).toBeVisible();
 await page.getByLabel("Search FAQs").fill("offline");
 await expect(page.getByText("Can I add cards offline?")).toBeVisible();
 await page.getByLabel("Search FAQs").fill("nonexistent-search");
 await expect(page.getByText(/No matches/)).toBeVisible();
 for(const url of ["/","/help","/faq","/privacy","/terms","/help/contact","/login"]){
   await page.goto(url);
   await expect(page.getByRole("navigation",{name:"Support and policies"})).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url).toBe(true);
 }
});
test("contact form preserves message on failure then provides receipt",async({page,request})=>{
 expect((await request.get("/api/admin/support")).status()).toBe(401);
 expect((await request.post("/api/admin/support")).status()).toBe(401);
 expect((await request.post("/api/contact",{data:{topic:"invalid"}})).status()).toBe(400);
 let attempts=0;
 await page.route("**/api/contact",route=>route.fulfill(++attempts===1?{status:503,json:{}}:{status:201,json:{reference:"12345678-1234"}}));
 await page.goto("/help/contact");
 await page.getByLabel("Reply email").fill("demo@example.test");
 await page.getByLabel("How can we help?").fill("Test support request");
 await page.getByRole("button",{name:"Send request"}).click();
 await expect(page.getByText(/couldn’t confirm/)).toBeVisible();
 await expect(page.getByLabel("How can we help?")).toHaveValue("Test support request");
 await page.getByRole("button",{name:"Send request"}).click();
 await expect(page.getByText("12345678",{exact:true})).toBeVisible();
});
