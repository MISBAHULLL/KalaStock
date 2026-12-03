import { randomUUID } from "node:crypto";
import { Injectable, type NestMiddleware } from "@nestjs/common";

export interface HttpRequestWithId {
  headers: Record<string, string | string[] | undefined>;
  requestId?: string;
}

export interface HttpResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): { json(body: unknown): void };
}

const REQUEST_ID_HEADER = "x-request-id";
const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,128}$/;

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: HttpRequestWithId, res: HttpResponseLike, next: () => void): void {
    const rawHeader = req.headers[REQUEST_ID_HEADER];
    const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const requestId =
      typeof candidate === "string" && SAFE_REQUEST_ID_PATTERN.test(candidate)
        ? candidate
        : randomUUID();

    req.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    next();
  }
}
