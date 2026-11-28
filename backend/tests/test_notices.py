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
