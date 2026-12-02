-- Bootstrap least-privilege runtime and migration roles for local dev/test
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kalastock_migrator') THEN
    CREATE ROLE kalastock_migrator LOGIN PASSWORD 'kalastock_migrator_pass';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kalastock_app') THEN
    CREATE ROLE kalastock_app LOGIN PASSWORD 'kalastock_dev_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

CREATE DATABASE kalastock_test OWNER kalastock_migrator;
ALTER DATABASE kalastock_dev OWNER TO kalastock_migrator;

GRANT CONNECT ON DATABASE kalastock_dev TO kalastock_app;
GRANT CONNECT ON DATABASE kalastock_test TO kalastock_app;
