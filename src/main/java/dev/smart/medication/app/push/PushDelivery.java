package dev.smart.medication.app.push;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class PushDelivery {
    private static final Logger log = LoggerFactory.getLogger(PushDelivery.class);
    private final PushOutbox outbox;
    private final ExpoPushTransport provider;

    public PushDelivery(PushOutbox outbox, ExpoPushTransport provider) {
        this.outbox = outbox;
        this.provider = provider;
    }

    public void flush() {
        outbox.enqueue();
        deliver(false);
        deliver(true);
    }

    private void deliver(boolean receipts) {
        for (var job : outbox.claim(receipts)) {
            try {
                if (receipts) {
                    outbox.result(job, provider.receipt(job.ticket()));
                    continue;
                }
                var token = outbox.eligibleToken(job);
                if (token.isEmpty()) {
                    outbox.cancel(job);
                    continue;
                }
                outbox.result(
                        job,
                        provider.send(
                                token.get().token(),
                                job.notification().toString(),
                                token.get().language(),
                                token.get().type()));
            } catch (Exception ex) {
                if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
                outbox.result(
                        job, new ExpoPushTransport.Result(false, null, "TransportFailure", true));
                log.warn(
                        "Push delivery failed for job {} ({})",
                        job.id(),
                        ex.getClass().getSimpleName());
            }
        }
    }
}
