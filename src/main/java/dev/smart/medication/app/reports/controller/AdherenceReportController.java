package dev.smart.medication.app.reports.controller;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.ResponseEntity;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.smart.medication.app.reports.dto.AdherenceReportResponse;
import dev.smart.medication.app.reports.dto.CreateAdherenceReportRequest;
import dev.smart.medication.app.reports.entity.AdherenceReport;
import dev.smart.medication.app.reports.service.AdherenceReportService;

@RestController
@RequestMapping("/api/adherence-reports")
public class AdherenceReportController {

    private final AdherenceReportService adherenceReportService;

    public AdherenceReportController(AdherenceReportService adherenceReportService) {
        this.adherenceReportService = adherenceReportService;
    }

    @PostMapping
    public ResponseEntity<AdherenceReportResponse> createAdherenceReport(
            @Valid @RequestBody CreateAdherenceReportRequest request) {
        AdherenceReport adherenceReport = new AdherenceReport();
        adherenceReport.setPatientId(request.getPatientId());
        adherenceReport.setPrescriptionId(request.getPrescriptionId());
        adherenceReport.setReportDate(request.getReportDate());
        adherenceReport.setAdherencePercentage(request.getAdherencePercentage());
        adherenceReport.setAiInsights(request.getAiInsights());

        AdherenceReport created = adherenceReportService.createAdherenceReport(adherenceReport);
        return ResponseEntity.ok(toResponse(created));
    }

    @GetMapping
    public ResponseEntity<List<AdherenceReportResponse>> getReports(
            @RequestParam(required = false) UUID patientId) {
        List<AdherenceReport> reports = patientId == null
                ? adherenceReportService.getAllAdherenceReports()
                : adherenceReportService.getReportsByPatientId(patientId);

        List<AdherenceReportResponse> response = reports.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdherenceReportResponse> getAdherenceReportById(@PathVariable UUID id) {
        return ResponseEntity.ok(toResponse(adherenceReportService.getAdherenceReportById(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<AdherenceReportResponse> updateAdherenceReport(
            @PathVariable UUID id,
            @Valid @RequestBody CreateAdherenceReportRequest request) {
        AdherenceReport adherenceReport = new AdherenceReport();
        adherenceReport.setPatientId(request.getPatientId());
        adherenceReport.setPrescriptionId(request.getPrescriptionId());
        adherenceReport.setReportDate(request.getReportDate());
        adherenceReport.setAdherencePercentage(request.getAdherencePercentage());
        adherenceReport.setAiInsights(request.getAiInsights());

        return ResponseEntity.ok(toResponse(adherenceReportService.updateAdherenceReport(id, adherenceReport)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteAdherenceReport(@PathVariable UUID id) {
        adherenceReportService.deleteAdherenceReport(id);
        return ResponseEntity.noContent().build();
    }

    private AdherenceReportResponse toResponse(AdherenceReport adherenceReport) {
        AdherenceReportResponse response = new AdherenceReportResponse();
        response.setId(adherenceReport.getId());
        response.setPatientId(adherenceReport.getPatientId());
        response.setPrescriptionId(adherenceReport.getPrescriptionId());
        response.setReportDate(adherenceReport.getReportDate());
        response.setAdherencePercentage(adherenceReport.getAdherencePercentage());
        response.setAiInsights(adherenceReport.getAiInsights());
        response.setGeneratedAt(adherenceReport.getGeneratedAt());
        return response;
    }
}
