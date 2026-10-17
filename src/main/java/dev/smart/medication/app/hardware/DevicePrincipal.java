package dev.smart.medication.app.hardware;

import java.util.UUID;

public record DevicePrincipal(UUID assetId, long tokenVersion, UUID boxId, UUID patientId) {
    @Override
    public String toString() {
        return "DevicePrincipal[" + assetId + "]";
    }
}
