FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -DskipTests package

FROM eclipse-temurin:21-jre
RUN groupadd --system --gid 10001 medication && useradd --system --uid 10001 --gid medication medication
WORKDIR /app
ENV SPRING_PROFILES_ACTIVE=prod
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65.0 -XX:+ExitOnOutOfMemoryError"
COPY --from=build /workspace/target/*.jar /app/app.jar
USER medication
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
