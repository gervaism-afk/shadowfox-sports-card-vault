import {test,expect} from "@playwright/test";
import {mockRange} from "./password-range";
const code="a".repeat(64);
const user={id:"11111111-1111-4111-8111-111111111111",email:"reset@example.test",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{}};
const session={user,access_token:"test-session",refresh_token:"test-refresh",token_type:"bearer",expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600};

test("phone reset requests handle throttling without confirming membership",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  let n=0;
  await page.route("**/api/recovery",r=>r.fulfill({status:++n===1?202:429,json:{}}));
  await page.goto("/login");
  await page.getByRole("button",{name:"Forgot Password"}).click();
  await page.getByPlaceholder("Your account email").fill("reset@example.test");
  const send=page.getByRole("button",{name:"Send Reset Link"});
  await send.click();
  await expect(page.getByText(/If this email belongs/)).toBeVisible();
  await send.click();
  await expect(page.getByText(/Too many requests/)).toBeVisible();
});
test("missing or expired links never expose a password form",async({page})=>{
  await page.goto("/reset-password#error=access_denied&error_code=otp_expired");
  await expect(page.getByText(/missing, expired/)).toBeVisible();
  await expect(page.getByLabel("New password",{exact:true})).toHaveCount(0);
  await page.getByRole("link",{name:"Request a new link"}).click();
  await expect(page.getByPlaceholder("Your account email")).toBeVisible();
  await page.goto("/reset-password");
  await expect(page.getByText(/missing, expired/)).toBeVisible();
});
test("reset uses a temporary account, checks confirmation, and rejects reused tokens",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  let attempts=0,updates=0;
  const other={...session,user:{...user,id:"22222222-2222-4222-8222-222222222222",email:"other@example.test"},access_token:"other-session"};
  await page.addInitScript(s=>localStorage.setItem("sb-127-auth-token",JSON.stringify(s)),other);
  await page.route("http://127.0.0.1:54321/**",async r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,PUT,OPTIONS"};
    if(req.method()==="OPTIONS")return r.fulfill({headers,body:""});
    if(path.endsWith("/verify")){
      expect(req.postDataJSON().type).toBe("recovery");
      if(++attempts>1)return r.fulfill({headers,status:403,json:{error_code:"otp_expired",msg:"Expired"}});
      return r.fulfill({headers,json:session});
    }
    if(path.endsWith("/user")&&req.method()==="PUT"){
      expect(req.headers().authorization).toBe("Bearer test-session");updates++;
      return r.fulfill({headers,json:user});
    }
    return r.fulfill({headers,json:{}});
  });
  await page.goto("/reset-password#recovery="+code);
  const verify=page.getByRole("button",{name:"Continue",exact:true});
  await expect(verify).toBeVisible();
  expect(attempts).toBe(0);
  expect(page.url()).not.toContain(code);
  await verify.click();
  await expect(page.getByText(user.email)).toBeVisible();
  const range=await mockRange(page,"New-Password-123");
  await page.locator("#new-password").fill("New-Password-123");
  await page.locator("#confirm-password").fill("Wrong-Password-123");
  const save=page.getByRole("button",{name:"Update password",exact:true});
  await save.click();await expect(page.getByText("Passwords do not match.")).toBeVisible();
  expect(updates).toBe(0);
  await page.locator("#confirm-password").fill("New-Password-123");
  expect(range.calls).toBe(0);
  await save.click();await expect(page.getByText(/appeared in a data breach/)).toBeVisible();
  expect(updates).toBe(0);
  range.mode="invalid";
  await save.click();await expect(page.getByText(/couldn’t check this password/)).toBeVisible();
  expect(updates).toBe(0);
  range.mode="safe";
  await save.click();await expect(page.getByText("Password updated",{exact:true})).toBeVisible();
  expect(updates).toBe(1);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("sb-127-auth-token")!).user.email)).toBe(other.user.email);
  await page.goto("/reset-password#recovery="+code);await page.reload();
  await verify.click();await expect(page.getByText(/missing, expired/)).toBeVisible();
  expect(updates).toBe(1);
});
