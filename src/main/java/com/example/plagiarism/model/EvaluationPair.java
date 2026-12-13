package com.example.plagiarism.model;

/** One labelled pair of texts for measuring accuracy: label 1 = copied / plagiarised, 0 = not copied. */
public class EvaluationPair {
    private String first;
    private String second;
    private Integer label;

    public EvaluationPair() { }

    public EvaluationPair(String first, String second, Integer label) {
        this.first = first;
        this.second = second;
        this.label = label;
    }

    public String getFirst() { return first; }
    public void setFirst(String first) { this.first = first; }
    public String getSecond() { return second; }
    public void setSecond(String second) { this.second = second; }
    public Integer getLabel() { return label; }
    public void setLabel(Integer label) { this.label = label; }
}
