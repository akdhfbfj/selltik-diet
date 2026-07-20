# 물품 다이어트

셀러가 상품을 **선택 / 보류 / 숨김**으로 분류하고, 선택한 시리즈에만 이유를 적는 도구입니다.

**배포: Firebase + GitHub + Vercel**  
→ 자세한 단계: [`DEPLOY.md`](./DEPLOY.md)

## 로컬 실행

```bash
npm install
npm install --prefix web
npm run dev
```

- 웹: http://localhost:5173
- API: http://localhost:5174
- 기본 저장: `server/data/*.json`
- Firebase 쓰려면 `.env.example` 참고

## 계정

| 구분 | 아이디 | 비밀번호 |
|------|--------|----------|
| 셀러 | 발주 이메일 | 전화번호 뒷 4자리 |
| 관리자 | (없음) | `ADMIN_PASSWORD` 또는 `admin1234` |

## 관련 파일

- `DEPLOY.md` — Firebase / GitHub / Vercel 매뉴얼
- `.env.example` — 환경변수 예시
