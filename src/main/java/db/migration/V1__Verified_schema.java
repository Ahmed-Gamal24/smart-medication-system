package db.migration;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

/** The immutable verified snapshot is the single source for the original schema. */
public class V1__Verified_schema extends BaseJavaMigration {
    private byte[] snapshot() {
        try {
            return new ClassPathResource("db/smart_medication_schema.sql").getContentAsString(StandardCharsets.UTF_8)
                    .replace("\r\n", "\n").getBytes(StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new IllegalStateException("Cannot read the verified database baseline", ex);
        }
    }

    @Override
    public Integer getChecksum() {
        CRC32 checksum = new CRC32();
        checksum.update(snapshot());
        return (int) checksum.getValue();
    }

    @Override
    public void migrate(Context context) {
        String script = new String(snapshot(), StandardCharsets.UTF_8).lines()
                .filter(line -> !line.startsWith("\\") && !line.startsWith("SET ")
                        && !line.startsWith("SELECT pg_catalog.set_config("))
                .collect(java.util.stream.Collectors.joining("\n"));
        ScriptUtils.executeSqlScript(context.getConnection(),
                new ByteArrayResource(script.getBytes(StandardCharsets.UTF_8)));
    }
}
