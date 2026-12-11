"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequirePermissions = exports.REQUIRED_PERMISSIONS_KEY = void 0;
const common_1 = require("@nestjs/common");
exports.REQUIRED_PERMISSIONS_KEY = "kalastock:required_permissions";
/**
 * Declares backend permissions required to execute a controller or route handler.
 */
const RequirePermissions = (...permissions) => (0, common_1.SetMetadata)(exports.REQUIRED_PERMISSIONS_KEY, permissions);
exports.RequirePermissions = RequirePermissions;
//# sourceMappingURL=require-permissions.decorator.js.map