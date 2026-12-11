"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequestIdMiddleware = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const REQUEST_ID_HEADER = "x-request-id";
const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,128}$/;
let RequestIdMiddleware = class RequestIdMiddleware {
    use(req, res, next) {
        const rawHeader = req.headers[REQUEST_ID_HEADER];
        const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
        const requestId = typeof candidate === "string" && SAFE_REQUEST_ID_PATTERN.test(candidate)
            ? candidate
            : (0, node_crypto_1.randomUUID)();
        req.requestId = requestId;
        res.setHeader(REQUEST_ID_HEADER, requestId);
        next();
    }
};
exports.RequestIdMiddleware = RequestIdMiddleware;
exports.RequestIdMiddleware = RequestIdMiddleware = __decorate([
    (0, common_1.Injectable)()
], RequestIdMiddleware);
//# sourceMappingURL=request-id.middleware.js.map