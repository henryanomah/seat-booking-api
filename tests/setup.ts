if (!process.env.TEST_DB_URL) {
  throw new Error("TEST_DB_URL must be set to run tests");
}

process.env.NODE_ENV = "test";
process.env.DB_URL = process.env.TEST_DB_URL;
