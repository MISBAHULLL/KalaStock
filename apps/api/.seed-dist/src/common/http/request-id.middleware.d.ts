import { type NestMiddleware } from "@nestjs/common";
export interface HttpRequestWithId {
    headers: Record<string, string | string[] | undefined>;
    requestId?: string;
}
export interface HttpResponseLike {
    setHeader(name: string, value: string): void;
    status(code: number): {
        json(body: unknown): void;
    };
}
export declare class RequestIdMiddleware implements NestMiddleware {
    use(req: HttpRequestWithId, res: HttpResponseLike, next: () => void): void;
}
//# sourceMappingURL=request-id.middleware.d.ts.map