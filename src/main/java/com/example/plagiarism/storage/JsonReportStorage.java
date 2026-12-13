package com.example.plagiarism.storage;

import com.example.plagiarism.model.ComparisonReport;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

@Component
public class JsonReportStorage {
    private final ObjectMapper mapper = new ObjectMapper();
    private final File file;

    /** Used by Spring: reports live in {@code data/reports.json} relative to the working directory. */
    public JsonReportStorage() { this(new File("data/reports.json")); }

    /** Lets tests point the storage at a temporary file. */
    public JsonReportStorage(File file) { this.file = file; }

    public synchronized void save(ComparisonReport report) throws Exception {
        List<ComparisonReport> reports = readAll();
        reports.add(0, report);
        write(reports);
    }

    public synchronized List<ComparisonReport> readAll() throws Exception {
        if (!file.exists() || file.length() == 0) return new ArrayList<ComparisonReport>();
        List<ComparisonReport> list = mapper.readValue(file, new TypeReference<List<ComparisonReport>>(){});
        // Always return a mutable list: save() and delete() modify it.
        return list == null ? new ArrayList<ComparisonReport>() : list;
    }

    /** Returns the report with this id (case-insensitive), or {@code null} when none exists. */
    public synchronized ComparisonReport findById(String reportId) throws Exception {
        if (reportId == null) return null;
        for (ComparisonReport report : readAll()) {
            if (reportId.equalsIgnoreCase(report.getReportId())) return report;
        }
        return null;
    }

    /** Deletes the report with this id. Returns {@code false} when no report matched. */
    public synchronized boolean delete(String reportId) throws Exception {
        if (reportId == null) return false;
        List<ComparisonReport> reports = readAll();
        boolean removed = false;
        for (Iterator<ComparisonReport> it = reports.iterator(); it.hasNext(); ) {
            if (reportId.equalsIgnoreCase(it.next().getReportId())) { it.remove(); removed = true; }
        }
        if (removed) write(reports);
        return removed;
    }

    /** Writes to a temporary file first, then replaces the original, so a crash mid-write cannot corrupt saved reports. */
    private void write(List<ComparisonReport> reports) throws Exception {
        File dir = file.getAbsoluteFile().getParentFile();
        if (dir != null && !dir.exists()) dir.mkdirs();
        File temp = new File(dir, file.getName() + ".tmp");
        mapper.writerWithDefaultPrettyPrinter().writeValue(temp, reports);
        try {
            Files.move(temp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (java.nio.file.AtomicMoveNotSupportedException e) {
            Files.move(temp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING);
        }
    }
}
