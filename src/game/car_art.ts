// 자동차 그림이에요: 도트 그림을 2배로 키워 두고 흰색·검은색·열기 색 그림자 판을 만들어 둬요.

import carUrl from "../assets/car.png?inline";
import { mk } from "./util";
import { BOOST_RGB, CAR_H, CAR_W } from "./car_base";

interface CarArt { img: HTMLCanvasElement; sil: HTMLCanvasElement; dark: HTMLCanvasElement; heat: HTMLCanvasElement[] }
let art: CarArt | null = null;
let started = false;

// 도트 그림을 2배로 키워 두면 어느 각도로 돌려도 가장자리가 깨끗해요.
export function loadCarArt() {
  if (started) return;
  started = true;
  const im = new Image();
  im.onload = () => {
    const base = mk(CAR_W * 2, CAR_H * 2);
    base.g.imageSmoothingEnabled = false;
    base.g.drawImage(im, 0, 0, base.c.width, base.c.height);
    const tint = (color: string) => {
      const t = mk(base.c.width, base.c.height);
      t.g.drawImage(base.c, 0, 0);
      t.g.globalCompositeOperation = "source-in";
      t.g.fillStyle = color;
      t.g.fillRect(0, 0, t.c.width, t.c.height);
      return t.c;
    };
    art = { img: base.c, sil: tint("#fff"), dark: tint("#000"), heat: BOOST_RGB.map((r) => tint(`rgb(${r})`)) };
  };
  im.src = carUrl;
}
export const carArt = () => art;
