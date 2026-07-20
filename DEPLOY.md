# 물품 다이어트 — 배포 매뉴얼 (Firebase + GitHub + Vercel)

로컬 기본은 JSON 파일, 배포(및 원하면 로컬도)는 **Firebase Firestore** 를 사용합니다.

---

## 1. Firebase 준비

1. [https://console.firebase.google.com](https://console.firebase.google.com) 에서 프로젝트 생성
2. 왼쪽 **Build → Firestore Database → Create database**
   - 모드: **프로덕션 모드** 권장
   - 위치: `asia-northeast3` (서울) 등 가까운 곳
3. **프로젝트 설정(톱니) → 서비스 계정**
   - **새 비공개 키 생성** → JSON 파일 다운로드  
   - 이 파일은 **절대 GitHub에 올리지 마세요**

### Firestore 컬렉션 (자동 생성됨)

앱이 쓰면서 만들어집니다. 미리 만들 필요 없습니다.

| 컬렉션 | 내용 |
|--------|------|
| `sellers` | 셀러 계정 |
| `submissions` | 분류 응답 |
| `removed_series` | 단종 시리즈 |
| `series_overrides` | 시리즈 수동 수정 |
| `config/admin` | 관리자 토큰 등 |

### 보안 규칙 (클라이언트 직접 접근 차단)

Firestore → 규칙 탭에 아래처럼 두면 됩니다. (서버 Admin SDK는 규칙을 우회합니다.)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

---

## 2. 서비스 계정 키를 환경변수로 만들기

다운로드한 JSON 내용을 **한 줄**로 만듭니다.

PowerShell 예시:

```powershell
Get-Content .\서비스계정.json -Raw | ConvertTo-Json
```

또는 메모장에서 줄바꿈을 없애고 그대로 복사합니다.  
환경변수 이름: `FIREBASE_SERVICE_ACCOUNT`

---

## 3. GitHub에 올리기

```bash
git add .
git commit -m "Use Firebase Firestore for storage"
git remote add origin https://github.com/본인계정/저장소이름.git
git push -u origin master
```

`*firebase*adminsdk*.json`, `.env` 는 `.gitignore`에 두세요.

---

## 4. Vercel 연결

1. [https://vercel.com](https://vercel.com) → Import GitHub 저장소
2. **Environment Variables** 추가

| Name | Value |
|------|--------|
| `FIREBASE_SERVICE_ACCOUNT` | 서비스 계정 JSON 전체 (한 줄) |
| `ADMIN_PASSWORD` | 관리자 비밀번호 |

3. Deploy  
4. `https://프로젝트명.vercel.app` 접속

---

## 5. 동작 확인

1. 배포 URL에서 **가입** (이름 / 발주 이메일 / 전화번호)
2. 로그인: 이메일 + 전화번호 뒷 4자리
3. 관리자: `ADMIN_PASSWORD`
4. Firebase Console → Firestore 에 `sellers` 문서가 생기는지 확인

---

## 6. 로컬에서 Firebase 쓰기 (선택)

기본 로컬은 `server/data/*.json` 입니다.

Firebase를 로컬에도 쓰려면 `.env`:

```env
FIREBASE_SERVICE_ACCOUNT={"type":"service_account",...}
ADMIN_PASSWORD=admin1234
```

또는 파일 경로:

```env
GOOGLE_APPLICATION_CREDENTIALS=C:\Users\...\serviceAccount.json
ADMIN_PASSWORD=admin1234
```

```bash
npm run dev
```

헬스체크: http://localhost:5174/api/health  
→ `"storage": "firebase"` 이면 Firestore 모드

---

## 7. 계정 규칙

| 구분 | 아이디 | 비밀번호 |
|------|--------|----------|
| 셀러 | 발주 이메일 | 전화번호 뒷 4자리 |
| 관리자 | (없음) | `ADMIN_PASSWORD` (기본 admin1234) |

---

## 8. 자주 하는 실수

| 증상 | 원인 |
|------|------|
| 가입/저장 실패 | Vercel에 `FIREBASE_SERVICE_ACCOUNT` 없음 → 넣고 Redeploy |
| JSON parse 오류 | 환경변수에 줄바꿈/따옴표가 깨짐 → 한 줄 JSON으로 다시 넣기 |
| permission denied | 잘못된 키 / 다른 프로젝트 키 |
| storage가 local-file | 환경변수 미설정 (배포 환경에서는 데이터 유실) |

---

## 구조

```
GitHub (코드)
   ↓
Vercel (프론트 + /api)
   ↓ FIREBASE_SERVICE_ACCOUNT
Firebase Firestore (sellers, submissions, …)
```

상품 목록(`products.json`)은 코드와 함께 배포되고,  
가입·분류·단종·시리즈 수정만 Firestore에 저장됩니다.
