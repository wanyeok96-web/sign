# SIGN-ON

교직원 **온라인 연수 등록부** — QR 접속 후 연수 코드 입력, 소속 학교·성함 기입, 캔버스 서명.

- **프론트**: HTML / CSS / JavaScript → GitHub Pages
- **백엔드**: Google Apps Script (GAS)
- **DB**: Google Sheets

민감 정보(관리자 계정, 스프레드시트 ID)는 **Apps Script 스크립트 속성**에만 저장합니다.  
`config.js`에는 **GAS 웹 앱 URL**만 넣습니다.

---

## 파일 구조

| 파일 | 설명 |
|------|------|
| `index.html` | 교직원·관리자 UI |
| `style.css` | 스타일 (인쇄 CSS 포함) |
| `script.js` | 프론트 로직·API 호출 |
| `config.js` | GAS URL (공개 가능) |
| `Code.gs` | Apps Script 백엔드 |
| `README.md` | 설치·배포 가이드 |

---

## 1. Google Sheets 준비

1. [Google 스프레드시트](https://sheets.google.com)에서 **새 스프레드시트** 생성
2. URL에서 **스프레드시트 ID** 복사  
   `https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}/edit`

시트는 GAS가 자동 생성합니다.

| 시트명 | 컬럼 |
|--------|------|
| 연수목록 | eventId, eventCode, title, date, location, description, status, active |
| 서명기록 | timestamp, eventId, eventTitle, schoolName, name, signatureData, userAgent, entryId |

---

## 2. Google Apps Script 설정

1. [script.google.com](https://script.google.com) → **새 프로젝트**
2. `Code.gs` 내용 전체 붙여넣기
3. **프로젝트 설정 → 스크립트 속성** 추가:

| 속성 | 값 |
|------|-----|
| `SPREADSHEET_ID` | 위에서 복사한 ID |
| `ADMIN_USERNAME` | `china2026` |
| `ADMIN_PASSWORD` | `hanyu2026^^` |

4. 함수 **`setupSignOnSheets`** 선택 후 **실행** (시트·헤더 생성, 권한 허용)
5. **배포 → 새 배포 → 웹 앱**
   - 실행: **나**
   - 액세스: **모든 사용자** (익명 교직원 접속)
6. 배포 URL (`.../exec`) 복사

### CORS

프론트는 `fetch` + `POST` + `Content-Type: text/plain`으로 호출합니다.  
배포 후 관리자 화면에서 연수를 등록하고, 교직원 페이지에서 연수 코드 확인이 되면 연동 성공입니다.

---

## 3. 프론트 설정

`config.js` 수정:

```javascript
window.SIGN_ON_CONFIG = {
  gasWebAppUrl: "https://script.google.com/macros/s/xxxxx/exec",
};
```

---

## 4. GitHub Pages 배포

1. GitHub 저장소 생성 후 이 폴더 파일 push
2. **Settings → Pages → Source**: `main` / `/ (root)`
3. 배포 URL 예: `https://username.github.io/sign-on/`

---

## 사용 방법

### 교직원

1. QR 스캔 또는 링크 접속  
   - 코드 미리 채우기: `https://username.github.io/sign-on/?code=연수코드`
2. **연수 코드** 입력 → **연수 확인**
3. **소속 학교**, **성함** 입력
4. 서명 후 제출  
   - 같은 연수에서 동일 `학교 + 성함`이면 **수정 제출**만 가능

### 관리자

1. **관리자** 탭 → 아이디 `china2026` / 비밀번호 입력
2. **연수 관리**: 연수 등록, 상세에서 **QR 링크 복사**
3. **서명 목록**: 제출자 확인·삭제
4. **등록부 출력**: 2열 (연번·학교·성함·서명·비고), 비고는 인쇄 후 손작성용 빈칸

---

## API (action)

| action | 관리자 | 설명 |
|--------|:------:|------|
| `loginAdmin` | | 아이디·비밀번호 검증 |
| `getEventByCode` | | 연수 코드로 연수 조회 |
| `checkSignature` | | 중복 확인 (학교+성함) |
| `submitSignature` | | 서명 제출·수정 |
| `getAdminEvents` | ✓ | 전체 연수 |
| `createEvent` / `updateEvent` / `deleteEvent` | ✓ | 연수 CRUD |
| `getSignatureList` | ✓ | 서명자 목록 |
| `getPrintableRegister` | ✓ | 등록부 출력 데이터 |
| `deleteSignature` | ✓ | 서명 삭제 |

---

## 보안 요약

- 관리자 계정·Sheet ID → **Script Properties만**
- GitHub에 올려도 `config.js`는 GAS URL만 포함
- 오픈 등록이므로 타인 명의 서명 가능 → 관리자가 사후 정리

---

## 라이선스

연수기관 내부 업무용으로 자유롭게 수정·배포하세요.
