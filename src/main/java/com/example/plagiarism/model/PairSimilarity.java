package com.example.plagiarism.model;

/**
 * Similarity scores for one unique pair of submitted documents.
 * Indexes refer to positions in {@link ComparisonReport#getDocuments()}.
 */
public class PairSimilarity {
    private int firstIndex;
    private int secondIndex;
    private String firstName;
    private String secondName;
    /** Cosine similarity of the full word-frequency vectors, as a percentage (0-100). */
    private double similarity;
    /** Cosine similarity after removing common English stop words, as a percentage (0-100). */
    private double contentSimilarity;
    /** Number of distinct words that appear in both documents of the pair. */
    private int sharedWordCount;
    /**
     * Jaccard similarity of the two documents' 3-word sequences, as a percentage (0-100).
     * Order-aware: shuffled sentences score lower here than with word counts. Boxed so older reports load as null.
     */
    private Double phraseSimilarity;

    public PairSimilarity() { }

    public PairSimilarity(int firstIndex, int secondIndex, String firstName, String secondName,
                          double similarity, double contentSimilarity, int sharedWordCount) {
        this.firstIndex = firstIndex;
        this.secondIndex = secondIndex;
        this.firstName = firstName;
        this.secondName = secondName;
        this.similarity = similarity;
        this.contentSimilarity = contentSimilarity;
        this.sharedWordCount = sharedWordCount;
    }

    public int getFirstIndex() { return firstIndex; }
    public void setFirstIndex(int firstIndex) { this.firstIndex = firstIndex; }
    public int getSecondIndex() { return secondIndex; }
    public void setSecondIndex(int secondIndex) { this.secondIndex = secondIndex; }
    public String getFirstName() { return firstName; }
    public void setFirstName(String firstName) { this.firstName = firstName; }
    public String getSecondName() { return secondName; }
    public void setSecondName(String secondName) { this.secondName = secondName; }
    public double getSimilarity() { return similarity; }
    public void setSimilarity(double similarity) { this.similarity = similarity; }
    public double getContentSimilarity() { return contentSimilarity; }
    public void setContentSimilarity(double contentSimilarity) { this.contentSimilarity = contentSimilarity; }
    public int getSharedWordCount() { return sharedWordCount; }
    public void setSharedWordCount(int sharedWordCount) { this.sharedWordCount = sharedWordCount; }
    public Double getPhraseSimilarity() { return phraseSimilarity; }
    public void setPhraseSimilarity(Double phraseSimilarity) { this.phraseSimilarity = phraseSimilarity; }
}
