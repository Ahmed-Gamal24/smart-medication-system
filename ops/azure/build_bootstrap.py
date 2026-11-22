#!/usr/bin/env python3
"""Package the temporary utility with the exact JDBC driver shipped by this release."""
import os
from pathlib import Path
import subprocess
import zipfile

from common import PRIVATE, ROOT


def main():
    java = Path(os.environ['JAVA_HOME'])
    classes = PRIVATE / 'bootstrap-classes'
    classes.mkdir(exist_ok=True)
    subprocess.run([str(java / 'bin/javac'), '--release', '21', '-d', str(classes),
                    str(ROOT / 'ops/azure/DatabaseBootstrap.java')], check=True)
    application = ROOT / 'target/smart-medication-app-0.0.1-SNAPSHOT.jar'
    with zipfile.ZipFile(application) as source:
        drivers = [name for name in source.namelist() if name.startswith('BOOT-INF/lib/postgresql-') and name.endswith('.jar')]
        if len(drivers) != 1:
            raise SystemExit('Expected exactly one packaged PostgreSQL JDBC driver.')
        driver = PRIVATE / 'bootstrap-jdbc.jar'
        driver.write_bytes(source.read(drivers[0]))
    target = PRIVATE / 'database-bootstrap.jar'
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as output:
        output.writestr('META-INF/MANIFEST.MF', 'Manifest-Version: 1.0\nMain-Class: DatabaseBootstrap\n\n')
        with zipfile.ZipFile(driver) as source:
            for item in source.infolist():
                name = item.filename
                if item.is_dir() or name.upper() == 'META-INF/MANIFEST.MF':
                    continue
                if name.startswith('META-INF/') and name.upper().endswith(('.SF', '.RSA', '.DSA')):
                    continue
                output.writestr(name, source.read(name))
        for item in classes.glob('DatabaseBootstrap*.class'):
            output.write(item, item.name)
    print('Temporary database bootstrap JAR built; contains no deployment credentials.')


if __name__ == '__main__':
    main()
