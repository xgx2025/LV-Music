package com.hope.music.search.service;

import com.hope.music.provider.domain.vo.QqLibraryVO.Song;
import com.hope.music.search.domain.vo.CatalogPageVO;

/** Public, anonymous browsing of the QQ Music catalogue. */
public interface IQqCatalogSearchService {
    CatalogPageVO<?> search(String keyword, String type, int page, int limit);
    CatalogPageVO<Song> singerSongs(String mid, int page, int limit);
}
