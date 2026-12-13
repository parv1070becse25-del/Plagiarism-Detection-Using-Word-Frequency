package com.example.plagiarism.model;

import java.util.List;
import java.util.Map;

public class DocumentAnalysis {
    private String name;
    private int totalWords;
    private int uniqueWords;
    private Map<String, Integer> frequencies;
    private List<WordFrequency> sortedFrequencies;
    public DocumentAnalysis() { }
    public DocumentAnalysis(String name, int totalWords, int uniqueWords, Map<String,Integer> frequencies, List<WordFrequency> sortedFrequencies) {
        this.name=name; this.totalWords=totalWords; this.uniqueWords=uniqueWords; this.frequencies=frequencies; this.sortedFrequencies=sortedFrequencies;
    }
    public String getName(){return name;} public void setName(String v){name=v;}
    public int getTotalWords(){return totalWords;} public void setTotalWords(int v){totalWords=v;}
    public int getUniqueWords(){return uniqueWords;} public void setUniqueWords(int v){uniqueWords=v;}
    public Map<String,Integer> getFrequencies(){return frequencies;} public void setFrequencies(Map<String,Integer> v){frequencies=v;}
    public List<WordFrequency> getSortedFrequencies(){return sortedFrequencies;} public void setSortedFrequencies(List<WordFrequency> v){sortedFrequencies=v;}
}
