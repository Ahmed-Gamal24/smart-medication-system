package dev.smart.medication.app.user;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(code = HttpStatus.NOT_FOUND)
public class UserIsNotFoundException extends RuntimeException {
    public UserIsNotFoundException(String message){
        super(message);
    }
}
