package dev.smart.medication.app.push;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.Map;

@Component
public class ExpoPushTransport {
    public record Result(boolean ok, String ticket, String error, boolean retry) {}

    private final HttpClient client =
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final JsonMapper json;
    private final String sendUrl, receiptsUrl, accessToken;

    public ExpoPushTransport(
            JsonMapper json,
            @Value("${app.push.send-url:https://exp.host/--/api/v2/push/send}") String sendUrl,
            @Value("${app.push.receipts-url:https://exp.host/--/api/v2/push/getReceipts}")
                    String receiptsUrl,
            @Value("${app.push.access-token:}") String accessToken) {
        this.json = json;
        this.sendUrl = sendUrl;
        this.receiptsUrl = receiptsUrl;
        this.accessToken = accessToken;
    }

    public Result send(String token, String notificationId) throws Exception {
        return send(token, notificationId, "en");
    }

    public Result send(String token, String notificationId, String language) throws Exception {
        return send(token, notificationId, language, "system");
    }

    public Result send(String token, String notificationId, String language, String type)
            throws Exception {
        boolean request = "doctor_request".equals(type);
        boolean arabic = "ar".equals(language);
        var response =
                post(
                        sendUrl,
                        Map.of(
                                "to",
                                token,
                                "title",
                                request
                                        ? (arabic ? "طلب مشاركة من طبيب" : "Doctor access request")
                                        : (arabic ? "دواك" : "Dawak"),
                                "body",
                                request
                                        ? (arabic
                                                ? "افتح الطلب لمراجعة الطبيب وقبول أو رفض مشاركة"
                                                        + " سجلك."
                                                : "Open the request to review the doctor and accept"
                                                        + " or decline record sharing.")
                                        : arabic
                                                ? "لديك تحديث عن الرعاية. افتح التطبيق للاطلاع على"
                                                        + " التفاصيل."
                                                : "You have a medication update. Open the app for"
                                                        + " details.",
                                "data",
                                Map.of("notificationId", notificationId),
                                "sound",
                                "default",
                                "channelId",
                                request ? "care-requests" : "medication",
                                "ttl",
                                3600));
        if (response.statusCode() != 200) return httpFailure(response.statusCode());
        JsonNode data = json.readTree(response.body()).path("data");
        if (data.isArray()) data = data.path(0);
        return result(data, true);
    }

    public Result receipt(String ticket) throws Exception {
        var response = post(receiptsUrl, Map.of("ids", java.util.List.of(ticket)));
        if (response.statusCode() != 200) return httpFailure(response.statusCode());
        JsonNode data = json.readTree(response.body()).path("data").path(ticket);
        if (data.isMissingNode()) return new Result(false, null, "ReceiptPending", true);
        return result(data, false);
    }

    private Result result(JsonNode data, boolean ticket) {
        if ("ok".equals(data.path("status").asText())
                && (!ticket
                        || (!data.path("id").asText().isBlank()
                                && data.path("id").asText().length() <= 255)))
            return new Result(true, ticket ? data.path("id").asText() : null, null, false);
        String code = data.path("details").path("error").asText();
        if (!java.util.Set.of(
                        "DeviceNotRegistered",
                        "MessageTooBig",
                        "MessageRateExceeded",
                        "MismatchSenderId",
                        "InvalidCredentials")
                .contains(code)) code = "ProviderResponseError";
        return new Result(false, null, code, "MessageRateExceeded".equals(code));
    }

    @jakarta.annotation.PreDestroy
    public void close() {
        client.close();
    }

    private Result httpFailure(int status) {
        return new Result(false, null, "ProviderHttp" + status, status == 429 || status >= 500);
    }

    private HttpResponse<String> post(String url, Object body) throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(10))
                        .header("Content-Type", "application/json")
                        .header("Accept", "application/json");
        if (!accessToken.isBlank()) request.header("Authorization", "Bearer " + accessToken);
        return client.send(
                request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                        .build(),
                HttpResponse.BodyHandlers.ofString());
    }
}
