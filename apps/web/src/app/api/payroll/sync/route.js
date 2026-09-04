import { POST as syncCommissions } from "../../commissions/sync/route.js";

export async function POST(request) {
  return syncCommissions(request);
}
