import { logger } from "@/lib/logger";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { HonoEnv } from "../app";
import { HTTPExceptionCode, handleError } from "../error";

/**
 * GitHubの署名がないリクエストと、署名が一致しないリクエストを拒否する
 */
export const githubWebhook = createMiddleware<HonoEnv>(async (c, next) => {
  const signature = c.req.header("X-Hub-Signature-256");
  if (!signature) {
    throw new HTTPException(HTTPExceptionCode.UNAUTHORIZED, {
      message: "Webhook signature not found",
    });
  }

  const result = await c.var.container.noteService.validateWebhook({
    payload: await c.req.text(),
    signature,
  });

  if (result.isErr()) {
    return handleError(result.error, c);
  }

  if (!result.value) {
    logger.warn("Webhook signature does not match", {
      delivery: c.req.header("X-GitHub-Delivery"),
    });
    throw new HTTPException(HTTPExceptionCode.UNAUTHORIZED, {
      message: "Webhook signature does not match",
    });
  }

  await next();
});
