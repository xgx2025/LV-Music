package com.hope.music.search.controller;

import com.hope.music.common.LegacyResult;
import com.hope.music.search.service.ISearchService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Isolates the Servlet search contract from the versioned public API. */
@RestController
@RequestMapping("/searchServlet")
public class LegacySearchController {
    private final ISearchService searchService;

    public LegacySearchController(ISearchService searchService) {
        this.searchService = searchService;
    }

    @PostMapping(params = "action=search", consumes = "application/json")
    public LegacyResult search(@Valid @RequestBody LegacySearchDTO request) {
        int page = request.page() == null ? 1 : Math.max(1, request.page());
        int size = request.pageSize() == null || request.pageSize() <= 0 ? 20 : Math.min(100, request.pageSize());
        return new LegacyResult(true, searchService.search(request.keyword(), page, size));
    }

    public record LegacySearchDTO(@Size(max = 200) String keyword, Integer page, Integer pageSize) { }
}
