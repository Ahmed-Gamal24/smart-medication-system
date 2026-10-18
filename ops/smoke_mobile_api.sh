#!/usr/bin/env bash
set -euo pipefail
umask 077
project_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd -- "$project_root"
command -v docker >/dev/null
command -v node >/dev/null
command -v curl >/dev/null
node --eval 'if (Number(process.versions.node.split(".")[0]) !== 24) process.exit(1)'
[[ "$(java -version 2>&1)" == *'version "21.'* ]] || { printf '%s\n' 'Use a Java 21 JDK for this integration check.' >&2; exit 1; }
smoke_db_port="${SMOKE_DB_PORT:-15441}"
smoke_api_port="${SMOKE_API_PORT:-18091}"
[[ "$smoke_db_port" =~ ^[0-9]{4,5}$ && "$smoke_api_port" =~ ^[0-9]{4,5}$ ]]
# Refuse occupied ports before creating fixtures or starting Docker/API processes.
node --input-type=module - "$smoke_db_port" "$smoke_api_port" <<'JS'
import { createServer } from 'node:net';
const ports = process.argv.slice(2).map(Number), listeners = [];
try {
  if (ports.some(port => port < 1024 || port > 65535) || ports[0] === ports[1])
    throw new Error('Choose two different unprivileged ports between 1024 and 65535.');
  for (const port of ports) {
    const listener = createServer();
    await new Promise((resolve, reject) => listener.once('error', reject).listen(port, '127.0.0.1', resolve));
    listeners.push(listener);
  }
} catch (error) {
  console.error(error.code === 'EADDRINUSE'
    ? 'A smoke-test port is already in use. Set SMOKE_DB_PORT and SMOKE_API_PORT to unused ports.'
    : 'Smoke-test port preflight failed: ' + (error.code || error.message));
  process.exitCode = 1;
} finally {
  await Promise.all(listeners.map(listener => new Promise(resolve => listener.close(resolve))));
}
JS
smoke_project="smart-medication-api-smoke-$$"
smoke_dir="$(mktemp -d "${TMPDIR:-/tmp}/smart-medication-api-smoke.XXXXXX")"
smoke_pid=''
cleanup() {
  local result=$?
  if [[ -n "$smoke_pid" ]]; then kill "$smoke_pid" 2>/dev/null || true; wait "$smoke_pid" 2>/dev/null || true; fi
  TEST_DB_PORT="$smoke_db_port" docker compose -p "$smoke_project" -f compose.test.yaml down --volumes >/dev/null 2>&1 || true
  if [[ $result -eq 0 ]]; then rm -rf -- "$smoke_dir"; else printf 'Smoke logs retained: %s\n' "$smoke_dir" >&2; fi
}
trap cleanup EXIT
./mvnw -B -DskipTests package > "$smoke_dir/build.log" 2>&1
TEST_DB_PORT="$smoke_db_port" docker compose -p "$smoke_project" -f compose.test.yaml up -d --wait
smoke_db_url="jdbc:postgresql://127.0.0.1:$smoke_db_port/smart_medication_test"
# Direct arguments override unrelated shell/application datasource settings.
java -Xmx512m -jar target/smart-medication-app-0.0.1-SNAPSHOT.jar \
  --spring.profiles.active=local --server.address=127.0.0.1 --server.port="$smoke_api_port" \
  --spring.datasource.url="$smoke_db_url" --spring.datasource.username=postgres --spring.datasource.password=smart-medication-test-password \
  --spring.flyway.url="$smoke_db_url" --spring.flyway.user=postgres --spring.flyway.password=smart-medication-test-password \
  --app.bootstrap-admin.email=mobile-smoke-operator@example.com --app.bootstrap-admin.password=MobileSmokeOperatorPassword123 \
  --app.security.jwt.secret=isolated-mobile-smoke-signing-key-only-for-tests-2026 \
  --app.security.data-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= --app.security.previous-data-keys= \
  --app.jobs.enabled=false --app.push.enabled=false --management.health.mail.enabled=false \
  --app.public-url="http://127.0.0.1:$smoke_api_port" --logging.level.root=WARN --logging.level.org.springframework=WARN \
  > "$smoke_dir/api.log" 2>&1 &
smoke_pid=$!
smoke_ready=false
for ((attempt=0; attempt<90; attempt++)); do
  if ! kill -0 "$smoke_pid" 2>/dev/null; then printf '%s\n' 'Isolated API exited during startup.' >&2; exit 1; fi
  if curl --fail --silent --connect-timeout 2 --max-time 3 "http://127.0.0.1:$smoke_api_port/readyz" >/dev/null; then smoke_ready=true; break; fi
  sleep 1
done
[[ "$smoke_ready" == true ]] || { printf '%s\n' 'Isolated API did not become ready.' >&2; exit 1; }
TEST_POSTGRES_PROJECT="$smoke_project" SMOKE_API_ORIGIN="http://127.0.0.1:$smoke_api_port" \
SMOKE_OPERATOR_EMAIL=mobile-smoke-operator@example.com SMOKE_OPERATOR_PASSWORD=MobileSmokeOperatorPassword123 \
  node --experimental-strip-types mobile/integration/clinical-flow.mjs
