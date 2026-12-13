package com.example.plagiarism.controller;

import com.example.plagiarism.model.*;
import com.example.plagiarism.service.ComparisonService;
import com.example.plagiarism.service.StopWords;
import com.example.plagiarism.service.TextExtractionService;
import com.example.plagiarism.storage.JsonReportStorage;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.util.*;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final ComparisonService service;
    private final JsonReportStorage storage;
    private final TextExtractionService extraction;

    public ApiController(ComparisonService service, JsonReportStorage storage, TextExtractionService extraction) {
        this.service = service;
        this.storage = storage;
        this.extraction = extraction;
    }

    @PostMapping("/compare")
    public ResponseEntity<?> compare(@RequestBody List<DocumentInput> documents) {
        try {
            ComparisonReport report = service.compare(documents);
            storage.save(report);
            return ResponseEntity.ok(report);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error(e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error("Could not save report: " + e.getMessage()));
        }
    }

    @GetMapping("/reports")
    public ResponseEntity<?> reports() {
        try { return ResponseEntity.ok(storage.readAll()); }
        catch (Exception e) { return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error("Unable to read saved reports.")); }
    }

    @GetMapping("/reports/{id}")
    public ResponseEntity<?> report(@PathVariable("id") String id) {
        try {
            ComparisonReport report = storage.findById(id);
            if (report == null) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error("No saved report has the ID " + id + "."));
            return ResponseEntity.ok(report);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error("Unable to read saved reports."));
        }
    }

    @DeleteMapping("/reports/{id}")
    public ResponseEntity<?> deleteReport(@PathVariable("id") String id) {
        try {
            if (!storage.delete(id)) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error("No saved report has the ID " + id + "."));
            return ResponseEntity.noContent().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error("Could not delete report: " + e.getMessage()));
        }
    }

    /** The stop-word list used for content-word similarity, so the UI filters with exactly the same words. */
    @GetMapping("/stopwords")
    public List<String> stopWords() { return new ArrayList<String>(StopWords.all()); }

    /** Scores labelled pairs with all three similarity measures. Nothing is saved. */
    @PostMapping("/evaluate")
    public ResponseEntity<?> evaluate(@RequestBody List<EvaluationPair> pairs) {
        try { return ResponseEntity.ok(service.scorePairs(pairs)); }
        catch (IllegalArgumentException e) { return ResponseEntity.badRequest().body(error(e.getMessage())); }
    }

    /** Returns the plain text of an uploaded PDF or Word (.docx) file. Nothing is saved. */
    @PostMapping("/extract")
    public ResponseEntity<?> extract(@RequestParam("file") MultipartFile file) {
        try {
            if (file == null || file.isEmpty()) return ResponseEntity.badRequest().body(error("The file is empty."));
            Map<String, String> body = new HashMap<String, String>();
            body.put("name", file.getOriginalFilename());
            body.put("content", extraction.extract(file.getOriginalFilename(), file.getBytes()));
            return ResponseEntity.ok(body);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error(e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error("Could not read the file: " + e.getMessage()));
        }
    }

    private Map<String, String> error(String message) { return Collections.singletonMap("error", message); }
}
