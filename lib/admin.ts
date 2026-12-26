import { supabase } from "@/lib/supabase";

export type AdminDashboard = {
  totalUsers: number;
  totalCards: number;
  totalEstimatedValueCad: number;
  newUsers7d: number;
};

export type AdminUserRow = {
  id: string;
  username: string;
  email: string;
  role: "user" | "admin";
  created_at: string;
  card_count: number;
  total_estimated_value: number;
};

export async function getMyRole(): Promise<"user" | "admin"> {
  if (!supabase) throw new Error("Supabase not configured");
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return "user";
  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", sessionData.session.user.id)
    .maybeSingle();
  if (error) throw error;
  return (data?.role === "admin" ? "admin" : "user") as "user" | "admin";
}
