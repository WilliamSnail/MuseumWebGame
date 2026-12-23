// 賭場桌子共用的燈和反光（21 點、轉盤）。大家用同壹組，編好的畫法才能共用：燈不壹樣，顯示卡就要重編壹次，打開會頓。只能用 import() 載入
import { AmbientLight, PerspectiveCamera, Scene, SpotLight } from "three";
import { roomLight } from "../../fx/gl_mats.js";

export function rig() {
  const scene = new Scene(), cam = new PerspectiveCamera(30, 1, 10, 4000), lamp = new SpotLight("#fff0cf", 2.9, 0, 0.6, 0.9, 0);
  lamp.castShadow = true; lamp.shadow.mapSize.setScalar(innerWidth < 760 ? 1024 : 2048); lamp.shadow.bias = -0.0012; lamp.shadow.normalBias = 0.6; scene.add(new AmbientLight("#ffe6c4", 0.8), lamp, lamp.target); scene.environment = roomLight(); scene.environmentIntensity = 0.55; return { scene, cam, lamp };
}
