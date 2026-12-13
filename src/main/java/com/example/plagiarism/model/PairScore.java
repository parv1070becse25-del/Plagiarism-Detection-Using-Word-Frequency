package com.example.plagiarism.model;

/** The three similarity scores (0-100) for one labelled pair, as returned by POST /api/evaluate. */
public class PairScore {
    private int index;
    private int label;
    private double similarity;
    private double contentSimilarity;
    private double phraseSimilarity;

    public PairScore() { }

    public PairScore(int index, int label, double similarity, double contentSimilarity, double phraseSimilarity) {
        this.index = index;
        this.label = label;
        this.similarity = similarity;
        this.contentSimilarity = contentSimilarity;
        this.phraseSimilarity = phraseSimilarity;
    }

    public int getIndex() { return index; }
    public void setIndex(int index) { this.index = index; }
    public int getLabel() { return label; }
    public void setLabel(int label) { this.label = label; }
    public double getSimilarity() { return similarity; }
    public void setSimilarity(double similarity) { this.similarity = similarity; }
    public double getContentSimilarity() { return contentSimilarity; }
    public void setContentSimilarity(double contentSimilarity) { this.contentSimilarity = contentSimilarity; }
    public double getPhraseSimilarity() { return phraseSimilarity; }
    public void setPhraseSimilarity(double phraseSimilarity) { this.phraseSimilarity = phraseSimilarity; }
}
