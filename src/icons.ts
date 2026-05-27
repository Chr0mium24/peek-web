import {
  Activity,
  Battery,
  CircleDot,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  createIcons,
  MapPin,
  Radio,
  Send,
  Smartphone,
  Sun,
  Vibrate,
  Wifi,
  WifiOff,
  Zap
} from "lucide";

const lucideIcons = {
  Activity,
  Battery,
  CircleDot,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  MapPin,
  Radio,
  Send,
  Smartphone,
  Sun,
  Vibrate,
  Wifi,
  WifiOff,
  Zap
};

export function icon(name: string) {
  return `<i data-lucide="${name}" aria-hidden="true"></i>`;
}

export function refreshIcons() {
  createIcons({ icons: lucideIcons });
}
