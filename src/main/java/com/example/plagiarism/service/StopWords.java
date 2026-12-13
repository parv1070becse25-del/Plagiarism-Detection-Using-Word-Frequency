package com.example.plagiarism.service;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * A fixed list of common English function words ("the", "of", "and", ...).
 *
 * Raw cosine similarity is dominated by these words, so two unrelated English texts
 * often score 40-60%. Removing them gives a "content-word" similarity that tracks shared
 * subject matter more closely. The list is deliberately small and transparent; it is a
 * heuristic, not a linguistic resource. Contraction fragments ("don't" -> "don", "t")
 * are included because the tokenizer splits on apostrophes.
 */
public final class StopWords {

    private static final Set<String> WORDS = Collections.unmodifiableSet(new TreeSet<String>(Arrays.asList(
        "a", "about", "above", "after", "again", "against", "all", "also", "am", "an", "and", "any", "are",
        "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by",
        "can", "could", "d", "did", "do", "does", "doing", "don", "down", "during", "each", "few", "for",
        "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself", "him",
        "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just", "ll", "m",
        "may", "me", "might", "more", "most", "must", "my", "myself", "no", "nor", "not", "now", "of",
        "off", "on", "once", "only", "or", "other", "our", "ours", "ourselves", "out", "over", "own", "re",
        "s", "same", "shall", "she", "should", "so", "some", "such", "t", "than", "that", "the", "their",
        "theirs", "them", "themselves", "then", "there", "these", "they", "this", "those", "through", "to",
        "too", "under", "until", "up", "us", "ve", "very", "was", "we", "were", "what", "when", "where",
        "which", "while", "who", "whom", "why", "will", "with", "would", "you", "your", "yours", "yourself",
        "yourselves"
    )));

    private StopWords() { }

    public static boolean contains(String word) {
        return WORDS.contains(word);
    }

    /** All stop words in alphabetical order (read-only). */
    public static Set<String> all() {
        return WORDS;
    }

    /** Returns a copy of {@code frequencies} without stop-word entries. */
    public static Map<String, Integer> withoutStopWords(Map<String, Integer> frequencies) {
        Map<String, Integer> filtered = new HashMap<String, Integer>();
        for (Map.Entry<String, Integer> entry : frequencies.entrySet()) {
            if (!WORDS.contains(entry.getKey())) filtered.put(entry.getKey(), entry.getValue());
        }
        return filtered;
    }
}
