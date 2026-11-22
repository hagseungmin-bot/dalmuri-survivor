# 달무리 서바이버

PC 키보드로 혼자 즐기는 10분 생존 액션 게임이에요. 내려받은 파일은 인터넷 없이도 실행돼요.

## 게임 받는 방법

1. 이 페이지 오른쪽의 **Releases** 에서 `v1.0` 을 눌러요.
2. 아래 **Assets** 의 `dalmuri-survivor.html` 을 눌러 내려받아요.
3. 받은 파일을 더블클릭하면 크롬·엣지 같은 브라우저에서 게임이 열려요.

소스 코드까지 모두 받으려면 초록색 **Code** 버튼 → **Download ZIP** 을 눌러요.

## 조작

- 이동: WASD 또는 방향키
- 대시: Space 또는 Shift
- 일시정지: Esc, 전체화면: F, 음소거: M
- 게임패드도 쓸 수 있어요.

## 코드를 만지는 분께

게임 코드는 `src/game/` 에 있어요. `npm install` 후 `npm run dev` 로 개발 화면을 열고,
`npm run build:offline` 으로 인터넷 없이 실행되는 단일 파일(`dalmuri-survivor.html`)을 다시 만들어요.
