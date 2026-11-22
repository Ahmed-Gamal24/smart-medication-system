# The release helper supplies a pulled, immutable base-image digest.
ARG JAVA_IMAGE
FROM ${JAVA_IMAGE}
RUN groupadd --system --gid 10001 medication && useradd --system --uid 10001 --gid medication medication
WORKDIR /app
COPY --chown=10001:10001 app.jar /app/app.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
