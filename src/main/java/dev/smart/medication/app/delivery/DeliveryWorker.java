package dev.smart.medication.app.delivery;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.jobs.enabled", havingValue = "true", matchIfMissing = true)
public class DeliveryWorker {
    private final EmailDelivery emails;

    public DeliveryWorker(EmailDelivery emails) {
        this.emails = emails;
    }

    @Scheduled(fixedDelayString = "${app.email.poll-delay:5000}")
    public void deliverEmails() {
        emails.flush();
    }
}
