import type {Instrumentation} from "next";
export const onRequestError:Instrumentation.onRequestError=async()=>{
  if(process.env.NEXT_RUNTIME!=="nodejs"||process.env.VERCEL_ENV!=="production")return;
  try{
    const {report}=await import("./lib/monitoring");
    await report("server");
  }catch{}
};
