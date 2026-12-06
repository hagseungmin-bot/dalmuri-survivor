// 전체화면이에요.
// 윈도우 exe 는 창 자체를 전체화면으로 바꿔요(desktop/preload.js 가 window.dalmuriDesktop 을 줘요). 이때는 브라우저의 전체화면이 아니라서 Esc 를 눌러도 안 풀리고 게임이 Esc 를 받아요.
// 브라우저는 전체화면으로 바꾼 뒤 키보드 잠금으로 Esc 를 게임이 받게 해요(크롬·엣지). 이때 Esc 를 길게 누르면 브라우저가 전체화면을 풀어요.
// 키보드 잠금이 없는 브라우저(파이어폭스·사파리)나 다른 화면 안에 들어 있는 미리보기에서는 브라우저가 Esc 로 전체화면을 풀어요. 게임이 막을 수 없는 브라우저의 규칙이에요.

interface DesktopBridge {
  setFullscreen(on: boolean): Promise<boolean>;
  isFullscreen(): Promise<boolean>;
  onFullscreen(cb: (on: boolean) => void): void;
}
interface KeyboardLock {
  lock?: (keys?: string[]) => Promise<void>;
  unlock?: () => void;
}
declare global {
  interface Window { dalmuriDesktop?: DesktopBridge }
}

const bridge = () => window.dalmuriDesktop;
const keyboard = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

let desktopFull = false;
let wired = false;
// 받는 쪽(게임)을 열쇠로 둬요. 게임 객체 안에 칸이나 목록 항목을 늘리면 점검 도구의 지문이 바뀌어요.
const subs = new Map<object, () => void>();
const tell = () => subs.forEach((f) => f());

function lockEsc() {
  try { keyboard()?.lock?.(["Escape"])?.catch(() => {}); } catch { /* 키보드 잠금이 없는 브라우저예요 */ }
}

function unlockEsc() {
  try { keyboard()?.unlock?.(); } catch { /* 키보드 잠금이 없는 브라우저예요 */ }
}

function wire() {
  if (wired) return;
  wired = true;
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) unlockEsc();
    tell();
  });
  const d = bridge();
  if (!d) return;
  d.onFullscreen((on) => { desktopFull = on; tell(); });
  d.isFullscreen().then((on) => { desktopFull = on; tell(); }, () => {});
}

export function isFull() {
  return desktopFull || !!document.fullscreenElement;
}

// 전체화면이 켜지거나 꺼질 때마다 cb 를 불러 줘요. 그만 받을 때는 unwatchFull(owner) 를 불러요.
export function watchFull(owner: object, cb: () => void) {
  wire();
  subs.set(owner, cb);
}

export function unwatchFull(owner: object) {
  subs.delete(owner);
}

// 전체화면을 켜거나 꺼요. 해 낸 만큼 true 예요(미리보기처럼 다른 화면 안에 들어 있으면 켜지 못해요).
export async function setFull(on: boolean, host: Element): Promise<boolean> {
  wire();
  const d = bridge();
  if (d) {
    try { await d.setFullscreen(on); return true; } catch { return false; }
  }
  try {
    if (!on) {
      if (document.fullscreenElement) await document.exitFullscreen();
      return true;
    }
    if (!document.fullscreenEnabled) return false;
    await host.requestFullscreen();
    lockEsc();
    return true;
  } catch {
    return false;
  }
}
