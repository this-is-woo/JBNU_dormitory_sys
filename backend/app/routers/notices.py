from fastapi import APIRouter, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from app.services.notices import NoticeSourceError, board

router = APIRouter(prefix="/api/v1", tags=["notices"])


@router.get("/notices")
async def notices(
    offset: int = Query(0, ge=0, le=5000),
    limit: int = Query(10, ge=1, le=30),
    q: str = Query("", max_length=50),
) -> JSONResponse:
    """생활관 홈페이지 공지사항 (제목 · 날짜 · 원문 링크). 원본은 1시간마다 새로 읽는다.
    q 가 있으면 제목 검색 (모든 공지 중에서, 최신 글부터)"""
    try:
        query = " ".join(q.split())
        if query:
            data = await run_in_threadpool(board.search, query, offset, limit)
        else:
            data = await run_in_threadpool(board.list, offset, limit)
            board.warm_index()  # 이 탭에서 곧 검색할 수 있게 전체 제목 목록을 뒤에서 미리
    except NoticeSourceError:
        raise HTTPException(status_code=503, detail="생활관 홈페이지의 공지사항을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.")
    # 브라우저 · Vercel 앞단은 5분만 기억 (서버는 원본을 1시간마다 읽는다)
    return JSONResponse(data, headers={"Cache-Control": "public, max-age=300"})
