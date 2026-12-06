/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  rootDir: ".",
  testMatch: ["<rootDir>/test/**/*.spec.ts"],
  moduleFileExtensions: ["ts", "js", "json"],
  transform: {
    "^.+\\.ts$": "ts-jest",
  },
  // Serialize suites hitting the shared local PostgreSQL test DB to prevent
  // connection-pool exhaustion and DDL lock contention on stock_movements;
  // intra-test concurrency (T06, T20, T21) still runs in full parallel via Promise.all.
  maxWorkers: 1,
  testTimeout: 20000,
};
