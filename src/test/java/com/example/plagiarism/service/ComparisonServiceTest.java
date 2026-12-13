package com.example.plagiarism.service;

import com.example.plagiarism.model.ComparisonReport;
import com.example.plagiarism.model.DocumentInput;
import com.example.plagiarism.model.EvaluationPair;
import com.example.plagiarism.model.PairScore;
import com.example.plagiarism.model.PairSimilarity;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Covers the functional test cases from PHASE1_REPORT.md plus the pairwise/content-word additions. */
class ComparisonServiceTest {
    private final ComparisonService service = new ComparisonService();

    private static List<DocumentInput> docs(String... contents) {
        List<DocumentInput> list = new ArrayList<DocumentInput>();
        for (int i = 0; i < contents.length; i++) list.add(new DocumentInput("Doc " + (char) ('A' + i), contents[i]));
        return list;
    }

    @Test
    void tc01_requiresAtLeastTwoDocuments() {
        assertThrows(IllegalArgumentException.class, () -> service.compare(docs("only one")));
        assertThrows(IllegalArgumentException.class, () -> service.compare(null));
    }

    @Test
    void tc02_rejectsEmptyDocument() {
        assertThrows(IllegalArgumentException.class, () -> service.compare(docs("some text", "   ")));
    }

    @Test
    void rejectsDocumentWithoutSearchableWords() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> service.compare(docs("some text", "?! ... --")));
        assertTrue(e.getMessage().contains("no searchable words"));
    }

    @Test
    void tc03_identicalDocumentsScore100() {
        ComparisonReport r = service.compare(docs("The cat sat on the mat.", "The cat sat on the mat."));
        assertEquals(100.0, r.getOverallSimilarity(), 0.001);
        assertEquals(100.0, r.getContentSimilarity(), 0.001);
    }

    @Test
    void tc04_disjointVocabularyScoresZero() {
        ComparisonReport r = service.compare(docs("alpha beta gamma", "delta epsilon zeta"));
        assertEquals(0.0, r.getOverallSimilarity(), 0.001);
        assertTrue(r.getCommonWords().isEmpty());
    }

    @Test
    void tc05_commonWordsAreListedAlphabetically() {
        ComparisonReport r = service.compare(docs("rivers carry water and silt", "water and silt settle", "silt and water"));
        assertEquals(Arrays.asList("and", "silt", "water"), r.getCommonWords());
    }

    @Test
    void tc06_repeatedWordsAreCounted() {
        ComparisonReport r = service.compare(docs("echo echo echo test", "echo"));
        assertEquals(Integer.valueOf(3), r.getDocuments().get(0).getFrequencies().get("echo"));
        assertEquals(4, r.getDocuments().get(0).getTotalWords());
        assertEquals(2, r.getDocuments().get(0).getUniqueWords());
    }

    @Test
    void tc07_caseAndPunctuationAreNormalized() {
        assertEquals(Arrays.asList("hello", "world", "it", "s", "fine"), service.tokenize("Hello, WORLD! It's fine."));
        ComparisonReport r = service.compare(docs("Hello, World!", "hello world"));
        assertEquals(100.0, r.getOverallSimilarity(), 0.001);
    }

    @Test
    void sharedPhrasesMustAppearInEveryDocument() {
        ComparisonReport r = service.compare(docs("the water cycle moves water", "a water cycle model", "water cycle"));
        assertEquals(Collections.singletonList("water cycle"), r.getSharedPhrases());
    }

    @Test
    void pairwiseScoresCoverEveryPairAndAverageToOverall() {
        ComparisonReport r = service.compare(docs("one two three", "one two four", "five six one", "two seven eight"));
        List<PairSimilarity> pairs = r.getPairwiseSimilarities();
        assertEquals(6, pairs.size());
        double sum = 0;
        for (PairSimilarity p : pairs) {
            assertTrue(p.getFirstIndex() < p.getSecondIndex());
            sum += p.getSimilarity();
        }
        // Pair scores are individually rounded, so allow a small rounding tolerance.
        assertEquals(r.getOverallSimilarity(), sum / pairs.size(), 0.02);
        assertEquals("Doc A", pairs.get(0).getFirstName());
        assertEquals("Doc B", pairs.get(0).getSecondName());
        assertEquals(2, pairs.get(0).getSharedWordCount());
    }

    @Test
    void contentSimilarityIgnoresStopWords() {
        // The only shared words are stop words, so raw similarity is high but content similarity is zero.
        ComparisonReport r = service.compare(docs("the of and the glacier", "the of and the volcano"));
        assertTrue(r.getOverallSimilarity() > 80);
        assertEquals(0.0, r.getContentSimilarity(), 0.001);
    }

    @Test
    void contentSimilarityIsZeroWhenADocumentHasOnlyStopWords() {
        ComparisonReport r = service.compare(docs("the and of", "the glacier"));
        assertEquals(0.0, r.getContentSimilarity(), 0.001);
    }

    @Test
    void frequencyComparisonUsesFirstTwoDocuments() {
        ComparisonReport r = service.compare(docs("red red blue", "blue green", "yellow"));
        assertEquals("red", r.getWordComparisons().get(0).getWord());
        assertEquals(2, r.getWordComparisons().get(0).getDifference());
        assertEquals(3, r.getWordComparisons().size());
    }

    @Test
    void acceptsTenDocumentsButNotEleven() {
        String[] ten = new String[10];
        for (int i = 0; i < 10; i++) ten[i] = "shared words plus unique" + i;
        ComparisonReport r = service.compare(docs(ten));
        assertEquals(45, r.getPairwiseSimilarities().size());
        String[] eleven = new String[11];
        for (int i = 0; i < 11; i++) eleven[i] = "text " + i;
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> service.compare(docs(eleven)));
        assertTrue(e.getMessage().contains("up to 10"));
    }

    @Test
    void phraseSimilarityIsOrderAware() {
        // Same words, different order: word counts match exactly, word sequences do not.
        ComparisonReport r = service.compare(docs("the cat sat on the mat today", "today the mat sat on the cat"));
        PairSimilarity p = r.getPairwiseSimilarities().get(0);
        assertEquals(100.0, p.getSimilarity(), 0.001);
        assertTrue(p.getPhraseSimilarity() < 30, "phrase similarity was " + p.getPhraseSimilarity());
        ComparisonReport same = service.compare(docs("one two three four", "one two three four"));
        assertEquals(100.0, same.getPairwiseSimilarities().get(0).getPhraseSimilarity(), 0.001);
    }

    @Test
    void phraseSimilarityIsJaccardOfThreeWordSequences() {
        // A: {a b c, b c d}  B: {a b c, b c e}  -> 1 shared of 3 distinct = 33.33%
        ComparisonReport r = service.compare(docs("a b c d", "a b c e"));
        assertEquals(33.33, r.getPairwiseSimilarities().get(0).getPhraseSimilarity(), 0.001);
        // Too short for any 3-word sequence -> 0
        assertEquals(0.0, service.compare(docs("a b", "a b")).getPairwiseSimilarities().get(0).getPhraseSimilarity(), 0.001);
    }

    @Test
    void scoresLabelledPairs() {
        List<PairScore> scores = service.scorePairs(Arrays.asList(
                new EvaluationPair("the cat sat on the mat", "the cat sat on the mat", 1),
                new EvaluationPair("glaciers melt in summer", "bees dance to share directions", 0),
                new EvaluationPair("!!!", "words here", 0)));
        assertEquals(3, scores.size());
        assertEquals(100.0, scores.get(0).getSimilarity(), 0.001);
        assertEquals(100.0, scores.get(0).getPhraseSimilarity(), 0.001);
        assertEquals(1, scores.get(0).getLabel());
        assertEquals(0.0, scores.get(1).getContentSimilarity(), 0.001);
        assertEquals(0.0, scores.get(2).getSimilarity(), 0.001); // no searchable words scores 0, doesn't fail
        assertEquals(2, scores.get(2).getIndex());
    }

    @Test
    void evaluationRejectsBadLabels() {
        assertThrows(IllegalArgumentException.class, () -> service.scorePairs(Collections.<EvaluationPair>emptyList()));
        assertThrows(IllegalArgumentException.class, () -> service.scorePairs(Collections.singletonList(new EvaluationPair("a", "b", 2))));
        assertThrows(IllegalArgumentException.class, () -> service.scorePairs(Collections.singletonList(new EvaluationPair("a", null, 1))));
    }

    @Test
    void blankNamesFallBackToPosition() {
        List<DocumentInput> input = Arrays.asList(new DocumentInput("  ", "a b"), new DocumentInput(null, "a c"));
        ComparisonReport r = service.compare(input);
        assertEquals("Document 1", r.getDocuments().get(0).getName());
        assertEquals("Document 2", r.getDocuments().get(1).getName());
    }
}
