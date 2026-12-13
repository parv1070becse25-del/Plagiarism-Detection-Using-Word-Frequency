package com.example.plagiarism.service;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.*;

class TextExtractionServiceTest {
    private final TextExtractionService service = new TextExtractionService();

    private static byte[] docx(String documentXml) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            zip.putNextEntry(new ZipEntry("[Content_Types].xml"));
            zip.write("<Types/>".getBytes("UTF-8"));
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write(documentXml.getBytes("UTF-8"));
        }
        return out.toByteArray();
    }

    private static byte[] pdf(String... lines) throws Exception {
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            if (lines.length > 0) {
                try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                    cs.beginText();
                    cs.setFont(PDType1Font.HELVETICA, 12);
                    cs.newLineAtOffset(50, 700);
                    for (String line : lines) { cs.showText(line); cs.newLineAtOffset(0, -16); }
                    cs.endText();
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            return out.toByteArray();
        }
    }

    @Test
    void readsWordParagraphsTabsAndBreaks() throws Exception {
        String xml = "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>"
                + "<w:p><w:r><w:t>Heat islands</w:t></w:r><w:r><w:t xml:space=\"preserve\"> warm cities.</w:t></w:r></w:p>"
                + "<w:p><w:r><w:t>Roofs</w:t><w:tab/><w:t>absorb</w:t><w:br/><w:t>sunlight &amp; heat.</w:t></w:r></w:p>"
                + "</w:body></w:document>";
        assertEquals("Heat islands warm cities.\nRoofs\tabsorb\nsunlight & heat.", service.extract("Essay.DOCX", docx(xml)));
    }

    @Test
    void refusesExternalEntitiesInWordFiles() throws Exception {
        String xml = "<?xml version=\"1.0\"?><!DOCTYPE d [<!ENTITY x SYSTEM \"file:///etc/passwd\">]>"
                + "<w:document xmlns:w=\"w\"><w:body><w:p><w:r><w:t>&x;</w:t></w:r></w:p></w:body></w:document>";
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> service.extract("x.docx", docx(xml)));
        assertFalse(e.getMessage().contains("root:"));
    }

    @Test
    void readsPdfText() throws Exception {
        String text = service.extract("paper.pdf", pdf("Glaciers store fresh water.", "They melt in summer."));
        assertTrue(text.contains("Glaciers store fresh water."), text);
        assertTrue(text.contains("They melt in summer."), text);
    }

    @Test
    void explainsUnreadableFiles() throws Exception {
        assertTrue(assertThrows(IllegalArgumentException.class, () -> service.extract("scan.pdf", pdf())).getMessage().contains("No text"));
        assertTrue(assertThrows(IllegalArgumentException.class, () -> service.extract("old.doc", new byte[] {1, 2})).getMessage().contains(".docx"));
        assertThrows(IllegalArgumentException.class, () -> service.extract("broken.pdf", "not a pdf".getBytes("UTF-8")));
        assertThrows(IllegalArgumentException.class, () -> service.extract("broken.docx", "not a zip".getBytes("UTF-8")));
        assertThrows(IllegalArgumentException.class, () -> service.extract("notes.txt", "hello".getBytes("UTF-8")));
    }
}
