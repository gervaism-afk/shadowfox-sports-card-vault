"use client";
import {useEffect} from "react";
import {notifyFailure} from "@/lib/report-error";
export default function ErrorMonitor(){
  useEffect(()=>{
    function unexpected(event:ErrorEvent|PromiseRejectionEvent){
      const error="reason" in event?event.reason:event.error;
      if(error?.name!=="AbortError"&&!event.defaultPrevented)void notifyFailure("browser");
    }
    window.addEventListener("error",unexpected);
    window.addEventListener("unhandledrejection",unexpected);
    return ()=>{
      window.removeEventListener("error",unexpected);
      window.removeEventListener("unhandledrejection",unexpected);
    };
  },[]);
  return null;
}
