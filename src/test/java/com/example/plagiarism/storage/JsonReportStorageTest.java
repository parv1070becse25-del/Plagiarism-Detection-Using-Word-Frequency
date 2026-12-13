package com.example.plagiarism.storage;

import com.example.plagiarism.model.ComparisonReport;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.nio.file.Files;

import static org.junit.jupiter.api.Assertions.*;

class JsonReportStorageTest {

    private static ComparisonReport report(String id, double score) {
        ComparisonReport r = new ComparisonReport();
        r.setReportId(id);
        r.setCreatedAt("2026-01-01 10:00:00");
        r.setOverallSimilarity(score);
        return r;
    }

    private static JsonReportStorage tempStorage() throws Exception {
        File dir = Files.createTempDirectory("textlens-test").toFile();
        return new JsonReportStorage(new File(dir, "nested/reports.json"));
    }

    @Test
    void readAllIsEmptyBeforeFirstSave() throws Exception {
        assertTrue(tempStorage().readAll().isEmpty());
    }

    @Test
    void savesNewestFirstAndFindsById() throws Exception {
        JsonReportStorage storage = tempStorage();
        storage.save(report("AAAA1111", 10));
        storage.save(report("BBBB2222", 20));
        assertEquals("BBBB2222", storage.readAll().get(0).getReportId());
        assertEquals(10, storage.findById("aaaa1111").getOverallSimilarity(), 0.001);
        assertNull(storage.findById("MISSING0"));
    }

    @Test
    void deletesOnlyTheMatchingReport() throws Exception {
        JsonReportStorage storage = tempStorage();
        storage.save(report("AAAA1111", 10));
        storage.save(report("BBBB2222", 20));
        assertTrue(storage.delete("AAAA1111"));
        assertFalse(storage.delete("AAAA1111"));
        assertEquals(1, storage.readAll().size());
        assertEquals("BBBB2222", storage.readAll().get(0).getReportId());
    }

    @Test
    void legacyReportsWithoutNewFieldsStillLoad() throws Exception {
        File dir = Files.createTempDirectory("textlens-legacy").toFile();
        File file = new File(dir, "reports.json");
        String legacy = "[{\"reportId\":\"OLD00001\",\"createdAt\":\"2025-05-01 09:00:00\",\"documents\":[],"
                + "\"commonWords\":[],\"sharedPhrases\":[],\"wordComparisons\":[],\"overallSimilarity\":42.5}]";
        Files.write(file.toPath(), legacy.getBytes("UTF-8"));
        JsonReportStorage storage = new JsonReportStorage(file);
        ComparisonReport r = storage.findById("OLD00001");
        assertEquals(42.5, r.getOverallSimilarity(), 0.001);
        assertNull(r.getContentSimilarity());
        assertNull(r.getPairwiseSimilarities());
    }
}
