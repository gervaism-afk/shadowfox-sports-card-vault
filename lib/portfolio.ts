import { supabase } from './supabase';
import { fetchAllRows } from './pagination';
export type PortfolioSnapshot = { observed_on:string; captured_at:string; value_cad:number; copies:number; priced_copies:number; entries:number };
export async function loadPortfolioHistory():Promise<PortfolioSnapshot[]> {
 if(!supabase)throw Error('Sign in to view portfolio history.');
 const {data,error}=await supabase.auth.getUser();
 if(error||!data.user)throw Error('Please sign in again.');
 return fetchAllRows<PortfolioSnapshot>((from,to)=>supabase!.from('portfolio_snapshots')
  .select('observed_on,captured_at,value_cad,copies,priced_copies,entries').eq('user_id',data.user!.id)
  .order('observed_on',{ascending:false}).range(from,to));
}
export async function capturePortfolioSnapshot(){
 if(!supabase)throw Error('Please sign in again.');
 const {error}=await supabase.rpc('capture_portfolio_snapshot');if(error)throw error;
}
