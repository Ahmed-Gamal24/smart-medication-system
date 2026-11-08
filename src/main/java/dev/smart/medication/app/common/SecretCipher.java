package dev.smart.medication.app.common;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

@Component
public class SecretCipher {
    private final byte[] key;
    private final java.util.Map<String, byte[]> keys = new java.util.LinkedHashMap<>();
    private final String keyId;
    private final SecureRandom random = new SecureRandom();

    public SecretCipher(
            @Value("${app.security.data-key}") String encodedKey,
            @Value("${app.security.previous-data-keys:}") String previousKeys) {
        key = decodeKey(encodedKey);
        keyId = fingerprint(key);
        keys.put(keyId, key);
        if (!previousKeys.isBlank()) {
            var previous = previousKeys.split(",", -1);
            if (previous.length > 3)
                throw new IllegalArgumentException("Retain at most three previous encryption keys");
            for (String encoded : previous) {
                byte[] value = decodeKey(encoded.trim());
                keys.put(fingerprint(value), value);
            }
        }
    }

    private static byte[] decodeKey(String encoded) {
        byte[] key = Base64.getDecoder().decode(encoded);
        if (key.length != 32)
            throw new IllegalArgumentException("Encryption keys must encode 32 bytes");
        return key;
    }

    private static String fingerprint(byte[] key) {
        try {
            return java.util.HexFormat.of()
                    .formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(key))
                    .substring(0, 32);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Cannot identify encryption key", ex);
        }
    }

    public String envelopePrefix() {
        return "v1." + keyId + ".";
    }

    public boolean currentEnvelope(String envelope) {
        return envelope.startsWith(envelopePrefix());
    }

    public String encrypt(String text, UUID context) {
        byte[] nonce = new byte[12];
        random.nextBytes(nonce);
        byte[] encrypted =
                crypt(
                        key,
                        Cipher.ENCRYPT_MODE,
                        text.getBytes(StandardCharsets.UTF_8),
                        nonce,
                        context);
        return "v1."
                + keyId
                + "."
                + Base64.getEncoder()
                        .encodeToString(
                                ByteBuffer.allocate(nonce.length + encrypted.length)
                                        .put(nonce)
                                        .put(encrypted)
                                        .array());
    }

    public String decrypt(String envelope, UUID context) {
        java.util.Collection<byte[]> candidates = keys.values();
        if (envelope.startsWith("v1.")) {
            String[] parts = envelope.split("\\.", -1);
            if (parts.length != 3 || !keys.containsKey(parts[1]))
                throw new IllegalStateException("Encryption key is unavailable");
            candidates = java.util.List.of(keys.get(parts[1]));
            envelope = parts[2];
        }
        byte[] bytes = Base64.getDecoder().decode(envelope);
        if (bytes.length < 28) throw new IllegalArgumentException("Invalid encrypted envelope");
        byte[] nonce = java.util.Arrays.copyOfRange(bytes, 0, 12),
                payload = java.util.Arrays.copyOfRange(bytes, 12, bytes.length);
        for (byte[] candidate : candidates) {
            try {
                return new String(
                        crypt(candidate, Cipher.DECRYPT_MODE, payload, nonce, context),
                        StandardCharsets.UTF_8);
            } catch (IllegalStateException ex) {
                /* Untagged legacy envelopes may use a retained key. */
            }
        }
        throw new IllegalStateException("Cannot process encrypted message");
    }

    public String bucketHash(String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] rateKey =
                    mac.doFinal("authentication-counter-key-v1".getBytes(StandardCharsets.UTF_8));
            mac.init(new SecretKeySpec(rateKey, "HmacSHA256"));
            return java.util.HexFormat.of()
                    .formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Cannot derive rate-limit bucket", ex);
        }
    }

    private byte[] crypt(byte[] encryptionKey, int mode, byte[] input, byte[] nonce, UUID context) {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(
                    mode,
                    new SecretKeySpec(encryptionKey, "AES"),
                    new GCMParameterSpec(128, nonce));
            cipher.updateAAD(context.toString().getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(input);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Cannot process encrypted message", ex);
        }
    }
}
