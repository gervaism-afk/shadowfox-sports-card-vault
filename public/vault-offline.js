// Only public, account-independent app shells. Never intercept API requests,
// authentication, user images, the shop or Next server component responses.
const prefix="shadowfox-entry-";
const version=new URL(self.location.href).searchParams.get("build")||"1";
const name=prefix+version;
const images=["/shadowfox-logo.png","/icons/shadowfox-192.png"];
const pages=["/manual","/scan","/tim-hortons"];
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  const assets=new Set(images);
  for(const path of pages){
    const res=await fetch(path,{credentials:"omit",cache:"no-cache"});
    if(!res.ok||res.redirected||!res.headers.get("content-type")?.includes("text/html"))throw Error("Entry screen unavailable");
    const html=await res.clone().text();
    for(const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g))assets.add(match[1].replaceAll("&amp;","&"));
    await cache.put(path,res);
  }
  await cache.addAll([...assets]);
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  const r=event.request,url=new URL(r.url);
  if(r.method!=="GET"||url.origin!==location.origin||r.headers.has("RSC"))return;
  const path=url.pathname;
  if(r.mode==="navigate"&&[...pages,"/collection","/vault","/backup"].includes(path)){
    event.respondWith(fetch(r).catch(async()=>{
      if(!pages.includes(path))return Response.redirect(new URL("/manual",location.origin).href);
      return (await (await caches.open(name)).match(path))||Response.error();
    }));
  }else if(path.startsWith("/_next/static/")||images.includes(path)){
    event.respondWith((async()=>await (await caches.open(name)).match(r)||fetch(r))());
  }
});
