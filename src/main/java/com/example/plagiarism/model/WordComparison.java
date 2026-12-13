package com.example.plagiarism.model;

public class WordComparison {
    private String word;
    private int frequencyA;
    private int frequencyB;
    private int difference;
    public WordComparison() { }
    public WordComparison(String word,int a,int b){this.word=word;this.frequencyA=a;this.frequencyB=b;this.difference=Math.abs(a-b);}
    public String getWord(){return word;} public void setWord(String v){word=v;}
    public int getFrequencyA(){return frequencyA;} public void setFrequencyA(int v){frequencyA=v;}
    public int getFrequencyB(){return frequencyB;} public void setFrequencyB(int v){frequencyB=v;}
    public int getDifference(){return difference;} public void setDifference(int v){difference=v;}
}
