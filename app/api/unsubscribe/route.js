import { handleUnsubscribeRequest } from "@UTILS/unsubscribe-handler";

export const dynamic = "force-dynamic";

export async function GET(req) {
  return handleUnsubscribeRequest(req, { isOneClickPost: false });
}

export async function POST(req) {
  return handleUnsubscribeRequest(req, { isOneClickPost: true });
}
