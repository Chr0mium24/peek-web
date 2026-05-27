import {
  Activity,
  Battery,
  Bell,
  CircleDot,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  createIcons,
  Heart,
  MapPin,
  Moon,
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
  Bell,
  CircleDot,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Heart,
  MapPin,
  Moon,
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

