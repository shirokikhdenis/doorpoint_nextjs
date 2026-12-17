import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const hardwareKitService = require("@/lib/server/services/hardwareKitService");
const { withErrorHandling, json } = require("@/lib/server/http/handlers");

export const runtime = "nodejs";

export const GET = (request) =>
  withErrorHandling(async () => {
    const handleId = Number(new URL(request.url).searchParams.get("handleId"));
    if (!Number.isInteger(handleId) || handleId <= 0) {
      return json({ message: "handleId is required" }, 400);
    }
    const result = await hardwareKitService.getHardwareKit(handleId);
    if (!result) return json({ message: "Handle not found" }, 404);
    return json(result);
  });
