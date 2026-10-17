package dev.smart.medication.app.operations;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class DeliveryMetrics {
    public DeliveryMetrics(JdbcTemplate jdbc, MeterRegistry metrics) {
        Gauge.builder(
                        "medication.delivery.pending",
                        () ->
                                jdbc.queryForObject(
                                        "select count(*) from outbound_emails where state"
                                            + " in('pending','sending')",
                                        Long.class))
                .tag("channel", "email")
                .register(metrics);
        Gauge.builder(
                        "medication.delivery.pending",
                        () ->
                                jdbc.queryForObject(
                                        "select count(*) from push_jobs where state"
                                            + " in('pending','sending','awaiting_receipt','checking_receipt')",
                                        Long.class))
                .tag("channel", "push")
                .register(metrics);
        Gauge.builder(
                        "medication.delivery.failed",
                        () ->
                                jdbc.queryForObject(
                                        "select count(*) from outbound_emails where state='failed'",
                                        Long.class))
                .tag("channel", "email")
                .register(metrics);
        Gauge.builder(
                        "medication.delivery.failed",
                        () ->
                                jdbc.queryForObject(
                                        "select count(*) from push_jobs where state='failed'",
                                        Long.class))
                .tag("channel", "push")
                .register(metrics);
    }
}
