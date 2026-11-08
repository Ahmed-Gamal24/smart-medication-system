package dev.smart.medication.app.push;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
        prefix = "app",
        name = {"jobs.enabled", "push.enabled"},
        havingValue = "true")
public class PushPump {
    private final PushDelivery delivery;

    public PushPump(PushDelivery delivery) {
        this.delivery = delivery;
    }

    @Scheduled(fixedDelayString = "${app.push.poll-interval:5000}")
    public void process() {
        delivery.flush();
    }
}
