package com.hope.music.search.controller;

import com.hope.music.common.Result;
import com.hope.music.provider.domain.vo.QqLibraryVO.Song;
import com.hope.music.search.domain.vo.CatalogPageVO;
import com.hope.music.search.service.IQqCatalogSearchService;
import com.hope.music.search.service.ISearchService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Public catalogue with independent results and pagination for each source. */
@RestController
@RequestMapping("/api/v1/catalog")
public class CatalogSearchController {
    private final ISearchService local;
    private final IQqCatalogSearchService qq;

    public CatalogSearchController(ISearchService local, IQqCatalogSearchService qq) {
        this.local = local;
        this.qq = qq;
    }

    @GetMapping("/search")
    public Result<CatalogPageVO<?>> search(
            @RequestParam(defaultValue = "") @Size(max = 200) String keyword,
            @RequestParam @Pattern(regexp = "local|qq") String source,
            @RequestParam(defaultValue = "song") @Pattern(regexp = "song|singer") String type,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(20) int limit) {
        String query = keyword.strip();
        if (source.equals("qq")) {
            if (query.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请输入搜索关键词");
            return Result.success(qq.search(query, type, page, limit));
        }
        if (type.equals("singer")) return Result.success(local.searchSingers(query, page, limit));

        var result = local.search(query, page, limit);
        return Result.success(new CatalogPageVO<>(result.songs(), result.songCount(),
                (long) page * limit < result.songCount(), result.singers()));
    }

    @GetMapping("/qq/singers/{mid}/songs")
    public Result<CatalogPageVO<Song>> singerSongs(
            @PathVariable @Pattern(regexp = "[A-Za-z0-9]{1,100}") String mid,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(20) int limit) {
        return Result.success(qq.singerSongs(mid, page, limit));
    }
}
