import {
  Activity,
  BarChart3,
  Battery,
  CircleDot,
  Clock3,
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
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Vibrate,
  Wifi,
  WifiOff,
  Zap
} from "lucide";

const lucideIcons = {
  Activity,
  BarChart3,
  Battery,
  CircleDot,
  Clock3,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  MapPin,
  Radio,
  Send,
  Settings,
  SlidersHorizontal,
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
