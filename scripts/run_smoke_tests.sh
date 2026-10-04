#!/usr/bin/env bash
set -euo pipefail

BASE_URL="http://localhost:8080"
RUN_ID="$(date +%s)"

extract_id() {
  local response="$1"
  local label="$2"

  if [[ -z "$response" ]]; then
    echo "empty response for $label" >&2
    return 1
  fi

  if command -v jq >/dev/null 2>&1; then
    local parsed
    parsed=$(printf '%s' "$response" | jq -r '.id // empty')
    if [[ -n "$parsed" ]]; then
      printf '%s' "$parsed"
      return 0
    fi
  else
    local parsed
    parsed=$(python3 -c "import sys, json; data=json.load(sys.stdin); print(data.get('id') or '')" <<<"$response")
    if [[ -n "$parsed" ]]; then
      printf '%s' "$parsed"
      return 0
    fi
  fi

  echo "[$label] response did not contain an id: $response" >&2
  return 1
}

post_json() {
  local path="$1"
  local payload="$2"
  local label="$3"

  local response
  response=$(curl -sS -w '\nHTTPSTATUS:%{http_code}' -H 'Content-Type: application/json' -d "$payload" "$BASE_URL$path")
  local body
  local status
  body=$(printf '%s' "$response" | sed '/HTTPSTATUS:/,$d')
  status=$(printf '%s' "$response" | awk -F: '/HTTPSTATUS:/ {print $2}')

  if [[ "$status" != "200" && "$status" != "201" ]]; then
    echo "[$label] request failed with HTTP $status: $body" >&2
    return 1
  fi

  printf '%s' "$body"
}

echo "1) Create user"
USER_EMAIL="smoke.user+${RUN_ID}@example.com"
USER_PAYLOAD="{ \"fullName\":\"Smoke Test User\", \"passwordHash\":\"pass\", \"email\":\"$USER_EMAIL\", \"role\":\"patient\", \"preferredLanguage\":\"en\" }"
USER_RESP=$(post_json "/users" "$USER_PAYLOAD" "create-user")
USER_ID=$(extract_id "$USER_RESP" "user")
echo " -> userId=$USER_ID"

echo "2) Create doctor"
DOC_EMAIL="dr.smoke+${RUN_ID}@example.com"
DOC_PAYLOAD="{ \"fullName\":\"Dr Smoke\", \"passwordHash\":\"pass\", \"email\":\"$DOC_EMAIL\", \"role\":\"doctor\", \"preferredLanguage\":\"en\" }"
DOC_RESP=$(post_json "/users" "$DOC_PAYLOAD" "create-doctor")
DOC_ID=$(extract_id "$DOC_RESP" "doctor")
echo " -> doctorId=$DOC_ID"

echo "3) Create prescription"
PRES_PAYLOAD=$(cat <<EOF
{ "doctorId": "$DOC_ID", "patientId": "$USER_ID", "diagnosis": "Test", "startDate": "2026-09-01" }
EOF
)
PRES_RESP=$(post_json "/prescriptions" "$PRES_PAYLOAD" "create-prescription")
PRES_ID=$(extract_id "$PRES_RESP" "prescription")
echo " -> prescriptionId=$PRES_ID"

echo "4) Create medication"
MED_PAYLOAD=$(cat <<EOF
{ "prescriptionId": "$PRES_ID", "drugName": "TestMed", "dosage": "5 mg" }
EOF
)
MED_RESP=$(post_json "/medications" "$MED_PAYLOAD" "create-medication")
MED_ID=$(extract_id "$MED_RESP" "medication")
echo " -> medicationId=$MED_ID"

echo "5) Register smart box"
BOX_PAYLOAD=$(cat <<EOF
{ "patientId": "$USER_ID", "deviceSerialNumber": "SMOKE-$(date +%s)", "deviceName": "SmokeBox" }
EOF
)
BOX_RESP=$(post_json "/api/smart-boxes" "$BOX_PAYLOAD" "create-smartbox")
BOX_ID=$(extract_id "$BOX_RESP" "smartbox")
echo " -> boxId=$BOX_ID"

echo "6) Create compartment"
COMP_PAYLOAD=$(cat <<EOF
{ "boxId": "$BOX_ID", "medicationId": "$MED_ID", "compartmentNumber": 1 }
EOF
)
COMP_RESP=$(post_json "/api/box-compartments" "$COMP_PAYLOAD" "create-compartment")
COMP_ID=$(extract_id "$COMP_RESP" "compartment")
echo " -> compartmentId=$COMP_ID"

echo "7) Create box log"
LOG_PAYLOAD=$(cat <<EOF
{ "compartmentId": "$COMP_ID", "eventType": "opened", "triggeredBy": "app", "eventTime": "$(date -u +%Y-%m-%dT%H:%M:%SZ)" }
EOF
)
LOG_RESP=$(post_json "/api/box-logs" "$LOG_PAYLOAD" "create-box-log")
LOG_ID=$(extract_id "$LOG_RESP" "box-log")
echo " -> logId=$LOG_ID"

echo "8) Create dose record"
DOSE_PAYLOAD=$(cat <<EOF
{ "medicationId": "$MED_ID", "patientId": "$USER_ID", "compartmentId": "$COMP_ID", "status": "taken", "scheduledAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)", "takenAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)" }
EOF
)
DOSE_RESP=$(post_json "/api/dose-records" "$DOSE_PAYLOAD" "create-dose-record")
DOSE_ID=$(extract_id "$DOSE_RESP" "dose-record")
echo " -> doseRecordId=$DOSE_ID"

echo "9) Create notification"
NOT_PAYLOAD=$(cat <<EOF
{ "userId": "$USER_ID", "type": "reminder", "title": "Take med", "body": "Time to take TestMed", "message": "Time to take TestMed" }
EOF
)
NOT_RESP=$(post_json "/api/notifications" "$NOT_PAYLOAD" "create-notification")
NOT_ID=$(extract_id "$NOT_RESP" "notification")
echo "Smoke test completed. Summary: user=$USER_ID doctor=$DOC_ID pres=$PRES_ID med=$MED_ID box=$BOX_ID comp=$COMP_ID log=$LOG_ID dose=$DOSE_ID notif=$NOT_ID"
