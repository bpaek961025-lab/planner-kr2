# PLANNER.KR — 모바일 최적화 완료

## 🚀 배포 가이드

### 1. GitHub 업로드
1. github.com → New repository → `planner-kr`
2. 이 폴더의 모든 파일 드래그앤드롭
3. Commit changes

### 2. Vercel 배포
1. vercel.com → Sign up with GitHub
2. Add New Project → `planner-kr` 선택
3. Deploy 클릭

### 3. 코드 수정 후 반영
- GitHub 웹에서 파일 수정 → Commit
- 30초 후 자동 재배포 ✅

## 📱 모바일 최적화 적용
- 헤더 간소화 (1줄 레이아웃)
- 터치 영역 최소 44x44px
- 입력 폼 폰트 사이즈 16px (iOS 줌 방지)
- 달력 터치 영역 확대
- 텍스트 방향 수정 (word-break)

## 💾 데이터
- Supabase에 자동 저장
- URL에 고유 ID 포함 (?id=xxx)
- 어디서든 같은 URL로 접속 = 같은 데이터
