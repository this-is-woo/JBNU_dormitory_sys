import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import notices as notices_router
from app.services.notices import NoticeBoard, NoticeSourceError, parse_board

# 생활관 게시판과 같은 모양의 가짜 쪽 (2026-11 의 실제 구조를 따라 만든 것)
ROW = """
<tr>
  <th scope="row" class="mnom" nowrap>{number}</th>
  <td class="left">
    {icon}
    <a href="inner.php?sMenu=D1000&amp;mode=view&amp;no={no}" title="{title} 내용 보기"> {title} </a>
  </td>
  <td class="mview" nowrap>관리자</td>
  <td class="mview" nowrap>{date}</td>
  <td class="mview" nowrap>{views}</td>
</tr>"""
ICON = '<img src="skin/style/img/important.gif" alt="공지글">'


def page_html(page, total, rows):
    body = "".join(
        ROW.format(number=r["number"], icon=ICON if r.get("pinned") else "", no=r["no"], title=r["title"], date=r["date"], views=r.get("views", 1))
        for r in rows
    )
    return f"""<html><body>
<div class="lnb"><a href="inner.php?sMenu=D1000">공지사항</a></div>
<div class="page_list"><div class="inner">
<table summary="리스트"><caption>공지사항(Notice) 리스트 ({page}/{total})</caption>
<thead><tr><th>번호</th><th>제목</th><th>작성자</th><th>등록일</th><th>조회</th></tr></thead>
<tbody>{body}</tbody></table>
</div></div>
<div class="paging"><a href="inner.php?sMenu=D1000&amp;pno=2">2</a></div>
</body></html>"""


def make_rows(start_no, count, pinned=0):
    return [
        {"number": 100 - start_no - i, "no": 5000 - start_no - i, "title": f"공지 {start_no + i} &amp; 안내", "date": "2026.11.25", "pinned": i < pinned, "views": 1234}
        for i in range(count)
    ]


# 3쪽짜리 게시판: 20 + 20 + 5 = 45개, 1쪽 앞 3개는 고정 공지
PAGES = {1: make_rows(0, 20, pinned=3), 2: make_rows(20, 20), 3: make_rows(40, 5)}


class FakeSource:
    def __init__(self):
        self.calls = []
        self.fail = False

    def __call__(self, page):
        self.calls.append(page)
        if self.fail:
            raise RuntimeError("down")
        shown = min(page, 3)  # 범위를 넘으면 마지막 쪽을 다시 보여 준다
        return page_html(shown, 3, PAGES[shown])


def test_parse_board():
    notices, page, total = parse_board(page_html(1, 66, PAGES[1]))
    assert (page, total, len(notices)) == (1, 66, 20)
    first = notices[0]
    assert first.id == 5000 and first.number == 100
    assert first.title == "공지 0 & 안내"  # 공백 정리 · & 풀기
    assert first.date == "2026-11-25" and first.pinned and first.views == 1234
    assert first.url == "https://likehome.jbnu.ac.kr/home/main/inner.php?sMenu=D1000&mode=view&no=5000"
    assert [n.pinned for n in notices[:4]] == [True, True, True, False]


def test_parse_board_shape_changed():
    with pytest.raises(NoticeSourceError):
        parse_board("<html><body><p>점검 중</p></body></html>")


def test_list_slices_pages_by_ten():
    src = FakeSource()
    board = NoticeBoard(fetch=src)
    a = board.list(0, 10)
    assert [n["id"] for n in a["items"]] == [5000 - i for i in range(10)]
    assert a["hasMore"] and a["nextOffset"] == 10
    b = board.list(10, 10)
    assert b["items"][0]["id"] == 4990 and b["nextOffset"] == 20
    assert src.calls == [1]  # 같은 쪽은 다시 읽지 않는다
    c = board.list(15, 10)  # 1쪽 끝 5개 + 2쪽 앞 5개
    assert [n["id"] for n in c["items"]] == [5000 - i for i in range(15, 25)]
    last = board.list(40, 10)
    assert len(last["items"]) == 5 and not last["hasMore"]
    beyond = board.list(60, 10)  # 범위를 넘으면 원본이 마지막 쪽을 보여 줘도 빈 목록
    assert beyond["items"] == [] and not beyond["hasMore"]


def test_exact_end_has_no_more():
    board = NoticeBoard(fetch=FakeSource())
    r = board.list(35, 10)
    assert len(r["items"]) == 10 and not r["hasMore"]


def test_cache_one_hour_and_stale_on_error():
    now = [1000.0]
    src = FakeSource()
    board = NoticeBoard(fetch=src, clock=lambda: now[0])
    board.list(0, 10)
    now[0] += 59 * 60
    board.list(0, 10)
    assert src.calls == [1]
    now[0] += 2 * 60  # 1시간 지남 → 다시 읽는다
    board.list(0, 10)
    assert src.calls == [1, 1]
    now[0] += 61 * 60
    src.fail = True  # 다시 읽다 실패하면 기억해 둔 목록
    assert len(board.list(0, 10)["items"]) == 10


def test_error_without_cache():
    src = FakeSource()
    src.fail = True
    with pytest.raises(NoticeSourceError):
        NoticeBoard(fetch=src).list(0, 10)


def test_api(monkeypatch):
    src = FakeSource()
    monkeypatch.setattr(notices_router, "board", NoticeBoard(fetch=src))
    with TestClient(app) as client:
        res = client.get("/api/v1/notices", params={"offset": 10, "limit": 10})
        assert res.status_code == 200
        body = res.json()
        assert len(body["items"]) == 10 and body["hasMore"] and body["nextOffset"] == 20
        assert "max-age=300" in res.headers["cache-control"]
        assert client.get("/api/v1/notices", params={"limit": 0}).status_code == 422
        src.fail = True
        monkeypatch.setattr(notices_router, "board", NoticeBoard(fetch=src))
        bad = client.get("/api/v1/notices")
        assert bad.status_code == 503 and "공지사항" in bad.json()["detail"]


def search_pages():
    # 3쪽: 제목에 낱말을 섞어 검색을 확인
    titles = {
        1: ["12차 충원 여석", "기말고사 야간 출입", "충원 합격자 발표", "Room Inspection Notice"] + [f"일반 {i}" for i in range(16)],
        2: ["11차 충원 여석"] + [f"일반 {i}" for i in range(16, 35)],
        3: ["2025 충원 합격자발표", "옛 공지"],
    }
    pages = {}
    no = 5000
    for p in (1, 2, 3):
        rows = []
        for t in titles[p]:
            rows.append({"number": no, "no": no, "title": t, "date": "2026.11.25"})
            no -= 1
        pages[p] = rows
    return pages


class SearchSource:
    def __init__(self):
        self.pages = search_pages()
        self.calls = []

    def __call__(self, page):
        self.calls.append(page)
        shown = min(page, 3)
        return page_html(shown, 3, self.pages[shown])


def test_search_all_pages_and_terms():
    src = SearchSource()
    board = NoticeBoard(fetch=src)
    r = board.search("충원", 0, 10)
    assert r["total"] == 4 and [n["title"] for n in r["items"]][0] == "12차 충원 여석"
    assert sorted(set(src.calls)) == [1, 2, 3]  # 모든 쪽을 읽었다
    # 띄어 쓴 낱말은 모두 들어가야 (순서 · 붙여 씀 무관)
    assert [n["title"] for n in board.search("합격자 충원", 0, 10)["items"]] == ["충원 합격자 발표", "2025 충원 합격자발표"]
    assert board.search("inspection", 0, 10)["total"] == 1  # 대소문자 무시
    assert board.search("없는말", 0, 10) == {**board.search("없는말", 0, 10), "items": [], "total": 0, "hasMore": False}


def test_search_paging_and_index_cache():
    src = SearchSource()
    board = NoticeBoard(fetch=src)
    a = board.search("일반", 0, 10)
    assert a["total"] == 35 and a["hasMore"] and a["nextOffset"] == 10
    calls = len(src.calls)
    b = board.search("일반", 30, 10)
    assert len(b["items"]) == 5 and not b["hasMore"]
    assert len(src.calls) == calls  # 6시간 동안은 목록을 다시 만들지 않는다


def test_search_api(monkeypatch):
    monkeypatch.setattr(notices_router, "board", NoticeBoard(fetch=SearchSource()))
    with TestClient(app) as client:
        res = client.get("/api/v1/notices", params={"q": "  충원  여석 "})
        body = res.json()
        assert res.status_code == 200 and body["total"] == 2 and body["query"] == "충원 여석"
        assert client.get("/api/v1/notices", params={"q": "가" * 51}).status_code == 422
