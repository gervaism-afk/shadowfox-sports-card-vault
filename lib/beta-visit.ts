import {useEffect} from "react";
import {supabase} from "./supabase";

const reported=new Set<string>();
export function useBetaVisit(owner?:string, tracker=false){
  useEffect(()=>{
    if(!owner)return;
    function record(){
      if(!supabase || document.hidden || !navigator.onLine)return;
      const day=owner+":"+new Date().toISOString().slice(0,10);
      const key=tracker?day+":tims":day;
      if(reported.has(key))return;
      reported.add(key);
      void supabase.rpc("beta_visit",{tracker}).abortSignal(AbortSignal.timeout(10000)).then(
        ({error})=>{if(error)reported.delete(key);else reported.add(day)},
        ()=>reported.delete(key)
      );
    }
    record();
    document.addEventListener("visibilitychange",record);
    window.addEventListener("online",record);
    return ()=>{
      document.removeEventListener("visibilitychange",record);
      window.removeEventListener("online",record);
    };
  },[owner,tracker]);
}
