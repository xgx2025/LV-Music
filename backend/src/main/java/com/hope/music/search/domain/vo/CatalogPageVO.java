package com.hope.music.search.domain.vo;

import java.util.List;

/** One independently pageable source and result category. */
public record CatalogPageVO<T>(List<T> items, Long total, boolean more, List<SearchVO.SingerVO> relatedSingers) { }
