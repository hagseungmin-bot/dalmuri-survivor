import { W } from "./util";

// 캔버스 위에 겹쳐 놓는 글자 입력칸이에요. 한글 입력(IME)이 되도록 진짜 입력칸을 써요.
export class Field {
  el: HTMLInputElement;
  private shown = false;

  constructor(parent: HTMLElement, o: { maxLen: number; upper?: boolean; label: string; align?: "left" | "center" }, onEnter: () => void, onInput?: () => void) {
    const el = document.createElement("input");
    el.type = "text";
    el.maxLength = o.maxLen;
    el.autocomplete = "off";
    el.spellcheck = false;
    el.setAttribute("aria-label", o.label);
    el.setAttribute("autocapitalize", "off");
    const st = el.style;
    st.position = "fixed";
    st.display = "none";
    st.zIndex = "5";
    st.boxSizing = "border-box";
    st.background = "rgba(8,4,28,.82)";
    st.border = "2px solid #8f7cff";
    st.color = "#fff";
    st.outline = "none";
    st.fontWeight = "800";
    st.textAlign = o.align ?? "left";
    st.letterSpacing = o.upper ? "0.18em" : "0";
    st.fontFamily = 'Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';
    el.addEventListener("focus", () => { st.borderColor = "#ffd24a"; });
    el.addEventListener("blur", () => { st.borderColor = "#8f7cff"; });
    el.addEventListener("input", () => {
      if (o.upper) {
        const v = el.value.toUpperCase().replace(/[^A-Z2-9]/g, "").replace(/[IO]/g, "");
        if (v !== el.value) el.value = v;
      }
      onInput?.();
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); onEnter(); }
    });
    parent.appendChild(el);
    this.el = el;
  }

  get value() { return this.el.value; }
  set value(v: string) { this.el.value = v; }

  focus() { if (this.shown) this.el.focus(); }

  // 게임 화면 좌표(1280x720 기준)에 맞춰 놓아요.
  place(canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
    const r = canvas.getBoundingClientRect();
    const k = r.width / W;
    const st = this.el.style;
    st.display = "block";
    st.left = `${r.left + x * k}px`;
    st.top = `${r.top + y * k}px`;
    st.width = `${w * k}px`;
    st.height = `${h * k}px`;
    st.fontSize = `${Math.round(h * 0.46 * k)}px`;
    st.borderRadius = `${Math.round(14 * k)}px`;
    st.padding = `0 ${Math.round(16 * k)}px`;
    this.shown = true;
  }

  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.el.style.display = "none";
    if (document.activeElement === this.el) this.el.blur();
  }

  remove() { this.el.remove(); }
}
