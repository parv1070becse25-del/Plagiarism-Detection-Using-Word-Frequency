package com.example.plagiarism.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.FileTemplateResolver;

import java.io.File;

/**
 * Lets you edit the website's text while the app is running.
 *
 * When the app runs from the project folder (IntelliJ or mvn spring-boot:run), index.html is read straight
 * from src/main/resources/templates on every request, so a saved edit shows on the next browser refresh,
 * with no rebuild or restart. When that folder isn't there (for example a jar run elsewhere), the file
 * isn't found and the packaged copy is used as usual. Static CSS/JS files get the same treatment through
 * spring.web.resources.static-locations in application.properties.
 */
@Configuration
public class LiveEditConfig {

    @Bean
    public FileTemplateResolver sourceFolderTemplateResolver() {
        FileTemplateResolver resolver = new FileTemplateResolver();
        resolver.setPrefix(new File("src/main/resources/templates").getAbsolutePath() + File.separator);
        resolver.setSuffix(".html");
        resolver.setTemplateMode(TemplateMode.HTML);
        resolver.setCharacterEncoding("UTF-8");
        resolver.setCacheable(false);
        resolver.setCheckExistence(true); // missing file: fall through to the packaged template
        resolver.setOrder(0);             // ahead of Spring Boot's resolver (order 1, set in application.properties)
        return resolver;
    }
}
