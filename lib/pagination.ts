type FetchPage<T> = (from:number,to:number)=>PromiseLike<{
  data:T[]|null; error:unknown; count?:number|null;
}>;

// A second device can insert or delete a card between range requests.
// Restart once on a moving boundary. Never present a known partial result.
export async function fetchAllRows<T>(fetchPage:FetchPage<T>, identity?:(row:T)=>string):Promise<T[]> {
  for(let attempt=0;attempt<2;attempt++){
    const rows:T[]=[];
    const seen=new Set<string>();
    let total:number|undefined;
    while(true){
      const {data,error,count}=await fetchPage(rows.length,rows.length+999);
      if(error)throw error;
      if(typeof count==="number"){
        if(total!==undefined&&total!==count)break;
        total=count;
      }
      if(!data?.length){
        if(total===undefined||rows.length===total)return rows;
        break;
      }
      if(identity){
        for(const row of data)seen.add(identity(row));
        if(seen.size!==rows.length+data.length)break;
      }
      rows.push(...data);
      if(total===rows.length)return rows;
      if(total!==undefined&&rows.length>total)break;
    }
  }
  throw new Error("The collection changed or could not load completely. Please retry.");
}
