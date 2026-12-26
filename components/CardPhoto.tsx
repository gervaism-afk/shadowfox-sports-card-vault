"use client";
import {notifyFailure} from "@/lib/report-error";
import {useEffect,useRef,useState,type ImgHTMLAttributes} from "react";
import {useAuth} from "./AuthProvider";
import {readCardPhoto} from "@/lib/card-photo";
import {isCommonsImageUrl} from "@/lib/reference-photos";

type Props=Omit<ImgHTMLAttributes<HTMLImageElement>,"src"|"srcSet"> & {src:string;alt:string};
export default function CardPhoto({src,alt,loading,...props}:Props){
  const {user}=useAuth();
  const owner=user?.id;
  const ref=useRef<HTMLImageElement>(null);
  const [photo,setPhoto]=useState<{owner:string;source:string;url:string}|null>(null);
  const direct=isCommonsImageUrl(src)||/^data:image\/(jpeg|png|webp);base64,/i.test(src);
  useEffect(()=>{
    if(!owner||direct||!ref.current)return;
    const controller=new AbortController();
    let objectUrl:string|undefined;
    async function load(){
      try{
        const blob=await readCardPhoto(src,owner!,controller.signal);
        if(controller.signal.aborted)return;
        objectUrl=URL.createObjectURL(blob);
        setPhoto({owner:owner!,source:src,url:objectUrl});
      }catch{
        if(!controller.signal.aborted)void notifyFailure("photo");
        if(!controller.signal.aborted)setPhoto({owner:owner!,source:src,url:""});
      }
    }
    let observer:IntersectionObserver|undefined;
    if(loading==="lazy"&&typeof IntersectionObserver!=="undefined"){
      observer=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting)){observer?.disconnect();void load();}
      },{rootMargin:"400px"});
      observer.observe(ref.current);
    }else void load();
    return ()=>{observer?.disconnect();controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[src,owner,loading,direct]);
  const url=direct?src:photo&&photo.owner===owner&&photo.source===src?photo.url:undefined;
  return <img {...props} ref={ref} alt={url===""?alt+" (unavailable)":alt} src={url||undefined} loading={loading} referrerPolicy="no-referrer"/>;
}
