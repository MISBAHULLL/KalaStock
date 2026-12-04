import { ERROR_CODES, ERROR_HTTP_STATUS, type ErrorCode } from "./errors";
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT } from "./pagination";

export interface OpenApiSchemaObject {
  readonly type?: string;
  readonly format?: string;
  readonly pattern?: string;
  readonly enum?: readonly string[];
  readonly minimum?: number;
  readonly maximum?: number;
  readonly default?: unknown;
  readonly nullable?: boolean;
  readonly description?: string;
  readonly required?: readonly string[];
  readonly properties?: Record<string, OpenApiSchemaObject>;
  readonly additionalProperties?: boolean | OpenApiSchemaObject;
  readonly $ref?: string;
}

export interface OpenApiResponseObject {
  readonly description: string;
  readonly content: {
    readonly "application/json": {
      readonly schema: OpenApiSchemaObject;
    };
  };
}

export interface OpenApiDocument {
  readonly openapi: "3.1.0";
  readonly info: {
    readonly title: string;
    readonly version: string;
    readonly description: string;
  };
  readonly servers: readonly { readonly url: string; readonly description: string }[];
  readonly paths: Record<
    string,
    Record<
      string,
      {
        readonly operationId: string;
        readonly summary: string;
        readonly responses: Record<string, OpenApiResponseObject>;
      }
    >
  >;
  readonly components: {
    readonly schemas: Record<string, OpenApiSchemaObject>;
  };
}

export function buildStandardErrorResponses(
  codes: readonly ErrorCode[],
): Record<string, OpenApiResponseObject> {
  const groupedByStatus = new Map<number, Set<ErrorCode>>();

  // Group error codes by HTTP status.
  for (const code of codes) {
    const status = ERROR_HTTP_STATUS[code];

    let bucket = groupedByStatus.get(status);

    if (!bucket) {
      bucket = new Set<ErrorCode>();
      groupedByStatus.set(status, bucket);
    }

    bucket.add(code);
  }

  // Convert grouped errors into OpenAPI responses.
  const responses: Record<string, OpenApiResponseObject> = {};

  for (const [status, codeSet] of groupedByStatus.entries()) {
    const joinedCodes = Array.from(codeSet).join(", ");

    responses[String(status)] = {
      description: `Error codes: ${joinedCodes}`,
      content: {
        "application/json": {
          schema: {
            $ref: "#/components/schemas/ApiError",
          },
        },
      },
    };
  }

  return responses;
}


export function buildOpenApiDocument(): OpenApiDocument {
  const allErrorCodes = Object.values(ERROR_CODES);

  return {
    openapi: "3.1.0",
    info: {
      title: "KalaStock API",
      version: "0.1.0",
      description:
        "Canonical REST API contract for KalaStock (generated from @kalastock/contracts; IDs and decimals are always serialized as strings).",
    },
    servers: [{ url: "/api/v1", description: "Same-origin API v1 prefix" }],
    paths: {
      "/health": {
        get: {
          operationId: "getHealth",
          summary: "Service liveness & decimal precision sanity check",
          responses: {
            "200": {
              description: "API is healthy",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/HealthResponse" },
                },
              },
            },
            ...buildStandardErrorResponses([
              ERROR_CODES.SERVICE_UNAVAILABLE,
              ERROR_CODES.INTERNAL_ERROR,
            ]),
          },
        },
      },
    },
    components: {
      schemas: {
        ErrorCode: {
          type: "string",
          enum: allErrorCodes,
          description: "Canonical domain and HTTP error code",
        },
        ApiError: {
          type: "object",
          required: ["code", "message", "requestId", "details"],
          properties: {
            code: { $ref: "#/components/schemas/ErrorCode" },
            message: { type: "string" },
            requestId: { type: "string" },
            details: { type: "object", additionalProperties: true },
          },
        },
        IdString: {
          type: "string",
          pattern: "^[1-9][0-9]*$",
          description: "Positive BIGINT entity ID serialized as base-10 string",
        },
        IsoTimestamp: {
          type: "string",
          format: "date-time",
          description: "ISO 8601 timestamp with explicit timezone offset",
        },
        QuantityDecimal: {
          type: "string",
          pattern: "^(0\\.[0-9]{1,6}|[1-9][0-9]*(\\.[0-9]{1,6})?)$",
          description: "Positive base-unit quantity string (max 6 decimal places)",
        },
        SignedBalanceDecimal: {
          type: "string",
          pattern: "^-?(0|[1-9][0-9]*)(\\.[0-9]{1,6})?$",
          description: "Signed inventory balance string (max 6 decimal places; -0 forbidden)",
        },
        UnitCostDecimal: {
          type: "string",
          pattern: "^(0|[1-9][0-9]*)(\\.[0-9]{1,10})?$",
          description: "Non-negative unit cost string (max 10 decimal places)",
        },
        CurrencyDecimal: {
          type: "string",
          pattern: "^(0|[1-9][0-9]*)(\\.[0-9]{1,2})?$",
          description: "Non-negative IDR currency total string (max 2 decimal places)",
        },
        CursorPageQuery: {
          type: "object",
          properties: {
            cursor: { type: "string" },
            limit: {
              type: "integer",
              minimum: 1,
              maximum: MAX_PAGE_LIMIT,
              default: DEFAULT_PAGE_LIMIT,
            },
          },
        },
        HealthResponse: {
          type: "object",
          required: ["status", "service", "decimalCheck", "timestamp"],
          properties: {
            status: { type: "string", enum: ["ok"] },
            service: { type: "string" },
            decimalCheck: { type: "string" },
            timestamp: { $ref: "#/components/schemas/IsoTimestamp" },
          },
        },
      },
    },
  };
}

function formatYamlScalar(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  return JSON.stringify(String(value));
}

function formatYamlKey(key: string): string {
  return /^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(key) ? key : JSON.stringify(key);
}

/**
 * Deterministic YAML serializer for OpenAPI documents (zero external YAML deps).
 */
export function serializeToYaml(value: unknown, indent = 0): string {
  const pad = " ".repeat(indent);

  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value
      .map((item) => {
        if (item !== null && typeof item === "object") {
          const nested = serializeToYaml(item, indent + 2);
          return `${pad}-\n${nested}`;
        }
        return `${pad}- ${formatYamlScalar(item)}`;
      })
      .join("\n");
  }

  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== undefined,
    );
    if (entries.length === 0) return "{}";

    return entries
      .map(([key, val]) => {
        const safeKey = formatYamlKey(key);
        if (val !== null && typeof val === "object") {
          if (Array.isArray(val) && val.length === 0) return `${pad}${safeKey}: []`;
          if (!Array.isArray(val) && Object.keys(val).length === 0) return `${pad}${safeKey}: {}`;
          return `${pad}${safeKey}:\n${serializeToYaml(val, indent + 2)}`;
        }
        return `${pad}${safeKey}: ${formatYamlScalar(val)}`;
      })
      .join("\n");
  }

  return `${pad}${formatYamlScalar(value)}`;
}
