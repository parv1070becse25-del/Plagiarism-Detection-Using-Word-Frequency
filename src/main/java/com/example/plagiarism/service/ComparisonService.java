package com.example.plagiarism.service;

import com.example.plagiarism.model.*;
import org.springframework.stereotype.Service;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class ComparisonService {
    private static final Pattern NON_LETTER_DIGIT = Pattern.compile("[^a-z0-9\\s]");
    /** Upper limit on documents per comparison (pairs grow as n(n-1)/2: 10 documents = 45 pairs). */
    public static final int MAX_DOCUMENTS = 10;
    /** Length of the word sequences ("shingles") used by phrase similarity. */
    public static final int SHINGLE_SIZE = 3;

    public ComparisonReport compare(List<DocumentInput> inputs) {
        if (inputs == null || inputs.size() < 2) throw new IllegalArgumentException("Please provide at least two documents.");
        if (inputs.size() > MAX_DOCUMENTS) throw new IllegalArgumentException("You can compare up to " + MAX_DOCUMENTS + " documents at a time.");

        // 1. Normalize, tokenize and count each document.
        List<DocumentAnalysis> analyses = new ArrayList<DocumentAnalysis>();
        List<List<String>> tokensByDoc = new ArrayList<List<String>>();
        for (int i = 0; i < inputs.size(); i++) {
            DocumentInput input = inputs.get(i);
            if (input == null || input.getContent() == null || input.getContent().trim().isEmpty()) {
                throw new IllegalArgumentException("Every document must contain text.");
            }
            String name = (input.getName() == null || input.getName().trim().isEmpty()) ? "Document " + (i + 1) : input.getName().trim();
            List<String> tokens = tokenize(input.getContent());
            if (tokens.isEmpty()) throw new IllegalArgumentException(name + " has no searchable words.");
            Map<String, Integer> map = new HashMap<String, Integer>();
            for (String token : tokens) map.put(token, map.containsKey(token) ? map.get(token) + 1 : 1);
            List<WordFrequency> sorted = new ArrayList<WordFrequency>();
            for (Map.Entry<String, Integer> e : map.entrySet()) sorted.add(new WordFrequency(e.getKey(), e.getValue()));
            Collections.sort(sorted, new Comparator<WordFrequency>() {
                public int compare(WordFrequency a, WordFrequency b) {
                    int c = Integer.compare(b.getFrequency(), a.getFrequency());
                    return c != 0 ? c : a.getWord().compareTo(b.getWord());
                }
            });
            analyses.add(new DocumentAnalysis(name, tokens.size(), map.size(), map, sorted));
            tokensByDoc.add(tokens);
        }

        // 2. Words present in every document (HashSet intersection).
        Set<String> common = new HashSet<String>(analyses.get(0).getFrequencies().keySet());
        for (int i = 1; i < analyses.size(); i++) common.retainAll(analyses.get(i).getFrequencies().keySet());
        List<String> commonList = new ArrayList<String>(common);
        Collections.sort(commonList);

        // 3. Consecutive two-word phrases present in every document.
        //    Each document's bigram set is built once; previously the other documents' bigrams were
        //    rebuilt for every bigram of the first document, which grew quadratically with length.
        Set<String> phrases = new TreeSet<String>(bigrams(tokensByDoc.get(0)));
        for (int i = 1; i < tokensByDoc.size() && !phrases.isEmpty(); i++) phrases.retainAll(bigrams(tokensByDoc.get(i)));

        // 4. Frequency difference table for the first two documents.
        List<WordComparison> comparisons = new ArrayList<WordComparison>();
        Set<String> union = new TreeSet<String>();
        union.addAll(analyses.get(0).getFrequencies().keySet());
        union.addAll(analyses.get(1).getFrequencies().keySet());
        for (String word : union) comparisons.add(new WordComparison(word, value(analyses.get(0), word), value(analyses.get(1), word)));
        Collections.sort(comparisons, new Comparator<WordComparison>() {
            public int compare(WordComparison a, WordComparison b) { return Integer.compare(b.getDifference(), a.getDifference()); }
        });

        // 5. Pairwise similarity: cosine on all words, cosine on content words, and Jaccard on word sequences.
        List<Map<String, Integer>> contentFrequencies = new ArrayList<Map<String, Integer>>();
        for (DocumentAnalysis analysis : analyses) contentFrequencies.add(StopWords.withoutStopWords(analysis.getFrequencies()));
        List<Set<String>> shinglesByDoc = new ArrayList<Set<String>>();
        for (List<String> tokens : tokensByDoc) shinglesByDoc.add(shingles(tokens, SHINGLE_SIZE));
        List<PairSimilarity> pairList = new ArrayList<PairSimilarity>();
        double total = 0, contentTotal = 0;
        int pairs = 0;
        for (int i = 0; i < analyses.size(); i++) {
            for (int j = i + 1; j < analyses.size(); j++) {
                Map<String, Integer> a = analyses.get(i).getFrequencies(), b = analyses.get(j).getFrequencies();
                double raw = cosine(a, b);
                double content = cosine(contentFrequencies.get(i), contentFrequencies.get(j));
                total += raw;
                contentTotal += content;
                pairs++;
                PairSimilarity pair = new PairSimilarity(i, j, analyses.get(i).getName(), analyses.get(j).getName(),
                        round2(raw * 100), round2(content * 100), sharedWordCount(a, b));
                pair.setPhraseSimilarity(round2(jaccard(shinglesByDoc.get(i), shinglesByDoc.get(j)) * 100));
                pairList.add(pair);
            }
        }

        ComparisonReport report = new ComparisonReport();
        report.setReportId(UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT));
        report.setCreatedAt(new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new Date()));
        report.setDocuments(analyses);
        report.setCommonWords(commonList);
        report.setSharedPhrases(new ArrayList<String>(phrases));
        report.setWordComparisons(comparisons);
        report.setOverallSimilarity(pairs == 0 ? 0 : round2(total / pairs * 100));
        report.setContentSimilarity(pairs == 0 ? 0.0 : round2(contentTotal / pairs * 100));
        report.setPairwiseSimilarities(pairList);
        return report;
    }

    /**
     * Scores labelled document pairs with all three similarity measures, for measuring accuracy.
     * Texts without searchable words score 0 rather than failing, so one bad row does not stop an evaluation.
     */
    public List<PairScore> scorePairs(List<EvaluationPair> pairs) {
        if (pairs == null || pairs.isEmpty()) throw new IllegalArgumentException("Add at least one labelled pair to evaluate.");
        if (pairs.size() > 2000) throw new IllegalArgumentException("Evaluate at most 2,000 pairs at a time.");
        List<PairScore> scores = new ArrayList<PairScore>();
        for (int i = 0; i < pairs.size(); i++) {
            EvaluationPair pair = pairs.get(i);
            if (pair == null || pair.getFirst() == null || pair.getSecond() == null) {
                throw new IllegalArgumentException("Pair " + (i + 1) + " needs two texts.");
            }
            if (pair.getLabel() == null || (pair.getLabel() != 0 && pair.getLabel() != 1)) {
                throw new IllegalArgumentException("Pair " + (i + 1) + " needs a label of 1 (copied) or 0 (not copied).");
            }
            List<String> a = tokenize(pair.getFirst()), b = tokenize(pair.getSecond());
            Map<String, Integer> fa = counts(a), fb = counts(b);
            scores.add(new PairScore(i, pair.getLabel(),
                    round2(cosine(fa, fb) * 100),
                    round2(cosine(StopWords.withoutStopWords(fa), StopWords.withoutStopWords(fb)) * 100),
                    round2(jaccard(shingles(a, SHINGLE_SIZE), shingles(b, SHINGLE_SIZE)) * 100)));
        }
        return scores;
    }

    public List<String> tokenize(String text) {
        String normalized = NON_LETTER_DIGIT.matcher(text.toLowerCase(Locale.ROOT)).replaceAll(" ").trim();
        List<String> result = new ArrayList<String>();
        if (normalized.isEmpty()) return result;
        for (String token : normalized.split("\\s+")) if (!token.isEmpty()) result.add(token);
        return result;
    }

    private Map<String, Integer> counts(List<String> tokens) {
        Map<String, Integer> map = new HashMap<String, Integer>();
        for (String token : tokens) map.put(token, map.containsKey(token) ? map.get(token) + 1 : 1);
        return map;
    }

    /** Every run of {@code size} consecutive words. Unlike word counts, these keep word order. */
    Set<String> shingles(List<String> tokens, int size) {
        Set<String> set = new HashSet<String>();
        for (int i = 0; i + size <= tokens.size(); i++) {
            StringBuilder sb = new StringBuilder(tokens.get(i));
            for (int k = 1; k < size; k++) sb.append(' ').append(tokens.get(i + k));
            set.add(sb.toString());
        }
        return set;
    }

    /** Jaccard similarity |A ∩ B| / |A ∪ B| (0 when both sets are empty). */
    private double jaccard(Set<String> a, Set<String> b) {
        if (a.isEmpty() && b.isEmpty()) return 0;
        int shared = 0;
        for (String s : a) if (b.contains(s)) shared++;
        return (double) shared / (a.size() + b.size() - shared);
    }

    private Set<String> bigrams(List<String> tokens) {
        Set<String> set = new HashSet<String>();
        for (int i = 0; i < tokens.size() - 1; i++) set.add(tokens.get(i) + " " + tokens.get(i + 1));
        return set;
    }

    private int sharedWordCount(Map<String, Integer> a, Map<String, Integer> b) {
        int count = 0;
        for (String word : a.keySet()) if (b.containsKey(word)) count++;
        return count;
    }

    private int value(DocumentAnalysis a, String word) {
        Integer n = a.getFrequencies().get(word);
        return n == null ? 0 : n;
    }

    private double cosine(Map<String, Integer> a, Map<String, Integer> b) {
        Set<String> all = new HashSet<String>(a.keySet());
        all.addAll(b.keySet());
        double dot = 0, na = 0, nb = 0;
        for (String w : all) {
            double x = a.containsKey(w) ? a.get(w) : 0;
            double y = b.containsKey(w) ? b.get(w) : 0;
            dot += x * y;
            na += x * x;
            nb += y * y;
        }
        return na == 0 || nb == 0 ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
    }

    private double round2(double d) { return Math.round(d * 100.0) / 100.0; }
}
