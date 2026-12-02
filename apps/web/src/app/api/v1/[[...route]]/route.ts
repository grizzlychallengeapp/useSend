import { handle } from "hono/vercel";
import { app } from "~/server/public-api";
import { withoutAppPath } from "~/lib/app-path";

const serveApi = handle(app);
const handler = (request: Request) => serveApi(withoutAppPath(request));

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as DELETE,
  handler as PATCH,
};
