import { redirectTo } from "@/lib/redirect";
import { getSession } from "@/lib/session";

export async function POST() {
  (await getSession()).destroy();
  return redirectTo("/");
}
