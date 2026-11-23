import { useEffect, useRef, useState } from "react";
import { Game } from "../game";

const HINTS = ["이동 WASD", "대시 Space", "베기 좌클릭", "패링 우클릭", "채집 E", "일시정지 Esc", "전체화면 F", "소리 M"];

export default function Home() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [touchOnly] = useState(() => matchMedia("(hover: none) and (pointer: coarse)").matches);

  useEffect(() => {
    const game = new Game(ref.current!);
    return () => game.dispose();
  }, []);

  return (
    <main className="fixed inset-0 flex flex-col items-center justify-center bg-[#05030f]">
      <canvas ref={ref} className="block" role="img" aria-label="달무리 서바이버 게임 화면" />
      <p className="sr-only">
        달무리 서바이버: 은빛 엘프가 몰려오는 괴물을 마법으로 물리치며 10분 동안 밤을 버티는 게임이에요. Enter 또는 시작 버튼으로 시작해요.
      </p>
      <div
        data-foot
        className="flex min-h-8 flex-wrap items-center justify-center gap-x-5 px-3 py-1 text-center text-[13px] leading-snug text-[#8f87c8] [word-break:keep-all] [:fullscreen_&]:hidden"
      >
        {touchOnly ? (
          <span>이 게임은 PC 키보드로 즐겨요. PC에서 열어 주세요.</span>
        ) : (
          <>
            {HINTS.map((h) => (
              <span key={h}>{h}</span>
            ))}
            <a
              href="/dalmuri-survivor.html"
              download="dalmuri-survivor.html"
              onClick={(e) => e.currentTarget.blur()}
              className="text-[#c9c2ff] underline underline-offset-2 hover:text-white"
            >
              내 PC에 내려받기
            </a>
          </>
        )}
      </div>
    </main>
  );
}
