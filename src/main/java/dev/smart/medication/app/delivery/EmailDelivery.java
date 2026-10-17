package dev.smart.medication.app.delivery;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

@Service
public class EmailDelivery {
    private static final Logger log = LoggerFactory.getLogger(EmailDelivery.class);
    private final EmailOutbox outbox;
    private final JavaMailSender sender;
    private final String from;

    public EmailDelivery(
            EmailOutbox outbox, JavaMailSender sender, @Value("${app.email.from}") String from) {
        this.outbox = outbox;
        this.sender = sender;
        this.from = from;
    }

    public void flush() {
        for (var email : outbox.claim(10)) {
            try {
                var message = sender.createMimeMessage();
                var helper = new MimeMessageHelper(message, "UTF-8");
                helper.setFrom(from);
                helper.setTo(email.recipient());
                helper.setSubject(email.subject());
                helper.setText(outbox.plaintext(email), false);
                message.setHeader("Message-ID", "<" + email.id() + "@smart-medication>");
                sender.send(message);
                outbox.sent(email);
            } catch (Exception ex) {
                outbox.failed(email, ex);
                log.warn(
                        "Email delivery failed for job {} ({})",
                        email.id(),
                        ex.getClass().getSimpleName());
            }
        }
    }
}
