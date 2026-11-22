import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.Arrays;

/** A temporary deployment utility; never part of the Spring application. */
public class DatabaseBootstrap {
    private static String required(String key) {
        String value = System.getenv(key);
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Missing bootstrap configuration");
        return value;
    }

    private static String password(String name) {
        String value = required(name);
        if (!value.matches("[A-Za-z0-9_-]{30,}"))
            throw new IllegalArgumentException("Use generated bootstrap credentials");
        return value;
    }

    private static String url(String host, String database, boolean test) {
        if (test) {
            if (!host.equals("127.0.0.1")) throw new IllegalArgumentException("Local tests must use loopback");
            int port = Integer.parseInt(required("BOOTSTRAP_DB_TEST_PORT"));
            return "jdbc:postgresql://127.0.0.1:" + port + "/" + database + "?sslmode=disable";
        }
        if (!host.matches("[a-z0-9-]+[.]postgres[.]database[.]azure[.]com"))
            throw new IllegalArgumentException("Unexpected PostgreSQL endpoint");
        return "jdbc:postgresql://" + host + ":5432/" + database
                + "?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory&connectTimeout=15&socketTimeout=30";
    }

    private static int count(Statement sql, String query) throws SQLException {
        try (ResultSet rows = sql.executeQuery(query)) { rows.next(); return rows.getInt(1); }
    }

    private static void bootstrap(boolean test) throws SQLException {
        String host = required("BOOTSTRAP_DB_HOST");
        String operator = required("BOOTSTRAP_DB_OPERATOR");
        if (!operator.matches("[a-zA-Z][a-zA-Z0-9_]*")) throw new IllegalArgumentException("Invalid operator name");
        String migration = password("BOOTSTRAP_MIGRATION_PASSWORD");
        String runtime = password("BOOTSTRAP_RUNTIME_PASSWORD");
        try (Connection admin = DriverManager.getConnection(url(host, "postgres", test), operator,
                required("BOOTSTRAP_DB_OPERATOR_PASSWORD")); Statement sql = admin.createStatement()) {
            int existing = count(sql, "select count(*) from pg_roles where rolname in ('medication_migrator','medication_runtime')")
                    + count(sql, "select count(*) from pg_database where datname='smart_medication_prod'");
            if (existing != 0 && existing != 3)
                throw new IllegalStateException("Partial bootstrap exists; inspect before resuming");
            if (existing == 0) {
                // Each role remains unprivileged. The operator only temporarily joins the owner role.
                admin.setAutoCommit(false);
                sql.execute("create role medication_migrator login nosuperuser nocreatedb nocreaterole noreplication password '" + migration + "'");
                sql.execute("create role medication_runtime login nosuperuser nocreatedb nocreaterole noreplication password '" + runtime + "'");
                sql.execute("grant medication_migrator to \"" + operator + "\" with set true");
                admin.commit();
                admin.setAutoCommit(true);
                sql.execute("create database smart_medication_prod owner medication_migrator");
                try (Connection owner = DriverManager.getConnection(url(host, "smart_medication_prod", test), "medication_migrator", migration);
                        Statement schema = owner.createStatement()) {
                    schema.execute("revoke all on database smart_medication_prod from public");
                    schema.execute("grant connect on database smart_medication_prod to medication_runtime");
                    schema.execute("alter schema public owner to medication_migrator");
                    schema.execute("revoke all on schema public from public");
                    schema.execute("grant usage on schema public to medication_runtime");
                }
                sql.execute("revoke medication_migrator from \"" + operator + "\"");
            }
        }
        // A restart verifies the previous completed setup; it never resets passwords or adopts another DB.
        try (Connection owner = DriverManager.getConnection(url(host, "smart_medication_prod", test), "medication_migrator", migration);
                Statement sql = owner.createStatement()) {
            if (count(sql, "select count(*) from pg_tables where schemaname='public'") != 0)
                throw new IllegalStateException("Bootstrap refuses a nonempty application database");
            if (count(sql, "select count(*) from pg_database where datname=current_database() and pg_get_userbyid(datdba)='medication_migrator'") != 1)
                throw new IllegalStateException("Unexpected database owner");
            if (count(sql, "select count(*) from pg_namespace where nspname='public' and pg_get_userbyid(nspowner)='medication_migrator'") != 1
                    || count(sql, "select count(*) from pg_namespace n, lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where n.nspname='public' and a.grantee=0") != 0
                    || count(sql, "select count(*) from pg_database d, lateral aclexplode(coalesce(d.datacl,acldefault('d',d.datdba))) a where d.datname=current_database() and a.grantee=0") != 0)
                throw new IllegalStateException("Incomplete schema or public privilege setup");
        }
        try (Connection app = DriverManager.getConnection(url(host, "smart_medication_prod", test), "medication_runtime", runtime);
                Statement sql = app.createStatement()) {
            if (count(sql, "select count(*) from pg_roles where rolname=current_user and (rolsuper or rolcreatedb or rolcreaterole or rolreplication)") != 0
                    || count(sql, "select has_schema_privilege(current_user,'public','CREATE')::int") != 0
                    || count(sql, "select has_schema_privilege(current_user,'public','USAGE')::int") != 1)
                throw new IllegalStateException("Runtime role has excessive privileges");
        }
    }

    public static void main(String[] args) {
        boolean test = Arrays.asList(args).contains("--test-localhost");
        try {
            bootstrap(test);
            System.out.println("Database bootstrap complete; separate runtime and migration roles verified.");
            if (test) return;
            HttpServer server = HttpServer.create(new InetSocketAddress(Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"))), 0);
            server.createContext("/", exchange -> {
                boolean ready = exchange.getRequestURI().getPath().equals("/readyz");
                if (exchange.getRequestURI().getPath().equals("/__deployment/network")) {
                    // Temporary utility only, while the entire site is restricted to the operator IP.
                    // Allows selecting exact trusted platform hops without trusting arbitrary proxies.
                    String peer = exchange.getRemoteAddress().getAddress().getHostAddress();
                    String forwarded = exchange.getRequestHeaders().getFirst("X-Forwarded-For");
                    if (forwarded == null) forwarded = "";
                    String diagnostic = peer + "\n" + forwarded.replace('\n', ' ').replace('\r', ' ') + "\n";
                    byte[] bytes = diagnostic.getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().set("Cache-Control", "no-store");
                    exchange.sendResponseHeaders(200, bytes.length);
                    try (var output = exchange.getResponseBody()) { output.write(bytes); }
                    return;
                }
                byte[] body = (ready ? "bootstrap-complete\n" : "Not found\n").getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Cache-Control", "no-store");
                exchange.sendResponseHeaders(ready ? 200 : 404, body.length);
                try (var output = exchange.getResponseBody()) { output.write(body); }
            });
            server.start();
        } catch (Exception error) {
            // SQL errors can contain credentials; never log exception messages or stack traces.
            System.err.println("Database bootstrap failed: " + error.getClass().getSimpleName()
                    + (error instanceof SQLException sql ? " SQLSTATE=" + sql.getSQLState() : ""));
            System.exit(1);
        }
    }
}
