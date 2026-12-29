import {createHash} from "node:crypto";
import {expect,type Page} from "@playwright/test";

export async function mockRange(page:Page, fixture:string) {
  const hash=createHash("sha1").update(fixture).digest("hex").toUpperCase();
  const state={calls:0,mode:"leaked" as "leaked"|"safe"|"down"|"invalid"};
  await page.route("https://api.pwnedpasswords.com/**", async route=>{
    const request=route.request();
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"Add-Padding"};
    if(request.method()==="OPTIONS")return route.fulfill({headers,status:204});
    state.calls++;
    expect(request.url()).toBe("https://api.pwnedpasswords.com/range/"+hash.slice(0,5));
    expect(request.headers()["add-padding"]).toBe("true");
    expect(request.headers().referer).toBeUndefined();
    expect(request.postData()).toBeNull();
    if(state.mode==="down")return route.fulfill({headers,status:503});
    if(state.mode==="invalid")return route.fulfill({headers,body:"error"});
    const rows=Array.from({length:799},(_,i)=>i.toString(16).padStart(35,"0")+":1");
    rows.push(hash.slice(5)+":"+(state.mode==="leaked"?7:0));
    return route.fulfill({headers,body:rows.join("\r\n")});
  });
  return state;
}
