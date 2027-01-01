import { runNurtureCron } from "@UTILS/nurture-handler";

export const dynamic = "force-dynamic";

export async function GET(req) {
  return runNurtureCron(req);
}
