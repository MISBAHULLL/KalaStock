const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  ERROR_CODES,
  buildStandardErrorResponses,
  buildOpenApiDocument,
  serializeToYaml,
} = require("../dist/index.js");

describe("KS-003 Unit 3: OpenAPI Contract Alignment & Error Response Grouping", () => {
  it("groups ErrorCodes by HTTP status code and deduplicates repeated codes", () => {
    const responses = buildStandardErrorResponses([
      ERROR_CODES.RECEIPT_CONFLICT,
      ERROR_CODES.STOCK_COUNT_CONFLICT,
      ERROR_CODES.RECEIPT_CONFLICT,
      ERROR_CODES.VALIDATION_ERROR,
    ]);

    assert.deepEqual(Object.keys(responses).sort(), ["409", "422"]);
    assert.equal(
      responses["409"].description,
      "Error codes: RECEIPT_CONFLICT, STOCK_COUNT_CONFLICT",
    );
    assert.equal(
      responses["409"].content["application/json"].schema.$ref,
      "#/components/schemas/ApiError",
    );
    assert.equal(responses["422"].description, "Error codes: VALIDATION_ERROR");
  });

  it("returns empty object when given an empty list of ErrorCodes", () => {
    const responses = buildStandardErrorResponses([]);
    assert.deepEqual(responses, {});
  });

  it("keeps OpenAPI ErrorCode enum aligned 100% with canonical ERROR_CODES", () => {
    const doc = buildOpenApiDocument();
    assert.equal(doc.openapi, "3.1.0");
    assert.deepEqual(doc.components.schemas.ErrorCode.enum, Object.values(ERROR_CODES));
    assert.ok(doc.paths["/health"].get.responses["200"]);
    assert.ok(doc.paths["/health"].get.responses["500"]);
    assert.ok(doc.paths["/health"].get.responses["503"]);
  });

  it("serializes OpenAPI document deterministically to YAML", () => {
    const yaml = serializeToYaml(buildOpenApiDocument());
    assert.ok(yaml.includes('openapi: "3.1.0"'));
    assert.ok(yaml.includes('"/health":'));
    assert.ok(yaml.includes("ApiError:"));
    assert.ok(yaml.includes("QuantityDecimal:"));
  });
});
