"""생활관 홈페이지 공지사항 목록 (https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=D1000)

브라우저는 다른 사이트의 페이지를 직접 읽을 수 없어서(CORS), 서버가 대신 읽어 제목 · 날짜 · 링크만 돌려준다.
본문은 가져오지 않는다. 누르면 생활관 홈페이지 원문으로 간다.

원본 게시판 구조 (2026-11 기준)
  · 한 쪽에 20개, 주소의 pno=쪽 번호. 범위를 넘는 쪽은 마지막 쪽을 다시 보여 주므로 caption 의 "(n/전체)" 로 끝을 안다
  · 고정 공지(제목 앞 '공지글' 아이콘)가 1쪽부터 먼저 나오고, 그다음 일반 글이 최신순 (같은 글이 두 번 나오지 않는다)

쪽마다 1시간 동안 기억해 두고(생활관 서버에 부담을 주지 않게), 1시간이 지나 다시 읽다가 실패하면 기억해 둔 목록을 그대로 쓴다.
"""

from __future__ import annotations

import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from html.parser import HTMLParser
from urllib.parse import parse_qs, urlparse

import httpx

logger = logging.getLogger(__name__)

BASE_URL = "https://likehome.jbnu.ac.kr/home/main/"
BOARD_URL = BASE_URL + "inner.php?sMenu=D1000"
SOURCE_PAGE_SIZE = 20
CACHE_TTL = 60 * 60  # 1시간
INDEX_TTL = 6 * 60 * 60  # 검색용 전체 제목 목록은 6시간
TIMEOUT = 8.0
HEADERS = {"User-Agent": "JBNU-Dormi/1.0 (notice list; +https://jbnu-dormitory-sys.vercel.app)"}


class NoticeSourceError(Exception):
    """생활관 홈페이지를 읽지 못했거나 모양이 달라 목록을 찾지 못함"""


@dataclass
class Notice:
    id: int  # 원문 글 번호 (no=)
    number: int | None  # 게시판의 번호 칸
    title: str
    date: str  # YYYY-MM-DD
    pinned: bool
    views: int | None
    url: str

    def as_dict(self) -> dict:
        return {
            "id": self.id,
            "number": self.number,
            "title": self.title,
            "date": self.date,
            "pinned": self.pinned,
            "views": self.views,
            "url": self.url,
        }


@dataclass
class _Row:
    cells: list[str] = field(default_factory=list)
    th: str = ""
    href: str | None = None
    link_text: str = ""
    pinned: bool = False


class _BoardParser(HTMLParser):
    """div.page_list 안의 표에서 caption 과 tbody 의 줄을 읽는다"""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.depth = 0  # div.page_list 안의 div 깊이 (0 = 밖)
        self.in_caption = False
        self.caption = ""
        self.in_tbody = False
        self.row: _Row | None = None
        self.rows: list[_Row] = []
        self.cell: str | None = None  # 'th' | 'td'
        self.cell_text = ""
        self.in_link = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "div":
            if self.depth:
                self.depth += 1
            elif "page_list" in (a.get("class") or "").split():
                self.depth = 1
            return
        if not self.depth:
            return
        if tag == "caption":
            self.in_caption = True
        elif tag == "tbody":
            self.in_tbody = True
        elif tag == "tr" and self.in_tbody:
            self.row = _Row()
        elif tag in ("th", "td") and self.row is not None:
            self.cell = tag
            self.cell_text = ""
        elif tag == "img" and self.row is not None and a.get("alt") == "공지글":
            self.row.pinned = True
        elif tag == "a" and self.row is not None and self.row.href is None and "mode=view" in (a.get("href") or ""):
            self.row.href = a.get("href")
            self.in_link = True

    def handle_endtag(self, tag):
        if tag == "div" and self.depth:
            self.depth -= 1
            return
        if not self.depth:
            return
        if tag == "caption":
            self.in_caption = False
        elif tag == "tbody":
            self.in_tbody = False
        elif tag == "a":
            self.in_link = False
        elif tag in ("th", "td") and self.row is not None and self.cell == tag:
            text = " ".join(self.cell_text.split())
            if tag == "th":
                self.row.th = text
            else:
                self.row.cells.append(text)
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None

    def handle_data(self, data):
        if self.in_caption:
            self.caption += data
        if self.cell is not None:
            self.cell_text += data
        if self.in_link and self.row is not None:
            self.row.link_text += data


def _to_int(text: str) -> int | None:
    digits = re.sub(r"[^\d]", "", text or "")
    return int(digits) if digits else None


def parse_board(html: str) -> tuple[list[Notice], int, int]:
    """게시판 한 쪽 → (공지 목록, 이 쪽 번호, 전체 쪽 수)"""
    parser = _BoardParser()
    parser.feed(html)
    m = re.search(r"\((\d+)\s*/\s*(\d+)\)", parser.caption)
    if not m:
        raise NoticeSourceError("게시판 목록을 찾지 못했어요 (caption 없음)")
    page, total_pages = int(m.group(1)), int(m.group(2))

    notices: list[Notice] = []
    for row in parser.rows:
        if not row.href:
            continue  # "등록된 글이 없습니다" 같은 줄
        no = parse_qs(urlparse(row.href).query).get("no", [None])[0]
        date = next((c for c in row.cells if re.fullmatch(r"\d{4}\.\d{2}\.\d{2}", c)), "")
        title = " ".join(row.link_text.split())
        if not no or not no.isdigit() or not title or not date:
            continue
        # 칸 순서: 제목 · 작성자 · 등록일 · 조회 (번호는 th)
        views = _to_int(row.cells[-1]) if len(row.cells) >= 4 else None
        notices.append(
            Notice(
                id=int(no),
                number=_to_int(row.th),
                title=title,
                date=date.replace(".", "-"),
                pinned=row.pinned,
                views=views,
                url=f"{BOARD_URL}&mode=view&no={no}",  # 원문 링크 (목록 쪽 번호 없이)
            )
        )
    return notices, page, total_pages


@dataclass
class _Page:
    fetched_at: float
    notices: list[Notice]
    total_pages: int


class NoticeBoard:
    """원본 게시판의 쪽을 1시간씩 기억해 두고, offset · limit 단위로 잘라 준다"""

    def __init__(self, fetch=None, ttl: float = CACHE_TTL, clock=time.time) -> None:
        self._fetch = fetch or self._fetch_http
        self._ttl = ttl
        self._clock = clock
        self._pages: dict[int, _Page] = {}
        self._lock = threading.Lock()
        self._index: list[Notice] | None = None
        self._index_at = 0.0
        self._index_lock = threading.Lock()
        self._warming = False

    @staticmethod
    def _fetch_http(page: int) -> str:
        # BOARD_URL 에 이미 ?sMenu=D1000 이 있어 params= 로 넘기면 그 쿼리가 통째로 바뀐다 → 직접 붙인다
        res = httpx.get(f"{BOARD_URL}&pno={int(page)}", headers=HEADERS, timeout=TIMEOUT, follow_redirects=True)
        res.raise_for_status()
        return res.text

    def _page(self, page: int) -> _Page:
        with self._lock:
            cached = self._pages.get(page)
            if cached and self._clock() - cached.fetched_at < self._ttl:
                return cached
            try:
                notices, got, total = parse_board(self._fetch(page))
                if got != page:  # 범위를 넘은 쪽 (원본은 마지막 쪽을 다시 보여 준다)
                    notices = []
                fresh = _Page(self._clock(), notices, total)
                self._pages[page] = fresh
                return fresh
            except Exception as exc:  # 네트워크 · 모양 바뀜
                if cached:
                    logger.warning("공지사항 %s쪽을 새로 읽지 못해 이전 목록을 씁니다: %s", page, exc)
                    return cached
                logger.warning("공지사항 %s쪽을 읽지 못했습니다: %s", page, exc)
                raise NoticeSourceError(str(exc)) from exc

    def fetch_page(self, page: int) -> tuple[list[Notice], int]:
        """한 쪽을 지금 새로 읽는다 → (공지 목록, 전체 쪽 수). 읽은 목록은 화면용 기억에도 넣는다"""
        with self._lock:
            try:
                notices, got, total = parse_board(self._fetch(page))
            except Exception as exc:
                raise NoticeSourceError(str(exc)) from exc
            if got != page:
                notices = []
            self._pages[page] = _Page(self._clock(), notices, total)
            return list(notices), total

    def latest(self, max_pages: int = 3) -> list[Notice]:
        """최근 공지를 지금 새로 읽는다 (공지 키워드 알림의 1시간마다 확인용).
        1쪽이 고정 공지로 꽉 차 있으면(2026-12 기준 고정 24개) 새 일반 글은 2쪽부터 나오므로, 일반 글이 보이는 쪽까지 읽는다"""
        found: list[Notice] = []
        for page in range(1, max_pages + 1):
            notices, total = self.fetch_page(page)
            found.extend(notices)
            if any(not n.pinned for n in notices) or page >= total:
                break
        return list({n.id: n for n in found}.values())

    def fetch_all(self) -> list[Notice]:
        """모든 쪽을 지금 새로 읽는다 (DB 에 전체 목록을 채울 때, 하루 한 번). 검색 목록도 이것으로 바꾼다"""
        try:
            notices = self._build_index()
        except NoticeSourceError:
            raise
        except Exception as exc:
            raise NoticeSourceError(str(exc)) from exc
        with self._index_lock:
            self._index = notices
            self._index_at = self._clock()
        return sorted(notices, key=lambda n: n.id, reverse=True)

    # ── 검색: 모든 쪽의 제목 목록(약 1,300개)을 6시간마다 새로 만들고, 그 안에서 찾는다 ──
    # 생활관 게시판의 검색은 세션을 쓰는 POST 라 글자를 칠 때마다 따라 쓸 수 없어서 제목 목록을 직접 만든다.
    # 새 글은 1쪽(1시간마다 새로 읽음)을 덧붙여 바로 찾을 수 있게 한다.

    def _build_index(self) -> list[Notice]:
        first_notices, _, total = parse_board(self._fetch(1))
        found: dict[int, Notice] = {n.id: n for n in first_notices}

        def load(page: int) -> list[Notice]:
            notices, got, _ = parse_board(self._fetch(page))
            return notices if got == page else []

        # 생활관 서버에 부담을 주지 않게 3개씩만 동시에
        with ThreadPoolExecutor(max_workers=3) as pool:
            for notices in pool.map(load, range(2, total + 1)):
                for n in notices:
                    found.setdefault(n.id, n)
        return list(found.values())

    def _all(self) -> list[Notice]:
        with self._index_lock:
            stale = self._index is None or self._clock() - self._index_at >= INDEX_TTL
            if stale:
                try:
                    self._index = self._build_index()
                    self._index_at = self._clock()
                    logger.info("공지 검색 목록을 만들었습니다: %s개", len(self._index))
                except Exception as exc:
                    if self._index is None:
                        raise NoticeSourceError(str(exc)) from exc
                    logger.warning("공지 검색 목록을 새로 만들지 못해 이전 목록을 씁니다: %s", exc)
                    self._index_at = self._clock() - INDEX_TTL + 10 * 60  # 10분 뒤 다시 시도
            index = self._index
        merged = {n.id: n for n in index}
        merged.update({n.id: n for n in self._page(1).notices})
        return sorted(merged.values(), key=lambda n: n.id, reverse=True)

    def warm_index(self) -> None:
        """검색 목록을 뒤에서 미리 만든다 (공지 탭을 열면 부른다: 첫 검색이 30초쯤 기다리지 않게)"""
        if self._index is not None or self._warming:
            return
        self._warming = True

        def work():
            try:
                self._all()
            except Exception as exc:
                logger.warning("공지 검색 목록을 미리 만들지 못했습니다: %s", exc)
            finally:
                self._warming = False

        threading.Thread(target=work, daemon=True).start()

    def search(self, query: str, offset: int = 0, limit: int = 10) -> dict:
        """제목에 검색어가 모두 들어간 공지 (띄어 쓴 낱말마다, 대소문자 무시), 최신 글부터 → { items, total, hasMore, nextOffset }"""
        terms = [t.lower() for t in query.split()]
        hits = [n for n in self._all() if all(t in n.title.lower() for t in terms)]
        items = hits[offset : offset + limit]
        return {
            "items": [n.as_dict() for n in items],
            "total": len(hits),
            "hasMore": offset + len(items) < len(hits),
            "nextOffset": offset + len(items),
            "query": query,
            "source": BOARD_URL,
        }

    def list(self, offset: int = 0, limit: int = 10) -> dict:
        """최신(고정 공지 먼저) 순서로 offset 부터 limit 개 → { items, hasMore, nextOffset, fetchedAt }"""
        items: list[Notice] = []
        page = offset // SOURCE_PAGE_SIZE + 1
        skip = offset % SOURCE_PAGE_SIZE
        first = self._page(page)
        total_pages = first.total_pages
        fetched_at = first.fetched_at
        current = first
        while True:
            items.extend(current.notices[skip:])
            skip = 0
            if len(items) >= limit or page >= total_pages:
                break
            page += 1
            current = self._page(page)
            fetched_at = min(fetched_at, current.fetched_at)
        has_more = len(items) > limit or page < total_pages
        items = items[:limit]
        return {
            "items": [n.as_dict() for n in items],
            "hasMore": has_more,
            "nextOffset": offset + len(items),
            "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(fetched_at)),
            "source": BOARD_URL,
        }


board = NoticeBoard()
