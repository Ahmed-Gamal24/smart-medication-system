package dev.smart.medication.app.medications.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public class CreateScheduleDayRequest {

    @NotNull private UUID scheduleId;

    @NotNull
    @jakarta.validation.constraints.Min(1)
    @jakarta.validation.constraints.Max(7)
    private Integer dayOfWeek;

    public UUID getScheduleId() {
        return scheduleId;
    }

    public void setScheduleId(UUID scheduleId) {
        this.scheduleId = scheduleId;
    }

    public Integer getDayOfWeek() {
        return dayOfWeek;
    }

    public void setDayOfWeek(Integer dayOfWeek) {
        this.dayOfWeek = dayOfWeek;
    }
}
