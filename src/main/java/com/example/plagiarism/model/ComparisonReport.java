package com.example.plagiarism.model;

import java.util.List;

public class ComparisonReport {
    private String reportId;
    private String createdAt;
    private List<DocumentAnalysis> documents;
    private List<String> commonWords;
    private List<String> sharedPhrases;
    private List<WordComparison> wordComparisons;
    private double overallSimilarity;
    /**
     * Average pairwise similarity with stop words removed (0-100).
     * Boxed so reports saved before this field existed load as {@code null}.
     */
    private Double contentSimilarity;
    /** One entry per unique document pair. {@code null} for reports saved before this field existed. */
    private List<PairSimilarity> pairwiseSimilarities;

    public String getReportId(){return reportId;} public void setReportId(String v){reportId=v;}
    public String getCreatedAt(){return createdAt;} public void setCreatedAt(String v){createdAt=v;}
    public List<DocumentAnalysis> getDocuments(){return documents;} public void setDocuments(List<DocumentAnalysis> v){documents=v;}
    public List<String> getCommonWords(){return commonWords;} public void setCommonWords(List<String> v){commonWords=v;}
    public List<String> getSharedPhrases(){return sharedPhrases;} public void setSharedPhrases(List<String> v){sharedPhrases=v;}
    public List<WordComparison> getWordComparisons(){return wordComparisons;} public void setWordComparisons(List<WordComparison> v){wordComparisons=v;}
    public double getOverallSimilarity(){return overallSimilarity;} public void setOverallSimilarity(double v){overallSimilarity=v;}
    public Double getContentSimilarity(){return contentSimilarity;} public void setContentSimilarity(Double v){contentSimilarity=v;}
    public List<PairSimilarity> getPairwiseSimilarities(){return pairwiseSimilarities;} public void setPairwiseSimilarities(List<PairSimilarity> v){pairwiseSimilarities=v;}
}
