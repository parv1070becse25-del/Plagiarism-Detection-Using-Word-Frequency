package com.example.plagiarism.model;

public class DocumentInput {
    private String name;
    private String content;
    public DocumentInput() { }
    public DocumentInput(String name, String content) { this.name = name; this.content = content; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
}
