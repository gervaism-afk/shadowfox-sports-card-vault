import { imageObjectPath, IMAGE_TYPES, MAX_IMAGE_BYTES } from "./images";
import { isCommonsImageUrl } from "./reference-photos";
import { supabase } from "./supabase";

// Old card records keep their original URL as a stable object identifier.
// Never request that public URL or persist a temporary download credential.
export async function readCardPhoto(source:string,owner:string,signal:AbortSignal):Promise<Blob>{
  let blob:Blob;
  if(isCommonsImageUrl(source)||/^data:image\/(jpeg|png|webp);base64,/i.test(source)){
    const result=await fetch(source,{credentials:"omit",signal,cache:"no-store"});
    if(!result.ok)throw Error("Could not open the reference photo.");
    blob=await result.blob();
  }else{
    const path=imageObjectPath(source,owner,process.env.NEXT_PUBLIC_SUPABASE_URL||"");
    if(!path||!supabase||!owner)throw Error("This photo is unavailable for this account.");
    const {data,error}=await supabase.storage.from("card-images").download(path,{}, {signal,cache:"no-store"});
    if(error||!data)throw Error("Could not open your photo. Check your connection and sign-in.");
    blob=data;
  }
  if(!IMAGE_TYPES.includes(blob.type)||blob.size>MAX_IMAGE_BYTES)throw Error("Unsupported card photo.");
  return blob;
}
