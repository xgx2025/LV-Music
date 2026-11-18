package com.hope.music.search.controller;

import com.hope.music.common.Result;
import com.hope.music.search.domain.vo.SearchVO;
import com.hope.music.search.service.ISearchService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.*;

/** Versioned public search API for published songs and singers. */
@RestController
@RequestMapping("/api/v1/search")
public class SearchController {
    private final ISearchService searchService;

    public SearchController(ISearchService searchService) {
        this.searchService = searchService;
    }

    @GetMapping
    public Result<SearchVO> search(@RequestParam(defaultValue = "") @Size(max = 200) String keyword,
                                   @RequestParam(defaultValue = "1") @Min(1) int page,
                                   @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize) {
        return Result.success(searchService.search(keyword, page, pageSize));
    }
}
