package com.example.plagiarism.service;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Service;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Pulls plain text out of uploaded PDF and Word (.docx) files so they can be compared.
 * Plain-text formats are read in the browser and never reach this class.
 */
@Service
public class TextExtractionService {
    /** Cap on the uncompressed size of a .docx body, to stop "zip bomb" files. */
    private static final long MAX_DOCX_XML_BYTES = 50L * 1024 * 1024;

    public String extract(String fileName, byte[] bytes) {
        String name = fileName == null ? "" : fileName.toLowerCase(Locale.ROOT);
        String text;
        if (name.endsWith(".pdf")) text = fromPdf(bytes);
        else if (name.endsWith(".docx")) text = fromDocx(bytes);
        else if (name.endsWith(".doc")) throw new IllegalArgumentException("Old Word files (.doc) can't be read. Save the file as .docx or PDF and try again.");
        else throw new IllegalArgumentException("Only PDF and Word (.docx) files are read on the server.");
        text = text.replace("\r\n", "\n").replace('\r', '\n').replaceAll("[ \\t\\x0B\\f]+\n", "\n").replaceAll("\n{3,}", "\n\n").trim();
        if (text.isEmpty()) {
            throw new IllegalArgumentException(name.endsWith(".pdf")
                    ? "No text was found in this PDF. It may be a scanned image; copy the text in instead."
                    : "No text was found in this Word file.");
        }
        return text;
    }

    String fromPdf(byte[] bytes) {
        try (PDDocument document = PDDocument.load(bytes)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            return stripper.getText(document);
        } catch (InvalidPasswordException e) {
            throw new IllegalArgumentException("This PDF is password-protected. Remove the password and try again.");
        } catch (IOException e) {
            throw new IllegalArgumentException("This file couldn't be read as a PDF.");
        }
    }

    /** A .docx file is a zip archive; the text lives in word/document.xml as <w:t> elements inside <w:p> paragraphs. */
    String fromDocx(byte[] bytes) {
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if ("word/document.xml".equals(entry.getName())) return documentXmlToText(readLimited(zip));
            }
        } catch (IOException | XMLStreamException e) {
            throw new IllegalArgumentException("This file couldn't be read as a Word document.");
        }
        throw new IllegalArgumentException("This file couldn't be read as a Word document.");
    }

    private byte[] readLimited(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        long total = 0;
        int n;
        while ((n = in.read(buffer)) != -1) {
            total += n;
            if (total > MAX_DOCX_XML_BYTES) throw new IllegalArgumentException("This Word document is too large to read.");
            out.write(buffer, 0, n);
        }
        return out.toByteArray();
    }

    private String documentXmlToText(byte[] xml) throws XMLStreamException {
        XMLInputFactory factory = XMLInputFactory.newInstance();
        // No DTDs or external entities: uploaded XML must not be able to read files or reach the network.
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        XMLStreamReader reader = factory.createXMLStreamReader(new ByteArrayInputStream(xml));
        StringBuilder text = new StringBuilder();
        boolean inText = false;
        try {
            while (reader.hasNext()) {
                int event = reader.next();
                if (event == XMLStreamConstants.START_ELEMENT) {
                    String tag = reader.getLocalName();
                    if ("t".equals(tag)) inText = true;
                    else if ("tab".equals(tag)) text.append('\t');
                    else if ("br".equals(tag) || "cr".equals(tag)) text.append('\n');
                } else if (event == XMLStreamConstants.END_ELEMENT) {
                    String tag = reader.getLocalName();
                    if ("t".equals(tag)) inText = false;
                    else if ("p".equals(tag)) text.append('\n');
                } else if (inText && (event == XMLStreamConstants.CHARACTERS || event == XMLStreamConstants.CDATA)) {
                    text.append(reader.getText());
                }
            }
        } finally {
            reader.close();
        }
        return text.toString();
    }
}
