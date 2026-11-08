package dev.smart.medication.app.common;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;

import java.util.*;

class SecretCipherTest {
    private String key(int seed) {
        byte[] value = new byte[32];
        Arrays.fill(value, (byte) seed);
        return Base64.getEncoder().encodeToString(value);
    }

    @Test
    void rotationReadsTaggedAndLegacyEnvelopesWhileNewWritesUseTheCurrentKey() {
        UUID id = UUID.randomUUID();
        var previous = new SecretCipher(key(1), "");
        String old = previous.encrypt("delivery secret", id);
        var rotating = new SecretCipher(key(2), key(1));
        assertThat(rotating.decrypt(old, id)).isEqualTo("delivery secret");
        assertThat(rotating.decrypt(old.substring(old.lastIndexOf('.') + 1), id))
                .isEqualTo("delivery secret");
        assertThat(rotating.currentEnvelope(old)).isFalse();
        String fresh = rotating.encrypt(rotating.decrypt(old, id), id);
        assertThat(rotating.currentEnvelope(fresh)).isTrue();
        assertThat(new SecretCipher(key(2), "").decrypt(fresh, id)).isEqualTo("delivery secret");
        assertThatThrownBy(() -> new SecretCipher(key(2), "").decrypt(old, id))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void encryptedSecretsCannotBeMovedBetweenRowsOrAltered() {
        var cipher = new SecretCipher(key(1), "");
        UUID id = UUID.randomUUID();
        String envelope = cipher.encrypt("secret", id);
        assertThatThrownBy(() -> cipher.decrypt(envelope, UUID.randomUUID()))
                .isInstanceOf(IllegalStateException.class);
        char changed = envelope.charAt(envelope.length() - 8) == 'A' ? 'B' : 'A';
        String corrupt =
                envelope.substring(0, envelope.length() - 8)
                        + changed
                        + envelope.substring(envelope.length() - 7);
        assertThatThrownBy(() -> cipher.decrypt(corrupt, id))
                .isInstanceOf(IllegalStateException.class);
        assertThat(cipher.encrypt("secret", id)).isNotEqualTo(envelope);
    }
}
