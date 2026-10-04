package dev.smart.medication.app.user;

import java.time.LocalDateTime;

public class errorDetails {

    private LocalDateTime timeStamp;
    private String message;
    private String details;

    public errorDetails(LocalDateTime timeStamp, String message, String details){
        this.timeStamp = timeStamp;
        this.message = message;
        this.details = details;
    }

    // and getters

    public LocalDateTime getTimeStamp(){
        return this.timeStamp;
    }

    public String getMessage(){
        return this.message;
    }

    public String getDetails(){
        return this.details;
    }

}
