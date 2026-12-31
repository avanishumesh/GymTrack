import { redirect } from "next/navigation";

import { getAuthUser } from "@/lib/auth";

export default async function HomePage() {
  const auth = await getAuthUser();
  redirect(auth ? "/exercises" : "/login");
}
